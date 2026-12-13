import { cn } from "@/lib/utils";

/** Stacked coins forming an upward step — "StackUp". */
export function LogoMark({ size = 32, className, inverse }: { size?: number; className?: string; inverse?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="10" fill={inverse ? "#C6F36B" : "#0E7C5A"} />
      <rect x="6.5" y="19" width="8" height="6.5" rx="3.25" fill={inverse ? "#06382A" : "#A8E0C4"} />
      <rect x="12" y="13" width="8" height="12.5" rx="3.25" fill={inverse ? "#0E7C5A" : "#6FC9A0"} />
      <rect x="17.5" y="6.5" width="8" height="19" rx="3.25" fill={inverse ? "#06382A" : "#C6F36B"} />
    </svg>
  );
}

export function Logo({ className, inverse, size = 32 }: { className?: string; inverse?: boolean; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} inverse={inverse} />
      <span className={cn("text-[19px] font-bold tracking-tight", inverse ? "text-white" : "text-heading")}>
        Stack<span className={inverse ? "text-lime-300" : "text-primary"}>Up</span>
      </span>
    </span>
  );
}
