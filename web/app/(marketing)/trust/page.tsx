import type { Metadata } from "next";
import {
  Ban,
  CircleCheck,
  ExternalLink,
  Eye,
  FileCheck2,
  Percent,
  FlaskConical,
  Info,
  KeyRound,
  ListChecks,
  ServerCog,
} from "lucide-react";
import { CopyButton } from "@/components/address";
import { TryDemoButton } from "@/components/site/cta";
import { LiveStats } from "@/components/site/live-stats";
import { Reveal } from "@/components/site/reveal";
import { Container, PageHero, SectionHeading } from "@/components/site/section";
import { CIRCLE_CONTRACT_ID, EXPERT_URL, REFLECTOR_FEEDS, TOKEN_CONTRACT_ID, TRUSTLESS_WORK_DEPLOYER, VAULT_CONTRACT_ID } from "@/lib/config";
import { shortAddress } from "@/lib/format";

export const metadata: Metadata = {
  title: "Trust & security",
  description: "How StackUp keeps savings safe: no admin keys, signatures on every action, and a public record.",
};

const GUARANTEES = [
  {
    icon: Ban,
    title: "No admin, no off switch",
    text: "The contracts have no owner role and no upgrade function. Nobody, including the StackUp team, can move, freeze or redirect savings.",
  },
  {
    icon: KeyRound,
    title: "Your signature on every action",
    text: "Joining, paying, cancelling, withdrawing and approving all require the signature of the account they affect. Nobody can act for you.",
  },
  {
    icon: Percent,
    title: "Fees fixed in code",
    text: "StackUp's circle payout fee (0.5% of each pot) is set when the contract is deployed, capped at 1% in code, and copied into each circle when it's created. Nobody can raise it on a circle later, and if it can't be paid the payout goes ahead without it.",
  },
  {
    icon: FileCheck2,
    title: "Rules checked before money moves",
    text: "Amounts must be positive, members unique, the creator one of the members, penalties at most 50%, guardian thresholds possible, and unlock dates in the future.",
  },
  {
    icon: Eye,
    title: "Public by design",
    text: "Every payment, join, cancellation and guardian vote emits an event on Stellar. Activity feeds and Proof of Savings pages read straight from the chain, with no database in between.",
  },
  {
    icon: ServerCog,
    title: "Demo keys stay on the server",
    text: "Demo persona keys live only in the server's environment. The signing route refuses to run on anything but testnet.",
  },
  {
    icon: ListChecks,
    title: "Tested end to end",
    text: "39 automated tests cover full circles, defaults, debt and repayment, the payout fee, failed transfers, pokes, deadlines, cancellations, unlocks, penalties, guardian votes and bad inputs. Several check after every step that no money is created or lost.",
  },
];

