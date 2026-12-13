"use client";

import { ArrowRight, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { PersonaId } from "@/lib/config";
import { useApp } from "@/lib/store";
import { connectWallet } from "@/lib/wallet";

/** Signs in as a demo persona (Alice by default) and opens the dashboard (or `to`). */
export function TryDemoButton({
  children = "Try the demo",
  to = "/home",
  variant = "lime",
  size = "lg",
  className,
  arrow = true,
  persona = "alice",
}: Pick<ButtonProps, "variant" | "size" | "className"> & {
  children?: React.ReactNode;
  to?: string;
  arrow?: boolean;
  persona?: PersonaId;
}) {
  const router = useRouter();
  const setIdentity = useApp((s) => s.setIdentity);
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      onClick={() => {
        setIdentity({ kind: "persona", id: persona });
        router.push(to);
      }}
    >
      {children}
      {arrow && <ArrowRight />}
    </Button>
  );
}

/** Opens Stellar Wallets Kit (Freighter, xBull, Albedo, LOBSTR…) and enters the app. */
export function ConnectWalletButton({
  variant = "outlineLight",
  size = "lg",
  className,
}: Pick<ButtonProps, "variant" | "size" | "className">) {
  const router = useRouter();
  const setIdentity = useApp((s) => s.setIdentity);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant={variant}
      size={size}
      className={className}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const address = await connectWallet();
          setIdentity({ kind: "wallet", address });
          router.push("/home");
        } catch {
          toast.error("Wallet connection was cancelled.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {!busy && <Wallet />} Connect wallet
    </Button>
  );
}
