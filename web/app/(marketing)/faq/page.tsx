import type { Metadata } from "next";
import Link from "next/link";
import { TryDemoButton } from "@/components/site/cta";
import { Faq } from "@/components/site/faq";
import { OpenLinkedQuestion } from "@/components/site/faq-hash";
import { FAQ_GROUPS } from "@/components/site/faq-items";
import { Container, PageHero } from "@/components/site/section";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Answers about StackUp savings circles, pokes, Barkada Garden, goal vaults, Safe Pay, safety and privacy.",
};

export default function FaqPage() {
  return (
    <>
      <OpenLinkedQuestion />
      <PageHero eyebrow="FAQ" title="Questions, answered">
        How circles, pokes, vaults and payments work, and what StackUp can&apos;t do yet.
      </PageHero>

      <Container className="relative -mt-6">
        <nav aria-label="Topics" className="flex flex-wrap gap-2">
          {FAQ_GROUPS.map((g) => (
            <a
              key={g.id}
              href={`#${g.id}`}
              className="rounded-full border border-line bg-surface px-4 py-2.5 text-small font-semibold text-ink shadow-card hover:border-primary hover:text-primary"
            >
              {g.title}
            </a>
          ))}
        </nav>
      </Container>

      <Container className="space-y-14 py-16">
        {FAQ_GROUPS.map((g) => (
          <section key={g.id} id={g.id} aria-labelledby={`${g.id}-title`} className="grid scroll-mt-32 gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-10">
            <h2 id={`${g.id}-title`} className="text-h2 font-bold text-heading">
              {g.title}
            </h2>
            <Faq items={g.items} />
          </section>
        ))}
        <div className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface-2 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ink-2">
            Want every rule in detail? Read{" "}
            <Link href="/how-it-works" className="font-semibold text-primary hover:underline dark:text-jade-300">
              how it works
            </Link>
            .
          </p>
          <TryDemoButton variant="primary" size="md" />
        </div>
      </Container>
    </>
  );
}
