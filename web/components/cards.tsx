"use client";

import { ArrowDownLeft, ArrowUpRight, Ban, Coins, ExternalLink, Flag, Info, Lock, LockOpen, Play, Pointer, ShieldAlert, Sparkles, TriangleAlert, Undo2, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EXPERT_URL } from "@/lib/config";
import { formatRelative, pct, toNumber } from "@/lib/format";
import { CircleStatus, type CircleBundle, type VaultInfo } from "@/lib/queries";
import type { Activity, ActivityKind } from "@/lib/activity";
import { seatsFor, potSize, statusMeta, periodLabel } from "@/lib/circle-utils";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";
import { AvatarStack } from "./avatar";
import { CircleRing } from "./circle-ring";
import { ProgressRing } from "./progress-ring";
import { Chip } from "./ui/chip";
import { Card } from "./ui/card";

export function CircleCard({ b, now, mini }: { b: CircleBundle; now: number; mini?: boolean }) {
  const c = b.circle;
  const meta = statusMeta(c.status);
  const n = c.members.length;
  return (
    <Link href={`/circles/${c.id}`} className={cn("block", mini && "w-[240px] shrink-0")}>
      <Card interactive className="h-full p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-h3 font-semibold text-heading">{c.name} <span className="text-body font-normal text-muted">#{c.id}</span></h3>
            <p className="text-small text-muted">
              <span className="num">{toNumber(c.contribution).toLocaleString()}</span> USDC every {periodLabel(Number(c.period_secs))}
            </p>
          </div>
          <Chip tone={meta.tone}>{meta.label}</Chip>
        </div>
        {mini ? (
          <div className="mt-3">
            <CircleRing
              compact
              seats={seatsFor(b)}
              pot={c.pot}
              potMax={potSize(b)}
              secondsLeft={c.status === CircleStatus.Active ? Number(c.round_deadline) - now : undefined}
              periodSecs={Number(c.period_secs)}
            />
          </div>
        ) : (
          <div className="mt-5 flex items-end justify-between gap-3">
            <AvatarStack addresses={c.members} />
            <div className="text-right">
              <p className="label-micro text-muted">Round</p>
              <p className="num text-h3 font-semibold text-ink">
                {c.status === CircleStatus.Forming ? `${c.joined_count}/${n} joined` : c.status === CircleStatus.Cancelled ? "—" : `${Math.min(c.round + 1, n)} of ${n}`}
              </p>
            </div>
          </div>
        )}
      </Card>
    </Link>
  );
}

export function VaultCard({ v, now, mini }: { v: VaultInfo; now: number; mini?: boolean }) {
  const p = pct(toNumber(v.balance), toNumber(v.target));
  const unlocked = now >= Number(v.unlock_time);
  return (
    <Link href={`/vaults/${v.id}`} className={cn("block", mini && "w-[240px] shrink-0")}>
      <Card interactive className="h-full p-5">
        <div className="flex items-center gap-4">
          <ProgressRing value={p} size={64} label={`${Math.round(p)}% of goal`}>
            <span className="text-[24px]" aria-hidden>
              {v.icon || "🎯"}
            </span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-h3 font-semibold text-heading">{v.name} <span className="text-body font-normal text-muted">#{v.id}</span></h3>
            <p className="num text-small text-ink-2">
              {toNumber(v.balance).toLocaleString("en-US", { maximumFractionDigits: 2 })} / {toNumber(v.target).toLocaleString()} USDC
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between">
          {unlocked || v.emergency_approved ? (
            <Chip tone="lime" icon={<LockOpen />}>
              {v.emergency_approved && !unlocked ? "Guardian-unlocked" : "Unlocked"}
            </Chip>
          ) : (
            <Chip tone="jade" icon={<Lock />}>
              Unlocks {formatRelative(Number(v.unlock_time) - now)}
            </Chip>
          )}
          <span className="num text-small font-semibold text-primary">{Math.round(p)}%</span>
        </div>
      </Card>
    </Link>
  );
}

const ACT_ICON = {
  in: { icon: ArrowDownLeft, cls: "bg-primary-soft text-primary" },
  contribution: { icon: ArrowUpRight, cls: "bg-surface-2 text-ink-2" },
  payout: { icon: Coins, cls: "bg-gold-400/20 text-gold-600 dark:text-gold-400" },
  penalty: { icon: TriangleAlert, cls: "bg-coral-500/12 text-coral-700 dark:text-coral-500" },
  out: { icon: ArrowUpRight, cls: "bg-surface-2 text-ink-2" },
  info: { icon: Info, cls: "bg-sky-500/12 text-sky-700 dark:text-sky-500" },
  create: { icon: Sparkles, cls: "bg-primary-soft text-primary" },
  join: { icon: UserPlus, cls: "bg-sky-500/12 text-sky-700 dark:text-sky-500" },
  start: { icon: Play, cls: "bg-primary-soft text-primary" },
  finish: { icon: Flag, cls: "bg-gold-400/20 text-gold-600 dark:text-gold-400" },
  cancel: { icon: Ban, cls: "bg-coral-500/12 text-coral-700 dark:text-coral-500" },
  alert: { icon: ShieldAlert, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-500" },
  poke: { icon: Pointer, cls: "bg-lime-300/40 text-jade-700 dark:text-lime-300" },
  revoke: { icon: Undo2, cls: "bg-surface-2 text-ink-2" },
} as const satisfies Record<ActivityKind, unknown>;

const ACT_SIGN: Partial<Record<ActivityKind, "+" | "−">> = { in: "+", payout: "+", contribution: "−", out: "−", penalty: "−" };

/** A list of activity rows that shows the newest `limit` and lets you expand the rest. */
export function ActivityFeed({ items, now, limit = 8, empty }: { items: Activity[]; now: number; limit?: number; empty: string }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className="py-6 text-center text-ink-2">{empty}</p>;
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      <ul className="divide-y divide-line">
        {shown.map((a) => (
          <ActivityRow key={a.id} a={a} now={now} />
        ))}
      </ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="w-full border-t border-line py-3 text-small font-semibold text-sky-700 hover:underline dark:text-sky-500"
        >
          {all ? "Show less" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

export function ActivityRow({ a, now }: { a: Activity; now: number }) {
  const { icon: Icon, cls } = ACT_ICON[a.kind];
  return (
    <li className="flex items-start gap-3 py-3">
      <span className={cn("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full", cls)}>
        <Icon className="size-5 stroke-[1.75]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        {a.href ? (
          <Link href={a.href} className="font-semibold text-ink hover:underline">
            {a.title}
          </Link>
        ) : (
          <p className="font-semibold text-ink">{a.title}</p>
        )}
        {a.memo && <p className="mt-0.5 truncate text-small text-ink-2">“{a.memo}”</p>}
        <p className="flex items-center gap-2 text-small text-muted">
          {formatRelative(a.time - now)}
          <a
            href={`${EXPERT_URL}/tx/${a.txHash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sky-700 hover:underline dark:text-sky-500"
          >
            tx <ExternalLink className="size-3" />
          </a>
        </p>
      </div>
      {a.amount !== undefined && (
        <Amount
          units={a.amount}
          size="sm"
          local={false}
          sign={ACT_SIGN[a.kind]}
          tone={a.kind === "payout" ? "gold" : a.kind === "penalty" ? "coral" : "default"}
          className="text-right"
        />
      )}
    </li>
  );
}
