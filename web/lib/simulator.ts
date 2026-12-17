// Paluwagan Simulator: a scripted four-person circle that follows the circle contract's rules.
// Pure maths, no chain and no money. The numbers match contracts/circle for the same story
// (round 1 recipient stops paying): see `payout`, `repay` and `claim_collateral` there.

export const CONTRIBUTION = 50;
export const PLAYERS = ["Ramon", "Liza", "You", "Jojo"] as const;
export const YOU = 2;
/** Takes the first pot, then stops paying. */
export const MISSER = 0;
export const FULL_POT = CONTRIBUTION * PLAYERS.length;

export interface SimMember {
  /** Wallet change since the start. */
  net: number;
  collateral: number;
  debt: number;
  /** How short this member's own pot was. */
  short: number;
}

export interface SimRound {
  /** Gross pot: contributions plus collateral cover. */
  pot: number;
  covered: number;
  short: number;
}

export interface SimState {
  members: SimMember[];
  rounds: SimRound[];
}

/** The circle after everyone joined and `rounds` payouts (0–4). */
export function circleAfter(rounds: number): SimState {
  const members: SimMember[] = PLAYERS.map(() => ({ net: -CONTRIBUTION, collateral: CONTRIBUTION, debt: 0, short: 0 }));
  const done: SimRound[] = [];
  for (let r = 0; r < rounds; r++) {
    let pot = 0;
    let covered = 0;
    members.forEach((m, i) => {
      if (i === MISSER && r > 0) {
        const cover = Math.min(m.collateral, CONTRIBUTION);
        m.collateral -= cover;
        m.debt += CONTRIBUTION - cover;
        covered += cover;
        pot += cover;
      } else {
        m.net -= CONTRIBUTION;
        pot += CONTRIBUTION;
      }
    });
    // Recipients here never owe anything or need a collateral refill, so they get the whole pot.
    members[r].net += pot;
    members[r].short = FULL_POT - pot;
    done.push({ pot, covered, short: FULL_POT - pot });
  }
  return { members, rounds: done };
}

/** Everyone's final result once the circle is finished and claimed. */
export function settle(repays: boolean): SimState {
  const s = circleAfter(PLAYERS.length);
  const totalShort = s.members.reduce((sum, m) => sum + m.short, 0);
  const pool = repays ? s.members[MISSER].debt : 0;
  if (repays) {
    s.members[MISSER].net -= pool;
    s.members[MISSER].debt = 0;
  }
  for (const m of s.members) {
    if (m.debt > 0) continue; // debt blocks claims
    m.net += m.collateral + (totalShort ? (pool * m.short) / totalShort : 0);
    m.collateral = 0;
  }
  return s;
}
