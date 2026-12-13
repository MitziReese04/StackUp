"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink, RefreshCw } from "lucide-react";
import { CountUp } from "@/components/amount";
import { Skeleton } from "@/components/ui/misc";
import { CIRCLE_CONTRACT_ID, EXPERT_URL, isConfigured, TOKEN_CODE, VAULT_CONTRACT_ID } from "@/lib/config";
import { toNumber } from "@/lib/format";
import { circleClient, server, tokenBalance, vaultClient } from "@/lib/stellar";
import { cn } from "@/lib/utils";

interface Stats {
  circles: number;
  vaults: number;
  locked: number;
  ledger: number;
}

async function loadStats(): Promise<Stats> {
  const [circles, vaults, inCircles, inVaults, latest] = await Promise.all([
    circleClient().circle_count().then((t) => t.result),
    vaultClient().vault_count().then((t) => t.result),
    tokenBalance(CIRCLE_CONTRACT_ID),
    tokenBalance(VAULT_CONTRACT_ID),
    server().getLatestLedger(),
  ]);
  return { circles, vaults, locked: toNumber(inCircles + inVaults), ledger: latest.sequence };
}

/** Real numbers read straight from the deployed contracts on Stellar testnet. */
export function LiveStats({ narrow }: { narrow?: boolean }) {
  const q = useQuery({
    queryKey: ["site-stats"],
    queryFn: loadStats,
    enabled: isConfigured,
    refetchInterval: 15_000,
  });

  const items = [
    { label: "Savings circles created", value: q.data?.circles, digits: 0 },
    { label: "Goal vaults created", value: q.data?.vaults, digits: 0 },
    { label: `${TOKEN_CODE} held by the contracts`, value: q.data?.locked, digits: 2 },
    { label: "Latest Stellar ledger", value: q.data?.ledger, digits: 0 },
  ];

  return (
    <div className="rounded-[24px] border border-line bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-small font-semibold text-ink-2">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-jade-400 opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-jade-500" />
          </span>
          Live from Stellar testnet · refreshes every 15s
        </p>
        {isConfigured && (
          <a
            href={`${EXPERT_URL}/contract/${CIRCLE_CONTRACT_ID}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-small font-semibold text-sky-700 hover:underline dark:text-sky-500"
          >
            Verify on stellar.expert <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>

      {!isConfigured ? (
        <p className="mt-4 text-ink-2">
          Contracts aren&apos;t configured yet. Run <code className="num">scripts/setup.sh</code> to deploy them.
        </p>
      ) : q.isError ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-ink-2">
          Couldn&apos;t reach the Stellar testnet just now.
          <button
            type="button"
            onClick={() => q.refetch()}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-small font-semibold hover:bg-surface-2"
          >
            <RefreshCw className="size-3.5" aria-hidden /> Try again
          </button>
        </div>
      ) : (
        <dl className={cn("mt-5 grid grid-cols-2 gap-x-4 gap-y-6", !narrow && "lg:grid-cols-4")}>
          {items.map((it) => (
            <div key={it.label} className="min-w-0">
              <dt className="label-micro text-muted">{it.label}</dt>
              <dd className="mt-1.5 truncate text-h2 font-semibold text-heading sm:text-h1">
                {it.value === undefined ? (
                  <Skeleton className="h-9 w-24" />
                ) : (
                  <CountUp value={it.value} digits={it.digits} />
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
