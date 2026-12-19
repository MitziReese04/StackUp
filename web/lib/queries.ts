"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { isConfigured } from "./config";
import { fetchEvents } from "./events";
import { circleClient, tokenBalance, vaultClient } from "./stellar";
import type { CircleInfo, MemberStats, PayoutRecord } from "./bindings/circle";
import type { Deposit, VaultInfo } from "./bindings/vault";

export type { CircleInfo, MemberStats, PayoutRecord, Deposit, VaultInfo };
export { CircleStatus } from "./bindings/circle/types";

const LIVE = 5_000;

export interface CircleBundle {
  circle: CircleInfo;
  members: Record<string, MemberStats>;
  payouts: PayoutRecord[];
}

export async function loadCircle(id: number): Promise<CircleBundle> {
  const c = circleClient();
  const circle = (await c.get_circle({ circle_id: id })).result;
  const [stats, payouts] = await Promise.all([
    Promise.all(circle.members.map((m) => c.get_member({ circle_id: id, member: m }).then((r) => r.result))),
    c.get_payouts({ circle_id: id }).then((r) => r.result),
  ]);
  const members: Record<string, MemberStats> = {};
  circle.members.forEach((m, i) => (members[m] = stats[i]));
  return { circle, members, payouts };
}

export async function loadVault(id: number): Promise<VaultInfo> {
  return (await vaultClient().get_vault({ vault_id: id })).result;
}

export async function loadDeposits(id: number, count: number): Promise<Deposit[]> {
  const v = vaultClient();
  const pages: Promise<Deposit[]>[] = [];
  for (let start = 0; start < count; start += 50) {
    pages.push(v.get_deposits({ vault_id: id, start, limit: 50 }).then((r) => r.result));
  }
  return (await Promise.all(pages)).flat();
}

/** The payout fee new circles get. Fixed when the contract was deployed, so it never needs refetching. */
export function useCircleFee() {
  return useQuery({
    queryKey: ["circle-fee"],
    queryFn: async () => (await circleClient().get_fee()).result,
    enabled: isConfigured,
    staleTime: Infinity,
  });
}

export function useBalance(address?: string) {
  return useQuery({
    queryKey: ["balance", address],
    queryFn: () => tokenBalance(address!),
    enabled: Boolean(address) && isConfigured,
    refetchInterval: LIVE,
  });
}

export function useCircle(id: number, live = true) {
  return useQuery({
    queryKey: ["circle", id],
    queryFn: () => loadCircle(id),
    enabled: Number.isFinite(id) && id > 0 && isConfigured,
    refetchInterval: live ? LIVE : false,
  });
}

/** All circles an address belongs to (or created). */
export function useMyCircles(address?: string) {
  return useQuery({
    queryKey: ["circles-of", address],
    queryFn: async () => {
      const ids = (await circleClient().circles_of({ member: address! })).result;
      const bundles = await Promise.all(ids.map((id) => loadCircle(id)));
      return bundles.sort((a, b) => b.circle.id - a.circle.id);
    },
    enabled: Boolean(address) && isConfigured,
    refetchInterval: LIVE,
  });
}

export function useVault(id: number, live = true) {
  return useQuery({
    queryKey: ["vault", id],
    queryFn: () => loadVault(id),
    enabled: Number.isFinite(id) && id > 0 && isConfigured,
    refetchInterval: live ? LIVE : false,
  });
}

export function useDeposits(id: number, count?: number) {
  return useQuery({
    queryKey: ["deposits", id, count],
    queryFn: () => loadDeposits(id, count ?? 0),
    enabled: Number.isFinite(id) && id > 0 && count !== undefined && isConfigured,
  });
}

/** Every vault on the contract (demo scale) — used for guardian duties and the Send picker. */
export function useAllVaults() {
  return useQuery({
    queryKey: ["vaults-all"],
    queryFn: async () => {
      const v = vaultClient();
      const count = (await v.vault_count()).result;
      const ids = Array.from({ length: Math.min(count, 60) }, (_, i) => count - i);
      return Promise.all(ids.map((id) => loadVault(id)));
    },
    enabled: isConfigured,
    refetchInterval: LIVE * 2,
  });
}

export function useMyVaults(address?: string) {
  return useQuery({
    queryKey: ["vaults-of", address],
    queryFn: async () => {
      const ids = (await vaultClient().vaults_of({ owner: address! })).result;
      const vaults = await Promise.all(ids.map((id) => loadVault(id)));
      return vaults.sort((a, b) => b.id - a.id);
    },
    enabled: Boolean(address) && isConfigured,
    refetchInterval: LIVE,
  });
}

export function useFundedVaults(address?: string) {
  return useQuery({
    queryKey: ["vaults-funded", address],
    queryFn: async () => {
      const ids = (await vaultClient().vaults_funded_by({ from: address! })).result;
      return Promise.all(ids.map((id) => loadVault(id)));
    },
    enabled: Boolean(address) && isConfigured,
  });
}

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: fetchEvents,
    enabled: isConfigured,
    staleTime: 10_000,
    refetchInterval: 15_000,
  });
}

/** Refresh everything after a transaction lands. */
export function useRefreshAll() {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries();
  }, [qc]);
}
