"use client";

import { BadgeCheck, Lock, QrCode, ShieldCheck, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { CircleRing, type Seat } from "@/components/circle-ring";
import { LogoMark } from "@/components/logo";
import { ProgressRing } from "@/components/progress-ring";

const UNIT = BigInt(10_000_000);
const PREVIEW = ["Alice", "Bob", "Carol", "Dave", "Eve", "Fay"];

/** Animated circle: members pay in one by one, the pot fills, then resets. */
export function CirclePreview({ framed = true }: { framed?: boolean }) {
  const [step, setStep] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s >= 7 ? 0 : s + 1)), 1400);
    return () => clearInterval(id);
  }, []);
  const paid = Math.min(step, 6);
  const seats: Seat[] = PREVIEW.map((name, i) => ({
    address: `GPREVIEW${name.toUpperCase()}`,
    name,
    state: i < paid ? "paid" : "unpaid",
    isRecipient: i === 2,
  }));
  const ring = (
    <div className="rounded-[22px] bg-[#FAFCFB] p-3">
      <CircleRing
        seats={seats}
        pot={BigInt(paid) * BigInt(50) * UNIT}
        potMax={BigInt(300) * UNIT}
        secondsLeft={Math.max(0, 42 - step * 5)}
        periodSecs={60}
      />
    </div>
  );
  if (!framed) return ring;
  return (
    <div className="relative mx-auto w-full max-w-[380px] rounded-[28px] bg-white/[0.06] p-5 ring-1 ring-white/10 backdrop-blur">
      <div className="mb-3 flex items-center justify-between text-small text-white/80">
        <span className="font-semibold text-white">Barkada Circle</span>
        <span className="rounded-full bg-lime-300 px-2 py-0.5 text-[11px] font-bold text-jade-900">Round 3 of 6</span>
      </div>
      {ring}
      <p className="mt-3 text-center text-small text-white/75">
        Everyone pays 50 · the crowned member gets the <span className="font-semibold text-gold-400">300 USDC</span> pot, less 0.5%
      </p>
    </div>
  );
}

export function VaultPreview() {
  return (
    <div className="mx-auto w-full max-w-[400px] space-y-3">
      <div className="rounded-[20px] border border-line bg-surface p-5 shadow-card">
        <div className="flex items-center gap-4">
          <ProgressRing value={62} size={88} stroke={9} label="Tuition goal 62% funded">
            <span className="text-[30px]" aria-hidden>
              🎓
            </span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="font-semibold text-heading">Alice&apos;s Tuition</p>
            <p className="num mt-0.5 text-h3 font-semibold text-ink">
              1,240.00 <span className="text-small text-muted">/ 2,000 USDC</span>
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-0.5 text-small font-semibold text-primary dark:text-jade-200">
              <Lock className="size-3.5" aria-hidden /> Unlocks 1 Jun 2027
            </p>
          </div>
        </div>
      </div>
      {[
        { who: "Tita Ana", flag: "🇨🇭", memo: "Para sa tuition mo 💚", amt: "100.00" },
        { who: "Dave", flag: "🇦🇪", memo: "Good luck this semester!", amt: "75.00" },
      ].map((d) => (
        <div key={d.who} className="flex items-start gap-3 rounded-[18px] border border-line bg-surface p-4 shadow-card">
          <span className="text-[22px] leading-none" aria-hidden>
            {d.flag}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-small font-semibold text-heading">{d.who}</span>
              <span className="num text-small font-semibold text-jade-600 dark:text-jade-300">+{d.amt} USDC</span>
            </div>
            <p className="mt-1.5 inline-block rounded-[14px] rounded-tl-[4px] bg-surface-2 px-3 py-1.5 text-small text-ink-2">
              {d.memo}
            </p>
          </div>
        </div>
      ))}
      <div className="flex items-center gap-3 rounded-[18px] border border-line bg-surface p-4 shadow-card">
        <ShieldCheck className="size-5 text-primary" aria-hidden />
        <span className="flex-1 text-small text-ink-2">Guardians approved the emergency</span>
        <span className="num text-small font-semibold text-heading">2 of 3</span>
      </div>
    </div>
  );
}

export function ProofPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[400px] overflow-hidden rounded-[20px] border-2 border-jade-600/40 bg-paper p-6 text-n-900 shadow-lift">
      <LogoMark size={180} className="pointer-events-none absolute -right-10 -bottom-10 opacity-[0.06]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="label-micro text-jade-700">Proof of Savings</p>
          <p className="mt-1 text-h3 font-semibold text-jade-800">Alice · Manila 🇵🇭</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-jade-800 px-2.5 py-1 text-[11px] font-bold text-lime-300">
          <BadgeCheck className="size-3.5" aria-hidden /> Verified on Stellar
        </span>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-4">
        {[
          ["Total saved", "3,450.00"],
          ["Circles completed", "4"],
          ["On-time rate", "100%"],
          ["Saving since", "Mar 2026"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[14px] bg-jade-50 p-3">
            <dt className="label-micro text-n-500">{k}</dt>
            <dd className="num mt-1 text-h3 font-semibold text-jade-800">{v}</dd>
          </div>
        ))}
      </dl>
      <svg viewBox="0 0 300 70" className="mt-5 w-full" aria-hidden>
        <defs>
          <linearGradient id="proof-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#169467" stopOpacity="0.35" />
            <stop offset="1" stopColor="#169467" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 62 L40 56 L80 50 L120 44 L160 36 L200 30 L240 18 L300 8 L300 70 L0 70Z" fill="url(#proof-fill)" />
        <path d="M0 62 L40 56 L80 50 L120 44 L160 36 L200 30 L240 18 L300 8" fill="none" stroke="#0E7C5A" strokeWidth="2.5" />
      </svg>
    </div>
  );
}

export function SpendPreview() {
  return (
    <div className="mx-auto w-full max-w-[400px] rounded-[20px] border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-[12px] bg-primary-soft text-primary">
          <QrCode className="size-6" aria-hidden />
        </span>
        <div>
          <p className="font-semibold text-heading">Aling Nena&apos;s Sari-Sari</p>
          <p className="text-small text-muted">GCash · ••••••4567 · QR Ph 🇵🇭</p>
        </div>
      </div>
      <p className="num mt-5 text-display font-bold text-heading">₱1,500.00</p>
      <dl className="mt-4 space-y-2 text-small">
        {[
          ["Rate", "1 USDC = ₱58.40"],
          ["Gaian fee", "₱15.00"],
          ["StackUp fee", "0.13 USDC"],
          ["You pay", "26.07 USDC"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt className="text-ink-2">{k}</dt>
            <dd className="num font-semibold text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex items-center justify-between rounded-[12px] bg-surface-2 px-3 py-2.5 text-small">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-2">
          <Timer className="size-4" aria-hidden /> Quote valid
        </span>
        <span className="num font-semibold text-heading">0:24</span>
      </div>
    </div>
  );
}
