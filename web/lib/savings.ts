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

export type { Activity, ActivityKind } from "./activity";
