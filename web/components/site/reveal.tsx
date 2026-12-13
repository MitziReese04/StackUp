import { cn } from "@/lib/utils";

/**
 * Fades content up as it scrolls into view, using a CSS scroll-driven animation (see `.reveal`
 * in globals.css). No JavaScript: content is always visible, and browsers without scroll
 * timelines, or users who prefer reduced motion, simply see it without the animation.
 */
export function Reveal({
  children,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "li" | "section";
}) {
  const Comp = as;
  return <Comp className={cn("reveal", className)}>{children}</Comp>;
}
