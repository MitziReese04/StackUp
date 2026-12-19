"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Check, CircleAlert, CircleCheck, Coins, ExternalLink, Landmark, Lock, LockOpen, RefreshCw, ScanLine, ShieldCheck, Timer, Wallet } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { Amount } from "@/components/amount";
import { QrScanner } from "@/components/qr-scanner";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Skeleton } from "@/components/ui/misc";
import { WizardSteps } from "@/components/wizard";
import { useNow } from "@/lib/circle-utils";
import { EXPERT_URL } from "@/lib/config";
import { formatDate, formatRelative, formatUnits, toUnits } from "@/lib/format";
import { gaian, type GaianAccount, type GaianOrder, type GaianQuote, type OrderStatus, type SampleQr, type SourceAsset } from "@/lib/gaian";
import { useBalance, useMyVaults, type VaultInfo } from "@/lib/queries";
import { formatFiat, rateAge, type XlmCheck } from "@/lib/rates";
import { vaultClient } from "@/lib/stellar";
import { useMe, type Me } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Mock: StackUp test USDC from the wallet or an unlocked vault. Live (Gaian sandbox): Circle's testnet USDC, or XLM converted on the DEX. */
type Source = { kind: "wallet" } | { kind: "vault"; vault: VaultInfo } | { kind: "gaian-usdc" } | { kind: "xlm" };

const sourceAsset = (s: Source): SourceAsset => (s.kind === "xlm" ? "XLM" : "USDC");

