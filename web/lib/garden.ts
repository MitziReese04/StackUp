// Barkada Garden: one shared plant per circle, drawn only from the circle's contract storage.
// Payments grow it, an unpaid miss wilts the member's branch, making it up revives the branch,
// and it blooms when the circle finishes. Purely cosmetic: no points, prizes or money.

import { memberMoney } from "./circle-utils";
import { CircleStatus, type CircleBundle } from "./queries";

export type GardenStage = "seed" | "sprout" | "growing" | "budding" | "bloom";

export interface GardenBranch {
  address: string;
  /** One leaf per payment made; late payments grow a paler leaf. */
  leaves: Array<"fresh" | "late">;
  /** Has debt, or collateral to top back up. */
  wilted: boolean;
  flower: boolean;
}

export interface Garden {
  stage: GardenStage;
  title: string;
  finished: boolean;
  /** Payments made ÷ payments a full circle needs (0–1). */
  progress: number;
  paid: number;
  total: number;
  branches: GardenBranch[];
  wilted: number;
}

const TITLES: Record<GardenStage, string> = {
  seed: "A seed, waiting for everyone",
  sprout: "Just sprouting",
  growing: "Growing together",
  budding: "Nearly there",
  bloom: "In full bloom",
};

/** Null for cancelled circles: there is nothing to grow. */
export function gardenFor(b: CircleBundle): Garden | null {
  const c = b.circle;
  if (c.status === CircleStatus.Cancelled) return null;
  const n = c.members.length;
  const finished = c.status === CircleStatus.Finished;
  const branches = c.members.map((address): GardenBranch => {
    const m = b.members[address];
    const paid = m ? Number(m.total_contributed / c.contribution) : 0;
    const onTime = Math.min(m?.on_time ?? 0, paid);
    const wilted = (memberMoney(b, address)?.repay ?? BigInt(0)) > BigInt(0);
    return {
      address,
      leaves: Array.from({ length: paid }, (_, i) => (i < onTime ? "fresh" : "late")),
      wilted,
      flower: finished && !wilted,
    };
  });
  const paid = branches.reduce((sum, x) => sum + x.leaves.length, 0);
  const total = n * n;
  const progress = paid / total;
  const wilted = branches.filter((x) => x.wilted).length;
  const stage: GardenStage =
    c.status === CircleStatus.Forming ? "seed" : finished ? (wilted ? "budding" : "bloom") : progress < 0.25 ? "sprout" : progress < 0.7 ? "growing" : "budding";
  return { stage, finished, title: finished && wilted ? "Blooming, with some care still needed" : TITLES[stage], progress, paid, total, branches, wilted };
}
