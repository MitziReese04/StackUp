import Link from "next/link";
import type { FaqItem } from "./faq";

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

/** Every answer on /faq. Each `id` is a link target, e.g. /faq#missed-payment. */
export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: "basics",
    title: "Getting started",
    items: [
      {
        id: "what-is-stackup",
        q: "What is StackUp?",
        a: "StackUp is an app for saving together. You can run a savings circle (paluwagan, tanda, susu or hui), lock money toward a goal, and show a public record of what you've saved. The rules run in smart contracts on the Stellar blockchain, so no organizer holds the money.",
      },
      {
        id: "real-money",
        q: "Is this real money?",
        a: "Not yet. StackUp runs on the Stellar test network with a test USDC token, so you can try every feature for free. Nothing on the testnet has real value.",
      },
      {
        id: "wallet",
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
        id: "test-usdc",
        q: "How do I get test USDC for my own wallet?",
        a: "Connect your wallet, open the menu at the top right and choose Get 1,000 test USDC. It adds the USDC trustline your wallet needs and sends you test funds. The demo personas already have some.",
      },
      {
        id: "new-to-paluwagan",
        q: "I've never joined a paluwagan. Where do I start?",
        a: (
          <>
            Play the{" "}
            <Link href="/simulator" className="font-semibold text-primary hover:underline dark:text-jade-300">
              Paluwagan Simulator
            </Link>
            . You run a pretend circle for about a minute and see what happens when someone stops paying.
          </>
        ),
      },
    ],
  },
  {
    id: "circles",
    title: "Savings circles",
    items: [
      {
        id: "payout-order",
        q: "Who decides the payout order?",
        a: "Whoever creates the circle sets the order, and it can't change later. Everyone can see it before they join, so agree on it first. Give the early turns to people with a good payment record, because they receive the pot before paying all their rounds.",
      },
      {
        id: "missed-payment",
        q: "What happens if someone in my circle stops paying?",
        a: (
          <>
            Their collateral pays for the first miss, so that round&apos;s pot is still full. If they miss again, the
            pot comes up short and the missing amount becomes their debt. They can&apos;t claim anything back until they
            repay it, and repaid debt goes to the members whose pots were short. The contract can&apos;t force anyone to
            repay, though. If someone takes the pot and never pays again, members later in line can lose money, so save
            with people you trust.{" "}
            <Link href="/simulator" className="font-semibold text-primary hover:underline dark:text-jade-300">
              See how it plays out
            </Link>
            .
          </>
        ),
      },
      {
        id: "never-joins",
        q: "What if someone never joins my circle?",
        a: "A circle only starts once every member has joined. If someone never does, whoever created the circle can cancel it before it starts. Everyone who already joined gets their collateral back right away, and nobody loses anything.",
      },
      {
        id: "collateral",
        q: "When do I get my collateral back?",
        a: "After the last round, if you don't owe the circle anything. Open the circle and press Claim. If your collateral covered a missed round and you haven't topped it back up, you get back whatever is left.",
      },
      {
        id: "set-aside",
        q: "What if my account can't receive the pot?",
        a: "The contract sets your money aside and the circle carries on for everyone else. This can happen if your wallet has no USDC trustline. Once your account can receive USDC, press Collect on Home or on the circle page.",
      },
    ],
  },
  {
    id: "pokes",
    title: "Pokes and Barkada Garden",
    items: [
      {
        id: "poke",
        q: "What is a poke?",
        a: "A friendly reminder, or \"kalabit\", for a member who hasn't paid this round. Tap them on the circle and choose one of four preset messages. You can poke each person once per round. Pokes never move money, and they're public on Stellar, so you can't write your own message.",
      },
      {
        id: "poked",
        q: "How will I know if someone poked me?",
        a: "A pop-up appears on Home and on the circle pages, and the poke stays beside your payment until you pay or the round ends. StackUp doesn't send phone or email notifications, so friends can also use Share a reminder link to message you in another app.",
      },
      {
        id: "garden",
        q: "What is Barkada Garden?",
        a: "A plant your whole circle grows together. Every payment adds a leaf, a missed payment that hasn't been made up wilts that member's branch, and the plant flowers when the circle finishes. It's just for fun: there are no points, prizes or money.",
      },
    ],
  },
  {
    id: "vaults",
    title: "Goal vaults",
    items: [
      {
        id: "early-withdrawal",
        q: "Can I take money out of a vault early?",
        a: "Yes, two ways. You can withdraw early and pay the penalty you set when you created the vault (up to 50%, sent to the recipient you chose, such as a charity). Or you can ask your guardians to approve an emergency: once enough of them agree, you can make one withdrawal with no penalty. Each approval covers one withdrawal, so you ask again if you need more.",
      },
      {
        id: "change-request",
        q: "Can I change my emergency request after a guardian approves?",
        a: "Yes, but the vote starts again. Changing the reason clears every approval you already had, so guardians only approve the reason they saw.",
      },
      {
        id: "family",
        q: "How do relatives abroad add money to my goal?",
        a: "Share your vault's link or QR code. They open it, enter an amount and a short message, and press Send & lock. The money arrives already locked toward your goal.",
      },
    ],
  },
  {
    id: "payments",
    title: "Paying and proving",
    items: [
      {
        id: "safe-pay",
        q: "What is Safe Pay?",
        a: "Safe Pay is escrow for big payments such as tuition, a rent deposit, a home repair or a purchase. You pay into a Trustless Work escrow on Stellar, the payee confirms they've done their part (for example \"Enrolment confirmed\" or \"Keys handed over\"), then you release the money: it can only go to the payee, and only when you say so. On release, Trustless Work keeps a 0.3% fee and StackUp a 0.5% fee. In this demo you can pay a fictional school, another persona or any Stellar testnet address, and the escrow uses Circle's testnet USDC.",
      },
      {
        id: "gaian",
        q: "What is Gaian?",
        a: "Gaian is a payment partner that turns stablecoins into local currency through QR codes, such as QR Ph in the Philippines and VietQR in Vietnam. By default this demo runs Gaian in mock mode: the test USDC transfer is real, the bank payout is simulated. It can also run against Gaian's sandbox on Stellar testnet.",
      },
      {
        id: "proof",
        q: "What does Proof of Savings prove?",
        a: "It proves what the contracts recorded: how much you saved, circles you finished, and your on-time, late and missed payments, including any debt. It doesn't prove who you are or that you're creditworthy.",
      },
    ],
  },
  {
    id: "safety",
    title: "Safety and privacy",
    items: [
      {
        id: "fees",
        q: "How does StackUp make money?",
        a: "Three small fees, each shown before you commit: 0.5% of each circle pot when it's paid out, 0.5% of a Safe Pay escrow on release (next to Trustless Work's own 0.3%), and 0.5% on Spend payments. The circle fee is written into the contract and copied into each circle when it's created, so it can't be raised on members later. Joining, collateral, repayments, refunds and vault deposits and withdrawals are free, and a vault's early-withdrawal penalty still goes to charity, not to StackUp.",
      },
      {
        id: "team-access",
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
        id: "audit",
        q: "Has StackUp been audited?",
        a: "No. The contracts have automated tests, but no independent security audit. StackUp is a hackathon project on a test network, so don't rely on it for real savings.",
      },
      {
        id: "privacy",
        q: "Who can see my activity?",
        a: "Anyone. Payments, pokes, missed rounds, vault messages and emergency reasons are all public on Stellar. They're linked to your wallet address, not your name, but someone who knows your address can look them up. Don't put private details in a message or reason.",
      },
    ],
  },
];

const FEATURED = ["real-money", "wallet", "missed-payment", "team-access"];

/** The few questions shown on the landing page. */
export const FEATURED_FAQ: FaqItem[] = FEATURED.flatMap((id) => FAQ_GROUPS.flatMap((g) => g.items).filter((it) => it.id === id));
