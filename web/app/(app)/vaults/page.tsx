"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { VaultCard } from "@/components/cards";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/card";
import { CardSkeleton } from "@/components/ui/misc";
import { useNow } from "@/lib/circle-utils";
import { useAllVaults, useFundedVaults, useMyVaults } from "@/lib/queries";
import { useMe } from "@/lib/store";

export default function VaultsPage() {
  const me = useMe()!;
  const now = useNow(5000);
  const mine = useMyVaults(me.address);
  const funded = useFundedVaults(me.address);
  const all = useAllVaults();
  const guarding = (all.data ?? []).filter((v) => v.guardians.includes(me.address));
  const supporting = (funded.data ?? []).filter((v) => v.owner !== me.address);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 font-bold text-heading">Goal vaults</h1>
          <p className="text-ink-2">Locked savings toward something that matters.</p>
        </div>
        <Button asChild className="hidden sm:inline-flex">
          <Link href="/vaults/new">
            <Plus /> New vault
          </Link>
        </Button>
      </div>

      {mine.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : mine.data?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.data.map((v) => (
            <VaultCard key={v.id} v={v} now={now} />
          ))}
        </div>
      ) : (
        <EmptyState
          art="vault"
          title="No goal vaults yet"
          text="Tuition, a house, an emergency fund — lock savings until the day you need them."
          action={
            <Button asChild>
              <Link href="/vaults/new">
                <Plus /> Create a goal vault
              </Link>
            </Button>
          }
        />
      )}

      {guarding.length > 0 && (
        <section>
          <SectionTitle>You&apos;re a guardian for</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {guarding.map((v) => (
              <VaultCard key={v.id} v={v} now={now} />
            ))}
          </div>
        </section>
      )}
      {supporting.length > 0 && (
        <section>
          <SectionTitle>Vaults you&apos;ve supported</SectionTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {supporting.map((v) => (
              <VaultCard key={v.id} v={v} now={now} />
            ))}
          </div>
        </section>
      )}
      <Button asChild size="lg" className="w-full sm:hidden">
        <Link href="/vaults/new">
          <Plus /> New vault
        </Link>
      </Button>
    </div>
  );
}
