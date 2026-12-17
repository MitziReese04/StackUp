"use client";

import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  HandCoins,
  Lock,
  LockOpen,
  MessageCircle,
  Send,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import { useEffect, useMemo, useState } from "react";
import { AddressChip, useCopy } from "@/components/address";
import { Amount, CountUp } from "@/components/amount";
import { Avatar } from "@/components/avatar";
import { ActivityFeed } from "@/components/cards";
import { EmptyState } from "@/components/empty-state";
import { ProgressRing } from "@/components/progress-ring";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Skeleton } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { vaultActions } from "@/lib/actions";
import { vaultActivity } from "@/lib/activity";
import { useNow } from "@/lib/circle-utils";
import { EXPERT_URL, VAULT_CONTRACT_ID, knownName } from "@/lib/config";
import { payoutConfetti, smallConfetti } from "@/lib/confetti";
import { formatCountdown, formatDate, formatRelative, formatUnits, pct, shortAddress, toNumber, toUnits } from "@/lib/format";
import { useDeposits, useEvents, useVault, type VaultInfo } from "@/lib/queries";
import { purposeForVault } from "@/lib/safe-pay";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

const nameOf = (a: string) => knownName(a)?.name ?? shortAddress(a);
const MILESTONES = [25, 50, 75, 100];

