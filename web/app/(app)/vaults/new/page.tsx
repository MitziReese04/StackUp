"use client";

import { StrKey } from "@stellar/stellar-sdk";
import { ArrowLeft, ArrowRight, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AddressChip } from "@/components/address";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Slider } from "@/components/ui/misc";
import { WizardSteps } from "@/components/wizard";
import { vaultActions } from "@/lib/actions";
import { CHARITY_ADDRESS, PERSONAS } from "@/lib/config";
import { formatDate, formatNumber, nowSecs, toNumber, toUnits } from "@/lib/format";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";

const EMOJIS = ["🎓", "🏠", "✈️", "🩺", "💍", "🚗", "👶", "💻", "🛟", "🌱", "🎁", "🏍️"];
const QUICK = [
  { label: "1 min (demo)", secs: 60 },
  { label: "3 months", secs: 90 * 86400 },
  { label: "6 months", secs: 182 * 86400 },
  { label: "1 year", secs: 365 * 86400 },
];

function toLocalInput(secs: number) {
  const d = new Date(secs * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function NewVaultPage() {
  const me = useMe()!;
  const router = useRouter();
  const { run, busy } = useTx();
  const [step, setStep] = useState(0);
  const [touched, setTouched] = useState(false);

  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🎓");
  const [target, setTarget] = useState("2000");
  const [unlock, setUnlock] = useState(() => nowSecs() + 90 * 86400);
  // Quick picks are relative: counted from the moment you press Create.
  const [relative, setRelative] = useState<number | null>(90 * 86400);
  const [guardians, setGuardians] = useState<string[]>([]);
  const [guardianDraft, setGuardianDraft] = useState("");
  const [threshold, setThreshold] = useState(1);
  const [penaltyBps, setPenaltyBps] = useState(1000);
  const [penaltyTo, setPenaltyTo] = useState(CHARITY_ADDRESS);

  const targetUnits = toUnits(target);
  const errs = useMemo(
    () => ({
      name: !name.trim() ? "Name your goal." : name.length > 48 ? "Keep it under 48 characters." : null,
      target: !targetUnits || targetUnits <= BigInt(0) ? "Enter a target greater than zero." : null,
      unlock: relative === null && unlock <= nowSecs() + 20 ? "Pick a time in the future." : null,
      guardian: guardianDraft && !StrKey.isValidEd25519PublicKey(guardianDraft.trim()) ? "Not a valid Stellar address." : null,
      penaltyTo: !StrKey.isValidEd25519PublicKey(penaltyTo) ? "Enter a valid Stellar address for the penalty." : null,
    }),
    [name, targetUnits, unlock, relative, guardianDraft, penaltyTo],
  );
  const effThreshold = guardians.length ? Math.min(Math.max(threshold, 1), guardians.length) : 0;

  const stepValid = [!errs.name && !errs.target, !errs.unlock, !errs.penaltyTo, true][step];
  const next = () => {
    setTouched(true);
    if (!stepValid) return;
    setTouched(false);
    setStep((s) => s + 1);
  };

  const addGuardian = (a: string) => {
    const addr = a.trim();
    if (!StrKey.isValidEd25519PublicKey(addr) || addr === me.address || guardians.includes(addr) || guardians.length >= 5) return;
    setGuardians([...guardians, addr]);
    setGuardianDraft("");
    if (threshold < 1) setThreshold(1);
  };

  const create = () =>
    run({
      ...vaultActions.create({
        name: name.trim(),
        icon,
        target: targetUnits!,
        unlockTime: relative !== null ? nowSecs() + relative : unlock,
        guardians,
        threshold: effThreshold,
        penaltyBps,
        penaltyTo,
      }),
      onSuccess: (id) => router.push(`/vaults/${id}`),
    });

  const exPenalty = (100 * penaltyBps) / 10000;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-h1 font-bold text-heading">New goal vault</h1>
      <div className="mt-4 mb-6">
        <WizardSteps steps={["Goal", "Lock", "Safety", "Review"]} current={step} />
      </div>
      <Card>
        {step === 0 && (
          <div className="space-y-5">
            <Field label="What are you saving for?" htmlFor="v-name" error={touched ? errs.name : null}>
              <Input id="v-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tuition for next school year" maxLength={48} invalid={touched && !!errs.name} />
            </Field>
            <Field label="Pick an icon">
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-12" role="radiogroup" aria-label="Icon">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    role="radio"
                    aria-checked={icon === e}
                    aria-label={`Icon ${e}`}
                    onClick={() => setIcon(e)}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-[12px] border text-[22px] transition-transform hover:scale-105",
                      icon === e ? "border-primary bg-primary-soft ring-2 ring-primary" : "border-line",
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Target amount" htmlFor="v-target" error={touched ? errs.target : null}>
              <div className="relative">
                <Input id="v-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className="num pr-16" invalid={touched && !!errs.target} />
                <span className="absolute top-1/2 right-3.5 -translate-y-1/2 text-small font-semibold text-muted">USDC</span>
              </div>
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <Field label="Quick picks">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {QUICK.map((q) => (
                  <button
                    key={q.secs}
                    type="button"
                    onClick={() => {
                      setUnlock(nowSecs() + q.secs);
                      setRelative(q.secs);
                    }}
                    className="h-11 rounded-[12px] border border-line-strong text-small font-semibold hover:border-primary hover:bg-primary-soft"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Unlocks on" htmlFor="v-unlock" error={touched ? errs.unlock : null} hint="Until then, withdrawing costs a penalty — unless your guardians approve an emergency.">
              <Input
                id="v-unlock"
                type="datetime-local"
                value={toLocalInput(unlock)}
                onChange={(e) => {
                  const t = new Date(e.target.value).getTime();
                  if (!Number.isNaN(t)) {
                    setUnlock(Math.floor(t / 1000));
                    setRelative(null);
                  }
                }}
                invalid={touched && !!errs.unlock}
              />
            </Field>
            <p className="flex items-center gap-2 rounded-[12px] bg-primary-soft p-3 text-small text-jade-800 dark:text-jade-100">
              <Lock className="size-4" /> Locked until <strong>{formatDate(unlock, true)}</strong>
            </p>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <Field label={`Guardians (${guardians.length}/5)`} hint="People you trust who can unlock the vault early in an emergency." error={errs.guardian}>
              <ul className="space-y-2">
                {guardians.map((g) => (
                  <li key={g} className="flex items-center justify-between rounded-[12px] border border-line p-2.5">
                    <AddressChip address={g} size={28} />
                    <button type="button" aria-label="Remove guardian" onClick={() => setGuardians(guardians.filter((x) => x !== g))} className="rounded-md p-2 text-muted hover:text-coral-700">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {PERSONAS.filter((p) => p.id !== "admin" && p.address && p.address !== me.address && !guardians.includes(p.address)).map((p) => (
                  <button key={p.id} type="button" onClick={() => addGuardian(p.address)} className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-3 py-1.5 text-small font-semibold hover:border-primary hover:bg-primary-soft">
                    <Plus className="size-3.5" /> {p.name} {p.flag}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input value={guardianDraft} onChange={(e) => setGuardianDraft(e.target.value)} placeholder="Paste a G… address" className="num" aria-label="Guardian address" />
                <Button type="button" variant="secondary" onClick={() => addGuardian(guardianDraft)}>
                  Add
                </Button>
              </div>
            </Field>

            {guardians.length > 0 && (
              <Field label={`Approvals needed: ${effThreshold} of ${guardians.length}`}>
                <Slider min={1} max={guardians.length} step={1} value={[effThreshold]} onValueChange={([v]) => setThreshold(v)} aria-label="Approval threshold" />
              </Field>
            )}

            <Field label={`Early-withdrawal penalty: ${penaltyBps / 100}%`} hint="Keeps you honest with yourself. Up to 50%.">
              <Slider min={0} max={5000} step={100} value={[penaltyBps]} onValueChange={([v]) => setPenaltyBps(v)} aria-label="Penalty percent" />
              <p className="rounded-[12px] bg-coral-500/8 p-3 text-small text-ink">
                Withdrawing <strong className="num">100</strong> early costs <strong className="num text-coral-700 dark:text-coral-500">{formatNumber(exPenalty)}</strong> — you get <strong className="num">{formatNumber(100 - exPenalty)}</strong>.
              </p>
            </Field>

            <Field label="Penalty goes to" htmlFor="v-pto" error={touched ? errs.penaltyTo : null}>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setPenaltyTo(CHARITY_ADDRESS)} className={cn("rounded-full border px-3 py-1.5 text-small font-semibold", penaltyTo === CHARITY_ADDRESS ? "border-primary bg-primary-soft text-primary" : "border-line-strong")}>
                  💚 Charity fund
                </button>
              </div>
              <Input id="v-pto" value={penaltyTo} onChange={(e) => setPenaltyTo(e.target.value.trim())} className="num" invalid={touched && !!errs.penaltyTo} />
            </Field>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <span className="flex size-16 items-center justify-center rounded-[18px] bg-primary-soft text-[34px]">{icon}</span>
              <div>
                <h2 className="text-h2 font-bold text-heading">{name}</h2>
                <p className="num text-ink-2">Target {formatNumber(toNumber(targetUnits ?? BigInt(0)))} USDC</p>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[14px] bg-surface-2 p-4">
                <dt className="label-micro text-muted">Unlocks</dt>
                <dd className="font-semibold">{formatDate(unlock, true)}</dd>
              </div>
              <div className="rounded-[14px] bg-surface-2 p-4">
                <dt className="label-micro text-muted">Early-withdrawal penalty</dt>
                <dd className="font-semibold">{penaltyBps / 100}%</dd>
              </div>
              <div className="rounded-[14px] bg-surface-2 p-4 sm:col-span-2">
                <dt className="label-micro flex items-center gap-1 text-muted">
                  <ShieldCheck className="size-3.5" /> Guardians
                </dt>
                <dd className="mt-2 space-y-2">
                  {guardians.length ? guardians.map((g) => <AddressChip key={g} address={g} size={26} />) : <span className="text-ink-2">No guardians — emergencies aren&apos;t possible.</span>}
                  {guardians.length > 0 && <p className="text-small text-ink-2">{effThreshold} of {guardians.length} must approve an emergency.</p>}
                </dd>
              </div>
            </dl>
          </div>
        )}

        <div className="mt-6 flex justify-between">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft /> Back
            </Button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <Button onClick={next}>
              Continue <ArrowRight />
            </Button>
          ) : (
            <Button onClick={create} loading={busy}>
              <Lock /> Create vault
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
