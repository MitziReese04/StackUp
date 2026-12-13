import { cn } from "@/lib/utils";

export function SectionHeading({
  eyebrow,
  title,
  children,
  center,
  className,
  id,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  children?: React.ReactNode;
  center?: boolean;
  className?: string;
  id?: string;
}) {
  return (
    <div className={cn("max-w-2xl", center && "mx-auto text-center", className)}>
      {eyebrow && <p className="label-micro text-primary dark:text-jade-300">{eyebrow}</p>}
      <h2 id={id} className="mt-2 text-[28px] leading-[36px] font-bold tracking-tight text-heading sm:text-h1">
        {title}
      </h2>
      {children && <p className="mt-3 text-[17px] leading-7 text-ink-2">{children}</p>}
    </div>
  );
}

/** Dark-green intro band used at the top of every inner page. */
export function PageHero({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-jade-900 text-white">
      <div className="dots-map absolute inset-0 opacity-80" aria-hidden />
      <div className="absolute -top-40 -right-40 size-[480px] rounded-full bg-jade-600/40 blur-3xl" aria-hidden />
      <div className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
        <p className="label-micro text-lime-300">{eyebrow}</p>
        <h1 className="mt-3 max-w-3xl text-[34px] leading-[42px] font-bold tracking-tight sm:text-[44px] sm:leading-[52px]">
          {title}
        </h1>
        {children && <p className="mt-4 max-w-2xl text-[17px] leading-7 text-white/80">{children}</p>}
      </div>
    </section>
  );
}

export function Container({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto max-w-6xl px-5 sm:px-8", className)}>{children}</div>;
}
