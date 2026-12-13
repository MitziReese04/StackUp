import { rpc } from "@stellar/stellar-sdk";
import { CIRCLE_CONTRACT_ID, VAULT_CONTRACT_ID } from "./config";
import { circleClient, server, vaultClient } from "./stellar";
import type { ContractEvent as CircleEvent } from "./bindings/circle";
import type { ContractEvent as VaultEvent } from "./bindings/vault";

export type ChainEvent = (
  | ({ contract: "circle" } & CircleEvent)
  | ({ contract: "vault" } & VaultEvent)
) & {
  id: string;
  txHash: string;
  ledger: number;
  time: number; // unix secs
};

// Testnet RPC keeps ~7 days of events and scans a limited ledger window per request,
// so we query fixed windows from the contracts' deployment ledger (or retention start).
const RETENTION_LEDGERS = 17_280 * 7 - 1_000;
const WINDOW = 8_000;
const LIMIT = 500;
const DEPLOY_LEDGER = Number(process.env.NEXT_PUBLIC_START_LEDGER ?? 0);

async function windowEvents(
  s: rpc.Server,
  filters: rpc.Api.EventFilter[],
  startLedger: number,
  endLedger: number,
): Promise<rpc.Api.EventResponse[]> {
  const out: rpc.Api.EventResponse[] = [];
  let page = await s.getEvents({ startLedger, endLedger, filters, limit: LIMIT });
  out.push(...page.events);
  for (let i = 0; i < 10 && page.events.length === LIMIT; i++) {
    page = await s.getEvents({ cursor: page.cursor, filters, limit: LIMIT });
    out.push(...page.events.filter((e) => e.ledger < endLedger));
  }
  return out;
}

/**
 * Reads every StackUp contract event still retained by the RPC node, oldest first.
 * The blockchain is the only source of truth — there is no database.
 */
export async function fetchEvents(): Promise<ChainEvent[]> {
  const s = server();
  const latest = (await s.getLatestLedger()).sequence;
  const start = Math.max(DEPLOY_LEDGER || 1, latest - RETENTION_LEDGERS);
  const filters: rpc.Api.EventFilter[] = [
    { type: "contract", contractIds: [CIRCLE_CONTRACT_ID, VAULT_CONTRACT_ID].filter(Boolean) },
  ];
  const windows: Array<[number, number]> = [];
  for (let a = start; a <= latest; a += WINDOW) windows.push([a, Math.min(a + WINDOW, latest + 1)]);
  const chunks = await Promise.all(windows.map(([a, b]) => windowEvents(s, filters, a, b).catch(() => [])));
  const raw = chunks.flat();

  const circle = circleClient();
  const vault = vaultClient();
  const out: ChainEvent[] = [];
  for (const ev of raw) {
    const cid = ev.contractId?.contractId();
    try {
      const time = Math.floor(new Date(ev.ledgerClosedAt).getTime() / 1000);
      const base = { id: ev.id, txHash: ev.txHash, ledger: ev.ledger, time };
      if (cid === CIRCLE_CONTRACT_ID) {
        const parsed = circle.parseEvent(ev.topic, ev.value);
        if (parsed) out.push({ ...parsed, ...base, contract: "circle" } as ChainEvent);
      } else if (cid === VAULT_CONTRACT_ID) {
        const parsed = vault.parseEvent(ev.topic, ev.value);
        if (parsed) out.push({ ...parsed, ...base, contract: "vault" } as ChainEvent);
      }
    } catch {
      /* unknown event shape — skip */
    }
  }
  return out;
}
