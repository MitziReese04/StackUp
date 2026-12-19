import type { Metadata } from "next";
import {
  BadgeCheck,
  CalendarCheck,
  Coins,
  Crown,
  HeartHandshake,
  Lock,
  LockOpen,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { TryDemoButton } from "@/components/site/cta";
import { Reveal } from "@/components/site/reveal";
import { Container, PageHero, SectionHeading } from "@/components/site/section";

export const metadata: Metadata = {
  title: "How it works",
  description: "Every rule behind StackUp savings circles, goal vaults, Proof of Savings and QR spending.",
};

const JUMP = [
  { href: "#circles", label: "Savings Circles", icon: Users },
  { href: "#vaults", label: "Goal Vaults", icon: Lock },
  { href: "#proof", label: "Proof of Savings", icon: BadgeCheck },
  { href: "#spend", label: "Spend via QR", icon: ScanLine },
  { href: "#safe-pay", label: "Safe Pay", icon: ShieldCheck },
];

const SAFE_PAY_PURPOSES = [
  ["🎓 Tuition", "Enrolment confirmed"],
  ["🏠 Rent / deposit", "Keys handed over"],
  ["🔧 Home repair", "Work finished"],
  ["📦 Purchase", "Item delivered"],
  ["🤝 Other", "Your own milestone"],
];

const SAFE_PAY_STEPS = [
  ["Pay into escrow", "Pick what you're paying for, who you're paying and the amount. StackUp creates a Trustless Work escrow and funds it from your wallet, in Circle's testnet USDC."],
  ["The payee confirms", "The payee marks the milestone done, for example “Enrolment confirmed” or “Keys handed over”. In the demo you can pay Sampaguita Demo College (a fictional school), another persona, or any Stellar address."],
  ["You approve & release", "Only you can release it, and it can only go to the payee. On release, Trustless Work keeps 0.3% and StackUp 0.5%."],
];

const CIRCLE_STAGES = [
  {
    icon: Users,
    title: "Create",
    text: "Name the circle, set the contribution and round length, and put 2 to 12 members in payout order, including yourself.",
  },
  {
    icon: UserPlus,
    title: "Join",
    text: "Each member joins by locking one contribution as collateral. The circle starts when the last person joins. If someone never joins, the creator can cancel and everyone who joined gets their collateral back.",
  },
  {
    icon: Coins,
    title: "Save each round",
    text: "Everyone pays once a round. When all have paid, or the deadline passes, anyone can trigger the payout.",
  },
  {
    icon: CalendarCheck,
    title: "Finish",
    text: "After the last round, everyone without debt claims their collateral back. Members whose pots were short also get their share of whatever debt was repaid.",
  },
];

const BARKADA = [
  ["Round 1", "Alice", "🇵🇭"],
  ["Round 2", "Bob", "🇨🇭"],
  ["Round 3", "Carol", "🇻🇳"],
  ["Round 4", "Dave", "🇦🇪"],
];

const WAYS_OUT = [
  {
    icon: LockOpen,
    tone: "bg-lime-300 text-jade-900",
    title: "After the unlock date",
    cost: "Free",
    text: "Once the date you set has passed, withdraw any amount at no cost.",
  },
  {
    icon: HeartHandshake,
    tone: "bg-primary-soft text-primary dark:text-jade-200",
    title: "Guardian emergency",
    cost: "Free",
    text: "Ask your guardians. When enough approve (for example 2 of 3), you can make one early withdrawal with no penalty. After that the vault locks again, so take what you need in one go. A guardian can take back their approval until the threshold is reached.",
  },
  {
    icon: TriangleAlert,
    tone: "bg-coral-500/12 text-coral-700 dark:text-coral-500",
    title: "Early withdrawal",
    cost: "Penalty you set",
    text: "Withdraw before the date and pay the penalty you chose (0 to 50%). It goes to the recipient you picked, a charity by default. With a 10% penalty, taking out 100 early costs 10.",
  },
];

const SPEND_STEPS = [
  ["Choose the source", "An unlocked vault or your wallet balance. Locked money can't be spent."],
  ["Scan the QR", "Use your camera on a QR Ph or VietQR code, or pick one of the sample codes."],
  ["Check the quote", "See the merchant, bank, amount in pesos or dong, rate, fee and total in USDC. Paying with XLM? A fair-price check compares Reflector's oracle price with Stellar's exchange."],
  ["Pay", "Confirm and watch the order go from pending to processing to paid in local currency."],
];

const CIRCLE_FNS = [
  ["create_circle", "Set up a circle: token, name, contribution, round length, members in order."],
  ["join", "Lock collateral. Starts the circle when everyone has joined."],
  ["contribute", "Pay this round's contribution, once per round."],
  ["payout", "Anyone can call it once everyone paid or the deadline passed. The pot pays StackUp's fee (0.5%), then the recipient's debt, then refills their collateral, then pays them."],
  ["repay", "Pay off debt and top collateral back up before your turn, or after the circle ends."],
  ["claim_collateral", "After the circle finishes, if you have no debt: your collateral plus any shortfall share."],
  ["nudge", "Remind a member who hasn't paid this round with a preset message. Once per sender each round; no money moves."],
  ["claim_held", "Collect a pot or refund that couldn't be delivered, for example because your account had no USDC trustline."],
  ["cancel_circle", "Creator only, before the circle starts. Refunds everyone who joined."],
];

const VAULT_FNS = [
  ["create_vault", "Goal, target, unlock time, guardians, threshold, penalty and its recipient."],
  ["deposit", "Anyone adds money with a memo of up to 64 characters."],
  ["withdraw", "Owner, after unlock, or once before unlock when an emergency is approved."],
  ["early_withdraw", "Owner, before unlock. Sends the penalty to its recipient."],
  ["request_emergency", "Owner asks the guardians for a penalty-free release, with an optional reason. Asking again clears earlier approvals."],
  ["approve_emergency / revoke_emergency", "Guardians vote on an owner's request. One approval covers one penalty-free withdrawal."],
];

function Stage({ n, icon: Icon, title, text }: { n: number; icon: typeof Users; title: string; text: string }) {
  return (
    <>
      <div className="flex items-center justify-between">
        <span className="flex size-11 items-center justify-center rounded-[14px] bg-primary-soft text-primary dark:text-jade-200">
          <Icon className="size-5 stroke-[1.75]" aria-hidden />
        </span>
        <span className="num text-small font-semibold text-muted">Step {n}</span>
      </div>
      <h3 className="mt-4 text-h3 font-semibold text-heading">{title}</h3>
      <p className="mt-1 text-ink-2">{text}</p>
    </>
  );
}

function FnTable({ title, rows }: { title: string; rows: string[][] }) {
  return (
    <div className="overflow-hidden rounded-[16px] border border-line">
      <table className="w-full text-left text-small">
        <caption className="bg-surface-2 px-4 py-2.5 text-left font-semibold text-heading">{title}</caption>
        <tbody className="divide-y divide-line">
          {rows.map(([fn, desc]) => (
            <tr key={fn} className="align-top">
              <th scope="row" className="num w-[42%] px-4 py-2.5 font-medium text-primary dark:text-jade-300">
                {fn}
              </th>
              <td className="px-4 py-2.5 text-ink-2">{desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function HowItWorks() {
  return (
    <>
      <PageHero eyebrow="How it works" title="Every rule, in plain words">
        StackUp&apos;s rules live in two smart contracts on Stellar. Nobody can change them halfway through, not even us.
        Here is exactly what they do.
      </PageHero>

      <Container className="relative -mt-7">
        <nav aria-label="On this page" className="flex flex-wrap gap-2">
          {JUMP.map((j) => (
            <a
              key={j.href}
              href={j.href}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-small font-semibold text-ink shadow-card hover:border-primary hover:text-primary"
            >
              <j.icon className="size-4" aria-hidden /> {j.label}
            </a>
          ))}
        </nav>
      </Container>

      {/* ---------------------------------------------------------------- Circles */}
      <section id="circles" className="scroll-mt-28 py-20" aria-labelledby="hw-circles">
        <Container>
          <SectionHeading id="hw-circles" eyebrow="Savings Circles" title="A rotating savings group that runs itself">
            Everyone pays the same amount each round. Each round, one member takes home the whole pot, in the order agreed
            at the start.
          </SectionHeading>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CIRCLE_STAGES.map((s, i) => (
              <Reveal as="li" key={s.title} className="rounded-[20px] border border-line bg-surface p-5 shadow-card">
                <Stage n={i + 1} {...s} />
              </Reveal>
            ))}
          </ol>

          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            <Reveal className="rounded-[20px] border border-line bg-surface p-6 shadow-card">
              <h3 className="text-h3 font-semibold text-heading">Example: Barkada Circle</h3>
              <p className="mt-1 text-ink-2">4 friends · 50 USDC a round · collateral 50 USDC each</p>
              <ul className="mt-5 divide-y divide-line">
                {BARKADA.map(([round, name, flag]) => (
                  <li key={round} className="flex items-center justify-between py-3">
                    <span className="num text-small text-muted">{round}</span>
                    <span className="flex items-center gap-2 font-semibold text-heading">
                      <Crown className="size-4 text-gold-600 dark:text-gold-400" aria-hidden />
                      {name} <span aria-hidden>{flag}</span>
                    </span>
                    <span className="num font-semibold text-ink">200 USDC</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-small text-ink-2">
                Each person pays 200 in total and receives the 200 pot once (199 after StackUp&apos;s 0.5% fee). Getting paid early works like an interest-free loan;
                getting paid last works like saving.
              </p>
            </Reveal>

            <Reveal className="rounded-[20px] border border-coral-500/30 bg-coral-500/[0.06] p-6">
              <h3 className="flex items-center gap-2 text-h3 font-semibold text-heading">
                <ShieldAlert className="size-5 text-coral-700 dark:text-coral-500" aria-hidden />
                What if someone doesn&apos;t pay?
              </h3>
              <ol className="mt-4 space-y-3 text-ink-2">
                <li>
                  <b className="text-ink">1.</b> The round deadline passes without Carol&apos;s payment.
                </li>
                <li>
                  <b className="text-ink">2.</b> Anyone presses <b className="text-ink">Payout</b>. The contract takes
                  Carol&apos;s share from her collateral.
                </li>
                <li>
                  <b className="text-ink">3.</b> That round&apos;s pot is still the full 200 USDC (the recipient gets 199
                  after StackUp&apos;s 0.5% fee), and the miss goes on Carol&apos;s public record.
                </li>
                <li>
                  <b className="text-ink">4.</b> When Carol&apos;s turn comes, her pot first tops her collateral back up:
                  she receives 149 (after the 1 USDC fee), and the 50 comes back to her at the end. She can also top it up herself with
                  <b className="text-ink"> Repay</b>.
                </li>
              </ol>
              <p className="mt-4 text-small text-ink-2">
                Collateral covers one missed round. If Carol misses again with no collateral left, that round&apos;s pot
                is short and she owes the difference. Her own pot pays that debt first, or she repays it. Until she
                does, she can&apos;t claim anything back, and the members whose pots were short share whatever is
                repaid.
              </p>
            </Reveal>
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Vaults */}
      <section id="vaults" className="scroll-mt-28 bg-surface-2 py-20" aria-labelledby="hw-vaults">
        <Container>
          <SectionHeading id="hw-vaults" eyebrow="Goal Vaults" title="Savings you can't spend on a whim">
            Set a goal, a target and an unlock date. Add up to 5 guardians you trust. Then anyone, including family
            abroad, can add money with a short message.
          </SectionHeading>
          <h3 className="mt-10 text-h3 font-semibold text-heading">Three ways to take money out</h3>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {WAYS_OUT.map((w) => (
              <Reveal key={w.title} className="rounded-[20px] border border-line bg-surface p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <span className={`flex size-11 items-center justify-center rounded-[14px] ${w.tone}`}>
                    <w.icon className="size-5 stroke-[1.75]" aria-hidden />
                  </span>
                  <span className="rounded-full bg-surface-2 px-2.5 py-1 text-small font-semibold text-ink-2">
                    {w.cost}
                  </span>
                </div>
                <h4 className="mt-4 text-h3 font-semibold text-heading">{w.title}</h4>
                <p className="mt-1 text-ink-2">{w.text}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Proof */}
      <section id="proof" className="scroll-mt-28 py-20" aria-labelledby="hw-proof">
        <Container className="grid gap-10 lg:grid-cols-2">
          <SectionHeading id="hw-proof" eyebrow="Proof of Savings" title="A record anyone can check">
            Every member and every vault gets a public certificate page. It&apos;s built only from contract data and
            events read from Stellar, so there is no database to edit and nothing to fake.
          </SectionHeading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              ["Total saved", "Contributions and vault deposits"],
              ["Circles completed", "Finished circles you were part of"],
              ["On-time rate", "Payments made before each deadline"],
              ["Verified transactions", "Each one links to stellar.expert"],
            ].map(([t, d]) => (
              <li key={t} className="rounded-[16px] border border-line bg-surface p-4 shadow-card">
                <p className="font-semibold text-heading">{t}</p>
                <p className="text-small text-ink-2">{d}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Spend */}
      <section id="spend" className="scroll-mt-28 bg-surface-2 py-20" aria-labelledby="hw-spend">
        <Container>
          <SectionHeading id="hw-spend" eyebrow="Spend via Gaian" title="From savings to a shop counter">
            Gaian turns USDC into local currency and pays any QR Ph or VietQR code.
          </SectionHeading>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SPEND_STEPS.map(([t, d], i) => (
              <Reveal as="li" key={t} className="rounded-[20px] border border-line bg-surface p-5 shadow-card">
                <span className="num flex size-9 items-center justify-center rounded-full bg-primary text-small font-bold text-primary-ink">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold text-heading">{t}</h3>
                <p className="mt-1 text-small text-ink-2">{d}</p>
              </Reveal>
            ))}
          </ol>
          <p className="mt-6 text-small text-muted">
            By default Gaian runs in mock mode: the USDC transfer to the settlement account is real on testnet, the bank
            payout is simulated. In live mode StackUp uses Gaian&apos;s sandbox: Gaian prepares the Stellar testnet payment,
            StackUp checks it, and you sign it, paying in XLM or Circle&apos;s testnet USDC.
          </p>
          <p className="mt-3 text-small text-muted">
            Local-currency amounts across StackUp use live USD, EUR and CHF rates from Reflector&apos;s price oracles on
            Stellar, marked with their age. Reflector has no peso, dong or dirham feed, so those amounts use a fixed rate
            labelled &ldquo;demo rate&rdquo;.
          </p>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Safe Pay */}
      <section id="safe-pay" className="scroll-mt-28 py-20" aria-labelledby="hw-safe-pay">
        <Container>
          <SectionHeading id="hw-safe-pay" eyebrow="Safe Pay" title="Pay for something big, and release it only when it's done">
            A Trustless Work escrow on Stellar holds the money until the payee confirms they&apos;ve done their part and you release it.
          </SectionHeading>
          <ul className="mt-8 flex flex-wrap gap-2" aria-label="What you can pay for">
            {SAFE_PAY_PURPOSES.map(([p, m]) => (
              <li key={p} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-small text-ink-2">
                <span className="font-semibold text-ink">{p}</span> · {m}
              </li>
            ))}
          </ul>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {SAFE_PAY_STEPS.map(([t, d], i) => (
              <Reveal as="li" key={t} className="rounded-[20px] border border-line bg-surface p-5 shadow-card">
                <span className="num flex size-9 items-center justify-center rounded-full bg-primary text-small font-bold text-primary-ink">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold text-heading">{t}</h3>
                <p className="mt-1 text-small text-ink-2">{d}</p>
              </Reveal>
            ))}
          </ol>
          <p className="mt-6 text-small text-muted">
            Trustless Work builds each escrow transaction; StackUp checks it (network, account, contract, roles, asset and
            amount, milestone) before you sign. The escrow uses Circle&apos;s testnet USDC from your wallet, not vault savings,
            because Trustless Work&apos;s fee wallet can&apos;t receive StackUp&apos;s test token. If you&apos;re short, StackUp
            swaps a little XLM for it. For 50 USDC, the payee receives 49.60, Trustless Work 0.15 (0.3%) and StackUp 0.25 (0.5%).
          </p>
        </Container>
      </section>

      {/* ---------------------------------------------------------------- Developers */}
      <section className="py-20" aria-labelledby="hw-dev">
        <Container>
          <details className="group rounded-[20px] border border-line bg-surface p-6 shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span>
                <span id="hw-dev" className="block text-h3 font-semibold text-heading">
                  Details for developers
                </span>
                <span className="text-small text-ink-2">Contract functions, written in Rust with soroban-sdk</span>
              </span>
              <span className="rounded-full border border-line px-3 py-1 text-small font-semibold text-ink-2 group-open:hidden">
                Show
              </span>
              <span className="hidden rounded-full border border-line px-3 py-1 text-small font-semibold text-ink-2 group-open:inline">
                Hide
              </span>
            </summary>
            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              <FnTable title="circle contract" rows={CIRCLE_FNS} />
              <FnTable title="vault contract" rows={VAULT_FNS} />
            </div>
            <p className="mt-4 text-small text-ink-2">
              Amounts use 7 decimals. Every action calls <code className="num">require_auth()</code> for the account it
              affects, and every state change emits an event.
            </p>
          </details>

          <div className="mt-12 flex flex-col items-center gap-3 text-center">
            <h2 className="text-h2 font-bold text-heading">Seen enough? Try it.</h2>
            <p className="text-ink-2">The demo comes with a circle and a vault ready to go.</p>
            <TryDemoButton variant="primary" className="mt-2" />
          </div>
        </Container>
      </section>
    </>
  );
}