export default function VaultDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const me = useMe()!;
  const now = useNow();
  const { data: v, isLoading, isError } = useVault(id);
  const progress = v ? pct(toNumber(v.balance), toNumber(v.target)) : 0;

  // Celebrate milestones once per browser. Every milestone ever reached is remembered, so a
  // withdrawal followed by new deposits doesn't celebrate the same milestone again.
  // 100% gets the big celebration the first time this browser sees it, even on the first visit;
  // 25/50/75% only pop when they're reached while you've been following the vault, not on a first look.
  useEffect(() => {
    if (!v) return;
    const key = `stackup-milestones-${VAULT_CONTRACT_ID}-${v.id}`;
    const stored = localStorage.getItem(key);
    const seen: number[] = stored ? JSON.parse(stored) : [];
    const reached = MILESTONES.filter((m) => progress >= m);
    const fresh = reached.filter((m) => !seen.includes(m));
    if (stored !== null && fresh.length === 0) return;
    if (fresh.includes(100)) {
      payoutConfetti();
      toast(`🎉 ${v.owner === me.address ? "You reached your goal" : `${nameOf(v.owner)} reached the goal`}: ${v.icon} ${v.name}!`, {
        description: `${formatUnits(v.target, 0)} USDC saved.`,
      });
    } else if (stored !== null && fresh.length) {
      smallConfetti();
    }
    localStorage.setItem(key, JSON.stringify([...new Set([...seen, ...reached])]));
  }, [v, progress, me.address]);

  // Links like /vaults/1#share land on the share panel once the vault has loaded.
  const loaded = !!v;
  useEffect(() => {
    if (loaded && window.location.hash === "#share") document.getElementById("share")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loaded]);

  if (isError)
    return (
      <EmptyState art="vault" title="Vault not found" action={<Button asChild><Link href="/vaults">Back to vaults</Link></Button>} />
    );
  if (isLoading || !v)
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <Skeleton className="h-96 rounded-[20px]" />
          <Skeleton className="h-96 rounded-[20px]" />
        </div>
      </div>
    );

  const isOwner = v.owner === me.address;
  const unlocked = now >= Number(v.unlock_time);
  const open = unlocked || v.emergency_approved;

  return (
    <div className="space-y-6">
      <Link href="/vaults" className="inline-flex items-center gap-1 text-small font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" /> Vaults
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <span className="flex size-14 items-center justify-center rounded-[16px] bg-primary-soft text-[30px]" aria-hidden>
          {v.icon || "🎯"}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-h1 font-bold text-heading">{v.name}</h1>
          <p className="text-ink-2">
            {isOwner ? "Your goal" : `${nameOf(v.owner)}'s goal`} · target <span className="num">{formatUnits(v.target)}</span> USDC
          </p>
        </div>
        <Button variant="secondary" asChild>
          <Link href={`/proof/vault/${v.id}`}>
            <BadgeCheck /> Proof
          </Link>
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col items-center gap-6 py-8 sm:flex-row sm:items-center sm:justify-around">
          <ProgressRing value={progress} size={220} stroke={16} label={`${Math.round(progress)}% of goal saved`}>
            <div className="text-center">
              <p className="num text-[40px] leading-none font-bold text-heading">
                <CountUp value={progress} digits={0} />%
              </p>
              <p className="mt-1 text-small text-muted">of goal</p>
            </div>
          </ProgressRing>
          <div className="w-full max-w-xs space-y-4">
            <div>
              <p className="label-micro text-muted">Saved</p>
              <Amount units={v.balance} size="lg" countUp />
            </div>
            <ul className="grid grid-cols-4 gap-2" aria-label="Milestones">
              {MILESTONES.map((m) => {
                const hit = progress >= m;
                return (
                  <li
                    key={m}
                    className={cn(
                      "flex flex-col items-center rounded-[12px] py-2 text-small font-bold transition-colors",
                      hit ? "bg-gold-400 text-jade-950" : "bg-surface-2 text-muted",
                    )}
                    aria-label={`${m}% milestone ${hit ? "reached" : "not reached"}`}
                  >
                    {hit ? <Check className="size-4 stroke-[3]" /> : <span className="size-4" />}
                    {m}%
                    <span className={cn("num text-[11px] font-semibold", hit ? "text-jade-900" : "text-muted")}>
                      {formatUnits((v.target * BigInt(m)) / BigInt(100), 0)}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="text-small text-ink-2">
              <span className="num font-semibold">{v.deposit_count}</span> deposits · total{" "}
              <span className="num font-semibold">{formatUnits(v.total_deposited)}</span> USDC added
            </p>
          </div>
        </Card>

        <div className="space-y-4">
          <LockCard v={v} now={now} />
          {isOwner ? (
            <>
              <WithdrawPanel v={v} open={open} unlocked={unlocked} />
              <Card className="space-y-3 p-5">
                <Button variant="secondary" size="lg" className="w-full" asChild>
                  <Link href={`/safe-pay?vault=${v.id}&purpose=${purposeForVault(v.name, v.icon)}`}>
                    <ShieldCheck /> Pay safely with escrow
                  </Link>
                </Button>
                <p className="text-small text-muted">
                  Safe Pay holds the money in a Trustless Work escrow until the payee confirms they&apos;ve done their part. It&apos;s
                  paid from your wallet in Circle&apos;s testnet USDC, not from this vault&apos;s savings.
                </p>
              </Card>
            </>
          ) : (
            <Button size="lg" className="w-full" asChild>
              <Link href={`/send/${v.id}`}>
                <Send /> Add money to this goal
              </Link>
            </Button>
          )}
          <GuardianPanel v={v} unlocked={unlocked} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Deposits v={v} now={now} />
        <InviteCard v={v} isOwner={isOwner} />
      </div>
      <VaultHistory v={v} now={now} />
    </div>
  );
}

function LockCard({ v, now }: { v: VaultInfo; now: number }) {
  const unlocked = now >= Number(v.unlock_time);
  const left = Number(v.unlock_time) - now;
  if (unlocked || v.emergency_approved)
    return (
      <div className="flex items-center gap-3 rounded-[20px] bg-lime-300 p-5 text-jade-900">
        <LockOpen className="size-7 shrink-0" />
        <div>
          <p className="font-bold">{unlocked ? "Unlocked" : "Unlocked by guardians"}</p>
          <p className="text-small">{unlocked ? `Since ${formatDate(v.unlock_time, true)}` : "One penalty-free withdrawal approved."}</p>
        </div>
      </div>
    );
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-jade-700 p-5 text-white">
      <Lock className="size-7 shrink-0 text-lime-300" />
      <div>
        <p className="font-bold">Locked</p>
        <p className="text-small text-white/80">
          Unlocks {formatDate(v.unlock_time, true)} ·{" "}
          <span className="num">{left < 86400 ? formatCountdown(left) : formatRelative(left)}</span>
        </p>
      </div>
    </div>
  );
}

function WithdrawPanel({ v, open, unlocked }: { v: VaultInfo; open: boolean; unlocked: boolean }) {
  const { run, busy } = useTx();
  const [sheet, setSheet] = useState(false);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const units = toUnits(amount || "0") ?? BigInt(0);
  const valid = units > BigInt(0) && units <= v.balance;
  const penalty = (units * BigInt(v.penalty_bps)) / BigInt(10_000);
  const canAskGuardians = v.guardians.length > 0 && !v.emergency_approved;

  return (
    <>
      <Button
        size="lg"
        variant={open ? "primary" : "secondary"}
        className="w-full"
        disabled={v.balance <= BigInt(0)}
        onClick={() => {
          setAmount(formatUnits(v.balance, 7).replace(/,/g, "").replace(/\.?0+$/, ""));
          setSheet(true);
        }}
      >
        <HandCoins /> Withdraw
      </Button>
      <Sheet open={sheet} onOpenChange={setSheet} title={open ? "Withdraw savings" : "This vault is still locked"} description={open ? (unlocked ? "No penalty — enjoy it!" : "No penalty. Guardian approval covers one withdrawal, so take what you need now.") : "Choose how you'd like to continue."}>
        <Field label="Amount" htmlFor="w-amt" error={amount && !valid ? `Enter up to ${formatUnits(v.balance)} USDC.` : null}>
          <div className="relative">
            <Input id="w-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num pr-16" invalid={!!amount && !valid} />
            <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-small font-semibold text-muted">USDC</span>
          </div>
        </Field>
        {open ? (
          <Button
            size="lg"
            className="mt-5 w-full"
            disabled={!valid || busy}
            onClick={() => {
              setSheet(false);
              run(vaultActions.withdraw(v, units, !unlocked));
            }}
          >
            Withdraw {formatUnits(units)} USDC
          </Button>
        ) : (
          <div className="mt-5 space-y-3">
            <div className="rounded-[16px] border border-coral-500/40 bg-coral-500/8 p-4">
              <p className="flex items-center gap-2 font-semibold text-coral-700 dark:text-coral-500">
                <TriangleAlert className="size-5" /> Withdraw early
              </p>
              <dl className="num mt-3 space-y-1 text-small">
                <div className="flex justify-between"><dt className="font-sans text-ink-2">Amount</dt><dd>{formatUnits(units)} USDC</dd></div>
                <div className="flex justify-between text-coral-700 dark:text-coral-500"><dt className="font-sans">Penalty ({v.penalty_bps / 100}%)</dt><dd>−{formatUnits(penalty)} USDC</dd></div>
                <div className="flex justify-between border-t border-line pt-1 font-bold"><dt className="font-sans">You receive</dt><dd>{formatUnits(units - penalty)} USDC</dd></div>
              </dl>
              <p className="mt-2 text-[12px] text-ink-2">Penalty goes to {nameOf(v.penalty_to)}.</p>
              <Button
                variant="danger"
                className="mt-3 w-full"
                disabled={!valid || busy}
                onClick={() => {
                  setSheet(false);
                  run(vaultActions.earlyWithdraw(v, units));
                }}
              >
                Withdraw early (−{formatUnits(penalty)})
              </Button>
            </div>
            <div className="rounded-[16px] border border-primary/30 bg-primary-soft p-4">
              <p className="flex items-center gap-2 font-semibold text-jade-800 dark:text-jade-100">
                <ShieldCheck className="size-5" /> Request guardian approval
              </p>
              {canAskGuardians ? (
                <>
                  <p className="mt-1 text-small text-ink-2">
                    If {v.threshold} of {v.guardians.length} guardians approve, you can withdraw with <strong>no penalty</strong>.
                  </p>
                  {v.emergency_requested && v.approvals.length > 0 && (
                    <p className="mt-2 text-small text-amber-700 dark:text-amber-500">
                      Updating your request clears the {v.approvals.length} {v.approvals.length === 1 ? "approval" : "approvals"} you already have.
                    </p>
                  )}
                  <Input className="mt-3" placeholder="What happened? (optional)" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
                  <Button
                    className="mt-3 w-full"
                    disabled={busy}
                    onClick={() => {
                      setSheet(false);
                      run(vaultActions.requestEmergency(v, reason.trim()));
                    }}
                  >
                    {v.emergency_requested ? "Update request" : "Ask my guardians"}
                  </Button>
                </>
              ) : (
                <p className="mt-1 text-small text-ink-2">This vault has no guardians.</p>
              )}
            </div>
          </div>
        )}
      </Sheet>
    </>
  );
}

function GuardianPanel({ v, unlocked }: { v: VaultInfo; unlocked: boolean }) {
  const me = useMe()!;
  const { run, busy } = useTx();
  if (!v.guardians.length) return null;
  const isGuardian = v.guardians.includes(me.address);
  const approved = v.approvals.includes(me.address);
  const n = v.approvals.length;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-semibold text-heading">
          <ShieldCheck className="size-5 text-primary" /> Guardians
        </h3>
        <span className="num text-small font-semibold text-ink-2">
          {unlocked ? "Not needed — vault is unlocked" : `${n} of ${v.threshold} approved`}
        </span>
      </div>
      {!unlocked && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={n} aria-valuemin={0} aria-valuemax={v.threshold} aria-label="Guardian approvals">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, (n / Math.max(1, v.threshold)) * 100)}%` }} />
        </div>
      )}
      <ul className="mt-4 flex flex-wrap gap-3">
        {v.guardians.map((g) => {
          const ok = v.approvals.includes(g);
          return (
            <li key={g} className="flex flex-col items-center gap-1 text-center">
              <span className="relative">
                <Avatar address={g} size={40} />
                {ok && !unlocked && (
                  <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-jade-500 text-white ring-2 ring-surface">
                    <Check className="size-3 stroke-[3]" />
                  </span>
                )}
              </span>
              <span className="text-[12px] font-semibold text-ink-2">{nameOf(g)}</span>
              <span className={cn("text-[11px]", ok && !unlocked ? "text-primary" : "text-muted")}>{unlocked ? "Not needed" : ok ? "Approved" : "Waiting"}</span>
            </li>
          );
        })}
      </ul>
      {!unlocked && v.emergency_requested && !v.emergency_approved && (
        <p className="mt-4 flex gap-2 rounded-[12px] bg-amber-500/12 p-3 text-small text-ink">
          <ShieldAlert className="size-4 shrink-0 text-amber-700 dark:text-amber-500" />
          <span>
            <strong>{nameOf(v.owner)} asked for an emergency unlock.</strong>
            {v.emergency_reason && <> “{v.emergency_reason}”</>}
          </span>
        </p>
      )}
      {!unlocked && v.emergency_approved && (
        <p className="mt-4 flex items-center gap-2 rounded-[12px] bg-lime-300 p-3 text-small font-semibold text-jade-900">
          <LockOpen className="size-4" /> Threshold reached — one penalty-free withdrawal is open.
        </p>
      )}
      {!unlocked && isGuardian && !v.emergency_requested && !v.emergency_approved && (
        <p className="mt-4 text-small text-muted">No emergency requested. You can approve once {nameOf(v.owner)} asks.</p>
      )}
      {!unlocked && isGuardian && v.emergency_requested && !v.emergency_approved && (
        <div className="mt-4 flex gap-2">
          {approved ? (
            <Button variant="secondary" className="w-full" loading={busy} onClick={() => run(vaultActions.revoke(v))}>
              Revoke my approval
            </Button>
          ) : (
            <Button className="w-full" loading={busy} onClick={() => run(vaultActions.approve(v))}>
              <ShieldCheck /> Approve emergency
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

function Deposits({ v, now }: { v: VaultInfo; now: number }) {
  const { data, isLoading } = useDeposits(v.id, v.deposit_count);
  const events = useEvents();
  const txs = useMemo(() => {
    const list: Array<{ from: string; amount: bigint; hash: string }> = [];
    for (const e of events.data ?? []) {
      if (e.contract === "vault" && e.name === "Deposited" && e.data.vault_id === v.id)
        list.push({ from: e.data.from, amount: e.data.amount ?? BigInt(0), hash: e.txHash });
    }
    return list;
  }, [events.data, v.id]);
  const used = new Set<string>();
  const items = [...(data ?? [])].reverse();

  return (
    <section>
      <SectionTitle>Deposits</SectionTitle>
      <Card>
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : !items.length ? (
          <p className="py-6 text-center text-ink-2">No deposits yet. Share the link so family can add money.</p>
        ) : (
          <ol className="space-y-5">
            {items.map((d, i) => {
              const k = knownName(d.from);
              const tx = txs.find((t) => t.from === d.from && t.amount === d.amount && !used.has(t.hash));
              if (tx) used.add(tx.hash);
              return (
                <li key={i} className="flex gap-3">
                  <Avatar address={d.from} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold text-ink">
                        {k ? `${k.name} ${k.flag ?? ""}` : <span className="num text-small">{shortAddress(d.from)}</span>}
                      </p>
                      <Amount units={d.amount} size="sm" local={false} sign="+" />
                    </div>
                    {d.memo && (
                      <p className="relative mt-1.5 inline-block max-w-full rounded-[14px] rounded-tl-[4px] bg-primary-soft px-3.5 py-2 text-ink">
                        {d.memo}
                      </p>
                    )}
                    <p className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                      {formatRelative(Number(d.time) - now)}
                      {tx && (
                        <a href={`${EXPERT_URL}/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-sky-700 hover:underline dark:text-sky-500">
                          View tx <ExternalLink className="size-3" />
                        </a>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </section>
  );
}

