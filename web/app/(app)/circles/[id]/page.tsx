"use client";

import { ArrowLeft, Ban, Check, Clock, Coins, Crown, ExternalLink, HandCoins, Info, Pointer, ShieldCheck, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AddressChip } from "@/components/address";
import { ActivityFeed } from "@/components/cards";
import { Amount } from "@/components/amount";
import { CircleGarden } from "@/components/circle-garden";
import { CircleRing } from "@/components/circle-ring";
import { EmptyState } from "@/components/empty-state";
import { PokeNote } from "@/components/poke-popup";
import { PokeSheet } from "@/components/poke-sheet";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton, Tabs, TabsContent, TabsList, TabsTrigger, Tip } from "@/components/ui/misc";
import { circleActions } from "@/lib/actions";
import { circleActivity } from "@/lib/activity";
import { bpsLabel, canPayout, memberMoney, payoutFee, payoutPreview, periodLabel, potSize, seatsFor, secondsLeft, statusMeta, useNow } from "@/lib/circle-utils";
import { CIRCLE_CONTRACT_ID, EXPERT_URL, knownName } from "@/lib/config";
import { payoutConfetti } from "@/lib/confetti";
import { formatCountdown, formatDate, formatUnits, shortAddress, toNumber } from "@/lib/format";
import { CircleStatus, useCircle, useEvents, type CircleBundle } from "@/lib/queries";
import { pokesFor, pokeTargets } from "@/lib/poke";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

const nameOf = (a: string) => knownName(a)?.name ?? shortAddress(a);

export default function CircleDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { data: b, isLoading, isError } = useCircle(id);
  const now = useNow();
  const me = useMe();
  const [poking, setPoking] = useState<string | null>(null);

  // Celebrate payouts that happen while the page is open.
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!b) return;
    const count = b.payouts.length;
    if (seen.current !== null && count > seen.current) {
      const p = b.payouts[count - 1];
      if (!p.held) payoutConfetti();
      const kept = p.debt_settled + p.refilled;
      toast(p.held ? `${formatUnits(p.net)} USDC set aside for ${nameOf(p.recipient)}` : `🎉 ${nameOf(p.recipient)} received ${formatUnits(p.net)} USDC`, {
        description: [
          p.defaults ? `${p.defaults} missed ${p.defaults === 1 ? "payment" : "payments"} this round.` : "Everyone paid in full.",
          p.shortfall > BigInt(0) ? `The pot was ${formatUnits(p.shortfall)} USDC short.` : "",
          kept > BigInt(0) ? `${formatUnits(kept)} USDC went to their debt and collateral first.` : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    }
    seen.current = count;
  }, [b]);

  if (isError)
    return (
      <EmptyState
        art="circle"
        title="Circle not found"
        text="This circle doesn't exist on this contract."
        action={
          <Button asChild>
            <Link href="/circles">Back to circles</Link>
          </Button>
        }
      />
    );
  if (isLoading || !b) return <DetailSkeleton />;

  const c = b.circle;
  const meta = statusMeta(c.status);
  const n = c.members.length;
  const left = secondsLeft(b, now);
  const targets = me ? pokeTargets(b, me.address) : [];

  return (
    <div className="space-y-6">
      <Link href="/circles" className="inline-flex items-center gap-1 text-small font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" /> Circles
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-h1 font-bold text-heading">{c.name}</h1>
            <Chip tone={meta.tone}>{meta.label}</Chip>
          </div>
          <p className="text-ink-2">
            <span className="num">{formatUnits(c.contribution)}</span> USDC every {periodLabel(Number(c.period_secs))} · {n} members
            {c.status === CircleStatus.Active && <> · Round {c.round + 1} of {n}</>}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="flex flex-col items-center py-8">
          <CircleRing
            seats={seatsFor(b)}
            pokeable={targets}
            onPoke={setPoking}
            pot={c.status === CircleStatus.Finished || c.status === CircleStatus.Cancelled ? BigInt(0) : c.pot}
            potMax={potSize(b)}
            secondsLeft={c.status === CircleStatus.Active ? left : undefined}
            periodSecs={Number(c.period_secs)}
            centerLabel={
              c.status === CircleStatus.Forming
                ? "pot opens soon"
                : c.status === CircleStatus.Finished
                  ? "circle complete"
                  : c.status === CircleStatus.Cancelled
                    ? "circle cancelled"
                    : `of ${formatUnits(potSize(b), 0)} USDC pot`
            }
          />
          <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-small text-ink-2" aria-label="Legend">
            <li className="flex items-center gap-1.5"><Crown className="size-4 fill-gold-400 text-gold-600" /> Receives this round</li>
            <li className="flex items-center gap-1.5"><span className="flex size-4 items-center justify-center rounded-full bg-jade-500 text-white"><Check className="size-3 stroke-[3]" /></span> Paid</li>
            <li className="flex items-center gap-1.5"><span className="flex size-4 items-center justify-center rounded-full bg-n-300 text-n-700"><Clock className="size-3" /></span> Not yet</li>
            <li className="flex items-center gap-1.5"><span className="flex size-4 items-center justify-center rounded-full bg-coral-500 text-white"><TriangleAlert className="size-2.5" /></span> Missed a round</li>
          </ul>
          {targets.length > 0 && (
            <p className="mt-3 text-center text-small text-muted">
              <Pointer className="mr-1 inline size-4 align-text-bottom" aria-hidden /> Tap someone who hasn&apos;t paid to send a friendly poke.
            </p>
          )}
        </Card>
        <ActionPanel b={b} now={now} />
      </div>

      <CircleGarden b={b} me={me?.address} />

      <Tabs defaultValue="rounds">
        <TabsList>
          <TabsTrigger value="rounds">Rounds</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="rules">Rules</TabsTrigger>
        </TabsList>
        <TabsContent value="rounds">
          <RoundsTimeline b={b} />
        </TabsContent>
        <TabsContent value="members">
          <MembersTab b={b} targets={targets} onPoke={setPoking} />
        </TabsContent>
        <TabsContent value="activity">
          <CircleActivity b={b} now={now} />
        </TabsContent>
        <TabsContent value="rules">
          <RulesTab b={b} />
        </TabsContent>
      </Tabs>
      <PokeSheet c={c} to={poking} onClose={() => setPoking(null)} />
    </div>
  );
}

