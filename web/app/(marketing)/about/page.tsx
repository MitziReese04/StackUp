import type { Metadata } from "next";
import { ExternalLink, Globe, HeartHandshake, MessageCircle, PlayCircle, ShieldCheck } from "lucide-react";
import { TryDemoButton } from "@/components/site/cta";
import { Reveal } from "@/components/site/reveal";
import { Container, PageHero, SectionHeading } from "@/components/site/section";
import type { PersonaId } from "@/lib/config";

export const metadata: Metadata = {
  title: "About",
  description: "StackUp brings the world's community savings traditions on-chain, for families across borders.",
};

/** The StackUp promo video on YouTube. */
const PROMO_VIDEO_ID = "B06Or8Wesrc";

const TRADITIONS = [
  { name: "Paluwagan", place: "Philippines", flag: "🇵🇭" },
  { name: "Tanda", place: "Mexico & Latin America", flag: "🇲🇽" },
  { name: "Susu", place: "Ghana & West Africa", flag: "🇬🇭" },
  { name: "Hụi", place: "Vietnam", flag: "🇻🇳" },
];

const PRINCIPLES = [
  {
    icon: HeartHandshake,
    title: "Community first",
    text: "We don't replace the group you save with. We make it fair, so friendships survive the money.",
  },
  {
    icon: MessageCircle,
    title: "Plain words",
    text: "Save, lock, payout, guardian. No jargon on the screen; technical details only when you ask for them.",
  },
  {
    icon: ShieldCheck,
    title: "Verifiable by anyone",
    text: "Every peso, dong and franc saved leaves a public trail you can show to a bank, a landlord or an embassy.",
  },
  {
    icon: Globe,
    title: "Built for borders",
    text: "Hundreds of millions of people rely on money from family abroad. Our members live in different countries by default.",
  },
];

const CAST: { id: PersonaId; name: string; city: string; flag: string; story: string; to: string }[] = [
  {
    id: "alice",
    name: "Alice",
    city: "Manila",
    flag: "🇵🇭",
    story: "Runs the Barkada Circle with friends and is saving for university tuition.",
    to: "/home",
  },
  {
    id: "bob",
    name: "Bob",
    city: "Zurich",
    flag: "🇨🇭",
    story: "Works abroad, pays into the circle from Switzerland, and sends money to Alice's tuition vault.",
    to: "/send",
  },
  {
    id: "carol",
    name: "Carol",
    city: "Ho Chi Minh City",
    flag: "🇻🇳",
    story: "Circle member and one of Alice's guardians, who can approve an emergency unlock.",
    to: "/circles",
  },
  {
    id: "dave",
    name: "Dave",
    city: "Dubai",
    flag: "🇦🇪",
    story: "Another guardian, and a regular contributor to the family's savings goals.",
    to: "/vaults",
  },
];

const STACK = [
  {
    name: "Stellar",
    text: "Moves dollars across borders in about 5 seconds, with network fees of a fraction of a cent.",
    href: "https://stellar.org",
  },
  {
    name: "Soroban",
    text: "Stellar's smart-contract platform, where the circle and vault rules run.",
    href: "https://developers.stellar.org/docs/build/smart-contracts/overview",
  },
  {
    name: "Gaian",
    text: "Turns stablecoins into local currency through QR codes like QR Ph and VietQR.",
    href: "https://partners.circle.com/partner/gaian",
  },
];

