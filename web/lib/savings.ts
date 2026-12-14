import type { ChainEvent } from "./events";
import { toNumber } from "./format";
import type { CircleBundle, VaultInfo } from "./queries";

export interface SeriesPoint {
  t: number; // unix secs
  value: number; // cumulative USDC saved
}

/**
 * Savings over time for one address, built from on-chain events:
 * + circle contributions by the address
 * + deposits into vaults the address owns
 * − withdrawals from those vaults
 */
export function savingsSeries(address: string, events: ChainEvent[], ownedVaultIds: Set<number>): SeriesPoint[] {
  let total = 0;
  const pts: SeriesPoint[] = [];
  for (const e of events) {
    let delta = 0;
    if (e.contract === "circle" && e.name === "Contributed" && e.data.member === address) {
      delta = toNumber(e.data.amount ?? BigInt(0));
    } else if (e.contract === "vault" && ownedVaultIds.has(e.data.vault_id)) {
      if (e.name === "Deposited") delta = toNumber(e.data.amount ?? BigInt(0));
      if (e.name === "Withdrawn" || e.name === "EarlyWithdrawn") delta = -toNumber(e.data.amount ?? BigInt(0));
    }
    if (delta !== 0) {
      total += delta;
      pts.push({ t: e.time, value: Math.max(0, total) });
    }
  }
  return pts;
}

export interface Totals {
  totalSaved: number;
  vaultBalance: number;
  circleContributed: number;
  circlesCompleted: number;
  circlesActive: number;
  onTime: number;
  late: number;
  onTimeRate: number | null;
  since: number | null;
}

export function totalsFor(address: string, circles: CircleBundle[], vaults: VaultInfo[]): Totals {
  let circleContributed = 0;
  let circlesCompleted = 0;
  let circlesActive = 0;
  let onTime = 0;
  let late = 0;
  let since: number | null = null;
  for (const b of circles) {
    const m = b.members[address];
    if (!m || !m.joined) continue;
    circleContributed += toNumber(m.total_contributed);
    onTime += m.on_time;
    late += m.late;
    if (b.circle.status === 2) circlesCompleted++;
    if (b.circle.status === 1) circlesActive++;
    const t = Number(b.circle.created_at);
    since = since === null ? t : Math.min(since, t);
  }
  let vaultBalance = 0;
  for (const v of vaults) {
    vaultBalance += toNumber(v.balance);
    const t = Number(v.created_at);
    since = since === null ? t : Math.min(since, t);
  }
  const paidCount = onTime + late;
  return {
    totalSaved: vaultBalance + circleContributed,
    vaultBalance,
    circleContributed,
    circlesCompleted,
    circlesActive,
    onTime,
    late,
    onTimeRate: paidCount > 0 ? onTime / paidCount : null,
    since,
  };
}

export type ActivityKind = "in" | "payout" | "penalty" | "out" | "info" | "contribution";

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  amount?: bigint;
  memo?: string;
  time: number;
  txHash: string;
  href?: string;
}

/** Turn raw chain events into a personal activity feed (newest first). */
export function activityFor(
  address: string,
  events: ChainEvent[],
  vaultsById: Map<number, VaultInfo>,
  nameOf: (a: string) => string,
): Activity[] {
  const out: Activity[] = [];
  for (const e of events) {
    const base = { id: e.id, time: e.time, txHash: e.txHash };
    if (e.contract === "circle") {
      const href = `/circles/${e.data.circle_id}`;
      if (e.name === "Payout" && e.data.recipient === address)
        out.push({ ...base, kind: "payout", title: "You received a circle payout", amount: e.data.amount, href });
      else if (e.name === "Contributed" && e.data.member === address)
        out.push({ ...base, kind: "contribution", title: `You paid round ${(e.data.round ?? 0) + 1}`, amount: e.data.amount, href });
      else if (e.name === "Defaulted" && e.data.member === address)
        out.push({ ...base, kind: "penalty", title: "Collateral covered a missed payment", amount: e.data.covered, href });
      else if (e.name === "CollateralClaimed" && e.data.member === address)
        out.push({ ...base, kind: "in", title: "Collateral returned", amount: e.data.amount, href });
      else if (e.name === "CollateralRefunded" && e.data.member === address)
        out.push({ ...base, kind: "in", title: "Collateral refunded · circle cancelled", amount: e.data.amount, href });
    } else {
      const v = vaultsById.get(e.data.vault_id);
      const mine = v?.owner === address;
      const href = `/vaults/${e.data.vault_id}`;
      const vname = v ? `${v.icon} ${v.name}` : `vault #${e.data.vault_id}`;
      if (e.name === "Deposited") {
        if (mine && e.data.from !== address)
          out.push({ ...base, kind: "in", title: `${nameOf(e.data.from)} added to ${vname}`, amount: e.data.amount, memo: e.data.memo, href });
        else if (e.data.from === address)
          out.push({ ...base, kind: "contribution", title: `You locked savings in ${vname}`, amount: e.data.amount, memo: e.data.memo, href });
      } else if (mine && e.name === "EarlyWithdrawn") {
        out.push({ ...base, kind: "penalty", title: `Early withdrawal penalty · ${vname}`, amount: e.data.penalty, href });
      } else if (mine && e.name === "Withdrawn") {
        out.push({ ...base, kind: "out", title: `Withdrew from ${vname}`, amount: e.data.amount, href });
      } else if (mine && e.name === "EmergencyApproved") {
        out.push({ ...base, kind: "info", title: `${nameOf(e.data.guardian)} approved your emergency request`, href });
      }
    }
  }
  return out.reverse();
}
