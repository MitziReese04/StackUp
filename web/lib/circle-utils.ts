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
