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
import { memberMoney } from "@/lib/circle-utils";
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
    // Payouts this account couldn't receive: the contract kept the money for them.
    const setAside = new Set<string>();
    for (const e of events.data ?? []) if (e.contract === "circle" && e.name === "FundsHeld" && e.data.member === address) setAside.add(e.txHash);
    for (const e of [...(events.data ?? [])].reverse()) {
      if (e.contract === "circle" && e.name === "Contributed" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · round ${(e.data.round ?? 0) + 1} paid${e.data.on_time === false ? " (late)" : " on time"}`, amount: `${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "Payout" && e.data.recipient === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · ${setAside.has(e.txHash) ? "pot set aside, couldn't be delivered" : "payout received"}`, amount: setAside.has(e.txHash) ? undefined : `+${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "Defaulted" && e.data.member === address) {
        const unc = e.data.uncovered ?? BigInt(0);
        out.push({
          hash: e.txHash,
          time: e.time,
          label: `${cname(e.data.circle_id)} · round ${(e.data.round ?? 0) + 1} missed${unc > BigInt(0) ? `, ${formatUnits(unc)} USDC added to debt` : ", covered by collateral"}`,
        });
      } else if (e.contract === "circle" && e.name === "Repaid" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · debt repaid`, amount: `${formatUnits((e.data.debt_paid ?? BigInt(0)) + (e.data.refilled ?? BigInt(0)))} USDC` });
      else if (e.contract === "circle" && e.name === "DebtSettled" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · debt paid from own pot`, amount: `${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
      else if (e.contract === "circle" && e.name === "HeldClaimed" && e.data.member === address)
        out.push({ hash: e.txHash, time: e.time, label: `${cname(e.data.circle_id)} · set-aside money collected`, amount: `+${formatUnits(e.data.amount ?? BigInt(0))} USDC` });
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

  // The payment record never hides debt: it reads straight from contract storage, not from events.
  const record = useMemo(() => {
    const items: Array<{ tone: "ok" | "warn" | "bad"; text: string }> = [];
    let missed = 0;
    let onTime = 0;
    for (const b of data.data?.circles ?? []) {
      const money = memberMoney(b, address);
      const m = b.members[address];
      if (!money || !m) continue;
      missed += money.missed;
      onTime += m.on_time;
      if (money.debt > BigInt(0)) items.push({ tone: "bad", text: `Owes ${formatUnits(money.debt)} USDC to ${b.circle.name} #${b.circle.id}` });
    }
    const late = Math.max(0, totals.late - missed);
    items.push({
      tone: missed ? "warn" : "ok",
      text: `${onTime} ${onTime === 1 ? "payment" : "payments"} on time · ${late} late · ${missed} missed`,
    });
    if (!items.some((i) => i.tone === "bad")) items.push({ tone: "ok", text: "No outstanding debt to any circle" });
    return { title: "Payment record", items };
  }, [data.data, address, totals.late]);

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
        record={record}
      />
      <UseCases />
    </div>
  );
}
