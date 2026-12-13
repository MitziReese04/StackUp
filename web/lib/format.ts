import { TOKEN_DECIMALS } from "./config";

const SCALE = BigInt(10) ** BigInt(TOKEN_DECIMALS);

/** Convert on-chain i128 units (7 decimals) to a JS number. Safe for display amounts. */
export function toNumber(units: bigint | number | string | undefined | null): number {
  if (units === undefined || units === null) return 0;
  const b = typeof units === "bigint" ? units : BigInt(units);
  const whole = b / SCALE;
  const frac = b % SCALE;
  return Number(whole) + Number(frac) / Number(SCALE);
}

/** Parse a user-entered decimal string ("12.5") into on-chain units. Returns null when invalid. */
export function toUnits(input: string): bigint | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d*(\.\d*)?$/.test(s) || s === "" || s === ".") return null;
  const [w, f = ""] = s.split(".");
  if (f.length > TOKEN_DECIMALS) return null;
  const units = BigInt(w || "0") * SCALE + BigInt((f + "0".repeat(TOKEN_DECIMALS)).slice(0, TOKEN_DECIMALS));
  return units;
}

export function fromNumber(n: number): bigint {
  return toUnits(n.toFixed(TOKEN_DECIMALS)) ?? BigInt(0);
}

export function formatNumber(n: number, digits = 2): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatUnits(units: bigint | number | string | undefined | null, digits = 2): string {
  return formatNumber(toNumber(units), digits);
}

/** GABC…XY12 */
export function shortAddress(address: string, head = 4, tail = 4): string {
  if (!address) return "";
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function nowSecs(): number {
  return Math.floor(Date.now() / 1000);
}

/** 00:42 · 3:05:10 · 4d 3h */
export function formatCountdown(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "in 23 days", "in 2 min", "now" */
export function formatRelative(secsFromNow: number): string {
  const s = Math.round(secsFromNow);
  const abs = Math.abs(s);
  const unit =
    abs < 60
      ? [abs, "sec"]
      : abs < 3600
        ? [Math.round(abs / 60), "min"]
        : abs < 86400
          ? [Math.round(abs / 3600), "hour"]
          : [Math.round(abs / 86400), "day"];
  const [n, u] = unit as [number, string];
  const label = `${n} ${u}${n === 1 ? "" : "s"}`;
  if (abs < 5) return "now";
  return s > 0 ? `in ${label}` : `${label} ago`;
}

export function formatDate(secs: number | bigint, withTime = false): string {
  const d = new Date(Number(secs) * 1000);
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function pct(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}
