"use client";

import { Pointer, Share2 } from "lucide-react";
import { useState } from "react";
import { circleActions } from "@/lib/actions";
import { knownName } from "@/lib/config";
import { shortAddress } from "@/lib/format";
import { hasPoked, POKE_MESSAGES, reminderText } from "@/lib/poke";
import { useEvents, type CircleInfo } from "@/lib/queries";
import { useMe } from "@/lib/store";
import { cn } from "@/lib/utils";
import { AddressChip, useCopy } from "./address";
import { useTx } from "./tx-sheet";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

/** Pick a friendly preset message for a member who hasn't paid, or share a reminder link instead. */
export function PokeSheet({ c, to, onClose }: { c: CircleInfo; to: string | null; onClose: () => void }) {
  return (
    <Sheet open={to !== null} onOpenChange={(o) => !o && onClose()} title="Send a friendly poke" description="They'll see it on their Home screen. No money moves.">
      {to && <PokeForm c={c} to={to} onClose={onClose} />}
    </Sheet>
  );
}

function PokeForm({ c, to, onClose }: { c: CircleInfo; to: string; onClose: () => void }) {
  const me = useMe();
  const events = useEvents();
  const { run, busy } = useTx();
  const { copy } = useCopy();
  const [message, setMessage] = useState(0);
  const known = knownName(to);
  const name = known?.name ?? shortAddress(to);
  const poked = !!me && hasPoked(c, me.address, to, events.data ?? []);

  const share = async () => {
    const text = reminderText(c, known?.name ?? "there");
    const url = `${window.location.origin}/circles/${c.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
      } catch {
        /* the share menu was closed */
      }
      return;
    }
    await copy(`${text} ${url}`, "Reminder copied. Paste it in your chat.");
  };

  return (
    <div className="space-y-4">
      <AddressChip address={to} sub={`Hasn't paid round ${c.round + 1} yet`} />
      {poked ? (
        <p className="rounded-[14px] bg-primary-soft p-3 text-small text-jade-800 dark:text-jade-100">
          You&apos;ve already poked {name} this round. You can still share a reminder.
        </p>
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="sr-only">Message</legend>
            {POKE_MESSAGES.map((text, i) => (
              <label
                key={text}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-[14px] border p-3 text-small text-ink focus-within:ring-2 focus-within:ring-focus",
                  message === i ? "border-primary bg-primary-soft" : "border-line hover:bg-surface-2",
                )}
              >
                <input type="radio" name="poke-message" className="size-4 shrink-0 accent-primary" checked={message === i} onChange={() => setMessage(i)} />
                {text}
              </label>
            ))}
          </fieldset>
          <Button
            size="lg"
            className="w-full"
            disabled={busy}
            onClick={() => {
              onClose();
              run(circleActions.nudge(c, to, name, message));
            }}
          >
            <Pointer /> Poke {name}
          </Button>
        </>
      )}
      <Button variant="secondary" className="w-full" onClick={share}>
        <Share2 /> Share a reminder link
      </Button>
      <p className="text-center text-[12px] text-muted">One poke per person each round. Pokes are public on Stellar, so the messages are preset.</p>
    </div>
  );
}
