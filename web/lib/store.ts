"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useMemo } from "react";
import { PERSONAS, type Persona, type PersonaId } from "./config";
import type { Currency } from "./rates";
import type { SignTransaction } from "./stellar";
import { walletSigner } from "./wallet";

export type Identity = { kind: "persona"; id: PersonaId } | { kind: "wallet"; address: string } | null;

interface AppState {
  identity: Identity;
  currency: Currency;
  theme: "light" | "dark";
  hydrated: boolean;
  /** Pokes whose pop-up was already closed on this device (event ids, newest last). */
  seenPokes: string[];
  markPokesSeen: (ids: string[]) => void;
  setIdentity: (i: Identity) => void;
  setCurrency: (c: Currency) => void;
  setTheme: (t: "light" | "dark") => void;
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      identity: null,
      currency: "USD",
      theme: "light",
      hydrated: false,
      seenPokes: [],
      markPokesSeen: (ids) => set((s) => ({ seenPokes: [...s.seenPokes.filter((x) => !ids.includes(x)), ...ids].slice(-200) })),
      setIdentity: (identity) => set({ identity }),
      setCurrency: (currency) => set({ currency }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: "stackup-app",
      partialize: (s) => ({ identity: s.identity, currency: s.currency, theme: s.theme, seenPokes: s.seenPokes }),
      // Rehydrated from an effect in <Providers> (after React hydration, and after `useApp` exists —
      // with localStorage, automatic hydration would run synchronously inside create()).
      skipHydration: true,
      onRehydrateStorage: () => () => {
        useApp.setState({ hydrated: true });
      },
    },
  ),
);

/** Signs via the server for demo personas — secret keys never reach the browser. */
export function personaSigner(id: PersonaId): SignTransaction {
  return async (txXdr, opts) => {
    const res = await fetch("/api/demo/sign", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ persona: id, xdr: txXdr, networkPassphrase: opts?.networkPassphrase }),
    });
    const body = (await res.json()) as { signedTxXdr?: string; error?: string };
    if (!res.ok || !body.signedTxXdr) throw new Error(body.error ?? "Signing failed");
    return { signedTxXdr: body.signedTxXdr };
  };
}

export interface Me {
  kind: "persona" | "wallet";
  address: string;
  name: string;
  flag: string;
  city: string;
  persona?: Persona;
  sign: SignTransaction;
}

export function useMe(): Me | null {
  const identity = useApp((s) => s.identity);
  return useMemo(() => {
    if (!identity) return null;
    if (identity.kind === "persona") {
      const p = PERSONAS.find((x) => x.id === identity.id);
      if (!p || !p.address) return null;
      return {
        kind: "persona",
        address: p.address,
        name: p.name,
        flag: p.flag,
        city: p.city,
        persona: p,
        sign: personaSigner(p.id),
      };
    }
    return {
      kind: "wallet",
      address: identity.address,
      name: "My wallet",
      flag: "👛",
      city: "Connected wallet",
      sign: walletSigner(identity.address),
    };
  }, [identity]);
}