export default function SpendPage() {
  const me = useMe()!;
  const now = useNow();
  const { run, busy } = useTx();
  const [step, setStep] = useState(0);
  const [source, setSource] = useState<Source | null>(null);
  const [qr, setQr] = useState<{ text: string; sample?: SampleQr } | null>(null);
  const [fiat, setFiat] = useState("");
  const [scanning, setScanning] = useState(false);
  const [quote, setQuote] = useState<GaianQuote | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [order, setOrder] = useState<GaianOrder | null>(null);

  const balance = useBalance(me.address);
  const vaults = useMyVaults(me.address);
  const samples = useQuery({ queryKey: ["gaian-samples"], queryFn: gaian.samples, staleTime: Infinity });
  const mode = samples.data?.mode ?? "mock";
  const account = useQuery({
    queryKey: ["gaian-account", me.address],
    queryFn: () => gaian.account(me.address),
    enabled: mode === "live",
    refetchInterval: 15_000,
  });

  // null = not comparable (XLM: the exact XLM cost is fixed when the order is placed)
  const available: bigint | null =
    source?.kind === "vault"
      ? source.vault.balance
      : source?.kind === "gaian-usdc"
        ? (toUnits(account.data?.balances?.usdc ?? "0") ?? BigInt(0))
        : source?.kind === "xlm"
          ? null
          : (balance.data ?? BigInt(0));

  const fetchQuote = async () => {
    if (!qr) return;
    setQuoting(true);
    setQuoteErr(null);
    try {
      const q = await gaian.getQuote({ qrString: qr.text, fiatAmount: Number(fiat.replace(/,/g, "")), walletAddress: me.address });
      setQuote(q);
      setStep(2);
    } catch (e) {
      setQuoteErr(e instanceof Error ? e.message : "Couldn't get a quote.");
    } finally {
      setQuoting(false);
    }
  };

  const onScan = useCallback((text: string) => {
    setScanning(false);
    setQr({ text });
  }, []);

  const pay = () => {
    if (!quote || !source) return;
    const asset = sourceAsset(source);
    run({
      title: `Pay ${formatFiat(quote.fiatAmount, quote.fiatCurrency)} via Gaian`,
      kind: source.kind === "vault" ? "vault" : "token",
      amount: {
        units: toUnits(quote.totalInToken) ?? BigInt(0),
        caption: asset === "XLM" ? "USDC delivered · paid in XLM" : "Total in USDC",
      },
      action: async (h) => {
        // A vault withdrawal must land before the order: the payment transaction is built on the
        // account's next sequence number.
        if (source.kind === "vault") {
          const units = toUnits(quote.totalInToken);
          if (!units) throw new Error("Invalid quote amount");
          await h.send(() => vaultClient(h.address).withdraw({ vault_id: source.vault.id, amount: units }));
        }
        h.setStep("preparing");
        const o = await gaian.placeOrder({ quoteId: quote.quoteId, walletAddress: h.address, sourceAsset: asset });
        if (!o.payment) throw new Error("Gaian didn't return a payment to sign.");
        // Our server already checked this transaction: testnet, your account, the order's address, asset, amount and memo.
        const { hash } = await h.sendXdr(o.payment.xdr);
        const verified = await gaian.verify(o.orderId, hash);
        setOrder({ ...verified, txHash: hash });
        return verified;
      },
      successTitle: "Payment sent to Gaian",
      successText: "Gaian is paying the merchant in local currency now.",
      onSuccess: () => setStep(3),
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-h1 font-bold text-heading">Spend</h1>
          <p className="text-ink-2">
            {mode === "live"
              ? "Pay a VietQR or QR Ph code through Gaian, from your wallet's XLM or Circle testnet USDC."
              : "Pay any VietQR or QR Ph code from your wallet or unlocked vault savings."}
          </p>
        </div>
        {mode === "mock" ? <Chip tone="amber">Mock mode</Chip> : <Chip tone="sky">Gaian sandbox · testnet</Chip>}
      </div>
      {mode === "live" && <GaianStatus me={me} account={account.data} loading={account.isLoading} />}
      <WizardSteps steps={["Source", "Scan", "Quote", "Paid"]} current={step} />

      {step === 0 && (
        <Card className="space-y-3">
          <h2 className="text-h3 font-semibold text-heading">Pay from</h2>
          {mode === "live" ? (
            <LiveSources account={account.data} source={source} setSource={setSource} />
          ) : (
          <>
          <SourceOption
            active={source?.kind === "wallet"}
            onClick={() => setSource({ kind: "wallet" })}
            icon={<Wallet />}
            title="Wallet balance"
            sub={balance.isLoading ? "Loading…" : `${formatUnits(balance.data ?? BigInt(0))} USDC available`}
          />
          {vaults.isLoading && <Skeleton className="h-16" />}
          {(vaults.data ?? []).map((v) => {
            const open = now >= Number(v.unlock_time) || v.emergency_approved;
            return (
              <SourceOption
                key={v.id}
                disabled={!open || v.balance <= BigInt(0)}
                active={source?.kind === "vault" && source.vault.id === v.id}
                onClick={() => setSource({ kind: "vault", vault: v })}
                icon={<span className="text-[20px]">{v.icon}</span>}
                title={`${v.name} #${v.id}`}
                sub={open ? `${formatUnits(v.balance)} USDC unlocked` : `Locked · unlocks ${formatRelative(Number(v.unlock_time) - now)}`}
                badge={open ? <LockOpen className="size-4 text-primary" /> : <Lock className="size-4 text-muted" />}
              />
            );
          })}
          <p className="text-small text-muted">Only unlocked savings can be spent — locked vaults stay locked.</p>
          </>
          )}
          <div className="flex justify-end pt-2">
            <Button disabled={!source} onClick={() => setStep(1)}>
              Continue
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card className="space-y-5">
          {scanning ? (
            <>
              <QrScanner onResult={onScan} />
              <Button variant="secondary" className="w-full" onClick={() => setScanning(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" size="lg" className="w-full" onClick={() => setScanning(true)}>
                <Camera /> Scan with camera
              </Button>
              <div>
                <p className="label-micro mb-2 text-muted">Or try a sample QR</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {samples.isLoading
                    ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-44" />)
                    : (samples.data?.samples ?? []).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            setQr({ text: s.qrString, sample: s });
                            setFiat(String(s.suggestedFiat));
                          }}
                          className={cn(
                            "flex flex-col items-center gap-2 rounded-[16px] border p-3 text-center transition-colors",
                            qr?.text === s.qrString ? "border-primary bg-primary-soft ring-2 ring-primary" : "border-line hover:bg-surface-2",
                          )}
                        >
                          <span className="rounded-[10px] bg-white p-2">
                            <QRCodeSVG value={s.qrString} size={84} fgColor="#06382A" />
                          </span>
                          <span className="text-small font-semibold text-ink">
                            {s.flag} {s.label}
                          </span>
                          <span className="text-[11px] text-muted">{s.rail}</span>
                        </button>
                      ))}
                </div>
              </div>
            </>
          )}

          {qr && !scanning && (
            <div className="space-y-4 border-t border-line pt-5">
              <p className="flex items-center gap-2 text-small text-ink-2">
                <ScanLine className="size-4 text-primary" />
                {qr.sample ? `${qr.sample.merchant} · ${qr.sample.rail}` : "QR code scanned"}
              </p>
              <Field label={`Amount to pay${qr.sample ? ` (${qr.sample.currency})` : ""}`} htmlFor="fiat" error={quoteErr}>
                <Input id="fiat" inputMode="decimal" value={fiat} onChange={(e) => setFiat(e.target.value)} className="num h-14 text-[22px] font-semibold" />
              </Field>
            </div>
          )}

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(0)}>
              <ArrowLeft /> Back
            </Button>
            <Button disabled={!qr || !(Number(fiat.replace(/,/g, "")) > 0)} loading={quoting} onClick={fetchQuote}>
              Get quote
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && quote && (
        <QuoteCard
          quote={quote}
          available={available}
          payWith={source ? sourceAsset(source) : "USDC"}
          busy={busy}
          onBack={() => setStep(1)}
          onRefresh={fetchQuote}
          refreshing={quoting}
          onPay={pay}
        />
      )}

      {step === 3 && order && <OrderTracker initial={order} onDone={() => {
        setStep(0);
        setQuote(null);
        setOrder(null);
        setQr(null);
      }} />}
    </div>
  );
}

