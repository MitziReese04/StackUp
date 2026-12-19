"use client";

import { useEffect, useState } from "react";
import type { Seat } from "@/components/circle-ring";
import { chainNowSecs, startChainClock } from "./chain-clock";
import { nowSecs } from "./format";
import { CircleStatus, type CircleBundle } from "./queries";

/**
 * Current time in unix seconds as the contracts see it (latest ledger time), re-rendering
 * every `intervalMs`.
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => nowSecs());
  useEffect(() => {
    startChainClock();
    const tick = () => setNow(chainNowSecs());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}

export function seatsFor(b: CircleBundle): Seat[] {
  const { circle, members } = b;
  return circle.members.map((addr, i) => {
    const m = members[addr];
    let state: Seat["state"];
    if (circle.status === CircleStatus.Forming) state = m?.joined ? "paid" : "waiting";
    else if (circle.status === CircleStatus.Cancelled) state = "waiting";
    else if (circle.status === CircleStatus.Finished) state = m?.defaulted ? "defaulted" : "paid";
    else if (m?.paid_this_round) state = "paid";
    else if (m?.defaulted) state = "defaulted";
    else state = "unpaid";
    return {
      address: addr,
      state,
      isRecipient: circle.status === CircleStatus.Active && i === circle.round,
      received: m?.received_payout,
    };
  });
}

export function potSize(b: CircleBundle): bigint {
  return b.circle.contribution * BigInt(b.circle.members.length);
}

export interface PayoutPreview {
  recipient: string;
  /** members × contribution */
  full: bigint;
  /** Contributions so far plus the collateral that would cover anyone who hasn't paid. */
  gross: bigint;
  shortfall: bigint;
  /** StackUp's payout fee (the circle's fee_bps of the gross pot). */
  fee: bigint;
  /** Members who haven't paid this round. */
  missing: number;
  /** Of those, how many collateral can't fully cover. */
  uncoveredMisses: number;
  debtSettled: bigint;
  refilled: bigint;
  net: bigint;
}

/**
 * What `payout` would do if called now. Mirrors the contract: unpaid members are covered from
 * collateral (the rest becomes debt), then StackUp's payout fee comes off the pot, then it pays
 * the recipient's debt, refills their collateral, and the rest goes to them. Assumes nobody else pays before the payout.
 */
export function payoutPreview(b: CircleBundle): PayoutPreview | null {
  const c = b.circle;
  if (c.status !== CircleStatus.Active) return null;
  const C = c.contribution;
  const zero = BigInt(0);
  const recipient = c.members[c.round];
  let gross = c.pot;
  let missing = 0;
  let uncoveredMisses = 0;
  let rDebt = b.members[recipient]?.debt ?? zero;
  let rColl = b.members[recipient]?.collateral_left ?? zero;
  for (const a of c.members) {
    const m = b.members[a];
    if (!m || m.paid_this_round) continue;
    const covered = m.collateral_left >= C ? C : m.collateral_left;
    gross += covered;
    missing++;
    if (covered < C) uncoveredMisses++;
    if (a === recipient) {
      rColl -= covered;
      rDebt += C - covered;
    }
  }
  const full = C * BigInt(c.members.length);
  const fee = payoutFee(gross, c.fee_bps);
  const afterFee = gross - fee;
  const debtSettled = rDebt < afterFee ? rDebt : afterFee;
  const missingColl = C - rColl;
  const left = afterFee - debtSettled;
  const refilled = missingColl > zero ? (missingColl < left ? missingColl : left) : zero;
  return {
    recipient,
    full,
    gross,
    shortfall: full - gross,
    fee,
    missing,
    uncoveredMisses,
    debtSettled,
    refilled,
    net: afterFee - debtSettled - refilled,
  };
}

/** StackUp's fee on a pot, rounded down like the contract: gross × bps / 10,000. */
export function payoutFee(gross: bigint, feeBps: number | undefined): bigint {
  // Circles in a contract deployed before the fee have no fee_bps.
  return (gross * BigInt(feeBps ?? 0)) / BigInt(10_000);
}

/** "0.5%" from basis points. */
export function bpsLabel(bps: number): string {
  return `${Number((bps / 100).toFixed(2))}%`;
}