const TESTS = [
  ["Circle", "Full circle with 4 members, nobody defaults: everyone is paid once and gets collateral back"],
  ["Circle", "A missed round is covered by collateral; everyone else is still paid in full"],
  ["Circle", "Payout before the deadline fails unless everyone has paid"],
  ["Circle", "A payment after the deadline counts as late"],
  ["Circle", "Actions without the member's signature are rejected"],
  ["Circle", "Invalid inputs return the right error"],
  ["Circle", "Cancelling a forming circle refunds everyone who joined"],
  ["Circle", "Cancelling works even if nobody has joined yet"],
  ["Circle", "Only the creator can cancel, and only with their signature"],
  ["Circle", "A circle can't be cancelled once it has started"],
  ["Circle", "The creator must be one of the circle's members"],
  ["Circle", "Misses after receiving the pot become debt; claims are blocked until it's repaid, then short pots are made whole"],
  ["Circle", "Two misses in one round: one covered, one becomes debt that the recipient's own pot settles"],
  ["Circle", "Missing your own round: collateral covers it, then your pot refills it"],
  ["Circle", "Repay pays off debt and tops collateral back up, and needs your signature"],
  ["Circle", "A recipient's pot pays their debt first, then their collateral, then them"],
  ["Circle", "A recipient who owes more than their pot receives nothing"],
  ["Circle", "Repaid shortfall goes to members whose pots were short, in any claim order"],
  ["Circle", "A partial recovery is split by how short each pot was"],
  ["Circle", "No double payouts, claims or repayments"],
  ["Circle", "Across a full circle with misses and repayments, no money is created or lost"],
  ["Circle", "Poking: once per sender each round, and never someone who already paid"],
  ["Circle", "Invalid pokes are rejected: outsiders, yourself, unknown messages, someone else's name"],
  ["Circle", "A pot that can't be delivered is set aside, the circle carries on, and the recipient collects it later"],
  ["Circle", "A refund that can't be delivered doesn't block cancelling for everyone else"],
  ["Circle", "Only the member can collect money set aside for them"],
  ["Circle", "StackUp's payout fee goes to the treasury and isn't counted as a shortfall"],
  ["Circle", "The fee comes off the pot first, then debt, then collateral, then the recipient"],
  ["Circle", "A payout fee above 1% is rejected when the contract is deployed"],
  ["Circle", "If the fee can't be paid, the payout goes ahead without it"],
  ["Vault", "Deposits from the owner and a third party, withdraw after unlock"],
  ["Vault", "Early withdrawal sends the right penalty to its recipient"],
  ["Vault", "2-of-3 guardian approval allows one penalty-free withdrawal, then the vault locks again; 1 of 3 doesn't; revoke works"],
  ["Vault", "Guardians can't approve an emergency the owner never asked for"],
  ["Vault", "One approval covers exactly one early withdrawal; a new request needs fresh approvals"],
  ["Vault", "Changing an emergency request clears the approvals it already had"],
  ["Vault", "After the unlock date, withdrawing doesn't use up an approved emergency"],
  ["Vault", "Actions without the right signature are rejected"],
  ["Vault", "Invalid inputs return the right error"],
];

const LIMITS = [
  "StackUp runs on the Stellar test network with a test USDC token. Nothing here has real value.",
  "The contracts are tested but have not had an independent security audit.",
  "Gaian runs in mock mode by default: the on-chain transfer is real, the bank payout is simulated. Live mode uses Gaian's sandbox on Stellar testnet, which settles in Circle's testnet USDC, so vault savings can only be spent in mock mode.",
  "Before you sign a Gaian payment, StackUp's server checks that the transaction pays exactly that order from your account on testnet. Gaian account links have no login, so wallet ownership isn't proven when a verification link is requested.",
  "Safe Pay escrows are Trustless Work contracts on testnet, not StackUp's. StackUp checks every transaction Trustless Work prepares before you sign it, and reads each escrow's state from the chain. They use Circle's testnet USDC from your wallet (not vault savings), and on release Trustless Work keeps a 0.3% fee and StackUp a 0.5% platform fee. When Trustless Work's API is down, new escrow steps pause; escrows already on Stellar are unaffected.",
  "Only USD, EUR and CHF amounts use live rates, read from Reflector's price oracles on Stellar testnet. Reflector has no PHP, VND or AED feed, so those are fixed rates labelled \"demo rate\", and so is any rate when the oracle can't be reached. Rates are for display only; the contracts never use them.",
  "The Stellar RPC node keeps only about 7 days of events, so older activity drops out of feeds and certificates; keeping it would need an indexer. Balances, deposits and member records (including debt) always come from contract storage.",
  "A Proof of Savings certificate proves what the contracts recorded. It doesn't prove identity or creditworthiness.",
  "Collateral covers one missed round per member. Misses beyond that become debt: the member's own pot pays it off first, and they can repay any time. But a member who has already received the pot and never repays leaves later recipients with a smaller pot; they share whatever is recovered. Choose circle members with that in mind.",
];