function SourceOption({
  active,
  disabled,
  onClick,
  icon,
  title,
  sub,
  badge,
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  sub: string;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex w-full items-center gap-3 rounded-[16px] border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55",
        active ? "border-primary bg-primary-soft ring-2 ring-primary" : "border-line hover:bg-surface-2",
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-primary [&_svg]:size-5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        <span className="block text-small text-muted">{sub}</span>
      </span>
      {badge}
      {active && <Check className="size-5 text-primary" />}
    </button>
  );
}

function QuoteCard({
  quote,
  available,
  payWith,
  busy,
  onBack,
  onRefresh,
  refreshing,
  onPay,
}: {
  quote: GaianQuote;
  available: bigint | null;
  payWith: SourceAsset;
  busy: boolean;
  onBack: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onPay: () => void;
}) {
  const [msLeft, setMsLeft] = useState(() => quote.expiresAt - Date.now());
  useEffect(() => {
    const id = setInterval(() => setMsLeft(quote.expiresAt - Date.now()), 250);
    return () => clearInterval(id);
  }, [quote.expiresAt]);
  const secs = Math.max(0, Math.ceil(msLeft / 1000));
  const expired = secs <= 0;
  const total = toUnits(quote.totalInToken) ?? BigInt(0);
  const short = available !== null && total > available;

  return (
    <Card className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-h3 font-semibold text-heading">Your quote</h2>
        <span
          className={cn(
            "num inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-small font-bold",
            expired ? "bg-coral-500 text-white" : secs <= 10 ? "bg-amber-500 text-jade-950" : "bg-lime-300 text-jade-900",
          )}
          aria-live="polite"
        >
          <Timer className="size-4" /> {expired ? "Expired" : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`}
        </span>
      </div>
      <div className="flex items-center gap-3 rounded-[16px] bg-surface-2 p-4">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
          <Landmark className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-ink">{quote.bank.accountName}</p>
          <p className="num text-small text-muted">
            {quote.bank.name} · {quote.bank.accountNumberMasked}
          </p>
        </div>
      </div>
      <div className="text-center">
        <p className="label-micro text-muted">Merchant receives</p>
        <p className="num text-display font-bold text-heading">{formatFiat(quote.fiatAmount, quote.fiatCurrency)}</p>
      </div>
      <dl className="num space-y-2 rounded-[16px] border border-line p-4 text-small">
        <div className="flex justify-between">
          <dt className="font-sans text-ink-2">Rate</dt>
          <dd>1 USDC = {quote.rate.toLocaleString()} {quote.fiatCurrency}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="font-sans text-ink-2">Fees</dt>
          <dd>{quote.feeLabel}</dd>
        </div>
        {quote.stackupFeeLabel && (
          <div className="flex justify-between">
            <dt className="font-sans text-ink-2">StackUp fee</dt>
            <dd>{quote.stackupFeeLabel}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-sans font-semibold text-ink">Total</dt>
          <dd>
            <Amount units={total} size="md" local={false} />
          </dd>
        </div>
      </dl>
      {short && available !== null && (
        <p role="alert" className="text-small text-coral-700 dark:text-coral-500">
          Not enough in this source — you have {formatUnits(available)} USDC.
        </p>
      )}
      {payWith === "XLM" && (
        <>
          <OracleCheck usdc={quote.totalInToken} />
          <p className="text-small text-muted">
            You pay in XLM. Stellar&apos;s exchange converts it so Gaian receives exactly this USDC; the most XLM it can cost is
            fixed when you confirm.
          </p>
        </>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft /> Back
        </Button>
        {expired ? (
          <Button onClick={onRefresh} loading={refreshing}>
            <RefreshCw /> Get a fresh quote
          </Button>
        ) : (
          <Button size="lg" disabled={short || busy} onClick={onPay}>
            Confirm & pay
          </Button>
        )}
      </div>
    </Card>
  );
}

const fmtXlm = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n < 100 ? 2 : 0 });

/** Fair-price check for XLM payments: Reflector's oracle price vs what Stellar's exchange charges right now. Never blocks paying. */
function OracleCheck({ usdc }: { usdc: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["xlm-check", usdc],
    queryFn: async (): Promise<XlmCheck | null> => {
      try {
        const res = await fetch(`/api/rates/xlm-check?amount=${encodeURIComponent(usdc)}`, { cache: "no-store" });
        return res.ok ? ((await res.json()) as XlmCheck) : null;
      } catch {
        return null;
      }
    },
    refetchInterval: 30_000,
    retry: false,
  });

  const oracle = data?.oracle;
  const diff = data?.diffPct ?? null;
  const fair = diff !== null && Math.abs(diff) <= 3;
  const over = diff !== null && diff > 3;

  return (
    <div className={cn("space-y-2 rounded-[16px] border p-4 text-small", over ? "border-amber-500/60 bg-amber-500/10" : "border-line")}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-ink">
          <ShieldCheck className="size-4 text-primary" aria-hidden /> Fair-price check
        </p>
        {data?.feed && (
          <a
            href={`${EXPERT_URL}/contract/${data.feed}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-muted underline decoration-dotted underline-offset-2 hover:text-primary"
          >
            Reflector oracle <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </div>
      {isLoading ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <dl className="num space-y-1">
          <div className="flex justify-between gap-3">
            <dt className="font-sans text-ink-2">
              At the oracle price
              {oracle && (
                <span className="block text-[11px] text-muted">
                  1 XLM = ${oracle.xlmUsd.toFixed(4)} · {rateAge(oracle.timestamp)}
                </span>
              )}
            </dt>
            <dd>{oracle ? `≈ ${fmtXlm(oracle.xlmNeeded)} XLM` : "unavailable"}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="font-sans text-ink-2">On Stellar&apos;s exchange now</dt>
            <dd>{data?.dexXlm ? `≈ ${fmtXlm(data.dexXlm)} XLM` : "unavailable"}</dd>
          </div>
        </dl>
      )}
      {!isLoading && (
        <p role={over ? "alert" : undefined} className={cn(over ? "text-amber-700 dark:text-amber-500" : "text-muted")}>
          {diff === null
            ? "Couldn't compare prices right now. You can still pay; the most XLM it can cost is fixed when you confirm."
            : fair
              ? "Within 3% of the oracle price: a fair rate."
              : over
                ? `The exchange charges ${Math.round(diff)}% more XLM than the oracle price. You'd pay above market.`
                : `The exchange charges ${Math.round(-diff)}% less XLM than the oracle price. Testnet's exchange isn't a real market; on mainnet this check flags overpaying.`}
        </p>
      )}
    </div>
  );
}

