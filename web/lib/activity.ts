// Turns raw chain events into the activity feeds on Home, the circle page and the vault page.
// Everything here is derived from contract events: there is no database.

import { circleNamesFrom, type ChainEvent, type CircleChainEvent, type VaultChainEvent } from "./events";
import { formatDate, formatRelative, formatUnits } from "./format";
import { pokeText } from "./poke";
import type { CircleBundle, VaultInfo } from "./queries";

export type ActivityKind =
  | "in"
  | "payout"
  | "penalty"
  | "out"
  | "info"
  | "contribution"
  | "create"
  | "join"
  | "start"
  | "finish"
  | "cancel"
  | "alert"
  | "poke"
  | "revoke";

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  amount?: bigint;
  memo?: string;
  time: number;
  txHash: string;
  href?: string;
  /** Joins to the same circle that follow each other are merged into one row. */
  join?: { key: string; who: string[]; circle: string; collateral?: bigint };
}

export interface FeedContext {
  nameOf: (address: string) => string;
  now: number;
  vaultsById?: Map<number, VaultInfo>;
  circles?: CircleBundle[];
}

/** Payouts and refunds the token refused; the money was set aside instead. Keyed by tx and member. */
function heldKeys(events: ChainEvent[]): Set<string> {
  const out = new Set<string>();
  for (const e of events) if (e.contract === "circle" && e.name === "FundsHeld") out.add(`${e.txHash}:${e.data.member}`);
  return out;
}

interface Resolved extends FeedContext {
  held: Set<string>;
  circleName: (id: number) => string;
  circleRounds: (id: number) => number | undefined;
}

function resolve(ctx: FeedContext, events: ChainEvent[]): Resolved {
  const names = circleNamesFrom(events);
  const sizes = new Map<number, number>();
  for (const e of events) if (e.contract === "circle" && e.name === "CircleCreated" && e.data.members) sizes.set(e.data.circle_id, e.data.members);
  for (const b of ctx.circles ?? []) {
    names.set(b.circle.id, b.circle.name);
    sizes.set(b.circle.id, b.circle.members.length);
  }
  return {
    ...ctx,
    held: heldKeys(events),
    circleName: (id) => names.get(id) ?? `Circle #${id}`,
    circleRounds: (id) => sizes.get(id),
  };
}

const usdc = (units: bigint | undefined) => `${formatUnits(units ?? BigInt(0))} USDC`;

function listNames(who: string[]): string {
  if (who.length === 1) return who[0];
  if (who.length <= 3) return `${who.slice(0, -1).join(", ")} and ${who.at(-1)}`;
  return `${who.slice(0, 2).join(", ")} and ${who.length - 2} others`;
}

function joinTitle(j: NonNullable<Activity["join"]>): string {
  const collateral = j.collateral !== undefined ? ` · ${usdc(j.collateral)} collateral ${j.who.length === 1 ? "locked" : "each"}` : "";
  return `${listNames(j.who)} joined ${j.circle}${collateral}`;
}

/** Merge runs of joins to the same circle (list is newest first) so feeds don't fill up with them. */
export function groupJoins(list: Activity[]): Activity[] {
  const out: Activity[] = [];
  for (const a of list) {
    const prev = out.at(-1);
    if (a.join && prev?.join && prev.join.key === a.join.key) {
      // `a` is older: its name goes after the newer ones, without repeats.
      const who = prev.join.who.includes(a.join.who[0]) ? prev.join.who : [...prev.join.who, ...a.join.who];
      const join = { ...prev.join, who };
      out[out.length - 1] = { ...prev, join, title: joinTitle(join) };
    } else {
      out.push(a);
    }
  }
  return out;
}

// ---------------------------------------------------------------- circle events

