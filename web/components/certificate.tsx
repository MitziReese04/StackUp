"use client";

import { toPng } from "html-to-image";
import { BadgeCheck, Check, Copy, Download, ExternalLink, Printer, QrCode, TriangleAlert } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { EXPERT_URL } from "@/lib/config";
import { formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SeriesPoint } from "@/lib/savings";
import { useCopy } from "./address";
import { LogoMark } from "./logo";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

export interface VerifiedTx {
  hash: string;
  label: string;
  amount?: string;
  time: number;
}

export function CertificateActions({ targetRef, fileName }: { targetRef: React.RefObject<HTMLDivElement | null>; fileName: string }) {
  const { copy, copied } = useCopy();
  const [qr, setQr] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setUrl(window.location.href));
    return () => cancelAnimationFrame(id);
  }, []);

  const download = async () => {
    if (!targetRef.current) return;
    setBusy(true);
    try {
      const dataUrl = await toPng(targetRef.current, { pixelRatio: 2, backgroundColor: "#FFFDF7", cacheBust: true });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${fileName}.png`;
      a.click();
      toast.success("Certificate saved");
    } catch {
      toast.error("Couldn't create the image. Try Print → Save as PDF.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button variant="secondary" size="sm" onClick={() => copy(url, "Link copied")}>
        {copied ? <Check /> : <Copy />} Copy link
      </Button>
      <Button variant="secondary" size="sm" onClick={() => setQr(true)}>
        <QrCode /> Show QR
      </Button>
      <Button variant="secondary" size="sm" onClick={download} loading={busy}>
        <Download /> Download as image
      </Button>
      <Button variant="secondary" size="sm" onClick={() => window.print()}>
        <Printer /> Print
      </Button>
      <Sheet open={qr} onOpenChange={setQr} title="Scan to verify" description="Anyone can check this record on Stellar — no account needed.">
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-[16px] bg-white p-4 shadow-card">{url && <QRCodeSVG value={url} size={220} fgColor="#06382A" level="M" />}</div>
          <p className="num w-full truncate rounded-[12px] bg-surface-2 px-3 py-2 text-center text-small text-ink-2">{url}</p>
        </div>
      </Sheet>
    </div>
  );
}

export function VerifiedSeal({ size = 92 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-label="Verified on Stellar" role="img">
      <defs>
        <path id="seal-text" d="M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0" />
      </defs>
      {Array.from({ length: 24 }).map((_, i) => (
        <circle key={i} cx={50 + 46 * Math.cos((i / 24) * Math.PI * 2)} cy={50 + 46 * Math.sin((i / 24) * Math.PI * 2)} r="4" fill="#0E7C5A" />
      ))}
      <circle cx="50" cy="50" r="45" fill="#0E7C5A" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="#C6F36B" strokeWidth="1.5" />
      <text fontSize="8.2" fontWeight="700" fill="#C6F36B" letterSpacing="1.6">
        <textPath href="#seal-text" startOffset="2%">
          VERIFIED ON STELLAR • SOROBAN •
        </textPath>
      </text>
      <circle cx="50" cy="50" r="22" fill="#C6F36B" />
      <path d="M40 50.5 l6.5 6.5 l13.5 -14" fill="none" stroke="#06382A" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Certificate({
  certRef,
  kicker,
  title,
  subtitle,
  avatar,
  stats,
  series,
  txs,
  contractId,
  contractLabel,
  record,
}: {
  certRef: React.RefObject<HTMLDivElement | null>;
  kicker: string;
  title: string;
  subtitle?: React.ReactNode;
  avatar: React.ReactNode;
  stats: Array<{ label: string; value: React.ReactNode }>;
  series: SeriesPoint[];
  txs: VerifiedTx[];
  contractId: string;
  contractLabel: string;
  /** Payment record lines (debts, missed rounds, repayments). Shown inside the certificate so exports include them. */
  record?: { title: string; items: Array<{ tone: "ok" | "warn" | "bad"; text: string }> };
}) {
  return (
    <div
      ref={certRef}
      className="print-area relative overflow-hidden rounded-[24px] border-[1.5px] border-jade-600 bg-paper p-6 text-n-900 shadow-card sm:p-10"
    >
      <div className="pointer-events-none absolute inset-2 rounded-[18px] border border-jade-200" aria-hidden />
      <div className="pointer-events-none absolute -right-16 -bottom-16 opacity-[0.05]" aria-hidden>
        <LogoMark size={360} />
      </div>

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-4">
          {avatar}
          <div>
            <p className="label-micro text-jade-700">{kicker}</p>
            <h1 className="text-h1 font-bold text-jade-900">{title}</h1>
            {subtitle && <div className="text-small text-n-500">{subtitle}</div>}
          </div>
        </div>
        <div className="self-start">
          <VerifiedSeal />
        </div>
      </div>

      <dl className="relative mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[16px] border border-jade-200 bg-jade-200 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-paper p-4">
            <dt className="label-micro text-n-500">{s.label}</dt>
            <dd className="num mt-1 text-h2 font-bold text-jade-900">{s.value}</dd>
          </div>
        ))}
      </dl>

      {record && (
        <div className="relative mt-6">
          <p className="label-micro mb-2 text-n-500">{record.title}</p>
          <ul className="space-y-1.5 rounded-[16px] border border-jade-200 bg-paper px-4 py-3">
            {record.items.map((it) => (
              <li
                key={it.text}
                className={cn(
                  "flex items-start gap-2 text-small font-semibold",
                  it.tone === "bad" ? "text-coral-700" : it.tone === "warn" ? "text-amber-700" : "text-jade-800",
                )}
              >
                {it.tone === "ok" ? <BadgeCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
                {it.text}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="relative mt-8">
        <p className="label-micro mb-2 text-n-500">Savings over time</p>
        <div className="h-48 w-full">
          {series.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                <defs>
                  <linearGradient id="cert-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#169467" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#169467" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#E3E9E5" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(t) => formatDate(t)} tick={{ fontSize: 11, fill: "#56645D" }} tickLine={false} axisLine={false} minTickGap={40} />
                <YAxis tick={{ fontSize: 11, fill: "#56645D" }} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => formatNumber(v, 0)} />
                <Tooltip
                  formatter={(v) => [`${formatNumber(Number(v))} USDC`, "Saved"]}
                  labelFormatter={(t) => formatDate(Number(t), true)}
                  contentStyle={{ borderRadius: 12, border: "1px solid #E3E9E5", fontSize: 13 }}
                />
                <Area type="stepAfter" dataKey="value" stroke="#0E7C5A" strokeWidth={2.5} fill="url(#cert-fill)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-[12px] bg-jade-50 text-small text-n-500">
              The chart appears after the first few deposits.
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-8">
        <p className="label-micro mb-2 text-n-500">Latest verified transactions</p>
        {txs.length ? (
          <ul className="divide-y divide-jade-100 rounded-[16px] border border-jade-200 bg-paper">
            {txs.map((t) => (
              <li key={t.hash + t.label} className="flex items-center gap-3 px-4 py-2.5">
                <BadgeCheck className="size-5 shrink-0 text-jade-600" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-small font-semibold text-n-900 sm:line-clamp-1">{t.label}</p>
                  <p className="text-[12px] whitespace-nowrap text-n-500">{formatDate(t.time, true)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-3">
                  {t.amount && <span className="num text-small font-semibold whitespace-nowrap text-n-900">{t.amount}</span>}
                  <a href={`${EXPERT_URL}/tx/${t.hash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] font-semibold text-sky-700 hover:underline" aria-label="View transaction on stellar.expert">
                    <span className="num">{t.hash.slice(0, 6)}</span> <ExternalLink className="size-3" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-[12px] bg-jade-50 p-4 text-small text-n-500">No recent transactions in the RPC retention window (≈7 days). On-chain totals above remain verifiable.</p>
        )}
      </div>

      <footer className="relative mt-8 flex flex-col gap-2 border-t border-jade-200 pt-4 text-[12px] text-n-500 sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-center gap-2">
          <LogoMark size={20} /> StackUp · read live from Stellar testnet — no database
        </span>
        <a href={`${EXPERT_URL}/contract/${contractId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline">
          {contractLabel}: <span className="num">{contractId.slice(0, 6)}…{contractId.slice(-4)}</span> <ExternalLink className="size-3" />
        </a>
      </footer>
    </div>
  );
}

export function UseCases() {
  const items = [
    ["🛂", "Proof of funds", "Show consulates and landlords real, verifiable savings for visas and rentals."],
    ["📈", "Credit history", "Years of on-time circle payments become a record lenders can check — even without a bank account."],
    ["🔍", "Anyone can verify", "Every number is read straight from Stellar. Nobody — not even us — can edit it."],
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-3 print:hidden">
      {items.map(([e, t, d]) => (
        <div key={t} className="rounded-[16px] border border-line bg-surface p-4">
          <p className="text-[22px]" aria-hidden>{e}</p>
          <p className="mt-1 font-semibold text-heading">{t}</p>
          <p className="text-small text-ink-2">{d}</p>
        </div>
      ))}
    </div>
  );
}
