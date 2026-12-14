"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { CircleCard } from "@/components/cards";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { CardSkeleton } from "@/components/ui/misc";
import { isOpen, useNow } from "@/lib/circle-utils";
import { CircleStatus, useMyCircles } from "@/lib/queries";
import { useMe } from "@/lib/store";

export default function CirclesPage() {
  const me = useMe()!;
  const now = useNow();
  const { data, isLoading, isError, refetch } = useMyCircles(me.address);
  const active = (data ?? []).filter((b) => isOpen(b.circle.status));
  const done = (data ?? []).filter((b) => b.circle.status === CircleStatus.Finished);
  const cancelled = (data ?? []).filter((b) => b.circle.status === CircleStatus.Cancelled);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-h1 font-bold text-heading">Circles</h1>
          <p className="text-ink-2">Save together and take turns receiving the pot.</p>
        </div>
        <Button asChild className="hidden sm:inline-flex">
          <Link href="/circles/new">
            <Plus /> New circle
          </Link>
        </Button>
      </div>

      {isError ? (
        <EmptyState art="circle" title="We couldn't reach Stellar" text="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : !data?.length ? (
        <EmptyState
          art="circle"
          title="No circles yet"
          text="Start a paluwagan with friends, family or coworkers — anywhere in the world."
          action={
            <Button asChild>
              <Link href="/circles/new">
                <Plus /> Start your first circle
              </Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((b) => (
              <CircleCard key={b.circle.id} b={b} now={now} />
            ))}
          </div>
          {done.length > 0 && (
            <section>
              <h2 className="mb-3 text-h3 font-semibold text-heading">Completed</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {done.map((b) => (
                  <CircleCard key={b.circle.id} b={b} now={now} />
                ))}
              </div>
            </section>
          )}
          {cancelled.length > 0 && (
            <section>
              <h2 className="mb-3 text-h3 font-semibold text-heading">Cancelled</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {cancelled.map((b) => (
                  <CircleCard key={b.circle.id} b={b} now={now} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <Button asChild size="lg" className="w-full sm:hidden">
        <Link href="/circles/new">
          <Plus /> New circle
        </Link>
      </Button>
    </div>
  );
}