const STATUS_STEPS: Array<[OrderStatus, string]> = [
  ["pending", "Payment received"],
  ["processing", "Paying the merchant"],
  ["completed", "Completed"],
];

function OrderTracker({ initial, onDone }: { initial: GaianOrder; onDone: () => void }) {
  const { data } = useQuery({
    queryKey: ["gaian-order", initial.orderId],
    queryFn: () => gaian.getOrder(initial.orderId),
    refetchInterval: (q) => (q.state.data?.status === "completed" || q.state.data?.status === "failed" ? false : 800),
    initialData: initial,
  });
  const o = data ?? initial;
  const now = useNow(60_000);
  const idx = STATUS_STEPS.findIndex(([s]) => s === o.status);
  const done = o.status === "completed";
  return (
    <Card className="space-y-5 text-center">
      <span className={cn("mx-auto flex size-16 items-center justify-center rounded-full", done ? "bg-lime-300 text-jade-900" : "bg-primary-soft text-primary")}>
        {done ? <CircleCheck className="size-8" /> : <RefreshCw className="size-7 animate-spin" />}
      </span>
      <div>
        <h2 className="text-h2 font-bold text-heading">
          {done ? `Paid in ${o.fiatCurrency} via Gaian` : o.status === "failed" ? "Payment failed" : "Settling your payment…"}
        </h2>
        {o.fiatAmount !== undefined && o.fiatCurrency && (
          <p className="num mt-1 text-h3 text-ink-2">{formatFiat(o.fiatAmount, o.fiatCurrency)}</p>
        )}
        {o.status === "failed" && o.failureReason && <p className="mt-1 text-small text-coral-700 dark:text-coral-500">Gaian: {o.failureReason}</p>}
      </div>
      <ol className="mx-auto max-w-xs space-y-2 text-left">
        {STATUS_STEPS.map(([s, label], i) => {
          const reached = i <= idx;
          return (
            <li key={s} className="flex items-center gap-3">
              <span className={cn("flex size-7 items-center justify-center rounded-full", reached ? "bg-primary text-primary-ink" : "bg-surface-2 text-muted")}>
                {reached ? <Check className="size-4 stroke-[3]" /> : i + 1}
              </span>
              <span className={reached ? "font-semibold text-ink" : "text-muted"}>{label}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-small text-muted">
        Order <span className="num">{o.orderId.slice(0, 14)}…</span> · {formatDate(now, true)}
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        {o.txHash && (
          <Button variant="secondary" className="flex-1" asChild>
            <a href={`${EXPERT_URL}/tx/${o.txHash}`} target="_blank" rel="noreferrer">
              View on stellar.expert
            </a>
          </Button>
        )}
        <Button className="flex-1" onClick={onDone} disabled={!done && o.status !== "failed"}>
          Done
        </Button>
      </div>
    </Card>
  );
}

function LiveSources({
  account,
  source,
  setSource,
}: {
  account: GaianAccount | undefined;
  source: Source | null;
  setSource: (s: Source) => void;
}) {
  const usdc = account?.balances?.usdc ?? null;
  const xlm = account?.balances?.xlm ?? "0";
  return (
    <>
      <SourceOption
        active={source?.kind === "xlm"}
        disabled={!account || Number(xlm) <= 2}
        onClick={() => setSource({ kind: "xlm" })}
        icon={<Coins />}
        title="XLM, converted to USDC"
        sub={account ? `${Number(xlm).toLocaleString(undefined, { maximumFractionDigits: 2 })} XLM · converted on Stellar's exchange as you pay` : "Loading…"}
      />
      <SourceOption
        active={source?.kind === "gaian-usdc"}
        disabled={!account || usdc === null || Number(usdc) <= 0}
        onClick={() => setSource({ kind: "gaian-usdc" })}
        icon={<Wallet />}
        title="Testnet USDC (Circle)"
        sub={!account ? "Loading…" : usdc === null ? "No trustline for Circle's testnet USDC yet" : `${usdc} USDC available`}
      />
      <p className="text-small text-muted">
        Gaian&apos;s sandbox settles in Circle&apos;s testnet USDC, which is a different token from StackUp&apos;s test USDC, so vault savings
        can&apos;t be spent here. Switch to mock mode to try spending from a vault.
      </p>
    </>
  );
}

/** Live mode: is this address registered and verified with Gaian's sandbox? */
function GaianStatus({ me, account, loading }: { me: Me; account: GaianAccount | undefined; loading: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (loading || !account) return null;
  const approved = Object.entries(account.markets).filter(([, s]) => s === "APPROVED").map(([c]) => c);
  if (account.linked && approved.length === Object.keys(account.markets).length) {
    return (
      <p className="flex items-center gap-2 text-small text-ink-2">
        <ShieldCheck className="size-4 text-primary" /> Verified with Gaian&apos;s sandbox for {approved.join(" and ")}.
      </p>
    );
  }
  const verify = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { url } = await gaian.kycUrl(me.address);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't get a verification link.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex gap-3 rounded-[14px] border border-amber-500/40 bg-amber-500/10 p-3 text-small text-ink">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
      <div className="space-y-2">
        <p>
          {!account.linked
            ? "This account isn't registered with Gaian's sandbox yet."
            : `Gaian verification: ${Object.entries(account.markets)
                .map(([c, s]) => `${c} ${s.toLowerCase().replace("_", " ")}`)
                .join(" · ")}.`}{" "}
          {me.kind === "persona"
            ? "Demo personas are registered with node scripts/gaian-onboard.mjs."
            : "Verify your identity with Gaian to pay merchants."}
        </p>
        {me.kind === "wallet" && (
          <Button size="sm" variant="secondary" loading={busy} onClick={verify}>
            <ExternalLink /> Verify with Gaian
          </Button>
        )}
        {err && <p className="text-coral-700 dark:text-coral-500">{err}</p>}
      </div>
    </div>
  );
}
