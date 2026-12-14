"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, ExternalLink, GraduationCap, Info, Landmark, ShieldCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { useTx } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Skeleton } from "@/components/ui/misc";
import { circleUsdcTopUpXdr, circleUsdcWallet, xlmFor } from "@/lib/circle-usdc";
import { EXPERT_URL, knownName } from "@/lib/config";
import { shortAddress, toUnits } from "@/lib/format";
import { useMe, type Me } from "@/lib/store";
import { feeOf, MILESTONE, SCHOOL_NAME, tuition, TW_FEE_PCT, type TuitionEscrow, type TuitionStatus } from "@/lib/tuition";
import type { TxHelpers } from "@/components/tx-sheet";
import { cn } from "@/lib/utils";

const fmt = (n: number | string, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: d });

export default function TuitionPage() {
  return (
    <Suspense>
      <Tuition />
    </Suspense>
  );
}

function Tuition() {
  const me = useMe()!;
  const vault = useSearchParams().get("vault");
  const overview = useQuery({
    queryKey: ["tuition", me.address],
    queryFn: () => tuition.overview(me.address),
    refetchInterval: 10_000,
    retry: false,
  });
  const o = overview.data;
  const isSchool = Boolean(o && me.address === o.school.address);
  const down = Boolean(o?.enabled && !o.available) || overview.isError;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-h1 font-bold text-heading">Tuition</h1>
          <p className="text-ink-2">
            {isSchool
              ? "Tuition escrows paid to your school. Confirm enrolment, and the payer releases the money to you."
              : "Pay tuition into an escrow. The school confirms enrolment, then you release it: the money can only go to the school, and only when you say so."}
          </p>
        </div>
        <Chip tone="sky">Trustless Work · testnet</Chip>
      </div>

      {down && (
        <div role="alert" className="flex gap-3 rounded-[16px] border border-amber-500/60 bg-amber-500/10 p-4 text-small text-amber-700 dark:text-amber-500">
          <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">Trustless Work&apos;s testnet API isn&apos;t reachable right now.</span> Escrows already on
            Stellar are safe and unchanged; new payments and escrow steps are paused. Try again in a minute.
          </p>
        </div>
      )}

      {overview.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : o && !o.enabled ? (
        <EmptyState
          title="Tuition escrows aren't set up"
          text="Add a Trustless Work testnet API key as TRUSTLESS_WORK_API_KEY in web/.env.local and run scripts/setup.sh, then restart the app."
        />
      ) : (
        <>
          {!isSchool && o && <NewEscrow me={me} school={o.school} disabled={down} fromVault={vault} />}
          <EscrowList me={me} escrows={o?.escrows ?? []} isSchool={isSchool} disabled={down} loading={overview.isFetching && !o} />
        </>
      )}
    </div>
  );
}