const CONTRACTS = [
  { label: "Savings circle contract", id: CIRCLE_CONTRACT_ID },
  { label: "Goal vault contract", id: VAULT_CONTRACT_ID },
  { label: "Test USDC token", id: TOKEN_CONTRACT_ID },
  { label: "Reflector oracle · XLM & USDC prices (read-only)", id: REFLECTOR_FEEDS.crypto },
  { label: "Reflector oracle · EUR & CHF rates (read-only)", id: REFLECTOR_FEEDS.fx },
  { label: "Trustless Work escrow deployer (Safe Pay)", id: TRUSTLESS_WORK_DEPLOYER },
].filter((c) => c.id);

export default function Trust() {
  return (
    <>
      <PageHero eyebrow="Trust & security" title="Your money follows rules, not people">
        A savings circle usually depends on one person holding the pot. StackUp replaces that person with code anyone
        can read and check.
      </PageHero>

      <section className="py-20" aria-labelledby="guarantees">
        <Container>
          <SectionHeading id="guarantees" eyebrow="Guarantees" title="What the contracts promise" />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {GUARANTEES.map((g) => (
              <Reveal key={g.title} className="rounded-[20px] border border-line bg-surface p-6 shadow-card">
                <span className="flex size-11 items-center justify-center rounded-[14px] bg-primary-soft text-primary dark:text-jade-200">
                  <g.icon className="size-5 stroke-[1.75]" aria-hidden />
                </span>
                <h3 className="mt-4 text-h3 font-semibold text-heading">{g.title}</h3>
                <p className="mt-1 text-ink-2">{g.text}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      <section className="bg-surface-2 py-20" aria-labelledby="verify">
        <Container>
          <SectionHeading id="verify" eyebrow="Verify it yourself" title="The live contracts">
            These are the exact contracts the app uses, including the Reflector price oracles it reads. Open them on stellar.expert to see every transaction.
          </SectionHeading>
          <div className="mt-10 grid gap-5 lg:grid-cols-[1fr_1fr]">
            <ul className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-surface shadow-card">
              {CONTRACTS.length === 0 && (
                <li className="p-5 text-ink-2">Contracts aren&apos;t deployed yet. Run scripts/setup.sh.</li>
              )}
              {CONTRACTS.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <p className="font-semibold text-heading">{c.label}</p>
                    <p className="num text-small text-ink-2" title={c.id}>
                      {shortAddress(c.id, 6, 6)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <CopyButton text={c.id} label={`Copy ${c.label} address`} />
                    <a
                      href={`${EXPERT_URL}/contract/${c.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-small font-semibold text-sky-700 hover:bg-surface-2 dark:text-sky-500"
                    >
                      stellar.expert <ExternalLink className="size-3.5" aria-label="(opens in a new tab)" />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            <LiveStats narrow />
          </div>
        </Container>
      </section>

      <section className="py-20" aria-labelledby="tests">
        <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading id="tests" eyebrow="Test suite" title="39 tests, all passing">
            Run them yourself with <code className="num text-[15px]">cargo test</code> in the contracts folder.
          </SectionHeading>
          <ul className="space-y-2">
            {TESTS.map(([kind, t]) => (
              <li key={t} className="flex items-start gap-3 rounded-[14px] border border-line bg-surface px-4 py-3">
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-label="Passing" />
                <span className="flex-1 text-ink">{t}</span>
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-micro font-semibold text-ink-2">{kind}</span>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="pb-24" aria-labelledby="limits">
        <Container>
          <div className="rounded-[24px] border border-amber-500/40 bg-amber-500/[0.07] p-6 sm:p-8">
            <h2 id="limits" className="flex items-center gap-2 text-h2 font-bold text-heading">
              <Info className="size-6 text-amber-700 dark:text-amber-500" aria-hidden /> What to know before you rely on it
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {LIMITS.map((l) => (
                <li key={l} className="flex gap-2.5 text-ink-2">
                  <FlaskConical className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-500" aria-hidden />
                  {l}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-12 flex flex-col items-center gap-3 text-center">
            <h2 className="text-h2 font-bold text-heading">See the rules in action</h2>
            <TryDemoButton variant="primary" className="mt-2" />
          </div>
        </Container>
      </section>
    </>
  );
}
