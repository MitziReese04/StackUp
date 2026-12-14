"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { TOKEN_CODE } from "@/lib/config";
import { formatNumber, toNumber } from "@/lib/format";
import { RateTag } from "@/components/rate-tag";
import { formatLocal } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Animates a number from its previous value to the new one. */
export function CountUp({ value, digits = 2, className }: { value: number; digits?: number; className?: string }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    if (reduce) {
      prev.current = value;
      const id = requestAnimationFrame(() => setDisplay(value));
      return () => cancelAnimationFrame(id);
    }
    const controls = animate(prev.current, value, {
      duration: 0.8,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(v),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value, reduce]);
  return <span className={cn("num", className)}>{formatNumber(display, digits)}</span>;
}

const SIZES = {
  sm: ["text-body", "text-[11px]"],
  md: ["text-h3", "text-[12px]"],
  lg: ["text-h1", "text-small"],
  xl: ["text-display", "text-body"],
} as const;

/**
 * **1,250.00** USDC · ≈ ₱73,000.00
 * Accepts raw on-chain units (bigint) or a plain number of tokens.
 */
export function Amount({
  units,
  value,
  size = "md",
  local = true,
  countUp,
  className,
  sign,
  tone,
}: {
  units?: bigint | number | string;
  value?: number;
  size?: keyof typeof SIZES;
  local?: boolean;
  countUp?: boolean;
  className?: string;
  sign?: "+" | "−";
  tone?: "default" | "gold" | "coral" | "inverse";
}) {
  const currency = useApp((s) => s.currency);
  const { rates } = useRates();
  const n = value ?? toNumber(units as bigint);
  const [big, small] = SIZES[size];
  const toneCls =
    tone === "gold"
      ? "text-gold-600 dark:text-gold-400"
      : tone === "coral"
        ? "text-coral-700 dark:text-coral-500"
        : tone === "inverse"
          ? "text-white"
          : "text-ink";
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <span className={cn("inline-flex items-baseline gap-1.5 font-semibold", toneCls)}>
        <span className={cn("num", big)}>
          {sign}
          {countUp ? <CountUp value={n} /> : formatNumber(n)}
        </span>
        <span className={cn("font-semibold opacity-70", small)}>{TOKEN_CODE}</span>
      </span>
      {local && currency !== "USD" && (
        <span className={cn("num text-small", tone === "inverse" ? "text-white/70" : "text-muted")}>
          ≈ {formatLocal(n, currency, rates)} <RateTag currency={currency} />
        </span>
      )}
    </span>
  );
}
