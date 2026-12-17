"use client";

import { Coins, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { circleActions } from "@/lib/actions";
import { knownName } from "@/lib/config";
import { formatUnits, shortAddress } from "@/lib/format";
import { pokesFor, type Poke } from "@/lib/poke";
import { CircleStatus, useEvents, useMyCircles } from "@/lib/queries";
import { useApp, useMe } from "@/lib/store";
import { Avatar } from "./avatar";
import { useTx } from "./tx-sheet";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

const nameOf = (a: string) => knownName(a)?.name ?? shortAddress(a);

function senders(pokes: Poke[]): string {
  const [p, ...rest] = pokes;
  return `${nameOf(p.from)}${rest.length ? ` and ${rest.length} other${rest.length === 1 ? "" : "s"}` : ""}`;
}

/** Inline reminder shown next to a payment that's due. */
export function PokeNote({ pokes }: { pokes: Poke[] }) {
  return (
    <p className="mt-2 rounded-[12px] bg-lime-300/30 px-3 py-2 text-small text-ink">
      <strong>{senders(pokes)} poked you:</strong> {pokes[0].message}
    </p>
  );
}

/** Pops up once per poke on Home and the circle pages, while the payment is still due. */
export function PokePopup() {
  const me = useMe();
  const pathname = usePathname();
  const here = pathname === "/home" || (pathname.startsWith("/circles") && pathname !== "/circles/new");
  return me && here ? <PopupFor key={me.address} address={me.address} pathname={pathname} /> : null;
}

function PopupFor({ address, pathname }: { address: string; pathname: string }) {
  const circles = useMyCircles(address);
  const events = useEvents();
  const seen = useApp((s) => s.seenPokes);
  const markSeen = useApp((s) => s.markPokesSeen);
  const { run, open: txOpen } = useTx();

  const next = (circles.data ?? [])
    .filter((b) => b.circle.status === CircleStatus.Active && !b.members[address]?.paid_this_round)
    .map((b) => ({ c: b.circle, pokes: pokesFor(b.circle, address, events.data ?? []).filter((p) => !seen.includes(p.id)) }))
    .find((x) => x.pokes.length > 0);
  if (!next || txOpen) return null;

  const { c, pokes } = next;
  const close = () => markSeen(pokes.map((p) => p.id));
  const href = `/circles/${c.id}`;
  return (
    <Sheet
      open
      onOpenChange={(o) => !o && close()}
      title={`👉 ${senders(pokes)} poked you!`}
      description={`Round ${c.round + 1} of ${c.name} is waiting for your ${formatUnits(c.contribution)} USDC.`}
    >
      <ul className="space-y-2">
        {pokes.slice(0, 3).map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-[14px] bg-lime-300/30 p-3">
            <Avatar address={p.from} size={36} />
            <span className="text-small text-ink">
              <strong className="block">{nameOf(p.from)}</strong>
              {p.message}
            </span>
          </li>
        ))}
      </ul>
      <Button
        size="lg"
        className="mt-5 w-full"
        onClick={() => {
          close();
          run(circleActions.contribute(c));
        }}
      >
        <Coins /> Pay {formatUnits(c.contribution)} USDC
      </Button>
      <div className="mt-2 flex gap-2">
        {pathname !== href && (
          <Button variant="secondary" className="flex-1" asChild>
            <Link href={href} onClick={close}>
              <Users /> View circle
            </Link>
          </Button>
        )}
        <Button variant="secondary" className="flex-1" onClick={close}>
          Later
        </Button>
      </div>
    </Sheet>
  );
}
