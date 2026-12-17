import { ExternalLink, FlaskConical } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { CIRCLE_CONTRACT_ID, EXPERT_URL, TOKEN_CONTRACT_ID, VAULT_CONTRACT_ID } from "@/lib/config";

type FooterLink = { href: string; label: string; external?: boolean };

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { href: "/circles", label: "Savings Circles" },
      { href: "/vaults", label: "Goal Vaults" },
      { href: "/send", label: "Send to a vault" },
      { href: "/spend", label: "Spend via QR" },
      { href: "/proof", label: "Proof of Savings" },
    ],
  },
  {
    title: "Learn",
    links: [
      { href: "/how-it-works", label: "How it works" },
      { href: "/simulator", label: "Paluwagan Simulator" },
      { href: "/trust", label: "Trust & security" },
      { href: "/about", label: "About StackUp" },
      { href: "/faq", label: "FAQ" },
    ],
  },
  {
    title: "On-chain",
    links: [
      ...(CIRCLE_CONTRACT_ID
        ? [{ href: `${EXPERT_URL}/contract/${CIRCLE_CONTRACT_ID}`, label: "Circle contract", external: true }]
        : []),
      ...(VAULT_CONTRACT_ID
        ? [{ href: `${EXPERT_URL}/contract/${VAULT_CONTRACT_ID}`, label: "Vault contract", external: true }]
        : []),
      ...(TOKEN_CONTRACT_ID
        ? [{ href: `${EXPERT_URL}/contract/${TOKEN_CONTRACT_ID}`, label: "Test USDC token", external: true }]
        : []),
      { href: "https://developers.stellar.org/docs/build/smart-contracts/overview", label: "About Soroban", external: true },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface-2">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.3fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-ink-2">
            Savings circles and locked goals with rules that enforce themselves. Save together, across borders.
          </p>
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-small font-semibold text-primary dark:text-jade-200">
            <FlaskConical className="size-4" aria-hidden /> Testnet demo · no real money
          </p>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="label-micro text-muted">{col.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  {l.external ? (
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-ink-2 hover:text-primary"
                    >
                      {l.label} <ExternalLink className="size-3.5" aria-label="(opens in a new tab)" />
                    </a>
                  ) : (
                    <Link href={l.href} className="text-ink-2 hover:text-primary">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-6 text-small text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>© 2026 StackUp · A hackathon project, not a licensed financial service.</span>
          <span>Built on Stellar · Soroban · Gaian</span>
        </div>
      </div>
    </footer>
  );
}