function ActionPanel({ b, now }: { b: CircleBundle; now: number }) {
  const me = useMe()!;
  const { run, busy } = useTx();
  const c = b.circle;
  const m = b.members[me.address];
  const isMember = c.members.includes(me.address);
  const payout = canPayout(b, now);
  const recipient = c.status === CircleStatus.Active ? c.members[c.round] : undefined;
  const left = secondsLeft(b, now);
  const isCreator = c.creator === me.address;
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmRepay, setConfirmRepay] = useState(false);
  const money = memberMoney(b, me.address);
  const preview = payoutPreview(b);
  // collateral_left is zeroed on claim, so the claimed amount comes from the CollateralClaimed event.
  const events = useEvents();
  const claimedCollateral = useMemo(() => {
    let sum: bigint | null = null;
    for (const e of events.data ?? []) {
      if (e.contract === "circle" && e.name === "CollateralClaimed" && e.data.circle_id === c.id && e.data.member === me.address)
        sum = (sum ?? BigInt(0)) + (e.data.amount ?? BigInt(0));
    }
    return sum;
  }, [events.data, c.id, me.address]);
  const pokes = pokesFor(c, me.address, events.data ?? []);
  const joinedCount = c.members.filter((a) => b.members[a]?.joined).length;

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <p className="label-micro text-muted">You&apos;re viewing as</p>
        <AddressChip address={me.address} className="mt-1" />
      </div>

      {c.status === CircleStatus.Active && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[14px] bg-surface-2 p-3">
            <p className="label-micro text-muted">Paid this round</p>
            <p className="num text-h3 font-semibold">
              {c.paid_count}/{c.members.length}
            </p>
          </div>
          <div className={cn("rounded-[14px] p-3", left <= 0 ? "bg-coral-500/10" : left < Number(c.period_secs) / 4 ? "bg-amber-500/10" : "bg-surface-2")}>
            <p className="label-micro text-muted">{left > 0 ? "Time left" : "Deadline"}</p>
            <p className="num text-h3 font-semibold">{left > 0 ? formatCountdown(left) : "Passed"}</p>
          </div>
        </div>
      )}
      {recipient && (
        <div className="flex items-center gap-3 rounded-[14px] border border-gold-400/50 bg-gold-400/10 p-3">
          <Crown className="size-6 shrink-0 fill-gold-400 text-gold-600" />
          <div className="text-small text-ink">
            {preview && (preview.uncoveredMisses > 0 || preview.debtSettled > BigInt(0) || preview.refilled > BigInt(0) || preview.fee > BigInt(0)) ? (
              <>
                <p>
                  <strong>{recipient === me.address ? "You receive" : `${nameOf(recipient)} receives`}</strong> up to{" "}
                  <span className="num font-semibold">{formatUnits(potSize(b))} USDC</span> this round.
                </p>
                <p className="mt-0.5 text-ink-2">
                  {canPayout(b, now).ok ? "If paid out now" : "If unpaid members miss"}:{" "}
                  <span className="num font-semibold text-ink">{formatUnits(preview.net)} USDC</span>
                  {preview.shortfall > BigInt(0) && <> · pot {formatUnits(preview.shortfall)} short</>}
                  {preview.fee > BigInt(0) && <> · {formatUnits(preview.fee)} StackUp fee ({bpsLabel(c.fee_bps)})</>}
                  {preview.debtSettled > BigInt(0) && <> · {formatUnits(preview.debtSettled)} to debt</>}
                  {preview.refilled > BigInt(0) && <> · {formatUnits(preview.refilled)} to collateral</>}
                </p>
              </>
            ) : (
              <p>
                <strong>{recipient === me.address ? "You receive" : `${nameOf(recipient)} receives`}</strong> the{" "}
                <span className="num font-semibold">{formatUnits(potSize(b))} USDC</span> pot this round.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Member actions */}
      {m && m.held > BigInt(0) && (
        <div className="space-y-2 rounded-[14px] border border-gold-400/50 bg-gold-400/10 p-3">
          <p className="flex gap-2 text-small text-ink">
            <HandCoins className="mt-0.5 size-4 shrink-0 text-gold-600 dark:text-gold-400" />
            <span>
              <strong className="num">{formatUnits(m.held)} USDC</strong> is set aside for you. Your account couldn&apos;t receive USDC when it was sent. Check your USDC trustline, then collect it.
            </span>
          </p>
          <Button variant="gold" className="w-full" disabled={busy} onClick={() => run(circleActions.claimHeld(c, m.held))}>
            <Coins /> Collect {formatUnits(m.held)} USDC
          </Button>
        </div>
      )}
      {isMember && c.status === CircleStatus.Forming && !m?.joined && (
        <div className="space-y-2">
          <Button size="lg" className="w-full" loading={busy} onClick={() => run(circleActions.join(c))}>
            <UserPlus /> Join · lock {formatUnits(c.contribution)} USDC
          </Button>
          <p className="text-small text-muted">Your collateral is refunded when the circle finishes, as long as you never miss a payment.</p>
          <FeeNote c={c} pot={potSize(b)} />
        </div>
      )}
      {isMember && c.status === CircleStatus.Forming && m?.joined && (
        <p className="flex items-center gap-2 rounded-[14px] bg-primary-soft p-3 text-small text-jade-800 dark:text-jade-100">
          <Check className="size-4" /> You&apos;ve joined. Waiting for {c.members.length - c.joined_count} more.
        </p>
      )}
      {isCreator && c.status === CircleStatus.Forming && (
        <>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => setConfirmCancel(true)}>
            <Ban /> Cancel circle
          </Button>
          <Sheet
            open={confirmCancel}
            onOpenChange={setConfirmCancel}
            title={`Cancel ${c.name}?`}
            description="Use this if someone is never going to join. It can't be undone."
          >
            <p className="text-small text-ink-2">
              {joinedCount === 0
                ? "Nobody has joined yet, so there's no collateral to return."
                : `${joinedCount} ${joinedCount === 1 ? "member has" : "members have"} joined. Each gets their ${formatUnits(c.contribution)} USDC collateral back right away.`}
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirmCancel(false)}>
                Keep circle
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                disabled={busy}
                onClick={() => {
                  setConfirmCancel(false);
                  run(circleActions.cancel(c));
                }}
              >
                <Ban /> Cancel circle
              </Button>
            </div>
          </Sheet>
        </>
      )}
      {c.status === CircleStatus.Cancelled && (
        <p className="flex gap-2 rounded-[14px] bg-coral-500/10 p-3 text-small text-coral-700 dark:text-coral-500">
          <Ban className="size-4 shrink-0" />
          {m && m.held > BigInt(0) ? "This circle was cancelled before it started. Your collateral is set aside for you." : m?.joined ? "This circle was cancelled before it started. Your collateral was returned." : "This circle was cancelled before it started. Anyone who joined got their collateral back."}
        </p>
      )}
      {isMember && c.status === CircleStatus.Active && m?.joined && !m.paid_this_round && (
        <div className="space-y-3">
          {pokes.length > 0 && <PokeNote pokes={pokes} />}
          <Button size="lg" className="w-full" loading={busy} onClick={() => run(circleActions.contribute(c))}>
            <Coins /> Contribute {formatUnits(c.contribution)} USDC
          </Button>
        </div>
      )}
      {isMember && c.status === CircleStatus.Active && m?.paid_this_round && (
        <p className="flex items-center gap-2 rounded-[14px] bg-primary-soft p-3 text-small text-jade-800 dark:text-jade-100">
          <Check className="size-4" /> You&apos;ve paid round {c.round + 1}. Nice!
        </p>
      )}
      {money && money.repay > BigInt(0) && (
        <div className="space-y-2 rounded-[14px] border border-coral-500/40 bg-coral-500/8 p-3">
          <p className="flex gap-2 text-small text-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-coral-700 dark:text-coral-500" />
            <span>
              {money.debt > BigInt(0) ? (
                <>
                  You owe <strong className="num">{formatUnits(money.debt)} USDC</strong> for missed rounds your collateral couldn&apos;t cover.
                </>
              ) : (
                <>Your collateral was used to cover a missed round.</>
              )}{" "}
              {money.refill > BigInt(0) && <>Topping it back up ({formatUnits(money.refill)} USDC) protects you if you miss again. </>}
              {c.status === CircleStatus.Active && !m?.received_payout && <>If you don&apos;t, your own pot pays this first.</>}
            </span>
          </p>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => setConfirmRepay(true)}>
            <HandCoins /> {money.debt > BigInt(0) ? "Repay" : "Top up collateral"} {formatUnits(money.repay)} USDC
          </Button>
          <Sheet
            open={confirmRepay}
            onOpenChange={setConfirmRepay}
            title={money.debt > BigInt(0) ? "Repay what you owe" : "Top up your collateral"}
            description="Paid in full in one transaction."
          >
            <dl className="num space-y-1 text-small">
              {money.debt > BigInt(0) && (
                <div className="flex justify-between">
                  <dt className="font-sans text-ink-2">Debt → members whose pots were short</dt>
                  <dd>{formatUnits(money.debt)} USDC</dd>
                </div>
              )}
              {money.refill > BigInt(0) && (
                <div className="flex justify-between">
                  <dt className="font-sans text-ink-2">Collateral top-up (returned at the end)</dt>
                  <dd>{formatUnits(money.refill)} USDC</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-1 font-bold">
                <dt className="font-sans">Total</dt>
                <dd>{formatUnits(money.repay)} USDC</dd>
              </div>
            </dl>
            <Button
              size="lg"
              className="mt-5 w-full"
              disabled={busy}
              onClick={() => {
                setConfirmRepay(false);
                run(circleActions.repay(c, { debt: money.debt, refill: money.refill }));
              }}
            >
              <HandCoins /> Pay {formatUnits(money.repay)} USDC
            </Button>
          </Sheet>
        </div>
      )}

      {c.status === CircleStatus.Active && (
        <Tip content={payout.ok ? null : payout.reason}>
          <span className="block" tabIndex={payout.ok ? -1 : 0}>
            <Button
              size="lg"
              variant={payout.ok ? "gold" : "secondary"}
              className="w-full"
              disabled={!payout.ok || busy}
              onClick={() => run(circleActions.payout(b, recipient === me.address ? "You" : nameOf(recipient!)))}
            >
              <Crown /> Trigger payout
            </Button>
          </span>
        </Tip>
      )}
      {c.status === CircleStatus.Active && !payout.ok && (
        <p className="-mt-2 flex gap-1.5 text-small text-muted">
          <Info className="mt-0.5 size-4 shrink-0" /> {payout.reason}
        </p>
      )}

      {c.status === CircleStatus.Finished && isMember && money && (
        money.debt > BigInt(0) ? (
          <p className="flex gap-2 rounded-[14px] bg-surface-2 p-3 text-small text-ink-2">
            <Info className="size-4 shrink-0" /> Repay what you owe first, then you can claim your collateral.
          </p>
        ) : money.claimable > BigInt(0) ? (
          <div className="space-y-1">
            <Button
              size="lg"
              variant="gold"
              className="w-full"
              loading={busy}
              onClick={() => run(circleActions.claim(c, { collateral: money.collateral, share: money.share }))}
            >
              <Coins /> Claim {formatUnits(money.claimable)} USDC
            </Button>
            <p className="text-center text-small text-muted">
              {money.collateral > BigInt(0) && <>Collateral {formatUnits(money.collateral)}</>}
              {money.collateral > BigInt(0) && money.share > BigInt(0) && " + "}
              {money.share > BigInt(0) && <>your share of recovered shortfall {formatUnits(money.share)}</>}
            </p>
          </div>
        ) : m?.collateral_claimed || (m && m.shortfall_claimed > BigInt(0)) ? (
          <p className="flex gap-2 rounded-[14px] bg-primary-soft p-3 text-small text-jade-800 dark:text-jade-100">
            <Check className="mt-0.5 size-4 shrink-0" />
            <span>
              {claimedText(claimedCollateral, m.collateral_claimed, m.shortfall_claimed)} Circle complete!
              {m.pot_short > m.shortfall_claimed && " If late repayments come in, more of your shortfall share will show up here."}
            </span>
          </p>
        ) : (
          <p className="flex gap-2 rounded-[14px] bg-surface-2 p-3 text-small text-ink-2">
            <Info className="size-4 shrink-0" /> There&apos;s nothing left to claim.
          </p>
        )
      )}
      {!isMember && c.status !== CircleStatus.Cancelled && (
        <p className="flex gap-2 rounded-[14px] bg-sky-500/10 p-3 text-small text-sky-700 dark:text-sky-500">
          <Info className="size-4 shrink-0" /> You&apos;re not a member of this circle. Anyone can still trigger a payout when it&apos;s due.
        </p>
      )}
      {m?.joined && (
        <div className={cn("grid gap-2 border-t border-line pt-4 text-center", m.debt > BigInt(0) ? "grid-cols-4" : "grid-cols-3")}>
          <Stat label="On time" value={m.on_time} />
          <Stat label="Late" value={m.late} tone={m.late ? "coral" : undefined} />
          <Stat label="Collateral" value={toNumber(m.collateral_left).toLocaleString()} />
          {m.debt > BigInt(0) && <Stat label="Owes" value={toNumber(m.debt).toLocaleString()} tone="coral" />}
        </div>
      )}
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "coral" }) {
  return (
    <div>
      <p className={cn("num text-h3 font-semibold", tone === "coral" ? "text-coral-700 dark:text-coral-500" : "text-ink")}>{value}</p>
      <p className="label-micro text-muted">{label}</p>
    </div>
  );
}

