"use client";

import { StrKey } from "@stellar/stellar-sdk";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, ExternalLink, Info, Landmark, ShieldCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { useTx, type TxHelpers } from "@/components/tx-sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Field, Input, Skeleton } from "@/components/ui/misc";
import { circleUsdcTopUpXdr, circleUsdcWallet, xlmFor } from "@/lib/circle-usdc";
import { EXPERT_URL, knownName, PERSONAS, SAVER_PERSONAS } from "@/lib/config";
import { shortAddress, toUnits } from "@/lib/format";
import {
  CIRCLE_USDC,
  cleanMilestone,
  cleanPayeeName,
  feeOf,
  stackupFeeOf,
  isPurpose,
  MILESTONE_MAX,
  PAYEE_NAME_MAX,
  PURPOSES,
  purposeOf,
  safePay,
  TW_FEE_PCT,
  type PurposeId,
  type SafePayEscrow,
  type SafePayStatus,
  type StepBody,
} from "@/lib/safe-pay";
import { useMe, type Me } from "@/lib/store";
import { cn } from "@/lib/utils";

const fmt = (n: number | string, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: d });

const ADMIN_ADDRESS = PERSONAS.find((p) => p.id === "admin")?.address;

export default function SafePayPage() {
  return (
    <Suspense>
      <SafePay />
    </Suspense>
  );
}

function SafePay() {
  const me = useMe()!;
  const params = useSearchParams();
  const vault = params.get("vault");
  const purpose = params.get("purpose");
  const overview = useQuery({
    queryKey: ["safe-pay", me.address],
    queryFn: () => safePay.overview(me.address),
    refetchInterval: 10_000,
    retry: false,
  });
  const o = overview.data;
  const isSchool = Boolean(o && me.address === o.payee.address); // the demo school only receives
  const down = Boolean(o?.enabled && !o.available) || overview.isError;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-h1 font-bold text-heading">Safe Pay</h1>
          <p className="text-ink-2">
            {isSchool
              ? "Escrow payments made to you. Confirm when you've done your part, and the payer releases the money to you."
              : "Pay into an escrow for tuition, rent, a repair or a purchase. The payee confirms they've done their part, then you release it: the money can only go to them, and only when you say so."}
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
          title="Safe Pay isn't set up"
          text="Add a Trustless Work testnet API key as TRUSTLESS_WORK_API_KEY in web/.env.local and run scripts/setup.sh, then restart the app."
        />
      ) : (
        <>
          {!isSchool && o && (
            <NewPayment key={me.address} me={me} school={o.payee} feePct={o.stackupFeePct} disabled={down} fromVault={vault} initialPurpose={isPurpose(purpose) ? purpose : "tuition"} />
          )}
          <EscrowList me={me} escrows={o?.escrows ?? []} isSchool={isSchool} disabled={down} />
        </>
      )}
    </div>
  );
}

