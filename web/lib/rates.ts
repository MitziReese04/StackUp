// Exchange rates (USDC → local). USD, EUR and CHF come live from Reflector's price oracles on Stellar
// testnet (see reflector-server.ts); PHP, VND and AED have no Reflector feed, so they are fixed demo
// rates. Every amount shown in a local currency says which one it is.
export const CURRENCIES = ["USD", "PHP", "VND", "EUR", "CHF", "AED"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const DEMO_RATES: Record<Currency, number> = {
  USD: 1,
  PHP: 58.4,
  VND: 25_350,
  EUR: 0.92,
  CHF: 0.88,
  AED: 3.6725,
};

const SYMBOLS: Record<Currency, string> = {
  USD: "$",
  PHP: "₱",
  VND: "₫",
  EUR: "€",
  CHF: "CHF ",
  AED: "AED ",
};

export const CURRENCY_FLAGS: Record<Currency, string> = {
  USD: "🇺🇸",
  PHP: "🇵🇭",
  VND: "🇻🇳",
  EUR: "🇪🇺",
  CHF: "🇨🇭",
  AED: "🇦🇪",
};

export type OracleSymbol = "XLM" | "USDC" | "EUR" | "CHF";

/** Reflector prices in USD, as served by /api/rates. A missing symbol means "no fresh oracle price". */
export interface OracleSnapshot {
  ok: boolean;
  prices: Partial<Record<OracleSymbol, { usd: number; timestamp: number }>>;
  feeds: { crypto: string; fx: string };
  fetchedAt: number; // unix seconds
}

/** Fair-price check for an XLM-funded payment, served by /api/rates/xlm-check. */
export interface XlmCheck {
  usdc: number;
  oracle: { xlmUsd: number; usdcUsd: number; timestamp: number; xlmNeeded: number } | null;
  dexXlm: number | null; // XLM Stellar's exchange would take right now to deliver `usdc`
  diffPct: number | null; // how far the exchange is from the oracle price (+ = you pay more)
  feed: string;
}

export interface RateInfo {
  rate: number; // local currency per 1 USDC
  source: "reflector" | "demo";
  timestamp?: number; // oracle price time (unix seconds), for Reflector rates
}
export type Rates = Record<Currency, RateInfo>;

/** Currencies Reflector's testnet feeds can price. The rest are always demo rates. */
export const ORACLE_CURRENCIES: readonly Currency[] = ["USD", "EUR", "CHF"];

export const DEMO_RATE_INFO: Rates = Object.fromEntries(
  CURRENCIES.map((c) => [c, { rate: DEMO_RATES[c], source: "demo" }]),
) as Rates;

/** Live rates where the oracle has a fresh price, demo rates everywhere else. */
export function buildRates(snap?: OracleSnapshot | null): Rates {
  const rates: Rates = { ...DEMO_RATE_INFO };
  const usdc = snap?.prices.USDC;
  if (!usdc) return rates;
  rates.USD = { rate: usdc.usd, source: "reflector", timestamp: usdc.timestamp };
  for (const c of ["EUR", "CHF"] as const) {
    const fx = snap?.prices[c];
    if (fx) rates[c] = { rate: usdc.usd / fx.usd, source: "reflector", timestamp: Math.min(usdc.timestamp, fx.timestamp) };
  }
  return rates;
}

/** "just now", "4 min ago", "2 h ago". */
export function rateAge(timestamp: number, now = Date.now() / 1000): string {
  const mins = Math.max(0, Math.floor((now - timestamp) / 60));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  return `${Math.floor(mins / 60)} h ago`;
}

export function toLocal(usdc: number, currency: Currency, rates: Rates = DEMO_RATE_INFO): number {
  return usdc * rates[currency].rate;
}

export function formatLocal(usdc: number, currency: Currency, rates: Rates = DEMO_RATE_INFO): string {
  const v = toLocal(usdc, currency, rates);
  const digits = currency === "VND" ? 0 : 2;
  return `${SYMBOLS[currency]}${v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

export function formatFiat(amount: number, currency: string): string {
  const c = (CURRENCIES as readonly string[]).includes(currency) ? (currency as Currency) : null;
  const digits = currency === "VND" ? 0 : 2;
  const num = amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return c ? `${SYMBOLS[c]}${num}` : `${num} ${currency}`;
}
