// Pokes ("kalabit"): friendly, preset reminders to circle members who haven't paid this round.
// The contract enforces the rules (members only, unpaid only, once per sender per round);
// this file holds the message texts and reads pokes back from contract events.

import { formatUnits } from "./format";
import type { ChainEvent } from "./events";
import { CircleStatus, type CircleBundle, type CircleInfo } from "./queries";

/**
 * Preset texts, by on-chain message index. Order matters: only ever append, and keep the length
 * equal to `NUDGE_MESSAGES` in contracts/circle/src/lib.rs.
 */
export const POKE_MESSAGES = [
  "Kalabit! 👉 Your contribution is still open.",
  "Uy, huwag kalimutan ang hulog mo! 😄 (Don't forget your contribution!)",
  "You've got this! 💚 One payment and you're done for the round.",
  "Need a hand with this round? Message me. 🤝",
] as const;

export const pokeText = (index: number | undefined) => POKE_MESSAGES[index ?? 0] ?? POKE_MESSAGES[0];

export interface Poke {
  id: string;
  from: string;
  message: string;
  time: number;
}

/** Pokes `to` received in the circle's current round, newest first. */
export function pokesFor(c: CircleInfo, to: string, events: ChainEvent[]): Poke[] {
  const out: Poke[] = [];
  for (const e of events) {
    if (e.contract !== "circle" || e.name !== "Nudged") continue;
    if (e.data.circle_id !== c.id || e.data.round !== c.round || e.data.to !== to || !e.data.from) continue;
    out.push({ id: e.id, from: e.data.from, message: pokeText(e.data.message), time: e.time });
  }
  return out.reverse();
}

/** Members `from` can remind right now: everyone else who hasn't paid the current round. */
export function pokeTargets(b: CircleBundle, from: string): string[] {
  const c = b.circle;
  if (c.status !== CircleStatus.Active || !c.members.includes(from)) return [];
  return c.members.filter((a) => a !== from && !b.members[a]?.paid_this_round);
}

export function hasPoked(c: CircleInfo, from: string, to: string, events: ChainEvent[]): boolean {
  return pokesFor(c, to, events).some((p) => p.from === from);
}

/** Text for sharing a reminder outside the app (Messenger, Viber, WhatsApp…). */
export function reminderText(c: CircleInfo, name: string): string {
  return `Hi ${name}! 👋 Round ${c.round + 1} of ${c.name} is open: ${formatUnits(c.contribution)} USDC. You can pay here:`;
}
