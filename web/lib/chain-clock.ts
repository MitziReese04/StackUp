"use client";

import { HORIZON_URL } from "./config";

/**
 * Contracts see the timestamp of the latest closed ledger, which trails wall-clock time by a few
 * seconds (and local clocks drift). We track that offset so countdowns and "can I pay out yet?"
 * checks match what the contract will decide.
 */
let offsetMs = 0;
let started = false;

async function sync() {
  try {
    const res = await fetch(`${HORIZON_URL}/ledgers?order=desc&limit=1`, { cache: "no-store" });
    const body = (await res.json()) as { _embedded?: { records?: Array<{ closed_at: string }> } };
    const closed = body._embedded?.records?.[0]?.closed_at;
    if (closed) offsetMs = new Date(closed).getTime() - Date.now();
  } catch {
    /* keep the last known offset */
  }
}

export function startChainClock() {
  if (started || typeof window === "undefined") return;
  started = true;
  void sync();
  setInterval(sync, 15_000);
}

/** Current chain time in unix seconds (latest ledger close time, extrapolated). */
export function chainNowSecs(): number {
  return Math.floor((Date.now() + offsetMs) / 1000);
}
