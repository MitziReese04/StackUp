"use client";

import { motion } from "framer-motion";
import { Check, Clock, Crown, TriangleAlert } from "lucide-react";
import { knownName } from "@/lib/config";
import { formatCountdown, toNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CountUp } from "./amount";
import { Avatar } from "./avatar";

export type SeatState = "paid" | "unpaid" | "defaulted" | "waiting";

export interface Seat {
  address: string;
  state: SeatState;
  isRecipient: boolean;
  received?: boolean;
  /** Display name for addresses that aren't known personas (e.g. illustrations). */
  name?: string;
}

const VB = 340;
const C = VB / 2;
const R_SEATS = 122;
const R_TIMER = 160;
const R_POT = 70;

/**
 * The signature StackUp visual. Members sit evenly around the ring; the current recipient
 * glows gold with a crown; the pot in the middle fills like liquid as contributions arrive;
 * the outer ring counts down the time left in the round.
 */
export function CircleRing({
  seats,
  pot,
  potMax,
  secondsLeft,
  periodSecs,
  centerLabel = "in the pot",
  compact,
  pokeable,
  onPoke,
  className,
}: {
  seats: Seat[];
  pot: bigint;
  potMax: bigint;
  secondsLeft?: number;
  periodSecs?: number;
  centerLabel?: string;
  compact?: boolean;
  /** Seats that can be tapped to send a reminder. */
  pokeable?: string[];
  onPoke?: (address: string) => void;
  className?: string;
}) {
  const fill = potMax > BigInt(0) ? Math.min(1, toNumber(pot) / toNumber(potMax)) : 0;
  const timerFrac =
    secondsLeft !== undefined && periodSecs ? Math.max(0, Math.min(1, secondsLeft / periodSecs)) : undefined;
  const timerC = 2 * Math.PI * R_TIMER;
  const overdue = secondsLeft !== undefined && secondsLeft <= 0;
  const soon = secondsLeft !== undefined && periodSecs !== undefined && secondsLeft > 0 && secondsLeft < periodSecs * 0.25;
  const potTop = C + R_POT - fill * R_POT * 2;
  const n = seats.length;
  const seatSize = compact ? 13 : n > 8 ? 13 : 15.5; // % of the container width

  return (
    <div className={cn("relative mx-auto aspect-square w-full", compact ? "max-w-[180px]" : "max-w-[360px]", className)}>
      <svg viewBox={`0 0 ${VB} ${VB}`} className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <clipPath id="pot-clip">
            <circle cx={C} cy={C} r={R_POT} />
          </clipPath>
          <linearGradient id="liquid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6FC9A0" />
            <stop offset="100%" stopColor="#0E7C5A" />
          </linearGradient>
          <radialGradient id="gold-glow">
            <stop offset="0%" stopColor="#F5B83D" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#F5B83D" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* countdown ring */}
        {timerFrac !== undefined && (
          <>
            <circle cx={C} cy={C} r={R_TIMER} fill="none" stroke="var(--line)" strokeWidth="5" />
            <motion.circle
              cx={C}
              cy={C}
              r={R_TIMER}
              fill="none"
              stroke={overdue ? "#E5534B" : soon ? "#E8961E" : "var(--primary)"}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={timerC}
              animate={{ strokeDashoffset: timerC * (1 - timerFrac) }}
              transition={{ duration: 1, ease: "linear" }}
              transform={`rotate(-90 ${C} ${C})`}
            />
          </>
        )}

        {/* seat ring */}
        <circle cx={C} cy={C} r={R_SEATS} fill="none" stroke="var(--primary-soft-2)" strokeWidth="10" />
        <circle cx={C} cy={C} r={R_SEATS} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="2 7" opacity="0.6" />

        {/* pot */}
        <circle cx={C} cy={C} r={R_POT + 6} fill="var(--surface)" stroke="var(--primary-soft-2)" strokeWidth="2" />
        <g clipPath="url(#pot-clip)">
          <rect x={C - R_POT} y={C - R_POT} width={R_POT * 2} height={R_POT * 2} fill="var(--primary-soft)" />
          <motion.g initial={false} animate={{ y: potTop - (C - R_POT) }} transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}>
            <g className="animate-wave" style={{ transformBox: "fill-box" }}>
              <path
                d={`M ${C - R_POT} ${C - R_POT + 6}
                   q 17.5 -10 35 0 t 35 0 t 35 0 t 35 0 t 35 0 t 35 0 t 35 0 t 35 0
                   V ${C + R_POT + 200} H ${C - R_POT} Z`}
                fill="url(#liquid)"
                opacity="0.95"
              />
            </g>
          </motion.g>
        </g>
      </svg>

      {/* center amount */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" aria-live="polite">
        <span
          className={cn(
            "num font-bold drop-shadow-sm",
            compact ? "text-[15px]" : "text-[26px] sm:text-[28px]",
            fill > 0.5 ? "text-white" : "text-ink",
          )}
        >
          <CountUp value={toNumber(pot)} digits={compact ? 0 : 2} />
        </span>
        {!compact && (
          <span className={cn("text-[12px] font-semibold", fill > 0.38 ? "text-white/85" : "text-muted")}>
            {centerLabel}
          </span>
        )}
        {!compact && secondsLeft !== undefined && (
          <span
            className={cn(
              "mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
              overdue ? "bg-coral-500 text-white" : soon ? "bg-amber-500 text-jade-950" : "bg-jade-900/80 text-lime-300",
            )}
          >
            <Clock className="size-3" aria-hidden />
            {overdue ? "Round over" : formatCountdown(secondsLeft)}
          </span>
        )}
      </div>

      {/* seats */}
      {seats.map((s, i) => {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        const x = ((C + Math.cos(angle) * R_SEATS) / VB) * 100;
        const y = ((C + Math.sin(angle) * R_SEATS) / VB) * 100;
        const name = s.name ?? knownName(s.address)?.name ?? "Member";
        const status =
          s.state === "paid" ? "paid" : s.state === "defaulted" ? "missed a payment" : s.state === "waiting" ? "not joined yet" : "not paid yet";
        const canPoke = !!onPoke && !!pokeable?.includes(s.address);
        return (
          <motion.div
            key={s.address}
            className="absolute"
            style={{ left: `${x}%`, top: `${y}%`, width: `${seatSize}%`, aspectRatio: "1", translateX: "-50%", translateY: "-50%" }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05, duration: 0.25 }}
            aria-label={`${name}${s.isRecipient ? ", receives this round" : ""}, ${status}`}
            role={canPoke ? "group" : "img"}
          >
            {s.isRecipient && (
              <>
                <span className="absolute -inset-[45%] animate-glow rounded-full" style={{ background: "radial-gradient(#F5B83D88, #F5B83D00 70%)" }} />
                <Crown
                  className="absolute -top-[52%] left-1/2 size-[55%] -translate-x-1/2 fill-gold-400 text-gold-600 drop-shadow"
                  aria-hidden
                />
              </>
            )}
            <span
              className={cn(
                "relative block size-full rounded-full ring-[3px]",
                s.isRecipient ? "ring-gold-400" : s.state === "defaulted" ? "ring-coral-500" : "ring-surface",
                s.state === "waiting" && "opacity-50",
              )}
            >
              <Avatar address={s.address} name={s.name} size={compact ? 22 : 52} className="!size-full" />
            </span>
            {!compact && s.state !== "waiting" && (
              <span
                className={cn(
                  "absolute -right-[8%] -bottom-[8%] flex size-[44%] items-center justify-center rounded-full ring-2 ring-surface",
                  s.state === "paid" && "bg-jade-500 text-white",
                  s.state === "unpaid" && "bg-n-300 text-n-700",
                  s.state === "defaulted" && "bg-coral-500 text-white",
                )}
              >
                {s.state === "paid" ? (
                  <Check className="size-[70%] stroke-[3]" aria-hidden />
                ) : s.state === "defaulted" ? (
                  <TriangleAlert className="size-[62%] stroke-[2.5]" aria-hidden />
                ) : (
                  <Clock className="size-[66%] stroke-[2.5]" aria-hidden />
                )}
              </span>
            )}
            {canPoke && (
              <button
                type="button"
                onClick={() => onPoke(s.address)}
                title={`Poke ${name}`}
                aria-label={`Poke ${name}`}
                className="absolute inset-0 rounded-full outline-none hover:ring-[3px] hover:ring-lime-300 focus-visible:ring-[3px] focus-visible:ring-focus"
              />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
