"use client";

import type { TxOptions } from "@/components/tx-sheet";
import { TOKEN_CONTRACT_ID } from "./config";
import { formatUnits } from "./format";
import { payoutConfetti } from "./confetti";
import { payoutBreakdown, payoutPreview } from "./circle-utils";
import type { CircleBundle, CircleInfo, PayoutRecord, VaultInfo } from "./queries";
import { circleClient, vaultClient } from "./stellar";

const T = "USDC";

export const circleActions = {
  join(c: CircleInfo): TxOptions {
    return {
      title: `Join ${c.name}`,
      kind: "circle",
      amount: { units: c.contribution, caption: "Collateral (refunded at the end)" },
      action: (h) => h.send(() => circleClient(h.address).join({ circle_id: c.id, member: h.address })),
      successTitle: "You're in! 🎉",
      successText:
        c.joined_count + 1 >= c.members.length
          ? "Everyone has joined — the circle has started."
          : "Your collateral is locked. The circle starts when everyone joins.",
    };
  },

  contribute(c: CircleInfo): TxOptions {
    return {
      title: `Pay round ${c.round + 1} · ${c.name}`,
      kind: "circle",
      amount: { units: c.contribution, caption: "Your contribution" },
      action: (h) => h.send(() => circleClient(h.address).contribute({ circle_id: c.id, member: h.address })),
      successTitle: "Contribution paid",
      successText: "Saved on Stellar. Your on-time record just got better.",
    };
  },

  payout(b: CircleBundle, recipientName: string): TxOptions<PayoutRecord | null> {
    const c = b.circle;
    const p = payoutPreview(b);
    const fmt = (u: bigint) => formatUnits(u);
    return {
      title: `Pay out round ${c.round + 1}`,
      kind: "circle",
      amount: p
        ? {
            units: p.net,
            tone: "gold",
            caption:
              p.net === p.full
                ? `Pot for ${recipientName}`
                : `Expected for ${recipientName} · ${payoutBreakdown(p, fmt)}`,
          }
        : undefined,
      action: async (h) => {
        await h.send(() => circleClient(h.address).payout({ circle_id: c.id }));
        // Read back what the contract actually recorded for this round.
        const list = await circleClient(h.address)
          .get_payouts({ circle_id: c.id })
          .then((r) => r.result)
          .catch(() => [] as PayoutRecord[]);
        return list.find((x) => x.round === c.round) ?? null;
      },
      successAmount: (r) =>
        r && {
          units: r.net,
          tone: "gold",
          caption:
            r.net === r.amount && r.shortfall === BigInt(0)
              ? `Pot for ${recipientName}`
              : `${r.held ? "Set aside for" : "Received by"} ${recipientName} · ${payoutBreakdown(
                  { gross: r.amount, shortfall: r.shortfall, fee: r.fee, debtSettled: r.debt_settled, refilled: r.refilled, net: r.net },
                  fmt,
                )}`,
        },
      successTitle: (r) => (r?.held ? `Pot set aside for ${recipientName}` : `🎉 ${recipientName} received ${r ? `${fmt(r.net)} ${T}` : "the pot"}`),
      successText: (r) => {
        if (!r) return "The payout went through.";
        const parts: string[] = [];
        if (r.held) parts.push("Their account can't receive USDC right now. They can collect it from the circle page once it can.");
        if (r.defaults === 0) parts.push("Everyone paid in full.");
        else if (r.shortfall === BigInt(0))
          parts.push(`${r.defaults} missed ${r.defaults === 1 ? "payment was" : "payments were"} covered by collateral.`);
        else parts.push(`${r.defaults} missed ${r.defaults === 1 ? "payment" : "payments"}; collateral couldn't cover all of it, so the pot was ${fmt(r.shortfall)} ${T} short.`);
        const kept = r.debt_settled + r.refilled;
        if (kept > BigInt(0)) {
          const what = [r.debt_settled > BigInt(0) ? `${fmt(r.debt_settled)} paid off debt` : "", r.refilled > BigInt(0) ? `${fmt(r.refilled)} refilled collateral` : ""].filter(Boolean).join(" and ");
          parts.push(`From the ${fmt(r.amount)} ${T} pot, ${what} first.`);
        }
        return parts.join(" ");
      },
      // The circle page celebrates payouts itself (also those triggered by others).
      onSuccess: () => {
        if (!window.location.pathname.startsWith(`/circles/${c.id}`)) payoutConfetti();
      },
    };
  },

  claim(c: CircleInfo, parts: { collateral: bigint; share: bigint }): TxOptions {
    const caption =
      parts.collateral > BigInt(0) && parts.share > BigInt(0)
        ? `Collateral ${formatUnits(parts.collateral)} + shortfall share ${formatUnits(parts.share)}`
        : parts.share > BigInt(0)
          ? "Your share of recovered shortfall"
          : "Collateral returned";
    return {
      title: parts.collateral > BigInt(0) ? "Claim your collateral" : "Claim your shortfall share",
      kind: "circle",
      amount: { units: parts.collateral + parts.share, tone: "gold", caption },
      action: (h) =>
        h.send(() => circleClient(h.address).claim_collateral({ circle_id: c.id, member: h.address })),
      successTitle: parts.collateral > BigInt(0) ? "Collateral returned" : "Shortfall share received",
      successText:
        parts.share > BigInt(0)
          ? `Includes ${formatUnits(parts.share)} ${T} recovered from members who missed rounds. 💚`
          : `${c.name} is complete. 💚`,
    };
  },

  claimHeld(c: CircleInfo, held: bigint): TxOptions {
    return {
      title: `Collect your money · ${c.name}`,
      kind: "circle",
      amount: { units: held, tone: "gold", caption: "Set aside for you" },
      action: (h) => h.send(() => circleClient(h.address).claim_held({ circle_id: c.id, member: h.address })),
      successTitle: "Money collected",
      successText: "It's in your wallet now. 💚",
    };
  },

  repay(c: CircleInfo, parts: { debt: bigint; refill: bigint }): TxOptions {
    const caption =
      parts.debt > BigInt(0) && parts.refill > BigInt(0)
        ? `Debt ${formatUnits(parts.debt)} + collateral top-up ${formatUnits(parts.refill)}`
        : parts.debt > BigInt(0)
          ? "Missed contributions you owe"
          : "Collateral top-up";
    return {
      title: parts.debt > BigInt(0) ? `Repay ${c.name}` : `Top up collateral · ${c.name}`,
      kind: "circle",
      amount: { units: parts.debt + parts.refill, caption },
      action: (h) => h.send(() => circleClient(h.address).repay({ circle_id: c.id, member: h.address })),
      successTitle: parts.debt > BigInt(0) ? "Debt repaid" : "Collateral topped up",
      successText:
        parts.debt > BigInt(0)
          ? "It goes to the members whose pots were short. You can claim your collateral again at the end."
          : "Your collateral covers a missed round again.",
    };
  },

  nudge(c: CircleInfo, to: string, name: string, message: number): TxOptions {
    return {
      title: `Poke ${name}`,
      kind: "circle",
      action: (h) => h.send(() => circleClient(h.address).nudge({ circle_id: c.id, from: h.address, to, message })),
      successTitle: `You poked ${name} 👉`,
      successText: "They'll see it on their Home screen next to the payment that's due.",
    };
  },

  cancel(c: CircleInfo): TxOptions<number> {
    return {
      title: `Cancel ${c.name}`,
      kind: "circle",
      action: async (h) => {
        const { result } = await h.send(() => circleClient(h.address).cancel_circle({ circle_id: c.id, caller: h.address }));
        return result;
      },
      successTitle: "Circle cancelled",
      successText: (n: number) =>
        n === 0 ? "There was no collateral to send back." : `Collateral returned to ${n} ${n === 1 ? "member" : "members"}.`,
    };
  },

  create(args: {
    name: string;
    contribution: bigint;
    periodSecs: number;
    members: string[];
  }): TxOptions<number> {
    return {
      title: `Create ${args.name}`,
      kind: "circle",
      action: async (h) => {
        const { result } = await h.send(() =>
          circleClient(h.address).create_circle({
            creator: h.address,
            token: TOKEN_CONTRACT_ID,
            name: args.name,
            contribution: args.contribution,
            period_secs: BigInt(args.periodSecs),
            members: args.members,
          }),
        );
        return result;
      },
      successTitle: "Circle created",
      successText: "Share it with your members — each one joins by locking one contribution as collateral.",
    };
  },
};

