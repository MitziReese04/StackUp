"use client";

import { StrKey } from "@stellar/stellar-sdk";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { useMemo, useRef } from "react";
import { Avatar } from "@/components/avatar";
import { Certificate, CertificateActions, UseCases, type VerifiedTx } from "@/components/certificate";
import { EmptyState } from "@/components/empty-state";
import { Skeleton } from "@/components/ui/misc";
import { CIRCLE_CONTRACT_ID, isConfigured, knownName, PERSONAS } from "@/lib/config";
import { formatDate, formatNumber, formatUnits, shortAddress } from "@/lib/format";
import { loadCircle, loadVault, useEvents } from "@/lib/queries";
import { savingsSeries, totalsFor } from "@/lib/savings";
import { circleClient, vaultClient } from "@/lib/stellar";

export default function MemberProofPage() {
  const params = useParams<{ address: string }>();
  const address = decodeURIComponent(params.address);
  const valid = StrKey.isValidEd25519PublicKey(address);
  const certRef = useRef<HTMLDivElement>(null);

  const data = useQuery({
    queryKey: ["proof-member", address],
    enabled: valid && isConfigured,
    queryFn: async () => {
      const [cids, vids] = await Promise.all([
        circleClient().circles_of({ member: address }).then((r) => r.result),
        vaultClient().vaults_of({ owner: address }).then((r) => r.result),
      ]);
      const [circles, vaults] = await Promise.all([Promise.all(cids.map(loadCircle)), Promise.all(vids.map(loadVault))]);
      return { circles, vaults };
    },
  });
  const events = useEvents();

  const totals = useMemo(() => totalsFor(address, data.data?.circles ?? [], data.data?.vaults ?? []), [address, data.data]);
  const vaultIds = useMemo(() => new Set((data.data?.vaults ?? []).map((v) => v.id)), [data.data]);
  const series = useMemo(() => savingsSeries(address, events.data ?? [], vaultIds), [address, events.data, vaultIds]);
  const txs = useMemo<VerifiedTx[]>(() => {
    const out: VerifiedTx[] = [];
    const circleName = new Map((data.data?.circles ?? []).map((b) => [b.circle.id, b.circle.name]));
    const joinedCircles = new Set((data.data?.circles ?? []).filter((b) => b.members[address]?.joined).map((b) => b.circle.id));
    const cname = (id: number) => circleName.get(id) ?? `Circle #${id}`;
    for (const e of [...(events.data ?? [])].reverse()) {
      if (e.contract === "circle" && e.name === "Contributed" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · round ${(e.data.round ?? 0) + 1} paid${e.data.on_time === false ? " (late)" : " on time"}`, amount: `${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "Payout" && e.data.recipient === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · payout received`, amount: `+${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "Joined" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · joined, collateral locked`, amount: `${formatUnits(e.data.collateral ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "CircleFinished" && joinedCircles.has(e.data.circle_id))
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · completed, all rounds paid out` });
      else if (e.contract === "vault" && e.name === "Deposited" && vaultIds.has(e.data.vault_id))
        out.push({ hash: e.txHash, time: e.time, label: `Vault #${e.data.vault_id} · deposit${e.data.from !== address ? ` from ${knownName(e.data.from)?.name ?? shortAddress(e.data.from)}` : ""}`, amount: `${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      if (out.length >= 8) break;
    }
    return out;
  }, [events.data, address, vaultIds, data.data]);

  if (!valid) return <EmptyState title="That's not a Stellar address" text="Proof links look like /proof/member/G…" />;
  if (data.isLoading)
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy>
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-[640px] rounded-[24px]" />
      </div>
    );

  const k = knownName(address);
  const persona = PERSONAS.find((p) => p.address === address);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div>
          <h1 className="text-h2 font-bold text-heading">Proof of Savings</h1>
          <p className="text-small text-ink-2">A public, verifiable record. Share it with a consulate, landlord or lender.</p>
        </div>
        <CertificateActions targetRef={certRef} fileName={`stackup-proof-${shortAddress(address, 4, 4).replace("…", "-")}`} />
      </div>
      <Certificate
        certRef={certRef}
        kicker="Certificate of savings"
        title={k ? `${k.name} ${k.flag ?? ""}` : shortAddress(address, 6, 6)}
        subtitle={
          <>
            {persona && <span>{persona.city}, {persona.country} · </span>}
            <span className="num break-all">{address}</span>
          </>
        }
        avatar={<Avatar address={address} size={64} />}
        stats={[
          { label: "Total saved", value: <>{formatNumber(totals.totalSaved)} <span className="text-small font-semibold text-n-500">USDC</span></> },
          { label: "Circles completed", value: totals.circlesCompleted },
          { label: "On-time rate", value: totals.onTimeRate === null ? "—" : `${Math.round(totals.onTimeRate * 100)}%` },
          { label: "Saving since", value: totals.since ? formatDate(totals.since) : "—" },
        ]}
        series={series}
        txs={txs}
        contractId={CIRCLE_CONTRACT_ID}
        contractLabel="Circle contract"
      />
      <UseCases />
    </div>
  );
}