export default function About() {
  return (
    <>
      <PageHero eyebrow="About StackUp" title="Built for the way the world already saves">
        &ldquo;Ipon&rdquo; means savings in Filipino. Long before banks reached every town, people saved in groups built
        on trust. StackUp keeps the group and takes out most of the risk.
      </PageHero>

      <section className="pt-20" aria-labelledby="video">
        <Container>
          <SectionHeading id="video" eyebrow="Watch" title="See StackUp in action" center>
            Our promo video: saving together across borders with StackUp on Stellar.
          </SectionHeading>
          <Reveal className="mx-auto mt-10 max-w-4xl">
            <div className="aspect-video overflow-hidden rounded-[24px] border border-line bg-jade-900 shadow-card">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${PROMO_VIDEO_ID}`}
                title="StackUp promo video"
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="size-full"
              />
            </div>
            <a
              href={`https://youtu.be/${PROMO_VIDEO_ID}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline dark:text-jade-300"
            >
              <PlayCircle className="size-4" aria-hidden /> Watch on YouTube
            </a>
          </Reveal>
        </Container>
      </section>

      <section className="py-20" aria-labelledby="traditions">
        <Container className="grid items-start gap-10 lg:grid-cols-2">
          <SectionHeading id="traditions" eyebrow="Our roots" title="One idea, many names">
            Rotating savings groups exist on every continent. Friends, coworkers or neighbours each pay in, and each takes
            a turn receiving the whole pot. They&apos;re how millions of people buy a fridge, pay school fees or start a
            business.
          </SectionHeading>
          <ul className="grid grid-cols-2 gap-4">
            {TRADITIONS.map((t) => (
              <Reveal as="li" key={t.name} className="rounded-[20px] border border-line bg-surface p-5 shadow-card">
                <span className="text-[32px] leading-none" aria-hidden>
                  {t.flag}
                </span>
                <p className="mt-3 text-h3 font-semibold text-heading">{t.name}</p>
                <p className="text-small text-ink-2">{t.place}</p>
              </Reveal>
            ))}
          </ul>
        </Container>
      </section>

      <section className="bg-surface-2 py-20" aria-labelledby="principles">
        <Container>
          <SectionHeading id="principles" eyebrow="What we believe" title="Our principles" center />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PRINCIPLES.map((p) => (
              <Reveal key={p.title} className="rounded-[20px] border border-line bg-surface p-6 shadow-card">
                <span className="flex size-11 items-center justify-center rounded-[14px] bg-primary-soft text-primary dark:text-jade-200">
                  <p.icon className="size-5 stroke-[1.75]" aria-hidden />
                </span>
                <h3 className="mt-4 text-h3 font-semibold text-heading">{p.title}</h3>
                <p className="mt-1 text-ink-2">{p.text}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-20" aria-labelledby="cast">
        <Container>
          <SectionHeading id="cast" eyebrow="The demo" title="Meet the family">
            The demo follows four people in four countries. Step into anyone&apos;s shoes; you can switch at any time from
            the top bar.
          </SectionHeading>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CAST.map((c) => (
              <Reveal key={c.id} className="flex flex-col rounded-[20px] border border-line bg-surface p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex size-12 items-center justify-center rounded-full bg-jade-900 text-[24px]" aria-hidden>
                    {c.flag}
                  </span>
                  <div>
                    <p className="text-h3 font-semibold text-heading">{c.name}</p>
                    <p className="text-small text-ink-2">{c.city}</p>
                  </div>
                </div>
                <p className="mt-4 flex-1 text-ink-2">{c.story}</p>
                <TryDemoButton persona={c.id} to={c.to} variant="soft" size="md" className="mt-5 w-full">
                  Try as {c.name}
                </TryDemoButton>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="pb-24" aria-labelledby="stack">
        <Container>
          <div className="relative overflow-hidden rounded-[28px] bg-jade-900 p-6 text-white sm:p-10">
            <div className="dots-map absolute inset-0 opacity-60" aria-hidden />
            <div className="relative">
              <p className="label-micro text-lime-300">Built with</p>
              <h2 id="stack" className="mt-2 text-[26px] leading-[34px] font-bold sm:text-h1">
                Open rails, not a walled garden
              </h2>
              <div className="mt-8 grid gap-4 md:grid-cols-3">
                {STACK.map((s) => (
                  <a
                    key={s.name}
                    href={s.href}
                    target="_blank"
                    rel="noreferrer"
                    className="group rounded-[18px] bg-white/[0.07] p-5 ring-1 ring-white/10 transition-colors hover:bg-white/[0.11]"
                  >
                    <span className="flex items-center justify-between text-h3 font-semibold">
                      {s.name}
                      <ExternalLink
                        className="size-4 text-lime-300 transition-transform group-hover:translate-x-0.5"
                        aria-label="(opens in a new tab)"
                      />
                    </span>
                    <span className="mt-1 block text-white/75">{s.text}</span>
                  </a>
                ))}
              </div>
              <TryDemoButton className="mt-8" />
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
