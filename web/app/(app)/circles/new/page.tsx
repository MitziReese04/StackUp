"use client";

import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AddressChip } from "@/components/address";
import { MemberPicker } from "@/components/member-picker";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/misc";
import { WizardSteps } from "@/components/wizard";
import { circleActions } from "@/lib/actions";
import { bpsLabel, periodLabel } from "@/lib/circle-utils";
import { formatNumber, toNumber, toUnits } from "@/lib/format";
import { useCircleFee } from "@/lib/queries";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

const PERIODS = [
  { label: "1 min (demo)", secs: 60 },
  { label: "1 week", secs: 7 * 86400 },
  { label: "2 weeks", secs: 14 * 86400 },
  { label: "1 month", secs: 30 * 86400 },
];

export default function NewCirclePage() {
  const me = useMe()!;
  const router = useRouter();
  const { run, busy } = useTx();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("50");
  const [period, setPeriod] = useState(60);
  const [members, setMembers] = useState<string[]>([me.address]);
  const [touched, setTouched] = useState(false);

  const units = toUnits(amount);
  const nameErr = !name.trim() ? "Give your circle a name." : name.length > 48 ? "Keep it under 48 characters." : null;
  const amountErr = !units || units <= BigInt(0) ? "Enter an amount greater than zero." : null;
  const membersErr =
    members.length < 2
      ? "Add at least 2 members."
      : members.length > 12
        ? "At most 12 members."
        : !members.includes(me.address)
          ? "Add yourself: the creator must be one of the members."
          : null;
  const each = units ? toNumber(units) : 0;
  const n = members.length;
  const feeBps = useCircleFee().data?.fee_bps ?? 0;
  const pot = each * Math.max(n, 2);
  const fee = Math.floor(pot * feeBps) / 10_000;

  const next = () => {
    setTouched(true);
    if (step === 0 && (nameErr || amountErr)) return;
    if (step === 1 && membersErr) return;
    setTouched(false);
    setStep((s) => s + 1);
  };

  const create = () =>
    run({
      ...circleActions.create({ name: name.trim(), contribution: units!, periodSecs: period, members }),
      onSuccess: (id) => router.push(`/circles/${id}`),
    });

  const summary = (
    <Card className="bg-primary-soft">
      <p className="label-micro text-jade-700 dark:text-jade-200">Summary</p>
      <p className="mt-2 text-ink">
        Each person pays <strong className="num">{formatNumber(each)} USDC</strong> every{" "}
        <strong>{periodLabel(period)}</strong> and receives{" "}
        <strong className="num text-gold-600 dark:text-gold-400">{formatNumber(pot)} USDC</strong> once.
      </p>
      {feeBps > 0 && (
        <p className="mt-2 text-ink-2">
          StackUp fee: <strong className="num">{bpsLabel(feeBps)}</strong> of each pot ({formatNumber(fee)} USDC), so you take home{" "}
          <strong className="num">{formatNumber(pot - fee)} USDC</strong>.
        </p>
      )}
      <p className="mt-2 text-ink-2">
        Collateral: <strong className="num">{formatNumber(each)} USDC</strong>, refunded at the end if you never miss a payment.
      </p>
      <p className="mt-2 text-ink-2">
        {Math.max(n, 2)} rounds · {Math.max(n, 2)} members
      </p>
    </Card>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-h1 font-bold text-heading">New circle</h1>
      <div className="mt-4 mb-6">
        <WizardSteps steps={["Basics", "Members & order", "Review"]} current={step} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          {step === 0 && (
            <div className="space-y-5">
              <Field label="Circle name" htmlFor="c-name" error={touched ? nameErr : null}>
                <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Barkada Circle" invalid={touched && !!nameErr} maxLength={48} />
              </Field>
              <Field label="Contribution per round" htmlFor="c-amt" error={touched ? amountErr : null} hint="Everyone pays the same amount each round.">
                <div className="relative">
                  <Input id="c-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num pr-16" invalid={touched && !!amountErr} />
                  <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-small font-semibold text-muted">USDC</span>
                </div>
              </Field>
              <Field label="Round length" hint="How long each member has to pay before the payout can be triggered.">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Round length">
                  {PERIODS.map((p) => (
                    <button
                      key={p.secs}
                      type="button"
                      role="radio"
                      aria-checked={period === p.secs}
                      onClick={() => setPeriod(p.secs)}
                      className={cn(
                        "h-11 rounded-[12px] border text-small font-semibold transition-colors",
                        period === p.secs ? "border-primary bg-primary-soft text-primary" : "border-line-strong text-ink hover:bg-surface-2",
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
          )}
          {step === 1 && (
            <div>
              <p className="mb-4 flex gap-2 text-small text-ink-2">
                <Info className="mt-0.5 size-4 shrink-0 text-sky-500" /> Drag to set the payout order. Member 1 receives the pot in round 1.
              </p>
              <MemberPicker members={members} onChange={setMembers} />
              {touched && membersErr && (
                <p role="alert" className="mt-3 text-small text-coral-700 dark:text-coral-500">
                  {membersErr}
                </p>
              )}
            </div>
          )}
          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-h2 font-bold text-heading">{name}</h2>
              <dl className="grid grid-cols-2 gap-4">
                <div>
                  <dt className="label-micro text-muted">Contribution</dt>
                  <dd className="num text-h3 font-semibold">{formatNumber(each)} USDC</dd>
                </div>
                <div>
                  <dt className="label-micro text-muted">Every</dt>
                  <dd className="text-h3 font-semibold">{periodLabel(period)}</dd>
                </div>
                <div>
                  <dt className="label-micro text-muted">Pot</dt>
                  <dd className="num text-h3 font-semibold">{formatNumber(pot)} USDC</dd>
                </div>
                <div>
                  <dt className="label-micro text-muted">StackUp fee</dt>
                  <dd className="num text-h3 font-semibold">
                    {feeBps > 0 ? `${bpsLabel(feeBps)} · ${formatNumber(fee)} USDC` : "None"}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="label-micro mb-2 text-muted">Payout order</p>
                <ol className="space-y-2">
                  {members.map((m, i) => (
                    <li key={m} className="flex items-center gap-3">
                      <span className="num w-6 text-small font-bold text-muted">{i + 1}.</span>
                      <AddressChip address={m} size={28} />
                    </li>
                  ))}
                </ol>
              </div>
              <p className="rounded-[12px] bg-surface-2 p-3 text-small text-ink-2">
                Each member joins by locking {formatNumber(each)} USDC as collateral. The circle starts automatically when everyone has joined.
                {feeBps > 0 && " The fee is written into the circle when you create it, so members see it before they join and it can never change."}
              </p>
            </div>
          )}

          <div className="mt-6 flex justify-between gap-3">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft /> Back
              </Button>
            ) : (
              <span />
            )}
            {step < 2 ? (
              <Button onClick={next}>
                Continue <ArrowRight />
              </Button>
            ) : (
              <Button onClick={create} loading={busy}>
                Create circle
              </Button>
            )}
          </div>
        </Card>
        <div className="lg:sticky lg:top-28 lg:self-start">{summary}</div>
      </div>
    </div>
  );
}
