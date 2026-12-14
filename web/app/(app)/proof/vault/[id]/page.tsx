"use client";

import { useParams } from "next/navigation";
import { useMemo, useRef } from "react";
import { Certificate, CertificateActions, UseCases, type VerifiedTx } from "@/components/certificate";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/misc";
import { knownName, VAULT_CONTRACT_ID } from "@/lib/config";
import { formatDate, formatNumber, formatUnits, pct, shortAddress, toNumber } from "@/lib/format";
import { useDeposits, useEvents, useVault } from "@/lib/queries";
import type { SeriesPoint } from "@/lib/savings";

export default function VaultProofPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const certRef = useRef<HTMLDivElement>(null);
  const { data: v, isLoading, isError } = useVault(id, false);
  const deposits = useDeposits(id, v?.deposit_count);
  const events = useEvents();

  // Series from on-chain state (deposits) plus withdrawals from events.
  const series = useMemo<SeriesPoint[]>(() => {
    const deltas: Array<{ t: number; d: number }> = (deposits.data ?? []).map((x) => ({ t: Number(x.time), d: toNumber(x.amount) }));
    for (const e of events.data ?? []) {
      if (e.contract === "vault" && e.data.vault_id === id && (e.name === "Withdrawn" || e.name === "EarlyWithdrawn"))
        deltas.push({ t: e.time, d: -toNumber(e.data.amount ?? BigInt(0)) });
    }
    deltas.sort((a, b) => a.t - b.t);
    const out: SeriesPoint[] = [];
    for (const { t, d } of deltas) out.push({ t, value: Math.max(0, (out.at(-1)?.value ?? 0) + d) });
    return out;
  }, [deposits.data, events.data, id]);

  const txs = useMemo<VerifiedTx[]>(() => {
    const out: VerifiedTx[] = [];
    for (const e of [...(events.data ?? [])].reverse()) {
      if (e.contract !== "vault" || e.data.vault_id !== id) continue;
      if (e.name === "Deposited")
        out.push({ hash: e.txHash, time: e.time, label: `Deposit from ${knownName(e.data.from)?.name ?? shortAddress(e.data.from)}${e.data.memo ? ` — “${e.data.memo}”` : ""}`, amount: `+${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.name === "Withdrawn" || e.name === "EarlyWithdrawn")
        out.push({
          hash: e.txHash,
          time: e.time,
          label: e.name === "EarlyWithdrawn" ? "Early withdrawal" : e.data.emergency ? "Withdrawal · guardian-approved emergency, no penalty" : "Withdrawal",
          amount: `−${formatUnits(e.data.amount ?? BigInt(0))} USDC`,
        });
      else if (e.name === "EmergencyApproved" && e.data.unlocked)
        out.push({ hash: e.txHash, time: e.time, label: "Guardians approved an emergency release" });
      else if (e.name === "VaultCreated") out.push({ hash: e.txHash, time: e.time, label: "Vault created" });
      if (out.length >= 8) break;
    }
    return out;
  }, [events.data, id]);

  if (isError) return <EmptyState art="vault" title="Vault not found" />;
  if (isLoading || !v)
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy>
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-[640px] rounded-[24px]" />
      </div>
    );

  const owner = knownName(v.owner);
  const funders = new Set((deposits.data ?? []).map((d) => d.from)).size;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h1 className="text-h2 font-bold text-heading">Proof of Savings</h1>
          <p className="text-small text-ink-2">Proof of funds for this goal, read live from Stellar.</p>
        </div>
        <CertificateActions targetRef={certRef} fileName={`stackup-vault-${v.id}`} />
      </div>
      <Certificate
        certRef={certRef}
        kicker={`Goal vault #${v.id} · ${owner ? `${owner.name} ${owner.flag ?? ""}` : shortAddress(v.owner)}`}
        title={v.name}
        subtitle={<>Locked until {formatDate(v.unlock_time, true)} · {Math.round(pct(toNumber(v.balance), toNumber(v.target)))}% of {formatUnits(v.target, 0)} USDC goal</>}
        avatar={<span className="flex size-16 items-center justify-center rounded-[18px] bg-jade-100 text-[34px]">{v.icon || "🎯"}</span>}
        stats={[
          { label: "Saved now", value: <>{formatNumber(toNumber(v.balance))} <span className="text-small font-semibold text-n-500">USDC</span></> },
          { label: "Total deposited", value: formatNumber(toNumber(v.total_deposited)) },
          { label: "Deposits", value: `${v.deposit_count} from ${funders}` },
          { label: "Saving since", value: formatDate(v.created_at) },
        ]}
        series={series}
        txs={txs}
        contractId={VAULT_CONTRACT_ID}
        contractLabel="Vault contract"
      />
      <UseCases />
    </div>
  );
}
