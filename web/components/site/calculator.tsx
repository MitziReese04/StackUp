"use client";

import { CalendarClock, Coins, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { Slider } from "@/components/ui/misc";
import { bpsLabel } from "@/lib/circle-utils";
import { formatNumber } from "@/lib/format";
import { useCircleFee } from "@/lib/queries";
import { RateTag } from "@/components/rate-tag";
import { CURRENCIES, type Currency, formatLocal } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { cn } from "@/lib/utils";
import { TryDemoButton } from "./cta";

const PERIODS = [
  { id: "week", label: "Weekly", days: 7, noun: "week" },
  { id: "2weeks", label: "Every 2 weeks", days: 14, noun: "2 weeks" },
  { id: "month", label: "Monthly", days: 30, noun: "month" },
] as const;

/** Circle maths, computed exactly the way the contract does it (including StackUp's payout fee, read from the contract). */
export function CircleCalculator() {
  const [members, setMembers] = useState(6);
  const [contribution, setContribution] = useState(50);
  const [periodId, setPeriodId] = useState<(typeof PERIODS)[number]["id"]>("month");
  const [currency, setCurrency] = useState<Currency>("PHP");
  const { rates } = useRates();

  const period = PERIODS.find((p) => p.id === periodId)!;
  const feeBps = useCircleFee().data?.fee_bps ?? 0;
  const gross = members * contribution;
  const fee = Math.floor(gross * feeBps) / 10_000;
  const pot = gross - fee;
  const totalDays = members * period.days;
  const durationLabel =
    period.id === "month" ? `${members} months` : `${formatNumber(totalDays / 7, 0)} weeks`;

  return (
    <div className="grid overflow-hidden rounded-[24px] border border-line bg-surface shadow-card lg:grid-cols-[1.1fr_1fr]">
      <div className="space-y-7 p-6 sm:p-8">
        <div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-heading">
              Members
            </span>
            <span className="num text-h3 font-semibold text-heading">{members}</span>
          </div>
          <Slider
            className="mt-3"
            aria-label="Members"
            min={2}
            max={12}
            step={1}
            value={[members]}
            onValueChange={([v]) => setMembers(v)}
          />
          <p className="mt-1.5 text-small text-muted">2 to 12 people, as the contract allows.</p>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="font-semibold text-heading">
              Each person pays
            </span>
            <span className="num text-h3 font-semibold text-heading">
              {contribution} <span className="text-small text-muted">USDC</span>
            </span>
          </div>
          <Slider
            className="mt-3"
            aria-label="Contribution per person in USDC"
            min={10}
            max={500}
            step={10}
            value={[contribution]}
            onValueChange={([v]) => setContribution(v)}
          />
        </div>

        <fieldset>
          <legend className="font-semibold text-heading">How often</legend>
          <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === periodId}
                onClick={() => setPeriodId(p.id)}
                className={cn(
                  "rounded-[12px] border px-2 py-2.5 text-small font-semibold transition-colors",
                  p.id === periodId
                    ? "border-primary bg-primary-soft text-primary dark:text-jade-200"
                    : "border-line text-ink-2 hover:bg-surface-2",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        <label className="flex items-center justify-between gap-3">
          <span className="font-semibold text-heading">Show local currency</span>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            className="rounded-[12px] border border-line bg-surface px-3 py-2 text-small font-semibold text-ink"
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="relative bg-jade-900 p-6 text-white sm:p-8">
        <div className="dots-map absolute inset-0 opacity-60" aria-hidden />
        <div className="relative">
          <p className="label-micro text-lime-300">Your payout</p>
          <p className="mt-2 text-[44px] leading-[48px] font-bold" aria-live="polite">
            <span className="num">{formatNumber(pot, pot % 1 ? 2 : 0)}</span> <span className="text-h3 text-white/70">USDC</span>
          </p>
          <p className="num mt-1 text-small text-white/70">
            ≈ {formatLocal(pot, currency, rates)} <RateTag currency={currency} parens className="text-white/50 hover:text-white" />
          </p>

          <ul className="mt-7 space-y-4">
            <li className="flex gap-3">
              <Coins className="mt-0.5 size-5 shrink-0 text-gold-400" aria-hidden />
              <span className="text-white/85">
                Everyone pays <b className="num text-white">{contribution} USDC</b> every {period.noun} and receives
                the full pot <b className="text-white">once</b>.
              </span>
            </li>
            {feeBps > 0 && (
              <li className="flex gap-3">
                <Coins className="mt-0.5 size-5 shrink-0 text-white/50" aria-hidden />
                <span className="text-white/85">
                  Pot <b className="num text-white">{formatNumber(gross)} USDC</b>, less StackUp&apos;s{" "}
                  <b className="num text-white">{bpsLabel(feeBps)}</b> fee ({formatNumber(fee)} USDC). That&apos;s all StackUp
                  charges on a circle.
                </span>
              </li>
            )}
            <li className="flex gap-3">
              <ShieldCheck className="mt-0.5 size-5 shrink-0 text-lime-300" aria-hidden />
              <span className="text-white/85">
                Collateral: <b className="num text-white">{contribution} USDC</b>, refunded at the end if you never miss a
                payment.
              </span>
            </li>
            <li className="flex gap-3">
              <CalendarClock className="mt-0.5 size-5 shrink-0 text-lime-300" aria-hidden />
              <span className="text-white/85">
                The circle runs <b className="text-white">{durationLabel}</b>: {members} rounds, one payout each.
              </span>
            </li>
            <li className="flex gap-3">
              <Users className="mt-0.5 size-5 shrink-0 text-lime-300" aria-hidden />
              <span className="text-white/85">
                Members can live anywhere. Each contribution settles in about 5 seconds, with a Stellar network fee of a fraction of a cent.
              </span>
            </li>
          </ul>

          <TryDemoButton to="/circles/new" className="mt-8 w-full sm:w-auto">
            Start a circle like this
          </TryDemoButton>
        </div>
      </div>
    </div>
  );
}
