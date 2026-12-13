import { knownName } from "@/lib/config";
import { cn } from "@/lib/utils";

const PALETTE = [
  ["#0E7C5A", "#FFFFFF"],
  ["#2F9BD6", "#FFFFFF"],
  ["#F5B83D", "#06382A"],
  ["#6FC9A0", "#06382A"],
  ["#084C38", "#C6F36B"],
  ["#C6F36B", "#06382A"],
  ["#E8961E", "#06382A"],
  ["#56645D", "#FFFFFF"],
] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function initialsFor(address: string, name?: string): string {
  if (name) return name[0].toUpperCase();
  const k = knownName(address);
  if (k) return k.name[0].toUpperCase();
  return address.slice(1, 3).toUpperCase();
}

/** Deterministic colored circle with initials. */
export function Avatar({
  address,
  size = 36,
  className,
  ring,
  name,
}: {
  address: string;
  name?: string;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const [bg, fg] = PALETTE[hash(address || "x") % PALETTE.length];
  const label = name ?? knownName(address)?.name ?? address;
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold select-none",
        ring && "ring-2 ring-surface",
        className,
      )}
      style={{ width: size, height: size, background: bg, color: fg, fontSize: Math.max(10, size * 0.4) }}
    >
      {initialsFor(address, name)}
    </span>
  );
}

export function AvatarStack({ addresses, size = 28, max = 5 }: { addresses: string[]; size?: number; max?: number }) {
  const shown = addresses.slice(0, max);
  const rest = addresses.length - shown.length;
  return (
    <div className="flex items-center">
      {shown.map((a, i) => (
        <span key={a + i} className={i ? "-ml-2" : ""}>
          <Avatar address={a} size={size} ring />
        </span>
      ))}
      {rest > 0 && (
        <span
          className="-ml-2 inline-flex items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold text-ink-2 ring-2 ring-surface"
          style={{ width: size, height: size }}
        >
          +{rest}
        </span>
      )}
    </div>
  );
}
