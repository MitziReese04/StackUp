"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function WizardSteps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Steps">
      {steps.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span
            className={cn(
              "num flex size-7 shrink-0 items-center justify-center rounded-full text-small font-bold transition-colors",
              i < current && "bg-primary text-primary-ink",
              i === current && "bg-primary-soft-2 text-primary ring-2 ring-primary",
              i > current && "bg-surface-2 text-muted",
            )}
          >
            {i < current ? <Check className="size-4 stroke-[3]" /> : i + 1}
          </span>
          <span className={cn("hidden text-small font-semibold sm:inline", i === current ? "text-ink" : "text-muted")}>{s}</span>
          {i < steps.length - 1 && <span className={cn("h-0.5 flex-1 rounded-full", i < current ? "bg-primary" : "bg-line")} />}
        </li>
      ))}
    </ol>
  );
}
