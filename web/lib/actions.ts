"use client";

import type { TxOptions } from "@/components/tx-sheet";
import { TOKEN_CONTRACT_ID } from "./config";
import { formatUnits } from "./format";
import { payoutConfetti } from "./confetti";
import type { CircleInfo, VaultInfo } from "./queries";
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

  payout(c: CircleInfo, recipientName: string): TxOptions {
    const pot = c.contribution * BigInt(c.members.length);
    return {
      title: `Pay out round ${c.round + 1}`,
      kind: "circle",
      amount: { units: pot, tone: "gold", caption: `Pot for ${recipientName}` },
      action: (h) => h.send(() => circleClient(h.address).payout({ circle_id: c.id })),
      successTitle: `🎉 ${recipientName} received the pot`,
      successText: "Anyone who missed a payment was covered by their collateral.",
      // The circle page celebrates payouts itself (also those triggered by others).
      onSuccess: () => {
        if (!window.location.pathname.startsWith(`/circles/${c.id}`)) payoutConfetti();
      },
    };
  },

  claim(c: CircleInfo, amount: bigint): TxOptions {
    return {
      title: "Claim your collateral",
      kind: "circle",
      amount: { units: amount, tone: "gold", caption: "Collateral returned" },
      action: (h) =>
        h.send(() => circleClient(h.address).claim_collateral({ circle_id: c.id, member: h.address })),
      successTitle: "Collateral returned",
      successText: `You completed ${c.name} without missing a payment. 💚`,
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
        n === 0 ? "Nobody had joined yet, so there was no collateral to return." : `Collateral returned to ${n} ${n === 1 ? "member" : "members"}.`,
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
