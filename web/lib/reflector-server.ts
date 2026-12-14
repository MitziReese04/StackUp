import "server-only";
import {
  Account,
  Asset,
  BASE_FEE,
  Contract,
  Horizon,
  Keypair,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { REFLECTOR_FEEDS } from "./config";
import type { OracleSnapshot, OracleSymbol, XlmCheck } from "./rates";

// Reflector price oracles (SEP-40) on Stellar testnet. Reads are free contract simulations:
// no account, key or fee is needed, and nothing is ever submitted.
// https://reflector.network · https://github.com/reflector-network/reflector-contract

const SYMBOLS: Array<[OracleSymbol, keyof typeof REFLECTOR_FEEDS]> = [
  ["XLM", "crypto"],
  ["USDC", "crypto"],
  ["EUR", "fx"],
  ["CHF", "fx"],
];

const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
const HORIZON_URL = process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
const PASSPHRASE = process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015";
const TESTNET = PASSPHRASE === "Test SDF Network ; September 2015";

const DECIMALS = 14; // all Reflector feeds publish 14-decimal prices
const STALE_AFTER_S = 15 * 60; // feeds update every 5 min; older than 15 min means the feed has stalled
const CACHE_MS = 60_000;
const FAILED_CACHE_MS = 20_000;
const TIMEOUT_MS = 6_000;

let cache: { at: number; ttl: number; snap: OracleSnapshot } | null = null;
let inflight: Promise<OracleSnapshot> | null = null;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}

async function lastprice(server: rpc.Server, contractId: string, symbol: string) {
  // Asset::Other(Symbol), as an enum ScVal
  const asset = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);
  const source = new Account(Keypair.random().publicKey(), "0"); // simulation only: never signed or sent
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call("lastprice", asset))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) return null;
  const v = scValToNative(sim.result.retval) as { price: bigint; timestamp: bigint } | null;
  if (!v) return null;
  return { usd: Number(v.price) / 10 ** DECIMALS, timestamp: Number(v.timestamp) };
}

async function load(): Promise<OracleSnapshot> {
  const now = Math.floor(Date.now() / 1000);
  const empty: OracleSnapshot = { ok: false, prices: {}, feeds: REFLECTOR_FEEDS, fetchedAt: now };
  if (!TESTNET) return empty; // these contract IDs are testnet-only
  const server = new rpc.Server(RPC_URL, { allowHttp: RPC_URL.startsWith("http://") });
  const results = await Promise.allSettled(
    SYMBOLS.map(([sym, feed]) => withTimeout(lastprice(server, REFLECTOR_FEEDS[feed], sym), TIMEOUT_MS)),
  );
  const prices: OracleSnapshot["prices"] = {};
  results.forEach((r, i) => {
    if (r.status !== "fulfilled" || !r.value) return;
    if (!(r.value.usd > 0) || now - r.value.timestamp > STALE_AFTER_S) return; // missing or stale: fall back to demo
    prices[SYMBOLS[i][0]] = r.value;
  });
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.warn(`[reflector] ${failed}/${SYMBOLS.length} price reads failed`);
  return { ok: Object.keys(prices).length > 0, prices, feeds: REFLECTOR_FEEDS, fetchedAt: now };
}

/** Latest oracle prices (USD) for XLM, USDC, EUR and CHF. Never throws: missing prices mean "use the demo rate". */
export async function getOracleSnapshot(): Promise<OracleSnapshot> {
  if (cache && Date.now() - cache.at < cache.ttl) return cache.snap;
  if (!inflight) {
    inflight = load()
      .catch((e) => {
        console.warn("[reflector] unavailable:", e instanceof Error ? e.message : "error");
        return { ok: false, prices: {}, feeds: REFLECTOR_FEEDS, fetchedAt: Math.floor(Date.now() / 1000) };
      })
      .then((snap) => {
        cache = { at: Date.now(), ttl: snap.ok ? CACHE_MS : FAILED_CACHE_MS, snap };
        return snap;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/**
 * Fair-price check for paying `usdc` (delivered in `asset`, "CODE:ISSUER") with XLM:
 * what the oracle says it should cost vs what Stellar's exchange would charge right now.
 */
export async function xlmCheck(usdc: number, asset: string): Promise<XlmCheck> {
  const snap = await getOracleSnapshot();
  const xlm = snap.prices.XLM;
  const usdcPx = snap.prices.USDC;
  const oracle =
    xlm && usdcPx
      ? { xlmUsd: xlm.usd, usdcUsd: usdcPx.usd, timestamp: Math.min(xlm.timestamp, usdcPx.timestamp), xlmNeeded: (usdc * usdcPx.usd) / xlm.usd }
      : null;

  let dexXlm: number | null = null;
  try {
    const [code, issuer] = asset.split(":");
    const horizon = new Horizon.Server(HORIZON_URL);
    const paths = await withTimeout(
      horizon.strictReceivePaths([Asset.native()], new Asset(code, issuer), usdc.toFixed(7)).call(),
      TIMEOUT_MS,
    );
    const best = paths.records.map((p) => Number(p.source_amount)).filter((n) => n > 0);
    dexXlm = best.length ? Math.min(...best) : null;
  } catch {
    dexXlm = null;
  }

  const diffPct = oracle && dexXlm ? ((dexXlm - oracle.xlmNeeded) / oracle.xlmNeeded) * 100 : null;
  return { usdc, oracle, dexXlm, diffPct, feed: REFLECTOR_FEEDS.crypto };
}