function circleRow(e: CircleChainEvent, all: ChainEvent[], r: Resolved, viewer?: string): Activity | null {
  const base = { id: e.id, time: e.time, txHash: e.txHash, href: `/circles/${e.data.circle_id}` };
  const name = r.circleName(e.data.circle_id);
  const who = (a: string) => (a === viewer ? "You" : r.nameOf(a));
  const whose = (a: string) => (a === viewer ? "Your" : `${r.nameOf(a)}'s`);
  const zero = BigInt(0);
  switch (e.name) {
    case "CircleCreated": {
      const by = e.data.creator ? who(e.data.creator) : "Someone";
      const size = e.data.members ? ` · ${e.data.members} members, ${usdc(e.data.contribution)} a round` : "";
      return { ...base, kind: "create", title: `${by} created ${name}${size}` };
    }
    case "Joined": {
      const join = { key: `circle-${e.data.circle_id}`, who: [who(e.data.member)], circle: name, collateral: e.data.collateral };
      return { ...base, kind: "join", join, title: joinTitle(join) };
    }
    case "CircleStarted": {
      const d = Number(e.data.deadline ?? 0);
      const due = d > r.now ? `round 1 due ${formatRelative(d - r.now)}` : `round 1 was due ${formatDate(d, true)}`;
      return { ...base, kind: "start", title: `${name} started · ${due}` };
    }
    case "Contributed":
      return {
        ...base,
        kind: "contribution",
        title: `${who(e.data.member)} paid round ${(e.data.round ?? 0) + 1}${e.data.on_time === false ? " (late)" : ""}`,
        amount: e.data.amount,
      };
    case "Payout": {
      const short = (e.data.shortfall ?? zero) > zero ? ` · the pot was ${usdc(e.data.shortfall)} short` : "";
      if (r.held.has(`${e.txHash}:${e.data.recipient}`))
        return { ...base, kind: "info", title: `Round ${(e.data.round ?? 0) + 1} pot is set aside for ${e.data.recipient === viewer ? "you" : r.nameOf(e.data.recipient)}${short}` };
      return { ...base, kind: "payout", title: `${who(e.data.recipient)} received the round ${(e.data.round ?? 0) + 1} pot${short}`, amount: e.data.amount };
    }
    case "Defaulted": {
      const covered = e.data.covered ?? zero;
      const uncovered = e.data.uncovered ?? zero;
      const parts = [
        covered > zero ? `${usdc(covered)} covered by collateral` : "",
        uncovered > zero ? `${usdc(uncovered)} added to debt` : "",
      ].filter(Boolean);
      return { ...base, kind: "penalty", title: `${who(e.data.member)} missed round ${(e.data.round ?? 0) + 1}${parts.length ? ` · ${parts.join(", ")}` : ""}` };
    }
    case "DebtSettled": {
      const left = (e.data.debt_left ?? zero) > zero ? ` · ${usdc(e.data.debt_left)} still owed` : "";
      return { ...base, kind: "info", title: `${whose(e.data.member)} pot paid off ${usdc(e.data.amount)} of debt${left}` };
    }
    case "CollateralRefilled":
      return { ...base, kind: "info", title: `${whose(e.data.member)} pot topped collateral back up by ${usdc(e.data.amount)}` };
    case "Repaid": {
      const debt = e.data.debt_paid ?? zero;
      const refill = e.data.refilled ?? zero;
      const title =
        debt > zero
          ? `${who(e.data.member)} repaid ${usdc(debt)} of debt${refill > zero ? ` and topped up collateral` : ""}`
          : `${who(e.data.member)} topped up collateral`;
      return { ...base, kind: "contribution", title, amount: debt + refill };
    }
    case "ShortfallClaimed":
      return { ...base, kind: "in", title: `${who(e.data.member)} received a share of repaid shortfall`, amount: e.data.amount };
    case "CollateralClaimed":
      return { ...base, kind: "in", title: `${who(e.data.member)} got collateral back`, amount: e.data.amount };
    case "CollateralRefunded":
      return { ...base, kind: "in", title: `${who(e.data.member)} got collateral back · circle cancelled`, amount: e.data.amount };
    case "CircleFinished": {
      const rounds =
        r.circleRounds(e.data.circle_id) ??
        all.filter((x) => x.contract === "circle" && x.name === "Payout" && x.data.circle_id === e.data.circle_id).length;
      return { ...base, kind: "finish", title: `${name} finished · all ${rounds} rounds paid out` };
    }
    case "CircleCancelled": {
      const n = e.data.refunded ?? 0;
      const refunds = n === 0 ? "nobody had joined yet" : `collateral returned to ${n} ${n === 1 ? "member" : "members"}`;
      return { ...base, kind: "cancel", title: `${name} was cancelled · ${refunds}` };
    }
    case "FundsHeld":
      return { ...base, kind: "alert", title: `${usdc(e.data.amount)} couldn't reach ${e.data.member === viewer ? "your" : `${r.nameOf(e.data.member)}'s`} account, so it was set aside` };
    case "HeldClaimed":
      return { ...base, kind: "in", title: `${who(e.data.member)} collected money that was set aside`, amount: e.data.amount };
    case "Nudged":
      return {
        ...base,
        kind: "poke",
        title: `${e.data.from ? who(e.data.from) : "Someone"} poked ${e.data.to === viewer ? "you" : r.nameOf(e.data.to)} about round ${(e.data.round ?? 0) + 1}`,
        memo: pokeText(e.data.message),
      };
    default:
      return null;
  }
}

// ---------------------------------------------------------------- vault events

function vaultRow(e: VaultChainEvent, r: Resolved, viewer?: string): Activity | null {
  const v = r.vaultsById?.get(e.data.vault_id);
  const base = { id: e.id, time: e.time, txHash: e.txHash, href: `/vaults/${e.data.vault_id}` };
  const who = (a: string) => (a === viewer ? "You" : r.nameOf(a));
  const owner = v ? who(v.owner) : "The owner";
  const of = v && v.threshold ? ` · ${"approvals" in e.data ? e.data.approvals ?? 0 : 0} of ${v.threshold}` : "";
  switch (e.name) {
    case "VaultCreated":
      return { ...base, kind: "create", title: `${e.data.owner ? who(e.data.owner) : owner} created ${e.data.name ?? "this vault"}` };
    case "Deposited":
      return { ...base, kind: "in", title: `${who(e.data.from)} added savings`, amount: e.data.amount, memo: e.data.memo };
    case "Withdrawn":
      return { ...base, kind: "out", title: `${who(e.data.owner)} withdrew${e.data.emergency ? " · guardian-approved, no penalty" : ""}`, amount: e.data.amount };
    case "EarlyWithdrawn":
      return {
        ...base,
        kind: "penalty",
        title: `${who(e.data.owner)} withdrew ${usdc(e.data.amount)} early · ${usdc(e.data.penalty)} penalty to ${e.data.penalty_to ? r.nameOf(e.data.penalty_to) : "the penalty recipient"}`,
        amount: e.data.penalty,
      };
    case "EmergencyRequested": {
      const asker = v?.owner === viewer ? "You asked your guardians" : `${owner} asked guardians`;
      return { ...base, kind: "alert", title: `${asker} for an emergency release${e.data.reason ? `: ${e.data.reason}` : ""}` };
    }
    case "EmergencyApproved":
      return {
        ...base,
        kind: "info",
        title: `${who(e.data.guardian)} approved the emergency release${of}${e.data.unlocked ? " · one penalty-free withdrawal is open" : ""}`,
      };
    case "EmergencyRevoked": {
      const t = e.data.guardian === viewer ? "You withdrew your emergency approval" : `${r.nameOf(e.data.guardian)} withdrew an emergency approval`;
      return { ...base, kind: "revoke", title: `${t}${of}` };
    }
  }
}

// ---------------------------------------------------------------- feeds

/** Everything that happened in one circle, newest first. */
export function circleActivity(circleId: number, events: ChainEvent[], ctx: FeedContext, viewer?: string): Activity[] {
  const r = resolve(ctx, events);
  const out: Activity[] = [];
  for (const e of events) {
    if (e.contract !== "circle" || e.data.circle_id !== circleId) continue;
    const row = circleRow(e, events, r, viewer);
    if (row) out.push({ ...row, href: undefined });
  }
  return groupJoins(out.reverse());
}

/** Everything that happened in one vault, newest first. */
export function vaultActivity(vaultId: number, events: ChainEvent[], ctx: FeedContext, viewer?: string): Activity[] {
  const r = resolve(ctx, events);
  const out: Activity[] = [];
  for (const e of events) {
    if (e.contract !== "vault" || e.data.vault_id !== vaultId) continue;
    const row = vaultRow(e, r, viewer);
    if (row) out.push({ ...row, href: undefined });
  }
  return out.reverse();
}

/** A personal feed for Home: your money, plus milestones of the circles and vaults you're part of. Newest first. */
export function activityFor(address: string, events: ChainEvent[], ctx: FeedContext): Activity[] {
  const r = resolve(ctx, events);
  const myCircles = new Set((ctx.circles ?? []).map((b) => b.circle.id));
  // A cancellation that refunded you is already shown by the refund row.
  const refundedTx = new Set(
    events.filter((e) => e.contract === "circle" && e.name === "CollateralRefunded" && e.data.member === address).map((e) => e.txHash),
  );
  const out: Activity[] = [];
  for (const e of events) {
    const base = { id: e.id, time: e.time, txHash: e.txHash };
    if (e.contract === "circle") {
      const id = e.data.circle_id;
      const href = `/circles/${id}`;
      const name = r.circleName(id);
      const mine = myCircles.has(id);
      if (e.name === "Payout" && e.data.recipient === address) {
        const short = (e.data.shortfall ?? BigInt(0)) > BigInt(0) ? ` · ${usdc(e.data.shortfall)} short` : "";
        if (r.held.has(`${e.txHash}:${address}`)) out.push({ ...base, kind: "info", title: `Your ${name} pot is set aside for you${short}`, href });
        else out.push({ ...base, kind: "payout", title: `You received the ${name} pot${short}`, amount: e.data.amount, href });
      }
      else if (e.name === "Contributed" && e.data.member === address)
        out.push({ ...base, kind: "contribution", title: `You paid round ${(e.data.round ?? 0) + 1} · ${name}`, amount: e.data.amount, href });
      else if (
        (e.name === "Defaulted" || e.name === "DebtSettled" || e.name === "CollateralRefilled" || e.name === "Repaid" || e.name === "ShortfallClaimed" || e.name === "FundsHeld" || e.name === "HeldClaimed") &&
        e.data.member === address
      ) {
        const row = circleRow(e, events, r, address);
        if (row) out.push({ ...row, title: `${row.title} · ${name}` });
      }
      else if (e.name === "Nudged" && (e.data.to === address || e.data.from === address)) {
        const row = circleRow(e, events, r, address);
        if (row) out.push({ ...row, title: `${row.title} · ${name}` });
      }
      else if (e.name === "CollateralClaimed" && e.data.member === address)
        out.push({ ...base, kind: "in", title: `Collateral returned · ${name}`, amount: e.data.amount, href });
      else if (e.name === "CollateralRefunded" && e.data.member === address)
        out.push({ ...base, kind: "in", title: `${name} was cancelled · collateral refunded`, amount: e.data.amount, href });
      else if (e.name === "CircleCreated" && mine && e.data.creator && e.data.creator !== address)
        out.push({ ...base, kind: "create", title: `${r.nameOf(e.data.creator)} added you to ${name}`, href });
      else if (mine && (e.name === "CircleCreated" || e.name === "Joined" || e.name === "CircleStarted" || e.name === "CircleFinished")) {
        const row = circleRow(e, events, r, address);
        if (row) out.push(row);
      } else if (mine && e.name === "CircleCancelled" && !refundedTx.has(e.txHash)) {
        const row = circleRow(e, events, r, address);
        if (row) out.push(row);
      }
    } else {
      const v = r.vaultsById?.get(e.data.vault_id);
      const mine = v?.owner === address;
      const guarding = !!v?.guardians.includes(address);
      const href = `/vaults/${e.data.vault_id}`;
      const vname = v ? `${v.icon} ${v.name}` : `vault #${e.data.vault_id}`;
      if (e.name === "Deposited") {
        if (mine && e.data.from !== address)
          out.push({ ...base, kind: "in", title: `${r.nameOf(e.data.from)} added to ${vname}`, amount: e.data.amount, memo: e.data.memo, href });
        else if (e.data.from === address)
          out.push({ ...base, kind: "contribution", title: `You locked savings in ${vname}`, amount: e.data.amount, memo: e.data.memo, href });
      } else if (mine && e.name === "EarlyWithdrawn") {
        out.push({ ...base, kind: "penalty", title: `Early withdrawal penalty · ${vname}`, amount: e.data.penalty, href });
      } else if (mine && e.name === "Withdrawn") {
        out.push({ ...base, kind: "out", title: `Withdrew from ${vname}`, amount: e.data.amount, href });
      } else if (mine && e.name === "EmergencyApproved") {
        out.push({ ...base, kind: "info", title: `${r.nameOf(e.data.guardian)} approved your emergency request · ${vname}`, href });
      } else if (e.name === "EmergencyRequested" && (mine || guarding)) {
        const who = mine ? "You asked your guardians" : `${r.nameOf(v!.owner)} asked guardians`;
        out.push({ ...base, kind: "alert", title: `${who} for an emergency release${e.data.reason ? `: ${e.data.reason}` : ""}`, href });
      } else if (e.name === "EmergencyRevoked" && (mine || e.data.guardian === address)) {
        const t = e.data.guardian === address ? "You withdrew your emergency approval" : `${r.nameOf(e.data.guardian)} withdrew an emergency approval`;
        out.push({ ...base, kind: "revoke", title: `${t} · ${vname}`, href });
      }
    }
  }
  return groupJoins(out.reverse());
}
