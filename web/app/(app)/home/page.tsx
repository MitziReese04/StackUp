"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock, Coins, Crown, HandCoins, Plus, ShieldCheck, TriangleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { CountUp } from "@/components/amount";
import { ActivityRow, CircleCard, VaultCard } from "@/components/cards";
import { EmptyState } from "@/components/empty-state";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { CardSkeleton, Skeleton } from "@/components/ui/misc";
import { circleActions, vaultActions } from "@/lib/actions";
import { canPayout, memberMoney, useNow } from "@/lib/circle-utils";
import { knownName } from "@/lib/config";
import { formatCountdown, formatUnits, shortAddress } from "@/lib/format";
import { CircleStatus, useAllVaults, useEvents, useMyCircles, useMyVaults } from "@/lib/queries";
import { RateTag } from "@/components/rate-tag";
import { formatLocal } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { activityFor } from "@/lib/activity";
import { savingsSeries, totalsFor } from "@/lib/savings";
import { pokesFor, type Poke } from "@/lib/poke";
import { useApp, useMe } from "@/lib/store";
import { purposeOf, safePay } from "@/lib/safe-pay";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

const nameOf = (a: string) => knownName(a)?.name ?? shortAddress(a);

export default function HomePage() {
  const me = useMe()!;
  const [allAlerts, setAllAlerts] = useState(false);
  const now = useNow();
  const currency = useApp((s) => s.currency);
  const { rates } = useRates();
  const { run, busy } = useTx();
  const circles = useMyCircles(me.address);
  const vaults = useMyVaults(me.address);
  const allVaults = useAllVaults();
  const events = useEvents();
  // Safe Pay escrows waiting on this persona (Trustless Work). Silent if it's not set up or down.
  const escrows = useQuery({
    queryKey: ["safe-pay", me.address],
    queryFn: () => safePay.overview(me.address),
    refetchInterval: 30_000,
    retry: false,
  });

  const totals = useMemo(
    () => totalsFor(me.address, circles.data ?? [], vaults.data ?? []),
    [me.address, circles.data, vaults.data],
  );
  const ownedIds = useMemo(() => new Set((vaults.data ?? []).map((v) => v.id)), [vaults.data]);
  const series = useMemo(
    () => savingsSeries(me.address, events.data ?? [], ownedIds),
    [me.address, events.data, ownedIds],
  );
  const vaultMap = useMemo(() => new Map((allVaults.data ?? []).map((v) => [v.id, v])), [allVaults.data]);
  const activity = useMemo(
    () => activityFor(me.address, events.data ?? [], { nameOf, now, vaultsById: vaultMap, circles: circles.data }).slice(0, 8),
    [me.address, events.data, vaultMap, circles.data, now],
  );

  // "Your turn" alerts
  const alerts = useMemo(() => {
    const list: Array<{ key: string; node: React.ReactNode }> = [];
    for (const b of circles.data ?? []) {
      const c = b.circle;
      const m = b.members[me.address];
      if (!m) continue;
      if (c.status === CircleStatus.Forming && !m.joined) {
        list.push({
          key: `join-${c.id}`,
          node: (
            <AlertCard
              icon={<UserPlus />}
              badge="Invitation"
              title={`Join ${c.name} #${c.id}`}
              text={`Lock ${Number(c.contribution) / 1e7} USDC collateral to take your seat.`}
              action={<Button size="sm" disabled={busy} onClick={() => run(circleActions.join(c))}>Join</Button>}
            />
          ),
        });
      }
      if (c.status === CircleStatus.Active && m.joined && !m.paid_this_round) {
        const left = Number(c.round_deadline) - now;
        const pokes = pokesFor(c, me.address, events.data ?? []);
        const due = `Round ${c.round + 1} of ${c.members.length} · ${Number(c.contribution) / 1e7} USDC`;
        // Payments someone poked you about come first.
        list[pokes.length ? "unshift" : "push"]({
          key: `pay-${c.id}`,
          node: (
            <AlertCard
              icon={<Clock />}
              badge={left > 0 ? `Contribution due in ${formatCountdown(left)}` : "Overdue — pay now"}
              badgeTone={left > 0 ? "lime" : "coral"}
              title={`${c.name} #${c.id}`}
              text={due}
              note={pokes.length > 0 && <PokeNote pokes={pokes} />}
              action={<Button size="sm" disabled={busy} onClick={() => run(circleActions.contribute(c))}>Pay</Button>}
            />
          ),
        });
      }
      if (c.status === CircleStatus.Active && canPayout(b, now).ok) {
        const rec = c.members[c.round];
        list.push({
          key: `payout-${c.id}`,
          node: (
            <AlertCard
              icon={<Crown />}
              badge="Payout ready"
              badgeTone="gold"
              title={`${c.name} #${c.id}: pot is ready for ${rec === me.address ? "you" : nameOf(rec)}`}
              text="Anyone can trigger the payout once the round is complete."
              action={
                <Button size="sm" variant="gold" disabled={busy} onClick={() => run(circleActions.payout(b, nameOf(rec)))}>
                  Pay out
                </Button>
              }
            />
          ),
        });
      }
      if (m.held > BigInt(0)) {
        list.push({
          key: `held-${c.id}`,
          node: (
            <AlertCard
              icon={<HandCoins />}
              badge="Set aside for you"
              badgeTone="gold"
              title={`Collect ${formatUnits(m.held)} USDC from ${c.name} #${c.id}`}
              text="Your account couldn't receive USDC when it was sent."
              action={<Button size="sm" variant="gold" disabled={busy} onClick={() => run(circleActions.claimHeld(c, m.held))}>Collect</Button>}
            />
          ),
        });
      }
      const money = memberMoney(b, me.address);
      if (money && money.debt > BigInt(0)) {
        list.push({
          key: `repay-${c.id}`,
          node: (
            <AlertCard
              icon={<TriangleAlert />}
              badge="You owe"
              badgeTone="coral"
              title={`Repay ${formatUnits(money.debt)} USDC to ${c.name} #${c.id}`}
              text={
                money.refill > BigInt(0)
                  ? `Missed rounds your collateral couldn't cover, plus ${formatUnits(money.refill)} USDC to top your collateral back up.`
                  : "Missed rounds your collateral couldn't cover. It goes to the members whose pots were short."
              }
              action={
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(circleActions.repay(c, { debt: money.debt, refill: money.refill }))}>
                  Repay
                </Button>
              }
            />
          ),
        });
      }
      if (c.status === CircleStatus.Finished && money && money.claimable > BigInt(0)) {
        list.push({
          key: `claim-${c.id}`,
          node: (
            <AlertCard
              icon={<Coins />}
              badge="Circle complete"
              badgeTone="gold"
              title={`Claim ${formatUnits(money.claimable)} USDC from ${c.name} #${c.id}`}
              text={
                money.share > BigInt(0)
                  ? money.collateral > BigInt(0)
                    ? "Your collateral plus your share of repaid shortfall."
                    : "Your share of shortfall that was repaid after the circle ended."
                  : "Your collateral comes back now that the circle is done. 💚"
              }
              action={<Button size="sm" disabled={busy} onClick={() => run(circleActions.claim(c, { collateral: money.collateral, share: money.share }))}>Claim</Button>}
            />
          ),
        });
      }
    }
    for (const v of allVaults.data ?? []) {
      if (v.guardians.includes(me.address) && v.emergency_requested && !v.emergency_approved && !v.approvals.includes(me.address)) {
        list.push({
          key: `guard-${v.id}`,
          node: (
            <AlertCard
              icon={<ShieldCheck />}
              badge="Guardian request"
              badgeTone="amber"
              title={`${nameOf(v.owner)} asks to unlock ${v.icon} ${v.name} #${v.id}`}
              text={v.emergency_reason ? `“${v.emergency_reason}” · ${v.approvals.length}/${v.threshold} approved` : `${v.approvals.length}/${v.threshold} approved`}
              action={<Button size="sm" disabled={busy} onClick={() => run(vaultActions.approve(v))}>Approve</Button>}
            />
          ),
        });
      }
    }
    const o = escrows.data;
    for (const e of o?.escrows ?? []) {
      const isPayee = e.payee === me.address;
      const mine = isPayee ? e.status === "funded" : e.payer === me.address && (e.status === "marked" || e.status === "approved");
      if (!mine) continue;
      const p = purposeOf(e.purpose);
      list.push({
        key: `safe-pay-${e.contractId}`,
        node: (
          <AlertCard
            icon={<ShieldCheck />}
            badge={`Safe Pay · ${p.label}`}
            title={isPayee ? `Confirm “${e.milestone.description}” for ${nameOf(e.payer)}` : `Release your payment to ${e.payeeName}`}
            text={
              isPayee
                ? `${Number(e.amount).toLocaleString("en-US")} USDC is waiting in escrow for you.`
                : `${e.payeeName} confirmed: ${e.milestone.description}. ${Number(e.payeeGets).toLocaleString("en-US", { maximumFractionDigits: 7 })} USDC goes to them after the 0.3% Trustless Work fee.`
            }
            action={
              <Button size="sm" asChild>
                <Link href="/safe-pay">{isPayee ? "Confirm" : "Release"}</Link>
              </Button>
            }
          />
        ),
      });
    }
    return list;
  }, [circles.data, allVaults.data, escrows.data, events.data, me.address, now, busy, run]);

  const loading = circles.isLoading || vaults.isLoading;
  const hasStuff = (circles.data?.length ?? 0) + (vaults.data?.length ?? 0) > 0;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-ink-2">{greeting()},</p>
        <h1 className="text-h1 font-bold text-heading">
          {me.name} <span aria-hidden>{me.flag}</span>
        </h1>
        <p className="text-small text-muted">{me.city}</p>
      </header>

      <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-jade-600 to-jade-700 p-6 text-white shadow-card">
          <div className="dots-map absolute inset-0 opacity-40" aria-hidden />
          <div className="relative">
            <p className="label-micro text-white/75">Total saved</p>
            {loading ? (
              <Skeleton className="mt-2 h-12 w-48 !bg-white/20 !bg-none" />
            ) : (
              <p className="mt-1 flex items-baseline gap-2">
                <CountUp value={totals.totalSaved} className="text-display font-bold" />
                <span className="text-body font-semibold text-white/70">USDC</span>
              </p>
            )}
            {(currency !== "USD" || rates.USD.source === "reflector") && (
              <p className="num text-small text-white/70">
                ≈ {formatLocal(totals.totalSaved, currency, rates)} <RateTag currency={currency} className="hover:text-white" />
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-small text-white/85">
              <span>
                In vaults <span className="num font-semibold text-white">{totals.vaultBalance.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
              </span>
              <span>
                Paid into circles <span className="num font-semibold text-white">{totals.circleContributed.toLocaleString("en-US", { maximumFractionDigits: 2 })}</span>
              </span>
            </div>
            <div className="mt-4 h-16" aria-label="Savings over time">
              {series.length > 1 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#C6F36B" stopOpacity={0.55} />
                        <stop offset="100%" stopColor="#C6F36B" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="value" stroke="#C6F36B" strokeWidth={2} fill="url(#spark)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <p className="pt-5 text-small text-white/60">Your savings chart appears after your first deposits.</p>
              )}
            </div>
          </div>
        </div>

        <div>
          <SectionTitle>Your turn</SectionTitle>
          <div className="space-y-3">
            {loading ? (
              <>
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </>
            ) : alerts.length ? (
              <>
                {(allAlerts ? alerts : alerts.slice(0, 4)).map((a) => (
                  <div key={a.key}>{a.node}</div>
                ))}
                {alerts.length > 4 && (
                  <Button variant="ghost" size="sm" onClick={() => setAllAlerts((v) => !v)}>
                    {allAlerts ? "Show fewer" : `Show ${alerts.length - 4} more`}
                  </Button>
                )}
              </>
            ) : (
              <Card className="flex items-center gap-3 p-5">
                <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <HandCoins className="size-5" />
                </span>
                <p className="text-ink-2">You&apos;re all caught up. Nothing due right now.</p>
              </Card>
            )}
          </div>
        </div>
      </section>

      {!loading && !hasStuff ? (
        <EmptyState
          art="circle"
          title="Start your first circle"
          text="Save with friends and family — or lock money toward a goal. The contract keeps everyone honest."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild>
                <Link href="/circles/new">
                  <Plus /> New circle
                </Link>
              </Button>
              <Button variant="secondary" asChild>
                <Link href="/vaults/new">New goal vault</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <section>
          <SectionTitle action={<Link href="/circles" className="text-small font-semibold text-primary hover:underline">See all</Link>}>
            Circles & vaults
          </SectionTitle>
          <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
            {loading
              ? [0, 1, 2].map((i) => <CardSkeleton key={i} className="w-[240px] shrink-0" />)
              : [
                  ...(circles.data ?? []).filter((b) => b.circle.status === CircleStatus.Forming || b.circle.status === CircleStatus.Active).map((b) => (
                    <CircleCard key={`c${b.circle.id}`} b={b} now={now} mini />
                  )),
                  ...(vaults.data ?? []).map((v) => <VaultCard key={`v${v.id}`} v={v} now={now} mini />),
                ]}
          </div>
        </section>
      )}

      <section>
        <SectionTitle>Recent activity</SectionTitle>
        <Card className="py-2">
          {events.isLoading ? (
            <div className="space-y-3 py-3">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : activity.length ? (
            <ul className="divide-y divide-line">
              {activity.map((a) => (
                <ActivityRow key={a.id} a={a} now={now} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-ink-2">No activity yet. Your deposits and payouts will show up here.</p>
          )}
        </Card>
      </section>
    </div>
  );
}

function PokeNote({ pokes }: { pokes: Poke[] }) {
  const [p, ...rest] = pokes;
  return (
    <p className="mt-2 rounded-[12px] bg-lime-300/30 px-3 py-2 text-small text-ink">
      <strong>
        {nameOf(p.from)}
        {rest.length > 0 && ` and ${rest.length} other${rest.length === 1 ? "" : "s"}`} poked you:
      </strong>{" "}
      {p.message}
    </p>
  );
}

function AlertCard({
  icon,
  badge,
  badgeTone = "lime",
  title,
  text,
  note,
  action,
}: {
  icon: React.ReactNode;
  badge: string;
  badgeTone?: "lime" | "gold" | "coral" | "amber";
  title: string;
  text: string;
  note?: React.ReactNode;
  action: React.ReactNode;
}) {
  const tone = {
    lime: "bg-lime-300 text-jade-900",
    gold: "bg-gold-400 text-jade-950",
    coral: "bg-coral-500 text-white",
    amber: "bg-amber-500 text-jade-950",
  }[badgeTone];
  return (
    <Card className="flex items-center gap-3 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary [&_svg]:size-5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <span className={`num inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>{badge}</span>
        <p className="mt-1 truncate font-semibold text-ink">{title}</p>
        <p className="truncate text-small text-muted">{text}</p>
        {note}
      </div>
      {action}
    </Card>
  );
}