function RoundsTimeline({ b }: { b: CircleBundle }) {
  const events = useEvents();
  const c = b.circle;
  const txFor = useMemo(() => {
    const map = new Map<number, string>();
    for (const e of events.data ?? []) {
      if (e.contract === "circle" && e.name === "Payout" && e.data.circle_id === c.id && e.data.round !== undefined) map.set(e.data.round, e.txHash);
    }
    return map;
  }, [events.data, c.id]);

  return (
    <Card>
      <ol className="relative space-y-1">
        {c.members.map((addr, i) => {
          const p = b.payouts.find((x) => x.round === i);
          const current = c.status === CircleStatus.Active && c.round === i;
          const tx = txFor.get(i);
          return (
            <li key={addr} className="flex items-center gap-3 py-2.5">
              <span
                className={cn(
                  "num flex size-8 shrink-0 items-center justify-center rounded-full text-small font-bold",
                  p ? "bg-gold-400 text-jade-950" : current ? "bg-primary text-primary-ink ring-4 ring-primary-soft-2" : "bg-surface-2 text-muted",
                )}
              >
                {p ? <Coins className="size-4" /> : i + 1}
              </span>
              <AddressChip address={addr} size={30} className="min-w-0 flex-1" sub={`Round ${i + 1}`} />
              <div className="text-right">
                {p ? (
                  <>
                    <Amount units={p.amount} size="sm" local={false} tone="gold" sign="+" />
                    <p className="text-[12px] text-muted">
                      {formatDate(p.time, true)}
                      {p.defaults > 0 && <span className="ml-1 text-coral-700 dark:text-coral-500">· {p.defaults} missed</span>}
                      {p.shortfall > BigInt(0) && <span className="ml-1 text-coral-700 dark:text-coral-500">· {formatUnits(p.shortfall)} short</span>}
                      {p.net !== p.amount && <span className="ml-1">· {formatUnits(p.net)} paid out</span>}
                      {p.held && <span className="ml-1">· set aside at payout</span>}
                      {tx && (
                        <a href={`${EXPERT_URL}/tx/${tx}`} target="_blank" rel="noreferrer" className="ml-1.5 inline-flex items-center gap-0.5 text-sky-700 hover:underline dark:text-sky-500">
                          tx <ExternalLink className="size-3" />
                        </a>
                      )}
                    </p>
                  </>
                ) : current ? (
                  <Chip tone="jade">This round</Chip>
                ) : (
                  <span className="text-small text-muted">{c.status === CircleStatus.Cancelled ? "Cancelled" : "Upcoming"}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function CircleActivity({ b, now }: { b: CircleBundle; now: number }) {
  const me = useMe()!;
  const events = useEvents();
  const items = useMemo(
    () => circleActivity(b.circle.id, events.data ?? [], { nameOf, now, circles: [b] }, me.address),
    [b, events.data, now, me.address],
  );
  return (
    <Card className="py-2">
      {events.isLoading ? (
        <div className="space-y-3 py-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : (
        <ActivityFeed items={items} now={now} limit={10} empty="Nothing has happened in this circle yet." />
      )}
    </Card>
  );
}

function MembersTab({ b, targets, onPoke }: { b: CircleBundle; targets: string[]; onPoke: (address: string) => void }) {
  return (
    <Card>
      <ul className="divide-y divide-line">
        {b.circle.members.map((addr) => {
          const m = b.members[addr];
          const total = (m?.on_time ?? 0) + (m?.late ?? 0);
          const rate = total ? (m.on_time / total) * 100 : null;
          return (
            <li key={addr} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
              <AddressChip address={addr} size={32} className="sm:w-56" />
              <div className="flex-1">
                <div className="flex items-center justify-between text-small">
                  <span className="text-ink-2">
                    {rate === null ? "No payments yet" : `${m.on_time} on time · ${m.late} late`}
                  </span>
                  <span className="num font-semibold">{rate === null ? "—" : `${Math.round(rate)}%`}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label="On-time rate" aria-valuenow={rate ?? 0} aria-valuemin={0} aria-valuemax={100}>
                  <div className={cn("h-full rounded-full transition-all", rate !== null && rate < 100 ? "bg-amber-500" : "bg-primary")} style={{ width: `${rate ?? 0}%` }} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!m?.joined && <Chip tone="sky">Not joined</Chip>}
                {m?.defaulted && <Chip tone="coral" icon={<TriangleAlert />}>Missed a round</Chip>}
                {m && m.debt > BigInt(0) && <Chip tone="coral">Owes {formatUnits(m.debt, 0)}</Chip>}
                {m && m.pot_short > BigInt(0) && <Chip tone="amber">Pot {formatUnits(m.pot_short, 0)} short</Chip>}
                {m?.received_payout && <Chip tone="gold" icon={<Coins />}>Paid out</Chip>}
                {targets.includes(addr) && (
                  <Button size="sm" variant="soft" onClick={() => onPoke(addr)}>
                    <Pointer /> Poke
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** The circle's payout fee, shown before anyone joins. */
function FeeNote({ c, pot }: { c: CircleBundle["circle"]; pot: bigint }) {
  if (!(c.fee_bps > 0)) return null; // also when an older contract has no fee_bps
  return (
    <p className="text-small text-muted">
      StackUp keeps <span className="num font-semibold text-ink">{bpsLabel(c.fee_bps)}</span> of each pot (
      <span className="num">{formatUnits(payoutFee(pot, c.fee_bps))} USDC</span> on a full pot). It&apos;s fixed in the contract
      and shown in the circle rules.
    </p>
  );
}

function RulesTab({ b }: { b: CircleBundle }) {
  const c = b.circle;
  const amt = formatUnits(c.contribution);
  const rules = [
    `Each member locks ${amt} USDC as collateral to join. The circle starts when all ${c.members.length} have joined.`,
    `Every ${periodLabel(Number(c.period_secs))}, each member pays ${amt} USDC. The pot of ${formatUnits(potSize(b))} USDC goes to the member whose turn it is.`,
    c.fee_bps > 0
      ? `StackUp keeps ${bpsLabel(c.fee_bps)} of each pot as its fee (${formatUnits(payoutFee(potSize(b), c.fee_bps))} USDC on a full pot), paid to StackUp's treasury when the pot is paid out. The rate was fixed when this circle was created and can't change.`
      : "StackUp takes no fee from this circle's payouts.",
    "Anyone can trigger the payout once everyone has paid or the round deadline has passed.",
    "If someone misses a payment, their collateral covers it and the miss stays on their record. Once their collateral is used up, further misses become debt and that round's pot is short.",
    "When it's your turn, your pot first pays off any debt you have, then tops your collateral back up; you receive the rest. You can also repay at any time.",
    "Members can poke anyone who hasn't paid yet with a friendly preset message, once per round. Pokes are public and never move money.",
    "When the circle finishes, members without debt get their collateral back, and members whose pots were short share whatever debt was repaid.",
  ];
  return (
    <Card>
      <ol className="space-y-3">
        {rules.map((r, i) => (
          <li key={i} className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <span className="text-ink">{r}</span>
          </li>
        ))}
      </ol>
      <details className="mt-5 rounded-[12px] bg-surface-2 p-3 text-small">
        <summary className="cursor-pointer font-semibold text-ink-2">Details</summary>
        <p className="mt-2 text-ink-2">
          Enforced by a Soroban smart contract on Stellar testnet:{" "}
          <a className="num break-all text-sky-700 hover:underline dark:text-sky-500" href={`${EXPERT_URL}/contract/${CIRCLE_CONTRACT_ID}`} target="_blank" rel="noreferrer">
            {CIRCLE_CONTRACT_ID}
          </a>{" "}
          · circle #{c.id}
        </p>
      </details>
    </Card>
  );
}

function claimedText(collateral: bigint | null, collateralClaimed: boolean, share: bigint): string {
  const zero = BigInt(0);
  const coll = !collateralClaimed ? "" : collateral !== null && collateral > zero ? `${formatUnits(collateral)} USDC collateral` : collateral === null ? "your collateral" : "";
  const sh = share > zero ? `${formatUnits(share)} USDC shortfall share` : "";
  if (coll && sh) return `Claimed ${coll} + ${sh}.`;
  if (coll) return collateral === null ? "Collateral returned." : `Claimed ${coll}.`;
  if (sh) return `Claimed ${sh}.`;
  return "Nothing left to claim.";
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="aspect-square max-h-[440px] w-full rounded-[20px]" />
        <Skeleton className="h-80 rounded-[20px]" />
      </div>
    </div>
  );
}
