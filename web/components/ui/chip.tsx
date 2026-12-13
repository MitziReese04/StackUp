import * as React from "react";
import { cn } from "@/lib/utils";

const tones = {
  jade: "bg-primary-soft text-jade-700 dark:text-jade-200",
  sky: "bg-sky-500/12 text-sky-700 dark:text-sky-500",
  neutral: "bg-surface-2 text-ink-2",
  coral: "bg-coral-500/12 text-coral-700 dark:text-coral-500",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-500",
  gold: "bg-gold-400/20 text-gold-600 dark:text-gold-400",
  lime: "bg-lime-300 text-jade-900",
} as const;

export type ChipTone = keyof typeof tones;

export function Chip({
  tone = "neutral",
  icon,
  className,
  children,
}: {
  tone?: ChipTone;
  icon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold leading-none whitespace-nowrap [&_svg]:size-3.5 [&_svg]:stroke-2",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
