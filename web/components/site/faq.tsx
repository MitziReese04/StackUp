import { ChevronDown } from "lucide-react";

export interface FaqItem {
  /** Link target on the page, e.g. /faq#poke. */
  id?: string;
  q: string;
  a: React.ReactNode;
}

/** Native <details> accordion: works without JavaScript and with the keyboard. */
export function Faq({ items }: { items: FaqItem[] }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface shadow-card">
      {items.map((it) => (
        <details key={it.q} id={it.id} className="group scroll-mt-32">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-semibold text-heading hover:bg-surface-2 sm:px-6 [&::-webkit-details-marker]:hidden">
            {it.q}
            <ChevronDown
              className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180"
              aria-hidden
            />
          </summary>
          <div className="px-5 pb-5 text-ink-2 sm:px-6">{it.a}</div>
        </details>
      ))}
    </div>
  );
}
