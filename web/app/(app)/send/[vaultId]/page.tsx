"use client";

import { Lock, Send } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Amount } from "@/components/amount";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { PersonaGate } from "@/components/persona-gate";
import { ProgressRing } from "@/components/progress-ring";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Skeleton } from "@/components/ui/misc";
import { vaultActions } from "@/lib/actions";
import { knownName, PERSONAS } from "@/lib/config";
import { formatDate, formatUnits, pct, shortAddress, toNumber, toUnits } from "@/lib/format";
import { useBalance, useVault } from "@/lib/queries";
import { RateTag } from "@/components/rate-tag";
import { formatLocal } from "@/lib/rates";
import { useRates } from "@/lib/use-rates";
import { useApp, useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

const SUGGESTIONS = ["Happy birthday! 🎂", "For school 📚", "Emergency fund 🛟", "Proud of you 💚"];
const PRESETS = [25, 50, 100, 250];

export default function SendToVaultPage() {
  const params = useParams<{ vaultId: string }>();
  const id = Number(params.vaultId);
  const me = useMe();
  const currency = useApp((s) => s.currency);
  const { rates } = useRates();
  const { data: v, isLoading, isError } = useVault(id);
  const balance = useBalance(me?.address);
  const { run, busy } = useTx();
  const [amount, setAmount] = useState("100");
  const [memo, setMemo] = useState("");
  const [sent, setSent] = useState<{ amount: bigint } | null>(null);

  if (isError) return <EmptyState art="vault" title="Vault not found" text="Double-check the link you were sent." />;
  if (isLoading || !v)
    return (
      <div className="mx-auto max-w-lg space-y-4" aria-busy>
        <Skeleton className="h-40 rounded-[20px]" />
        <Skeleton className="h-64 rounded-[20px]" />
      </div>
    );

  const owner = knownName(v.owner);
  const ownerName = owner?.name ?? shortAddress(v.owner);
  const ownerCity = PERSONAS.find((p) => p.address === v.owner)?.city;
  const units = toUnits(amount) ?? BigInt(0);
  const memoLen = new TextEncoder().encode(memo).length;
  const tooMuch = balance.data !== undefined && units > balance.data;
  const err = units <= BigInt(0) ? "Enter an amount." : tooMuch ? "That's more than your wallet balance." : memoLen > 64 ? "Keep the message under 64 characters." : null;
  const p = pct(toNumber(v.balance), toNumber(v.target));

  if (sent)
    return (
      <div className="mx-auto max-w-lg">
        <Card className="text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-lime-300 text-jade-900">
            <Lock className="size-8" />
          </span>
          <h1 className="mt-4 text-h2 font-bold text-heading">
            Your {formatUnits(sent.amount)} USDC is locked for {ownerName}&apos;s {v.name} until {formatDate(v.unlock_time)}
          </h1>
          <p className="mt-2 text-ink-2">It can only be used for the goal — or with guardian approval in an emergency.</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button variant="secondary" className="flex-1" onClick={() => setSent(null)}>
              Send more
            </Button>
            <Button className="flex-1" asChild>
              <Link href={`/vaults/${v.id}`}>See the goal</Link>
            </Button>
          </div>
        </Card>
      </div>
    );

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="bg-jade-900 p-5 text-white">
          <div className="flex items-center gap-3">
            <Avatar address={v.owner} size={48} />
            <div>
              <p className="text-small text-white/70">You&apos;re sending to</p>
              <p className="text-h3 font-bold">
                {ownerName} {owner?.flag} {ownerCity && <span className="text-small font-normal text-white/70">· {ownerCity}</span>}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 p-5">
          <ProgressRing value={p} size={72} stroke={8} label={`${Math.round(p)}% of goal`}>
            <span className="text-[28px]">{v.icon || "🎯"}</span>
          </ProgressRing>
          <div className="min-w-0">
            <p className="truncate text-h3 font-semibold text-heading">{v.name}</p>
            <p className="num text-small text-ink-2">
              {formatUnits(v.balance)} of {formatUnits(v.target, 0)} USDC · {Math.round(p)}%
            </p>
            <p className="flex items-center gap-1 text-small text-muted">
              <Lock className="size-3.5" /> Locked until {formatDate(v.unlock_time)}
            </p>
          </div>
        </div>
      </Card>

      {!me ? (
        <Card>
          <PersonaGate />
        </Card>
      ) : (
        <Card className="space-y-5">
          <Field label="Amount" htmlFor="s-amt" error={amount && err && err !== "Keep the message under 64 characters." ? err : null}>
            <div className="relative">
              <Input id="s-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num h-16 pr-20 text-[28px] font-semibold" />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 font-semibold text-muted">USDC</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {PRESETS.map((n) => (
                  <button key={n} type="button" onClick={() => setAmount(String(n))} className={cn("num rounded-full border px-3 py-1 text-small font-semibold", amount === String(n) ? "border-primary bg-primary-soft text-primary" : "border-line-strong")}>
                    {n}
                  </button>
                ))}
              </div>
              <span className="num text-small text-muted">
                {currency !== "USD" && (
                  <>
                    ≈ {formatLocal(toNumber(units), currency, rates)} <RateTag currency={currency} parens />
                  </>
                )}
              </span>
            </div>
            {balance.data !== undefined && (
              <p className="text-small text-muted">
                Your balance: <span className="num">{formatUnits(balance.data)}</span> USDC
              </p>
            )}
          </Field>

          <Field label="Message" htmlFor="s-memo" hint={`${memoLen}/64`} error={memoLen > 64 ? "Keep the message under 64 characters." : null}>
            <Input id="s-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder={`Para sa ${v.name.toLowerCase()} mo 💚`} />
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => setMemo(s)} className="rounded-full bg-surface-2 px-3 py-1 text-small font-semibold text-ink-2 hover:bg-primary-soft hover:text-primary">
                  {s}
                </button>
              ))}
            </div>
            <p className="text-small text-muted">Memos are stored publicly on-chain. Don&apos;t include private information.</p>
          </Field>

          <div className="rounded-[14px] bg-surface-2 p-4">
            <p className="label-micro text-muted">{ownerName} receives (locked)</p>
            <Amount units={units} size="lg" />
          </div>

          <Button
            size="lg"
            className="h-14 w-full text-[17px]"
            disabled={!!err || busy}
            loading={busy}
            onClick={() =>
              run({
                ...vaultActions.deposit(v, units, memo.trim(), ownerName),
                onSuccess: () => setSent({ amount: units }),
              })
            }
          >
            <Send /> Send & lock
          </Button>
        </Card>
      )}
    </div>
  );
}