/** One-line summary of a payout's breakdown, for toasts and the tx sheet. */
export function payoutBreakdown(
  p: { gross: bigint; shortfall: bigint; fee?: bigint; debtSettled: bigint; refilled: bigint; net: bigint },
  fmt: (u: bigint) => string,
): string {
  const zero = BigInt(0);
  const parts = [`Pot ${fmt(p.gross)}`];
  if (p.shortfall > zero) parts.push(`${fmt(p.shortfall)} short`);
  if (p.fee && p.fee > zero) parts.push(`${fmt(p.fee)} StackUp fee`);
  if (p.debtSettled > zero) parts.push(`${fmt(p.debtSettled)} paid debt`);
  if (p.refilled > zero) parts.push(`${fmt(p.refilled)} refilled collateral`);
  if (p.debtSettled > zero || p.refilled > zero || (p.fee ?? zero) > zero) parts.push(`${fmt(p.net)} received`);
  return parts.join(" · ");
}

export function secondsLeft(b: CircleBundle, now: number): number {
  return Number(b.circle.round_deadline) - now;
}

export type PayoutCheck = { ok: true } | { ok: false; reason: string };

export function canPayout(b: CircleBundle, now: number): PayoutCheck {
  const { circle } = b;
  if (circle.status !== CircleStatus.Active) return { ok: false, reason: "The circle isn't active." };
  const n = circle.members.length;
  if (circle.paid_count >= n) return { ok: true };
  if (now > Number(circle.round_deadline)) return { ok: true };
  const missing = n - circle.paid_count;
  return {
    ok: false,
    reason: `Waiting for ${missing} more ${missing === 1 ? "payment" : "payments"} — or for the round deadline to pass.`,
  };
}

export interface MemberMoney {
  /** Missed contributions collateral didn't cover. */
  debt: bigint;
  /** Collateral still missing to get back to one contribution (only while Active). */
  refill: bigint;
  /** What `repay` would take from the member right now. */
  repay: bigint;
  /** Unclaimed collateral. */
  collateral: bigint;
  /** Shortfall-pool share the member can claim now (only once Finished). */
  share: bigint;
  /** What `claim_collateral` would pay right now (0 while the member has debt). */
  claimable: bigint;
  /** Rounds this member never paid (covered by collateral or turned into debt). */
  missed: number;
}

/** Mirrors the contract's debt, repay and claim rules for one member. Null if they never joined. */
export function memberMoney(b: CircleBundle, address: string): MemberMoney | null {
  const { circle: c } = b;
  const m = b.members[address];
  if (!m?.joined) return null;
  const zero = BigInt(0);
  const active = c.status === CircleStatus.Active;
  const finished = c.status === CircleStatus.Finished;
  const refill = active && c.contribution > m.collateral_left ? c.contribution - m.collateral_left : zero;
  const collateral = m.collateral_claimed ? zero : m.collateral_left;
  let share = zero;
  if (finished && c.total_short > zero && m.pot_short > zero) {
    const pro = (c.shortfall_received * m.pot_short) / c.total_short;
    const entitled = pro < m.pot_short ? pro : m.pot_short;
    share = entitled > m.shortfall_claimed ? entitled - m.shortfall_claimed : zero;
  }
  const completed = finished ? c.members.length : active ? c.round : 0;
  const paid = Number(m.total_contributed / c.contribution) - (active && m.paid_this_round ? 1 : 0);
  return {
    debt: m.debt,
    refill,
    repay: m.debt + refill,
    collateral,
    share,
    claimable: finished && m.debt === zero ? collateral + share : zero,
    missed: Math.max(0, completed - paid),
  };
}

/** Forming or Active: the circle still needs something from its members. */
export function isOpen(status: CircleStatus): boolean {
  return status === CircleStatus.Forming || status === CircleStatus.Active;
}

export function statusMeta(status: CircleStatus): { label: string; tone: "sky" | "jade" | "neutral" | "coral" } {
  if (status === CircleStatus.Forming) return { label: "Forming", tone: "sky" };
  if (status === CircleStatus.Active) return { label: "Active", tone: "jade" };
  if (status === CircleStatus.Cancelled) return { label: "Cancelled", tone: "coral" };
  return { label: "Finished", tone: "neutral" };
}

export function periodLabel(secs: number): string {
  if (secs < 120) return `${secs} seconds`;
  if (secs < 7200) return `${Math.round(secs / 60)} minutes`;
  if (secs < 172800) return `${Math.round(secs / 3600)} hours`;
  const days = Math.round(secs / 86400);
  if (days === 7) return "week";
  if (days === 14) return "2 weeks";
  if (days >= 28 && days <= 31) return "month";
  return `${days} days`;
}