function NewEscrow({ me, school, disabled, fromVault }: { me: Me; school: { name: string; address: string }; disabled: boolean; fromVault: string | null }) {
  const { run, busy } = useTx();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("50");
  const n = Number(amount.replace(/,/g, ""));
  const valid = n >= 1 && n <= 1000;
  const wallet = useQuery({ queryKey: ["circle-usdc", me.address], queryFn: () => circleUsdcWallet(me.address), refetchInterval: 15_000 });
  const short = valid && wallet.data ? Math.max(0, n - wallet.data.usdc) : 0;
  const swap = useQuery({ queryKey: ["xlm-for", short.toFixed(2)], queryFn: () => xlmFor(short), enabled: short > 0, staleTime: 20_000 });
  const fee = valid ? feeOf(n) : 0;

  const pay = () =>
    run({
      title: `Pay ${fmt(n)} USDC tuition into escrow`,
      kind: "token",
      amount: { units: toUnits(String(n)) ?? BigInt(0), caption: `To ${school.name}, held in escrow` },
      action: async (h) => {
        const top = await circleUsdcTopUpXdr(h.address, n);
        if (top) await h.sendXdr(top.xdr); // trustline and/or XLM → Circle USDC swap
        const { contractId } = await step(h, { action: "deploy", amount: n });
        await step(h, { action: "fund", contractId });
        return { contractId };
      },
      successTitle: "Tuition is in escrow",
      successText: `${school.name} can confirm enrolment now. The money stays locked until you release it.`,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ["tuition"] });
        void qc.invalidateQueries({ queryKey: ["circle-usdc"] });
      },
    });

  return (
    <Card className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
          <GraduationCap className="size-5" />
        </span>
        <div>
          <h2 className="text-h3 font-semibold text-heading">Pay tuition</h2>
          <p className="text-small text-muted">
            {school.name} · {MILESTONE.toLowerCase()}
          </p>
        </div>
      </div>
      <WalletNote fromVault={fromVault} />
      <Field label="Tuition (USDC)" htmlFor="tuition-amount">
        <Input id="tuition-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num" />
      </Field>
      <dl className="num space-y-2 rounded-[16px] border border-line p-4 text-small">
        <Row k="Into escrow now" v={`${valid ? fmt(n, 7) : "—"} USDC`} />
        <Row
          k={`Trustless Work fee (${TW_FEE_PCT}%, on release)`}
          v={`−${valid ? fmt(fee, 7) : "—"} USDC`}
          hint="Trustless Work's protocol fee, charged on testnet too. StackUp adds no fee."
        />
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-sans font-semibold text-ink">{school.name} receives</dt>
          <dd className="font-semibold">{valid ? fmt(n - fee, 7) : "—"} USDC</dd>
        </div>
      </dl>
      <p className="text-small text-muted">
        {wallet.isLoading
          ? "Checking your wallet…"
          : wallet.data
            ? short > 0
              ? `You have ${fmt(wallet.data.usdc)} Circle USDC. About ${swap.data ? fmt(swap.data) : "…"} XLM will be swapped for the other ${fmt(short)} on Stellar's testnet exchange first.`
              : `You have ${fmt(wallet.data.usdc)} Circle USDC, enough for this.`
            : "Couldn't read your wallet's balances."}
      </p>
      <div className="flex justify-end">
        <Button size="lg" disabled={!valid || busy || disabled || !school.address} onClick={pay}>
          <ShieldCheck /> Create & fund escrow
        </Button>
      </div>
    </Card>
  );
}

function WalletNote({ fromVault }: { fromVault: string | null }) {
  return (
    <p className="flex gap-2 rounded-[14px] bg-surface-2 p-3 text-small text-ink-2">
      <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span>
        {fromVault ? "Paying for your vault's goal? " : ""}The escrow is paid from your wallet in Circle&apos;s testnet USDC, not from vault
        savings: Trustless Work can&apos;t take StackUp&apos;s test USDC. If you don&apos;t have enough, StackUp swaps a little XLM for it.
      </span>
    </p>
  );
}

function Row({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="font-sans text-ink-2">
        {k}
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </dt>
      <dd>{v}</dd>
    </div>
  );
}

/** One escrow step: Trustless Work builds it, our server checks it, the active persona/wallet signs, Trustless Work submits it. */
async function step(h: TxHelpers, b: { action: "deploy" | "fund" | "mark" | "approve" | "release"; contractId?: string; amount?: number }) {
  h.setStep("preparing");
  const { xdr } = await tuition.build({ ...b, address: h.address });
  const signedXdr = await h.signXdr(xdr);
  const r = await tuition.submit({ ...b, address: h.address, signedXdr });
  h.track(r.hash);
  return { contractId: r.contractId ?? b.contractId ?? "" };
}

const STEPS: Array<[TuitionStatus, string]> = [
  ["funded", "Funded"],
  ["marked", "Enrolment confirmed"],
  ["approved", "Approved"],
  ["released", "Paid to school"],
];
const ORDER: TuitionStatus[] = ["created", "funded", "marked", "approved", "released"];

function EscrowList({ me, escrows, isSchool, disabled, loading }: { me: Me; escrows: TuitionEscrow[]; isSchool: boolean; disabled: boolean; loading: boolean }) {
  if (loading) return <Skeleton className="h-40 w-full" />;
  return (
    <section className="space-y-3" aria-labelledby="escrows">
      <h2 id="escrows" className="text-h3 font-semibold text-heading">
        {isSchool ? "Tuition paid to you" : "Your tuition escrows"}
      </h2>
      {escrows.length === 0 ? (
        <p className="rounded-[16px] border border-dashed border-line-strong p-5 text-center text-ink-2">
          {isSchool ? "No tuition escrows yet. They appear here as soon as a family funds one." : "No tuition escrows yet."}
        </p>
      ) : (
        escrows.map((e) => <EscrowCard key={e.contractId} e={e} me={me} isSchool={isSchool} disabled={disabled} />)
      )}
    </section>
  );
}