function NewPayment({
  me,
  school,
  feePct,
  disabled,
  fromVault,
  initialPurpose,
}: {
  me: Me;
  school: { name: string; address: string };
  /** StackUp's fee on new escrows (0 when the server has no treasury configured). */
  feePct: number;
  disabled: boolean;
  fromVault: string | null;
  initialPurpose: PurposeId;
}) {
  const { run, busy } = useTx();
  const qc = useQueryClient();
  const [purpose, setPurpose] = useState<PurposeId>(initialPurpose);
  const [milestone, setMilestone] = useState<string>(purposeOf(initialPurpose).milestone);
  const [amount, setAmount] = useState("50");
  const [payeeId, setPayeeId] = useState("school"); // "school", a saver persona's id, or "other"
  const [otherAddress, setOtherAddress] = useState("");
  const [otherName, setOtherName] = useState("");
  const n = Number(amount.replace(/,/g, ""));
  const validAmount = n >= 1 && n <= 1000;
  const m = cleanMilestone(milestone);
  const validMilestone = m.length >= 3;
  const p = purposeOf(purpose);

  const savers = SAVER_PERSONAS.filter((x) => x.address && x.address !== me.address);
  const other = payeeId === "other";
  const pasted = otherAddress.trim();
  const saver = savers.find((x) => x.id === payeeId);
  const payee = other
    ? { address: pasted, name: cleanPayeeName(otherName) || knownName(pasted)?.name || (pasted ? shortAddress(pasted) : "The payee") }
    : saver
      ? { address: saver.address, name: saver.name }
      : school;
  const addressError = !payee.address
    ? null
    : !StrKey.isValidEd25519PublicKey(payee.address)
      ? "That isn't a valid Stellar address. It starts with G and has 56 characters."
      : payee.address === me.address
        ? "That's your own address. You can't pay yourself."
        : payee.address === ADMIN_ADDRESS
          ? "StackUp's admin resolves disputes, so it can't be the payee."
          : null;
  // Checked before paying: without an account and a Circle USDC trustline, the escrow could never be released.
  const payeeWallet = useQuery({
    queryKey: ["circle-usdc", payee.address],
    queryFn: () => circleUsdcWallet(payee.address),
    enabled: Boolean(payee.address) && !addressError,
    refetchInterval: 15_000,
    retry: false,
  });
  const missing = (payeeWallet.error as { response?: { status?: number } } | null)?.response?.status === 404;
  const payeeError =
    addressError ??
    (missing
      ? `${payee.name}'s account isn't on Stellar testnet yet. Fund it with Friendbot first.`
      : payeeWallet.isError
        ? "Couldn't check this account on Stellar testnet. Trying again…"
        : payeeWallet.data && !payeeWallet.data.trustline
          ? `${payee.name} can't receive Circle's testnet USDC yet. They must add a USDC trustline (issuer ${shortAddress(CIRCLE_USDC.issuer)}) to their wallet first.`
          : null);
  const payeeReady = Boolean(payee.address) && !payeeError && Boolean(payeeWallet.data?.trustline);

  const wallet = useQuery({ queryKey: ["circle-usdc", me.address], queryFn: () => circleUsdcWallet(me.address), refetchInterval: 15_000 });
  const short = validAmount && wallet.data ? Math.max(0, n - wallet.data.usdc) : 0;
  const swap = useQuery({ queryKey: ["xlm-for", short.toFixed(2)], queryFn: () => xlmFor(short), enabled: short > 0, staleTime: 20_000 });
  const fee = validAmount ? feeOf(n) : 0;
  const stackupFee = validAmount ? stackupFeeOf(n, feePct) : 0;

  const choose = (id: PurposeId) => {
    setPurpose(id);
    setMilestone(purposeOf(id).milestone);
  };

  const pay = () =>
    run({
      title: `Pay ${fmt(n)} USDC into escrow`,
      kind: "token",
      amount: { units: toUnits(String(n)) ?? BigInt(0), caption: `${p.emoji} ${p.label} · to ${payee.name}, held in escrow` },
      action: async (h) => {
        const top = await circleUsdcTopUpXdr(h.address, n);
        if (top) await h.sendXdr(top.xdr); // trustline and/or XLM → Circle USDC swap
        const { contractId } = await step(h, { action: "deploy", amount: n, purpose, milestone: m, payee: payee.address, payeeName: payee.name });
        await step(h, { action: "fund", contractId });
        return { contractId };
      },
      successTitle: "Your payment is in escrow",
      successText: `${payee.name} can confirm “${m}” now. The money stays locked until you release it.`,
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: ["safe-pay"] });
        void qc.invalidateQueries({ queryKey: ["circle-usdc"] });
      },
    });

  return (
    <Card className="space-y-5">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary-soft text-primary">
          <ShieldCheck className="size-5" />
        </span>
        <div>
          <h2 className="text-h3 font-semibold text-heading">Pay safely</h2>
          <p className="text-small text-muted">To {payee.name}</p>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-small font-semibold text-ink">What are you paying for?</legend>
        <div className="flex flex-wrap gap-2">
          {PURPOSES.map((x) => (
            <PickChip key={x.id} emoji={x.emoji} label={x.label} active={purpose === x.id} onClick={() => choose(x.id)} />
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-small font-semibold text-ink">Who are you paying?</legend>
        <div className="flex flex-wrap gap-2">
          <PickChip emoji="🏫" label={school.name} active={payeeId === "school"} onClick={() => setPayeeId("school")} />
          {savers.map((x) => (
            <PickChip key={x.id} emoji={x.flag} label={x.name} active={payeeId === x.id} onClick={() => setPayeeId(x.id)} />
          ))}
          <PickChip emoji="✍️" label="Someone else" active={other} onClick={() => setPayeeId("other")} />
        </div>
      </fieldset>

      {other ? (
        <div className="space-y-4">
          <Field
            label="Their Stellar address"
            htmlFor="sp-payee"
            error={payeeError}
            hint={
              !pasted
                ? "Their public key on Stellar testnet. It starts with G."
                : payeeReady
                  ? "This account can receive the payment."
                  : "Checking this account on Stellar testnet…"
            }
          >
            <Input
              id="sp-payee"
              value={otherAddress}
              placeholder="G…"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setOtherAddress(e.target.value)}
              className="num"
            />
          </Field>
          <Field label="Their name (optional)" htmlFor="sp-payee-name">
            <Input id="sp-payee-name" value={otherName} maxLength={PAYEE_NAME_MAX} placeholder="e.g. Maria" onChange={(e) => setOtherName(e.target.value)} />
          </Field>
          <p className="text-small text-muted">They confirm the payment by opening StackUp with this wallet and going to Safe Pay.</p>
        </div>
      ) : (
        payeeError && (
          <p role="alert" className="flex items-center gap-1.5 text-small text-coral-700 dark:text-coral-500">
            <CircleAlert className="size-4 shrink-0" aria-hidden /> {payeeError}
          </p>
        )
      )}

      <Field
        label="The payee must confirm"
        htmlFor="sp-milestone"
        error={milestone && !validMilestone ? "Describe what they must confirm (at least 3 characters)." : undefined}
      >
        <Input
          id="sp-milestone"
          value={milestone}
          maxLength={MILESTONE_MAX}
          placeholder="e.g. Laptop delivered and working"
          onChange={(e) => setMilestone(e.target.value)}
        />
      </Field>

      <WalletNote fromVault={fromVault} />

      <Field label="Amount (USDC)" htmlFor="sp-amount">
        <Input id="sp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="num" />
      </Field>
      <dl className="num space-y-2 rounded-[16px] border border-line p-4 text-small">
        <Row k="Into escrow now" v={`${validAmount ? fmt(n, 7) : "—"} USDC`} />
        <Row
          k={`Trustless Work fee (${TW_FEE_PCT}%, on release)`}
          v={`−${validAmount ? fmt(fee, 7) : "—"} USDC`}
          hint="Trustless Work's protocol fee, charged on testnet too."
        />
        {feePct > 0 && (
          <Row
            k={`StackUp fee (${feePct}%, on release)`}
            v={`−${validAmount ? fmt(stackupFee, 7) : "—"} USDC`}
            hint="StackUp's platform fee, written into the escrow when it's created and paid to StackUp's treasury on release."
          />
        )}
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-sans font-semibold text-ink">{payee.name} receives</dt>
          <dd className="font-semibold">{validAmount ? fmt(n - fee - stackupFee, 7) : "—"} USDC</dd>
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
        <Button size="lg" disabled={!validAmount || !validMilestone || busy || disabled || !payeeReady} onClick={pay}>
          <ShieldCheck /> Create & fund escrow
        </Button>
      </div>
    </Card>
  );
}

function PickChip({ emoji, label, active, onClick }: { emoji: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3.5 py-1.5 text-small font-semibold transition-colors",
        active ? "border-primary bg-primary-soft text-primary" : "border-line-strong text-ink-2 hover:bg-surface-2",
      )}
    >
      <span aria-hidden>{emoji}</span> {label}
    </button>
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
async function step(h: TxHelpers, b: Omit<StepBody, "address">) {
  h.setStep("preparing");
  const { xdr } = await safePay.build({ ...b, address: h.address });
  const signedXdr = await h.signXdr(xdr);
  const r = await safePay.submit({ ...b, address: h.address, signedXdr });
  h.track(r.hash);
  return { contractId: r.contractId ?? b.contractId ?? "" };
}

const STEPS: Array<[SafePayStatus, string]> = [
  ["funded", "Funded"],
  ["marked", "Confirmed by payee"],
  ["approved", "Approved"],
  ["released", "Paid to payee"],
];
const ORDER: SafePayStatus[] = ["created", "funded", "marked", "approved", "released"];

function EscrowList({ me, escrows, isSchool, disabled }: { me: Me; escrows: SafePayEscrow[]; isSchool: boolean; disabled: boolean }) {
  return (
    <section className="space-y-3" aria-labelledby="escrows">
      <h2 id="escrows" className="text-h3 font-semibold text-heading">
        {isSchool ? "Payments to you" : "Your escrow payments"}
      </h2>
      {escrows.length === 0 ? (
        <p className="rounded-[16px] border border-dashed border-line-strong p-5 text-center text-ink-2">
          {isSchool ? "No escrow payments to you yet. They appear here as soon as someone creates one." : "No escrow payments yet."}
        </p>
      ) : (
        escrows.map((e) => <EscrowCard key={e.contractId} e={e} me={me} disabled={disabled} />)
      )}
    </section>
  );
}

function EscrowCard({ e, me, disabled }: { e: SafePayEscrow; me: Me; disabled: boolean }) {
  const isPayee = e.payee === me.address;
  const known = knownName(e.payee);
  const payeeName = known?.name ?? e.payeeName;
  const { run, busy } = useTx();
  const qc = useQueryClient();
  const at = ORDER.indexOf(e.status);
  const done = () => void qc.invalidateQueries({ queryKey: ["safe-pay"] });
  const units = toUnits(e.amount) ?? BigInt(0);
  const payer = knownName(e.payer)?.name ?? shortAddress(e.payer);
  const p = purposeOf(e.purpose);
  const ms = e.milestone.description;

  let action: React.ReactNode = null;
  if (isPayee && e.status === "funded") {
    action = (
      <Button
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: `Confirm: ${ms}`,
            kind: "other",
            action: (h) => step(h, { action: "mark", contractId: e.contractId }),
            successTitle: "Confirmed",
            successText: `${payer} can now approve and release the payment to you.`,
            onSuccess: done,
          })
        }
      >
        <Check /> Confirm
      </Button>
    );
  } else if (!isPayee && me.address === e.payer && (e.status === "marked" || e.status === "approved")) {
    action = (
      <Button
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: "Approve & release payment",
            kind: "other",
            amount: { units, caption: `Released to ${payeeName}` },
            action: async (h) => {
              if (e.status === "marked") await step(h, { action: "approve", contractId: e.contractId });
              await step(h, { action: "release", contractId: e.contractId });
            },
            successTitle: "Payment released",
            successText: `${payeeName} received ${fmt(e.payeeGets, 7)} USDC. Fees: ${fmt(e.fee, 7)} USDC to Trustless Work (${TW_FEE_PCT}%)${Number(e.stackupFee) > 0 ? ` and ${fmt(e.stackupFee, 7)} USDC to StackUp (${e.stackupFeePct}%)` : ""}.`,
            onSuccess: done,
          })
        }
      >
        <Landmark /> {e.status === "marked" ? "Approve & release" : "Release"}
      </Button>
    );
  } else if (!isPayee && e.status === "created") {
    action = (
      <Button
        variant="secondary"
        disabled={busy || disabled}
        onClick={() =>
          run({
            title: "Fund escrow",
            kind: "token",
            amount: { units, caption: `To ${payeeName}, held in escrow` },
            action: async (h) => {
              const top = await circleUsdcTopUpXdr(h.address, Number(e.amount));
              if (top) await h.sendXdr(top.xdr);
              await step(h, { action: "fund", contractId: e.contractId });
            },
            successTitle: "Your payment is in escrow",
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
        ? isPayee
          ? `Confirm “${ms}” to let ${payer} release it.`
          : `Waiting for ${payeeName} to confirm: ${ms}.`
        : e.status === "marked" || e.status === "approved"
          ? isPayee
            ? `Waiting for ${payer} to release it.`
            : `${payeeName} confirmed: ${ms}. Release the payment when you're happy.`
          : e.status === "released"
            ? `Paid: ${fmt(e.payeeGets, 7)} USDC to ${payeeName} · ${fmt(e.fee, 7)} USDC Trustless Work fee (${TW_FEE_PCT}%)${Number(e.stackupFee) > 0 ? ` · ${fmt(e.stackupFee, 7)} USDC StackUp fee (${e.stackupFeePct}%)` : ""}.`
            : "In dispute: StackUp's admin resolves it.";

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-small font-semibold text-muted">
            <span aria-hidden>{p.emoji}</span> {p.label}
          </p>
          <p className="font-semibold text-heading">{isPayee ? `From ${payer}` : `To ${payeeName}`}</p>
          {/* The payer typed this name, so show whose address it really is. */}
          {!isPayee && !known && payeeName !== shortAddress(e.payee) && <p className="num text-small text-muted">{shortAddress(e.payee)}</p>}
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
