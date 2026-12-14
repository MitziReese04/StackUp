"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { buildRates, type OracleSnapshot, type Rates } from "./rates";

async function fetchSnapshot(): Promise<OracleSnapshot | null> {
  try {
    const res = await fetch("/api/rates", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as OracleSnapshot;
  } catch {
    return null; // offline or the route failed: demo rates
  }
}

/** Live Reflector rates where available, labelled demo rates otherwise. Never errors and never blocks rendering. */
export function useRates(): { rates: Rates; snapshot: OracleSnapshot | null } {
  const { data } = useQuery({
    queryKey: ["reflector-rates"],
    queryFn: fetchSnapshot,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: false,
  });
  const snapshot = data ?? null;
  const rates = useMemo(() => buildRates(snapshot), [snapshot]);
  return { rates, snapshot };
}
