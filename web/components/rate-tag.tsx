"use client";

import { EXPERT_URL } from "@/lib/config";
import { type Currency, rateAge } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { cn } from "@/lib/utils";

/** Says where a local-currency amount's rate comes from: "Reflector · 3 min ago" or "demo rate". */
export function RateTag({ currency, className, parens = false }: { currency: Currency; className?: string; parens?: boolean }) {
  const { rates, snapshot } = useRates();
  const r = rates[currency];
  const wrap = (t: string) => (parens ? `(${t})` : t);
  if (r.source === "reflector" && r.timestamp && snapshot) {
    const feed = currency === "USD" ? snapshot.feeds.crypto : snapshot.feeds.fx;
    return (
      <a
        href={`${EXPERT_URL}/contract/${feed}`}
        target="_blank"
        rel="noreferrer"
        title={`Live price from Reflector's oracle on Stellar testnet (USDC/USD${currency === "USD" ? "" : ` and ${currency}/USD`}), updated every 5 minutes`}
        className={cn("font-sans text-[11px] underline decoration-dotted underline-offset-2 hover:text-primary", className)}
      >
        {wrap(`Reflector · ${rateAge(r.timestamp)}`)}
      </a>
    );
  }
  return (
    <span
      className={cn("font-sans text-[11px]", className)}
      title={
        (["USD", "EUR", "CHF"] as Currency[]).includes(currency)
          ? "Reflector's oracle couldn't be reached, so this uses a fixed demo rate"
          : `Reflector has no ${currency} feed on testnet, so this uses a fixed demo rate`
      }
    >
      {wrap("demo rate")}
    </span>
  );
}