function EscrowCard({ e, me, isSchool, disabled }: { e: TuitionEscrow; me: Me; isSchool: boolean; disabled: boolean }) {
  const { run, busy } = useTx();
  const qc = useQueryClient();
  const at = ORDER.indexOf(e.status);
  const done = () => void qc.invalidateQueries({ queryKey: ["tuition"] });
  const units = toUnits(e.amount) ?? BigInt(0);
  const payer = knownName(e.approver)?.name ?? shortAddress(e.approver);

  let action: React.ReactNode = null;
  if (isSchool && e.status === "funded") {
    action = (
      <Button
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: "Confirm enrolment",
            kind: "other",
            action: (h) => step(h, { action: "mark", contractId: e.contractId }),
            successTitle: "Enrolment confirmed",
            successText: `${payer} can now approve and release the tuition to you.`,
            onSuccess: done,
          })
        }
      >
        <Check /> Confirm enrolment
      </Button>
    );
  } else if (!isSchool && me.address === e.approver && (e.status === "marked" || e.status === "approved")) {
    action = (
      <Button
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: "Approve & release tuition",
            kind: "other",
            amount: { units, caption: `Released to ${SCHOOL_NAME}` },
            action: async (h) => {
              if (e.status === "marked") await step(h, { action: "approve", contractId: e.contractId });
              await step(h, { action: "release", contractId: e.contractId });
            },
            successTitle: "Tuition paid",
            successText: `${SCHOOL_NAME} received ${fmt(e.schoolGets, 7)} USDC; Trustless Work kept its ${TW_FEE_PCT}% fee (${fmt(e.fee, 7)} USDC).`,
            onSuccess: done,
          })
        }
      >
        <Landmark /> {e.status === "marked" ? "Approve & release" : "Release"}
      </Button>
    );
  } else if (!isSchool && e.status === "created") {
    action = (
      <Button
        variant="secondary"
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: "Fund tuition escrow",
            kind: "token",
            amount: { units, caption: `To ${SCHOOL_NAME}, held in escrow` },
            action: async (h) => {
              const top = await circleUsdcTopUpXdr(h.address, Number(e.amount));
              if (top) await h.sendXdr(top.xdr);
              await step(h, { action: "fund", contractId: e.contractId });
            },
            successTitle: "Tuition is in escrow",
            onSuccess: done,
          })
        }
      >
        Fund escrow
      </Button>
    );
  }

  const waiting =
    e.status === "created"
      ? "Not funded yet."
      : e.status === "funded"
        ? isSchool
          ? "Confirm enrolment to let the payer release it."
          : `Waiting for ${SCHOOL_NAME} to confirm enrolment.`
        : e.status === "marked" || e.status === "approved"
          ? isSchool
            ? `Waiting for ${payer} to release it.`
            : "Enrolment confirmed. Release the tuition when you're ready."
          : e.status === "released"
            ? `Paid: ${fmt(e.schoolGets, 7)} USDC to ${SCHOOL_NAME} · ${fmt(e.fee, 7)} USDC Trustless Work fee (${TW_FEE_PCT}%).`
            : "In dispute: StackUp's admin resolves it.";

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-heading">{isSchool ? `From ${payer}` : `To ${SCHOOL_NAME}`}</p>
          <p className="num text-h3 font-bold text-ink">
            {fmt(e.amount, 7)} <span className="text-small font-semibold text-muted">USDC</span>
          </p>
        </div>
        <a
          href={`${EXPERT_URL}/contract/${e.contractId}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-small font-semibold text-sky-700 hover:underline dark:text-sky-500"
        >
          Escrow {shortAddress(e.contractId)} <ExternalLink className="size-3.5" aria-label="(opens in a new tab)" />
        </a>
      </div>
      <ol className="grid grid-cols-4 gap-2" aria-label="Escrow progress">
        {STEPS.map(([s, label]) => {
          const ok = at >= ORDER.indexOf(s);
          return (
            <li key={s} className="space-y-1.5">
              <span className={cn("block h-1.5 rounded-full", ok ? "bg-primary" : "bg-surface-2")} />
              <span className={cn("flex items-center gap-1 text-[12px] leading-tight", ok ? "font-semibold text-ink" : "text-muted")}>
                {ok && <Check className="size-3.5 shrink-0 text-primary" aria-hidden />}
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-small text-ink-2">{waiting}</p>
        {action}
      </div>
    </Card>
  );
}
