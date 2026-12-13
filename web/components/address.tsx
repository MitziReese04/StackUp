"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { knownName } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

export function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string, message = "Copied") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(message);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Couldn't copy — select and copy manually.");
    }
  };
  return { copied, copy };
}

export function CopyButton({ text, label = "Copy address", className }: { text: string; label?: string; className?: string }) {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(text, label === "Copy address" ? "Address copied" : "Copied")}
      aria-label={label}
      className={cn("rounded-md p-1 text-muted transition-colors hover:bg-surface-2 hover:text-ink", className)}
    >
      {copied ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
    </button>
  );
}

/** Avatar + friendly name (if known) + GABC…XY12 + copy. */
export function AddressChip({
  address,
  size = 32,
  showAvatar = true,
  className,
  sub,
}: {
  address: string;
  size?: number;
  showAvatar?: boolean;
  className?: string;
  sub?: React.ReactNode;
}) {
  const known = knownName(address);
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      {showAvatar && <Avatar address={address} size={size} />}
      <span className="min-w-0">
        <span className="flex items-center gap-1 text-body font-semibold text-ink">
          {known ? (
            <span className="truncate">
              {known.name} {known.flag}
            </span>
          ) : (
            <span className="num truncate text-small">{shortAddress(address)}</span>
          )}
          <CopyButton text={address} />
        </span>
        {(known || sub) && (
          <span className="block truncate text-small text-muted">
            {sub ?? <span className="num">{shortAddress(address)}</span>}
          </span>
        )}
      </span>
    </span>
  );
}
