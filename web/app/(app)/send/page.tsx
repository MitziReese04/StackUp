"use client";

import { ArrowRight, QrCode, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { ProgressRing } from "@/components/progress-ring";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CardSkeleton, Input } from "@/components/ui/misc";
import { knownName } from "@/lib/config";
import { pct, shortAddress, toNumber } from "@/lib/format";
import { useAllVaults } from "@/lib/queries";
import { useMe } from "@/lib/store";

export default function SendPickerPage() {
  const me = useMe()!;
  const router = useRouter();
  const { data, isLoading } = useAllVaults();
  const [q, setQ] = useState("");
  const others = (data ?? []).filter((v) => v.owner !== me.address);
  const mine = (data ?? []).filter((v) => v.owner === me.address);
  const searching = q.trim().length > 0;
  const filtered = others.filter((v) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    return v.name.toLowerCase().includes(s) || (knownName(v.owner)?.name ?? "").toLowerCase().includes(s) || String(v.id) === s;
  });

  const go = () => {
    const m = q.match(/(?:send\/)?(\d+)\s*$/);
    if (m) router.push(`/send/${m[1]}`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-h1 font-bold text-heading">Send to a vault</h1>
        <p className="text-ink-2">Money you send arrives already saved — locked toward someone&apos;s goal.</p>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name, or paste a vault link" className="pl-11" aria-label="Search vaults" />
        </div>
        <Button type="submit" variant="secondary">
          Open
        </Button>
      </form>
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filtered.length ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filtered.map((v) => {
            const p = pct(toNumber(v.balance), toNumber(v.target));
            const who = knownName(v.owner);
            return (
              <li key={v.id}>
                <Link href={`/send/${v.id}`}>
                  <Card interactive className="flex items-center gap-4 p-4">
                    <ProgressRing value={p} size={56} stroke={6}>
                      <span className="text-[22px]">{v.icon || "🎯"}</span>
                    </ProgressRing>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{v.name} <span className="font-normal text-muted">#{v.id}</span></p>
                      <p className="flex items-center gap-1.5 text-small text-muted">
                        <Avatar address={v.owner} size={18} /> {who ? `${who.name} ${who.flag ?? ""}` : shortAddress(v.owner)} · {Math.round(p)}%
                      </p>
                    </div>
                    <ArrowRight className="size-5 text-muted" />
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : searching && others.length ? (
        <EmptyState art="vault" title="No matching vaults" text="Try another name, or paste the vault link your family member shared — it looks like …/send/1." />
      ) : mine.length ? (
        <EmptyState
          art="vault"
          title="You can't send to your own vault here"
          text={
            mine.length === 1
              ? "This page is for adding money to someone else's goal. To get help with yours, share your vault link or QR code with family."
              : "This page is for adding money to someone else's goals. To get help with yours, share a vault link or QR code with family."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {mine.slice(0, 3).map((v) => (
                <Button key={v.id} asChild variant={mine.length === 1 ? "primary" : "secondary"}>
                  <Link href={`/vaults/${v.id}#share`}>
                    <QrCode /> {mine.length === 1 ? "Share my vault link" : `Share ${v.icon} ${v.name}`}
                  </Link>
                </Button>
              ))}
            </div>
          }
        />
      ) : (
        <EmptyState art="vault" title="No vaults yet" text="Ask your family member for their vault link — it looks like …/send/1." />
      )}
    </div>
  );
}