/** Everything except deposits, which the memo wall above already shows. */
function VaultHistory({ v, now }: { v: VaultInfo; now: number }) {
  const me = useMe()!;
  const events = useEvents();
  const items = useMemo(() => {
    const evs = (events.data ?? []).filter((e) => !(e.contract === "vault" && e.name === "Deposited"));
    return vaultActivity(v.id, evs, { nameOf, now, vaultsById: new Map([[v.id, v]]) }, me.address);
  }, [events.data, v, now, me.address]);
  return (
    <section>
      <SectionTitle>Vault history</SectionTitle>
      <Card className="py-2">
        {events.isLoading ? (
          <div className="space-y-3 py-3">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : (
          <ActivityFeed items={items} now={now} limit={8} empty="No withdrawals or guardian requests yet." />
        )}
      </Card>
    </section>
  );
}

function InviteCard({ v, isOwner }: { v: VaultInfo; isOwner: boolean }) {
  const { copy, copied } = useCopy();
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    const id = requestAnimationFrame(() => setOrigin(window.location.origin));
    return () => cancelAnimationFrame(id);
  }, []);
  const link = `${origin}/send/${v.id}`;
  const owner = nameOf(v.owner);
  const text = `Help ${owner} reach "${v.name}" ${v.icon} — money you send arrives already locked toward the goal: ${link}`;
  return (
    <section id="share" className="scroll-mt-24">
      <SectionTitle>{isOwner ? "Share with family" : "Invite others to add money"}</SectionTitle>
      <Card className="flex flex-col items-center gap-4 text-center">
        {isOwner && (
          <p className="text-small text-ink-2">
            Family scans this code or opens the link to add money. It arrives already locked toward {v.icon} {v.name}.
          </p>
        )}
        <div className="rounded-[16px] bg-white p-3 shadow-card">
          {origin ? <QRCodeSVG value={link} size={156} fgColor="#06382A" level="M" /> : <Skeleton className="size-[156px]" />}
        </div>
        <p className="num w-full truncate rounded-[12px] bg-surface-2 px-3 py-2 text-small text-ink-2">{link}</p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => copy(link, "Link copied")}>
            {copied ? <Check /> : <Copy />} Copy link
          </Button>
          <Button variant="secondary" onClick={() => copy(text, "Message copied")}>
            <MessageCircle /> Copy message
          </Button>
          <Button asChild className="bg-[#25D366] text-jade-950 hover:bg-[#1fb857]">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </Button>
          <Button asChild className="bg-[#0084FF] text-white hover:bg-[#0070d9]">
            <a href={`fb-messenger://share/?link=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer">
              Messenger
            </a>
          </Button>
        </div>
        <Chip tone="neutral">Arrives already locked until {formatDate(v.unlock_time)}</Chip>
        <AddressChip address={v.owner} size={28} className="justify-center" />
      </Card>
    </section>
  );
}
