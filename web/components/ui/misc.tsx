"use client";

import { Tabs as RTabs, Tooltip as RTooltip, Slider as RSlider } from "radix-ui";
import { CircleAlert } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- Skeleton

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton h-4 w-full", className)} />;
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-[20px] border border-line bg-surface p-5 shadow-card", className)} aria-busy>
      <Skeleton className="mb-4 h-10 w-10 rounded-full" />
      <Skeleton className="mb-2 h-5 w-2/3" />
      <Skeleton className="mb-5 h-4 w-1/2" />
      <Skeleton className="h-8 w-full" />
    </div>
  );
}

// ---------------------------------------------------------------- Tabs

export const Tabs = RTabs.Root;

export function TabsList({ className, ...props }: React.ComponentProps<typeof RTabs.List>) {
  return (
    <RTabs.List
      className={cn("no-scrollbar inline-flex max-w-full gap-1 overflow-x-auto rounded-[14px] bg-surface-2 p-1", className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: React.ComponentProps<typeof RTabs.Trigger>) {
  return (
    <RTabs.Trigger
      className={cn(
        "h-9 rounded-[10px] px-4 text-small font-semibold whitespace-nowrap text-ink-2 transition-colors hover:text-ink data-[state=active]:bg-surface data-[state=active]:text-ink data-[state=active]:shadow-sm",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: React.ComponentProps<typeof RTabs.Content>) {
  return <RTabs.Content className={cn("mt-4 outline-none", className)} {...props} />;
}

// ---------------------------------------------------------------- Tooltip

export function Tip({
  content,
  children,
  side = "top",
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}) {
  if (!content) return <>{children}</>;
  return (
    <RTooltip.Root delayDuration={150}>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          className="z-[80] max-w-64 rounded-[10px] bg-jade-950 px-3 py-2 text-small text-white shadow-lift dark:bg-jade-100 dark:text-jade-950"
        >
          {content}
          <RTooltip.Arrow className="fill-jade-950 dark:fill-jade-100" />
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}

export const TooltipProvider = RTooltip.Provider;

// ---------------------------------------------------------------- Slider

export function Slider({ className, ...props }: React.ComponentProps<typeof RSlider.Root>) {
  return (
    <RSlider.Root className={cn("relative flex h-6 w-full touch-none items-center select-none", className)} {...props}>
      <RSlider.Track className="relative h-2 grow overflow-hidden rounded-full bg-jade-200/60 dark:bg-jade-800">
        <RSlider.Range className="absolute h-full rounded-full bg-primary" />
      </RSlider.Track>
      {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
        <RSlider.Thumb
          key={i}
          aria-label={props["aria-label"]}
          className="block size-6 rounded-full border-2 border-primary bg-surface shadow-card transition-transform hover:scale-105 focus-visible:outline-2"
        />
      ))}
    </RSlider.Root>
  );
}

// ---------------------------------------------------------------- Form fields

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-small font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="flex items-center gap-1.5 text-small text-coral-700 dark:text-coral-500" role="alert">
          <CircleAlert className="size-4" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p className="text-small text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  ({ className, invalid, ...props }, ref) => (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        "h-11 w-full rounded-[12px] border border-line-strong bg-surface px-3.5 text-body text-ink placeholder:text-muted transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0 aria-[invalid]:border-coral-500",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export function Label({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("label-micro text-muted", className)}>{children}</span>;
}
