// Static demo exchange rates (USDC → local). Labelled "demo rate" wherever shown.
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

export function toLocal(usdc: number, currency: Currency): number {
  return usdc * DEMO_RATES[currency];
}

export function formatLocal(usdc: number, currency: Currency): string {
  const v = toLocal(usdc, currency);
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
