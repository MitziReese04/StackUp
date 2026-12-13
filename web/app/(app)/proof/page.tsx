"use client";

import { StrKey } from "@stellar/stellar-sdk";
import { ArrowRight, BadgeCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { UseCases } from "@/components/certificate";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/misc";
import { PERSONAS } from "@/lib/config";
import { useMyVaults } from "@/lib/queries";
import { useMe } from "@/lib/store";

export default function ProofIndexPage() {
  const me = useMe()!;
  const router = useRouter();
  const vaults = useMyVaults(me.address);
  const [addr, setAddr] = useState("");
  const valid = StrKey.isValidEd25519PublicKey(addr.trim());

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-h1 font-bold text-heading">Proof of Savings</h1>
        <p className="text-ink-2">Turn your saving discipline into a record anyone can verify on Stellar.</p>
      </div>
      <Card className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar address={me.address} size={52} />
        <div className="flex-1">
          <p className="font-semibold text-heading">Your savings certificate</p>
          <p className="text-small text-ink-2">Circles completed, on-time rate, total saved — all verified on-chain.</p>
        </div>
        <Button asChild>
          <Link href={`/proof/member/${me.address}`}>
            <BadgeCheck /> Open my proof
          </Link>
        </Button>
      </Card>
      {(vaults.data?.length ?? 0) > 0 && (
        <Card>
          <p className="mb-3 font-semibold text-heading">Proof of funds for a goal</p>
          <ul className="space-y-2">
            {vaults.data!.map((v) => (
              <li key={v.id}>
                <Link href={`/proof/vault/${v.id}`} className="flex items-center gap-3 rounded-[12px] p-2 hover:bg-surface-2">
                  <span className="text-[22px]">{v.icon}</span>
                  <span className="flex-1 font-semibold text-ink">{v.name}</span>
                  <ArrowRight className="size-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) router.push(`/proof/member/${addr.trim()}`);
          }}
          className="space-y-3"
        >
          <Field label="Verify someone else" htmlFor="verify" hint="Paste any Stellar address to see its savings record." error={addr && !valid ? "That's not a valid Stellar address." : null}>
            <div className="flex gap-2">
              <Input id="verify" value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="G…" className="num" />
              <Button type="submit" variant="secondary" disabled={!valid}>
                Verify
              </Button>
            </div>
          </Field>
          <div className="flex flex-wrap gap-2">
            {PERSONAS.filter((p) => p.id !== "admin" && p.address && p.address !== me.address).map((p) => (
              <Link key={p.id} href={`/proof/member/${p.address}`} className="rounded-full border border-line-strong px-3 py-1.5 text-small font-semibold hover:bg-surface-2">
                {p.name} {p.flag}
              </Link>
            ))}
          </div>
        </form>
      </Card>
      <UseCases />
    </div>
  );
}
