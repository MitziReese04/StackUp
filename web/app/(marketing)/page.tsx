import {
  ArrowRight,
  BadgeCheck,
  Check,
  Coins,
  Globe,
  HandCoins,
  KeyRound,
  Lock,
  ScanLine,
  ShieldCheck,
  Timer,
  UserX,
  Users,
} from "lucide-react";
import Link from "next/link";
import { CircleCalculator } from "@/components/site/calculator";
import { ConnectWalletButton, TryDemoButton } from "@/components/site/cta";
import { Faq, type FaqItem } from "@/components/site/faq";
import { LiveStats } from "@/components/site/live-stats";
import { CirclePreview, ProofPreview, SpendPreview, VaultPreview } from "@/components/site/previews";
import { Reveal } from "@/components/site/reveal";
import { Container, SectionHeading } from "@/components/site/section";
import { cn } from "@/lib/utils";

const HIGHLIGHTS = [
  { icon: Timer, text: "Settles in ~5 seconds" },
  { icon: Coins, text: "Fees under a cent" },
  { icon: KeyRound, text: "No admin can touch funds" },
  { icon: Globe, text: "Members in any country" },
];

const PROBLEMS = [
  {
    icon: UserX,
    problem: "Someone runs off with the pot",
    fix: "The contract holds the money, not a person. Collateral covers anyone who skips a round.",
  },
  {
    icon: BadgeCheck,
    problem: "Years of saving leave no record",
    fix: "Every payment becomes a public, verifiable Proof of Savings you can show a bank or landlord.",
  },
  {
    icon: Globe,
    problem: "Members abroad can't join",
    fix: "Pay in from Zurich, Dubai or San Jose. Stellar moves dollars across borders in seconds.",
  },
  {
    icon: HandCoins,
    problem: "Remittances get spent, not saved",
    fix: "Family can send money straight into a goal vault, where it arrives already locked.",
  },
];

const FEATURES = [
  {
    id: "circles",
    icon: Users,
    eyebrow: "Savings Circles",
    title: "The paluwagan you know, with rules nobody can break",
    text: "Pick the members, the amount and how often. Everyone puts in one contribution as collateral, then pays once a round. The pot goes to the next person in line automatically.",
    points: [
      "Anyone can trigger the payout when everyone has paid or time is up",
      "Missed payments are covered by that member's collateral",
      "Collateral comes back at the end for everyone who doesn't owe the circle",
    ],
    href: "/circles",
    cta: "Open Barkada Circle",
    visual: "circle",
  },
  {
    id: "vaults",
    icon: Lock,
    eyebrow: "Goal Vaults",
    title: "Lock savings toward a goal, and let family help",
    text: "Set a target and an unlock date. Anyone can add money with a short message. Need it early? Pay a penalty you chose yourself, or ask your guardians to approve an emergency.",
    points: [
      "Guardian approval (for example 2 of 3) allows one withdrawal with no penalty",
      "The early-withdrawal penalty goes to a charity you choose",
      "Milestones at 25, 50, 75 and 100% to keep you going",
      "Pay safely with escrow: tuition, rent, repairs or purchases, released only when the payee delivers",
    ],
    href: "/vaults",
    cta: "See Alice's Tuition vault",
    visual: "vault",
  },
  {
    id: "proof",
    icon: BadgeCheck,
    eyebrow: "Proof of Savings",
    title: "Turn discipline into a record you can show",
    text: "A shareable certificate built only from the blockchain: total saved, circles completed, on-time rate and every transaction, each with a link to verify it.",
    points: [
      "Proof of funds for visas and rentals",
      "A credit history for people without a bank account",
      "Share as a link or QR code, download as an image, or print",
    ],
    href: "/proof",
    cta: "View a certificate",
    visual: "proof",
  },
  {
    id: "spend",
    icon: ScanLine,
    eyebrow: "Spend via Gaian",
    title: "Pay any local QR code straight from your savings",
    text: "When a vault unlocks, scan a QR Ph or VietQR code at a shop. Gaian converts USDC to pesos or dong and pays the merchant's bank or e-wallet.",
    points: [
      "See the exact rate, fee and total before you pay",
      "Only unlocked money can be spent",
      "Track the order from pending to paid",
    ],
    href: "/spend",
    cta: "Try QR pay",
    visual: "spend",
  },
] as const;

