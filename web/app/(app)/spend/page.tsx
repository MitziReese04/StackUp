"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Check, CircleCheck, Landmark, Lock, LockOpen, RefreshCw, ScanLine, Timer, Wallet } from "lucide-react";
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
import { gaian, type GaianOrder, type GaianQuote, type OrderStatus, type SampleQr } from "@/lib/gaian";
import { useBalance, useMyVaults, type VaultInfo } from "@/lib/queries";
import { formatFiat } from "@/lib/rates";
import { tokenTransfer, vaultClient } from "@/lib/stellar";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

type Source = { kind: "wallet" } | { kind: "vault"; vault: VaultInfo };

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

  const available = source?.kind === "vault" ? source.vault.balance : (balance.data ?? BigInt(0));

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
    run({
      title: `Pay ${formatFiat(quote.fiatAmount, quote.fiatCurrency)} via Gaian`,
      kind: source.kind === "vault" ? "vault" : "token",
      amount: { units: toUnits(quote.totalInToken) ?? BigInt(0), caption: "Total in USDC" },
      action: async (h) => {
        const o = await gaian.placeOrder({ quoteId: quote.quoteId, walletAddress: h.address });
        const units = toUnits(o.amountInToken);
        if (!units) throw new Error("Invalid order amount");
        if (source.kind === "vault") {
          await h.send(() => vaultClient(h.address).withdraw({ vault_id: source.vault.id, amount: units }));
        }
        const { hash } = await h.send(() => tokenTransfer(h.address, o.settlementAddress, units, h.sign));
        const confirmed = await gaian.confirmPayment(o.orderId, hash);
        setOrder({ ...confirmed, txHash: hash });
        return confirmed;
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
          <p className="text-ink-2">Pay any VietQR or QR Ph code from your unlocked savings.</p>
        </div>
        {mode === "mock" && <Chip tone="amber">Mock mode</Chip>}
      </div>
      <WizardSteps steps={["Source", "Scan", "Quote", "Paid"]} current={step} />

      {step === 0 && (
        <Card className="space-y-3">
          <h2 className="text-h3 font-semibold text-heading">Pay from</h2>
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
  busy,
  onBack,
  onRefresh,
  refreshing,
  onPay,
}: {
  quote: GaianQuote;
  available: bigint;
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
  const short = total > available;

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
          <Timer className="size-4" /> {expired ? "Expired" : `0:${String(secs).padStart(2, "0")}`}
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
          <dt className="font-sans text-ink-2">Bank fee</dt>
          <dd>{formatFiat(quote.fee, quote.fiatCurrency)}</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-sans font-semibold text-ink">Total</dt>
          <dd>
            <Amount units={total} size="md" local={false} />
          </dd>
        </div>
      </dl>
      {short && (
        <p role="alert" className="text-small text-coral-700 dark:text-coral-500">
          Not enough in this source — you have {formatUnits(available)} USDC.
        </p>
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
