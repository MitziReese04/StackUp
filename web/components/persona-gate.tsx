"use client";

import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { PERSONAS } from "@/lib/config";
import { useApp } from "@/lib/store";
import { connectWallet } from "@/lib/wallet";
import { Avatar } from "./avatar";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

/** Shown on app pages when nobody is "logged in" yet. */
export function PersonaGate() {
  const setIdentity = useApp((s) => s.setIdentity);
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-h1 font-bold text-heading">Who&apos;s saving today?</h1>
      <p className="mt-2 text-ink-2">
        Pick a demo persona — no wallet needed. Each one is a real funded testnet account.
      </p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {PERSONAS.filter((p) => p.id !== "admin").map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={!p.address}
            onClick={() => setIdentity({ kind: "persona", id: p.id })}
            className="group text-left"
          >
            <Card interactive className="flex items-center gap-3 p-4">
              <Avatar address={p.address || p.id} size={44} />
              <span>
                <span className="block text-h3 font-semibold text-ink">
                  {p.name} <span aria-hidden>{p.flag}</span>
                </span>
                <span className="block text-small text-muted">{p.city}</span>
              </span>
            </Card>
          </button>
        ))}
      </div>
      <div className="mt-6 flex items-center gap-3 text-small text-muted">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <Button
        variant="secondary"
        size="lg"
        className="mt-6 w-full"
        onClick={async () => {
          try {
            const address = await connectWallet();
            setIdentity({ kind: "wallet", address });
          } catch {
            toast.error("Wallet connection was cancelled.");
          }
        }}
      >
        <Wallet /> Connect a Stellar wallet
      </Button>
    </div>
  );
}
