"use client";

import { DropdownMenu } from "radix-ui";
import { Check, ChevronDown, Coins, LogOut, Moon, Sun, Wallet } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PERSONAS, TOKEN_CODE } from "@/lib/config";
import { shortAddress, toNumber, formatNumber } from "@/lib/format";
import { useBalance } from "@/lib/queries";
import { CURRENCIES, CURRENCY_FLAGS, type Currency, rateAge } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { accountStatus, addUsdcTrustline } from "@/lib/stellar";
import { useApp, useMe } from "@/lib/store";
import { connectWallet, disconnectWallet } from "@/lib/wallet";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { useTx } from "./tx-sheet";

const itemCls =
  "flex cursor-pointer items-center gap-3 rounded-[10px] px-2.5 py-2 text-body outline-none select-none data-[highlighted]:bg-surface-2";

export function PersonaSwitcher({ compact }: { compact?: boolean }) {
  const me = useMe();
  const identity = useApp((s) => s.identity);
  const setIdentity = useApp((s) => s.setIdentity);
  const qc = useQueryClient();
  const { run } = useTx();

  const connect = async () => {
    try {
      const address = await connectWallet();
      setIdentity({ kind: "wallet", address });
      toast.success("Wallet connected", { description: shortAddress(address) });
    } catch {
      toast.error("Wallet connection was cancelled.");
    }
  };

  const setupUsdc = () => {
    if (!me) return;
    run({
      title: "Get test USDC",
      action: async (h) => {
        const st = await accountStatus(h.address);
        if (!st.exists) {
          h.setStep("sending");
          const f = await fetch(`https://friendbot.stellar.org/?addr=${h.address}`);
          if (!f.ok) throw new Error("Friendbot could not fund this account");
        }
        if (!st.hasTrustline) await addUsdcTrustline(h.address, h.sign);
        h.setStep("sending");
        const res = await fetch("/api/demo/faucet", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ address: h.address }),
        });
        const body = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(body.error ?? "Faucet failed");
      },
      successTitle: "1,000 test USDC added",
      successText: "Your wallet can now join circles and fund vaults.",
    });
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={cn(
          "flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-2.5 pl-1 text-left transition-colors hover:bg-surface-2",
        )}
        aria-label="Switch persona or wallet"
      >
        {me ? (
          <>
            <Avatar address={me.address} size={30} />
            {!compact && (
              <span className="hidden leading-tight sm:block">
                <span className="block text-small font-semibold text-ink">
                  {me.name} {me.flag}
                </span>
                <span className="num block text-[11px] text-muted">{shortAddress(me.address)}</span>
              </span>
            )}
          </>
        ) : (
          <span className="flex items-center gap-2 pl-2 text-small font-semibold">
            <Wallet className="size-4" /> Choose persona
          </span>
        )}
        <ChevronDown className="size-4 text-muted" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[60] w-72 rounded-[16px] border border-line bg-raised p-1.5 shadow-lift"
        >
          <DropdownMenu.Label className="label-micro px-2.5 pt-1.5 pb-1 text-muted">Demo personas</DropdownMenu.Label>
          {PERSONAS.map((p) => {
            const active = identity?.kind === "persona" && identity.id === p.id;
            return (
              <DropdownMenu.Item
                key={p.id}
                className={itemCls}
                disabled={!p.address}
                onSelect={() => {
                  setIdentity({ kind: "persona", id: p.id });
                  qc.invalidateQueries();
                  toast(`You're now ${p.name} ${p.flag}`, { description: p.city });
                }}
              >
                {p.address ? <Avatar address={p.address} size={30} /> : <span className="size-[30px] rounded-full bg-surface-2" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {p.name} <span aria-hidden>{p.flag}</span>
                  </span>
                  <span className="block truncate text-small text-muted">{p.city}</span>
                </span>
                {active && <Check className="size-4 text-primary" aria-label="Active" />}
              </DropdownMenu.Item>
            );
          })}
          <DropdownMenu.Separator className="my-1.5 h-px bg-line" />
          {identity?.kind === "wallet" ? (
            <>
              <DropdownMenu.Item className={itemCls} onSelect={setupUsdc}>
                <Coins className="size-5 text-primary" /> Get 1,000 test {TOKEN_CODE}
              </DropdownMenu.Item>
              <DropdownMenu.Item
                className={itemCls}
                onSelect={async () => {
                  await disconnectWallet();
                  setIdentity(null);
                }}
              >
                <LogOut className="size-5 text-muted" /> Disconnect wallet
              </DropdownMenu.Item>
            </>
          ) : (
            <DropdownMenu.Item className={itemCls} onSelect={connect}>
              <Wallet className="size-5 text-primary" /> Connect wallet
              <span className="ml-auto text-[11px] text-muted">Freighter · xBull · Albedo · LOBSTR</span>
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function BalancePill() {
  const me = useMe();
  const { data, isLoading } = useBalance(me?.address);
  if (!me) return null;
  return (
    <span className="hidden items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1.5 text-small font-semibold text-jade-800 md:inline-flex dark:text-jade-100">
      <Coins className="size-4" aria-hidden />
      <span className="sr-only">Wallet balance:</span>
      {isLoading ? <span className="skeleton inline-block h-3 w-14" /> : <span className="num">{formatNumber(toNumber(data ?? BigInt(0)))}</span>}
      <span className="text-[11px] opacity-70">{TOKEN_CODE}</span>
    </span>
  );
}

export function CurrencySelect() {
  const currency = useApp((s) => s.currency);
  const setCurrency = useApp((s) => s.setCurrency);
  const { rates } = useRates();
  const r = rates[currency];
  const hint =
    r.source === "reflector" && r.timestamp
      ? `${currency} rate: live from Reflector's oracle, ${rateAge(r.timestamp)}`
      : `${currency} rate: fixed demo rate`;
  return (
    <label className="relative" title={hint}>
      <span className="sr-only">Show amounts in</span>
      <select
        value={currency}
        onChange={(e) => setCurrency(e.target.value as Currency)}
        className="h-9 appearance-none rounded-full border border-line bg-surface pr-7 pl-3 text-small font-semibold text-ink hover:bg-surface-2"
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>
            {CURRENCY_FLAGS[c]} {c}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted" />
    </label>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const theme = useApp((s) => s.theme);
  const setTheme = useApp((s) => s.setTheme);
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className={cn("rounded-full p-2 text-ink-2 hover:bg-surface-2 hover:text-ink", className)}
    >
      {theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}