const STEPS = [
  {
    title: "Start a circle or a goal",
    text: "Choose the members and amounts, or a target and an unlock date. It takes under a minute.",
  },
  {
    title: "Save from anywhere",
    text: "Everyone pays in from their own country. Each payment lands in about 5 seconds.",
  },
  {
    title: "Get paid, and prove it",
    text: "Payouts happen on schedule without anyone holding the money. Your record builds itself.",
  },
];

const CORRIDORS = [
  ["🇨🇭", "Zurich", "🇵🇭", "Manila"],
  ["🇦🇪", "Dubai", "🇵🇭", "Cebu"],
  ["🇺🇸", "San Jose", "🇻🇳", "Ho Chi Minh City"],
];

const FAQ: FaqItem[] = [
  {
    q: "Is this real money?",
    a: "Not yet. StackUp runs on the Stellar test network with a test USDC token, so you can try every feature for free. Nothing on the testnet has real value.",
  },
  {
    q: "Do I need a crypto wallet to try it?",
    a: (
      <>
        No. Press <b>Try the demo</b> and you&apos;ll be Alice in Manila. You can switch to Bob, Carol or Dave at any
        time from the top bar. If you do have a Stellar wallet (Freighter, xBull, Albedo or LOBSTR) you can connect it
        instead.
      </>
    ),
  },
  {
    q: "What happens if someone in my circle stops paying?",
    a: "Each member puts in one contribution as collateral when they join. If a member misses a round, their collateral pays their share, so the person receiving that round still gets the full pot, and the miss goes on the member's public record. When that member's own turn comes, their pot tops their collateral back up first. If they keep missing with no collateral left, later pots are short and the member owes the difference: their own pot pays it off first, and they can't claim anything back until it's repaid. Repaid debt goes to the members whose pots were short. If someone takes the pot and never pays again, the others share whatever is recovered, so choose people you'd at least trust that far.",
  },
  {
    q: "What if someone never joins my circle?",
    a: "A circle only starts once every member has joined. If someone never does, whoever created the circle can cancel it before it starts. Everyone who already joined gets their collateral back right away, and nobody loses anything.",
  },
  {
    q: "Can the StackUp team take or freeze my savings?",
    a: (
      <>
        No. The contracts have no admin role and no upgrade switch. Only the rules in the code can move money, and every
        action needs the signature of the person it affects.{" "}
        <Link href="/trust" className="font-semibold text-primary hover:underline">
          Read how it&apos;s secured
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I take money out of a vault early?",
    a: "Yes, two ways. You can withdraw early and pay the penalty you set when you created the vault (up to 50%, sent to the recipient you chose, such as a charity). Or you can ask your guardians to approve an emergency: once enough of them agree, you can make one withdrawal with no penalty. Each approval covers one withdrawal, so you ask again if you need more.",
  },
  {
    q: "How do relatives abroad add money to my goal?",
    a: "Share your vault's link or QR code. They open it, enter an amount and a short message, and press Send & lock. The money arrives already locked toward your goal.",
  },
  {
    q: "What is Safe Pay?",
    a: "Safe Pay is escrow for big payments such as tuition, a rent deposit, a home repair or a purchase. You pay into a Trustless Work escrow on Stellar, the payee confirms they've done their part (for example \"Enrolment confirmed\" or \"Keys handed over\"), then you release the money: it can only go to the payee, and only when you say so. Trustless Work keeps a 0.3% fee on release. In this demo you can pay a fictional school, another persona or any Stellar testnet address, and the escrow uses Circle's testnet USDC.",
  },
  {
    q: "What is Gaian?",
    a: "Gaian is a payment partner that turns stablecoins into local currency through QR codes, such as QR Ph in the Philippines and VietQR in Vietnam. By default this demo runs Gaian in mock mode: the test USDC transfer is real, the bank payout is simulated. It can also run against Gaian's sandbox on Stellar testnet.",
  },
];

function FeatureVisual({ kind }: { kind: (typeof FEATURES)[number]["visual"] }) {
  if (kind === "circle")
    return (
      <div className="mx-auto w-full max-w-[400px] rounded-[24px] bg-jade-900 p-5">
        <CirclePreview framed={false} />
      </div>
    );
  if (kind === "vault") return <VaultPreview />;
  if (kind === "proof") return <ProofPreview />;
  return <SpendPreview />;
}

export default function Landing() {
  return (
    <>
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden bg-jade-900 text-white">
        <div className="dots-map absolute inset-0 opacity-90" aria-hidden />
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-jade-600/40 blur-3xl" aria-hidden />
        <Container className="relative">
          <div className="grid grid-cols-1 items-center gap-12 pt-12 pb-28 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-16 lg:pb-36">
            <div className="animate-rise">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-small font-semibold text-lime-300 ring-1 ring-white/15">
                <Globe className="size-4" aria-hidden /> For families and friends across borders
              </span>
              <h1 className="mt-5 text-[40px] leading-[44px] font-bold tracking-tight sm:text-[56px] sm:leading-[60px]">
                Save together.
                <br />
                Across borders.
                <br />
                <span className="text-lime-300">No trust required.</span>
              </h1>
              <p className="mt-5 max-w-lg text-[17px] leading-7 text-white/80">
                Savings circles and locked goals with rules that enforce themselves, so nobody can run off with the
                pot.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <TryDemoButton />
                <ConnectWalletButton />
              </div>
              <p className="mt-4 text-small text-white/65">
                No wallet needed. You&apos;ll be Alice in Manila 🇵🇭 and can switch persona anytime.
              </p>
            </div>
            <div className="animate-rise [animation-delay:100ms]">
              <CirclePreview />
            </div>
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Live stats + highlights */}
      <Container className="relative -mt-16">
        <LiveStats />
        <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {HIGHLIGHTS.map((h) => (
            <li key={h.text} className="flex items-center gap-2.5 text-small font-semibold text-ink-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary dark:text-jade-200">
                <h.icon className="size-4" aria-hidden />
              </span>
              {h.text}
            </li>
          ))}
        </ul>
      </Container>

      {/* ---------------------------------------------------------------- Problem */}
      <section className="py-24" aria-labelledby="problem-title">
        <Container>
          <SectionHeading id="problem-title" eyebrow="Why StackUp" title="The world's oldest savings club has a trust problem" center>
            Paluwagan in the Philippines, tandas in Latin America, susu in West Africa, hui in Vietnam. Millions save
            this way. It works until someone breaks the chain.
          </SectionHeading>
          <div className="mt-12 grid gap-5 sm:grid-cols-2">
            {PROBLEMS.map((p) => (
              <Reveal key={p.problem}>
                <div className="h-full rounded-[20px] border border-line bg-surface p-6 shadow-card">
                  <div className="flex items-center gap-3">
                    <span className="flex size-11 items-center justify-center rounded-[14px] bg-surface-2 text-ink-2">
                      <p.icon className="size-5 stroke-[1.75]" aria-hidden />
                    </span>
                    <h3 className="text-h3 font-semibold text-heading">{p.problem}</h3>
                  </div>
                  <p className="mt-4 flex gap-2.5 text-ink-2">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary" aria-label="StackUp fix:" />
                    {p.fix}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Features */}
      <section id="features" className="scroll-mt-28 bg-surface-2 py-24" aria-labelledby="features-title">
        <Container>
          <SectionHeading id="features-title" eyebrow="The product" title="Four tools, one savings habit" center>
            Everything below is live on Stellar testnet. Each button opens the working app.
          </SectionHeading>
          <div className="mt-16 space-y-24">
            {FEATURES.map((f, i) => (
              <div
                key={f.id}
                id={f.id}
                className="grid scroll-mt-28 items-center gap-10 lg:grid-cols-2 lg:gap-16"
              >
                <Reveal className={cn(i % 2 === 1 && "lg:order-2")}>
                  <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-small font-semibold text-primary dark:text-jade-200">
                    <f.icon className="size-4" aria-hidden /> {f.eyebrow}
                  </span>
                  <h3 className="mt-4 text-[26px] leading-[34px] font-bold tracking-tight text-heading sm:text-h1">
                    {f.title}
                  </h3>
                  <p className="mt-4 text-[17px] leading-7 text-ink-2">{f.text}</p>
                  <ul className="mt-6 space-y-3">
                    {f.points.map((pt) => (
                      <li key={pt} className="flex gap-3 text-ink">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-ink">
                          <Check className="size-3.5" aria-hidden />
                        </span>
                        {pt}
                      </li>
                    ))}
                  </ul>
                  <TryDemoButton to={f.href} variant="primary" size="md" className="mt-8">
                    {f.cta}
                  </TryDemoButton>
                </Reveal>
                <Reveal className={cn(i % 2 === 1 && "lg:order-1")}>
                  <FeatureVisual kind={f.visual} />
                </Reveal>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Calculator */}
      <section id="calculator" className="scroll-mt-28 py-24" aria-labelledby="calc-title">
        <Container>
          <SectionHeading id="calc-title" eyebrow="Plan a circle" title="See what your circle pays out">
            Move the sliders. The numbers follow the same rules the contract enforces.
          </SectionHeading>
          <div className="mt-10">
            <CircleCalculator />
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- How it works */}
      <section className="bg-surface-2 py-24" aria-labelledby="how-title">
        <Container>
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeading id="how-title" eyebrow="How it works" title="Three steps, no middleman" />
            <Link
              href="/how-it-works"
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline dark:text-jade-300"
            >
              The full walkthrough <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal as="li" key={s.title} className="rounded-[20px] border border-line bg-surface p-6 shadow-card">
                <span className="num flex size-10 items-center justify-center rounded-full bg-primary text-[16px] font-bold text-primary-ink">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-h3 font-semibold text-heading">{s.title}</h3>
                <p className="mt-1 text-ink-2">{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Remittances */}
      <section className="py-24" aria-labelledby="corridor-title">
        <Container>
          <div className="relative overflow-hidden rounded-[28px] bg-jade-900 p-6 text-white sm:p-10">
            <div className="dots-map absolute inset-0 opacity-60" aria-hidden />
            <div className="relative">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="label-micro text-lime-300">Remittances that save</p>
                  <h2 id="corridor-title" className="mt-2 text-[26px] leading-[34px] font-bold sm:text-h1">
                    Send to a goal, not just a wallet
                  </h2>
                  <p className="mt-2 max-w-xl text-white/75">
                    Money from family abroad arrives already locked toward school fees, a house or an emergency fund.
                  </p>
                </div>
                <span className="flex items-center gap-1.5 text-small font-semibold text-lime-300">
                  <ShieldCheck className="size-4" aria-hidden /> Settles in ~5 seconds
                </span>
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {CORRIDORS.map(([f1, c1, f2, c2]) => (
                  <div
                    key={c1}
                    className="flex items-center justify-between rounded-[16px] bg-white/[0.07] px-4 py-3 ring-1 ring-white/10"
                  >
                    <span className="text-small">
                      <span className="text-[22px]" aria-hidden>
                        {f1}
                      </span>{" "}
                      <span className="ml-1 text-white/85">{c1}</span>
                    </span>
                    <ArrowRight className="size-4 text-lime-300" aria-label="to" />
                    <span className="text-small">
                      <span className="mr-1 text-white/85">{c2}</span>{" "}
                      <span className="text-[22px]" aria-hidden>
                        {f2}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <TryDemoButton to="/send" className="mt-8">
                Send to a vault
              </TryDemoButton>
            </div>
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- FAQ */}
      <section id="faq" className="scroll-mt-28 pb-24" aria-labelledby="faq-title">
        <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading id="faq-title" eyebrow="FAQ" title="Questions, answered">
            Something else on your mind? The{" "}
            <Link href="/how-it-works" className="font-semibold text-primary hover:underline dark:text-jade-300">
              walkthrough
            </Link>{" "}
            covers every rule in detail.
          </SectionHeading>
          <Faq items={FAQ} />
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Final CTA */}
      <section className="pb-24">
        <Container>
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-jade-600 to-jade-800 px-6 py-14 text-center text-white sm:px-10">
            <div className="dots-map absolute inset-0 opacity-50" aria-hidden />
            <div className="relative">
              <h2 className="text-[28px] leading-[36px] font-bold sm:text-[36px] sm:leading-[44px]">
                Start saving together today
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-white/80">
                Try every feature in two minutes. No sign-up, no wallet, no real money.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <TryDemoButton />
                <ConnectWalletButton />
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