export const vaultActions = {
  deposit(v: VaultInfo, amount: bigint, memo: string, ownerName: string): TxOptions {
    return {
      title: `Send & lock to ${v.name}`,
      kind: "vault",
      amount: { units: amount, tone: "gold", caption: `For ${ownerName}` },
      action: (h) =>
        h.send(() => vaultClient(h.address).deposit({ vault_id: v.id, from: h.address, amount, memo })),
      successTitle: "Sent & locked 💚",
      successText: `Your ${formatUnits(amount)} ${T} is locked for ${ownerName}'s ${v.name} until ${new Date(
        Number(v.unlock_time) * 1000,
      ).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.`,
    };
  },

  withdraw(v: VaultInfo, amount: bigint, emergency: boolean): TxOptions {
    return {
      title: emergency ? "Penalty-free emergency withdrawal" : "Withdraw savings",
      kind: "vault",
      amount: { units: amount, tone: "gold", caption: "You receive" },
      action: (h) => h.send(() => vaultClient(h.address).withdraw({ vault_id: v.id, amount })),
      successTitle: "Withdrawn",
      successText: emergency
        ? "Your guardians made this penalty-free. 💚 That approval is now used — ask again if you need another."
        : "Congratulations on reaching your unlock date!",
    };
  },

  earlyWithdraw(v: VaultInfo, amount: bigint): TxOptions<bigint> {
    const penalty = (amount * BigInt(v.penalty_bps)) / BigInt(10_000);
    return {
      title: "Withdraw early",
      kind: "vault",
      amount: { units: amount - penalty, caption: `You receive (−${formatUnits(penalty)} penalty)` },
      action: async (h) => {
        const { result } = await h.send(() => vaultClient(h.address).early_withdraw({ vault_id: v.id, amount }));
        return result;
      },
      successTitle: "Withdrawn early",
      successText: (p: bigint) => `${formatUnits(p)} ${T} went to the penalty recipient.`,
    };
  },

  requestEmergency(v: VaultInfo, reason: string): TxOptions {
    return {
      title: "Ask guardians for help",
      kind: "vault",
      action: (h) => h.send(() => vaultClient(h.address).request_emergency({ vault_id: v.id, reason })),
      successTitle: "Request sent to your guardians",
      successText: `Once ${v.threshold} of ${v.guardians.length} approve, you can withdraw without a penalty.`,
    };
  },

  approve(v: VaultInfo): TxOptions {
    return {
      title: `Approve emergency for ${v.name}`,
      kind: "vault",
      action: (h) => h.send(() => vaultClient(h.address).approve_emergency({ vault_id: v.id, guardian: h.address })),
      successTitle: "Approved",
      successText:
        v.approvals.length + 1 >= v.threshold
          ? "Threshold reached — the owner can now withdraw without a penalty."
          : `${v.approvals.length + 1} of ${v.threshold} approvals so far.`,
    };
  },

  revoke(v: VaultInfo): TxOptions {
    return {
      title: "Revoke your approval",
      kind: "vault",
      action: (h) => h.send(() => vaultClient(h.address).revoke_emergency({ vault_id: v.id, guardian: h.address })),
      successTitle: "Approval revoked",
    };
  },

  create(args: {
    name: string;
    icon: string;
    target: bigint;
    unlockTime: number;
    guardians: string[];
    threshold: number;
    penaltyBps: number;
    penaltyTo: string;
  }): TxOptions<number> {
    return {
      title: `Create ${args.icon} ${args.name}`,
      kind: "vault",
      action: async (h) => {
        const { result } = await h.send(() =>
          vaultClient(h.address).create_vault({
            owner: h.address,
            token: TOKEN_CONTRACT_ID,
            name: args.name,
            icon: args.icon,
            target: args.target,
            unlock_time: BigInt(args.unlockTime),
            guardians: args.guardians,
            threshold: args.threshold,
            penalty_bps: args.penaltyBps,
            penalty_to: args.penaltyTo,
          }),
        );
        return result;
      },
      successTitle: "Vault created 🔒",
      successText: "Invite family to add money — it arrives already locked toward your goal.",
    };
  },
};
