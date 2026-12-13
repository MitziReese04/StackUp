import { cn } from "@/lib/utils";
import { CircleIllustration, SproutIllustration, VaultIllustration } from "./illustrations";

const ART = { circle: CircleIllustration, vault: VaultIllustration, sprout: SproutIllustration };

export function EmptyState({
  art = "sprout",
  title,
  text,
  action,
  className,
}: {
  art?: keyof typeof ART;
  title: string;
  text?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const Art = ART[art];
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-[20px] border border-dashed border-line-strong bg-surface px-6 py-10 text-center",
        className,
      )}
    >
      <Art className="h-28 w-auto" />
      <h3 className="mt-4 text-h3 font-semibold text-heading">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-ink-2">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
