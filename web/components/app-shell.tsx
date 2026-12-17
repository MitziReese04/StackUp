"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  CircleDot,
  FlaskConical,
  House,
  Lock,
  Plus,
  ScanLine,
  Send,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { isConfigured, NETWORK } from "@/lib/config";
import { useApp, useMe } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { BalancePill, CurrencySelect, PersonaSwitcher, ThemeToggle } from "./persona-switcher";
import { PersonaGate } from "./persona-gate";
import { PokePopup } from "./poke-popup";

const NAV = [
  { href: "/home", label: "Home", icon: House },
  { href: "/circles", label: "Circles", icon: Users },
  { href: "/vaults", label: "Vaults", icon: Lock },
  { href: "/send", label: "Send", icon: Send },
  { href: "/spend", label: "Spend", icon: ScanLine },
  { href: "/safe-pay", label: "Safe Pay", icon: ShieldCheck },
  { href: "/proof", label: "Proof", icon: BadgeCheck },
];

const MOBILE_TABS = [NAV[0], NAV[1], null, NAV[2], NAV[6]] as const;

export function TestnetBanner() {
  return (
    <div className="fixed inset-x-0 top-0 z-[55] flex h-8 items-center justify-center gap-2 bg-jade-900 px-3 text-[12px] leading-none font-semibold text-lime-300">
      <FlaskConical className="size-3.5" aria-hidden />
      Testnet demo · no real money
    </div>
  );
}

function NetworkPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold text-ink-2">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-jade-400 opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-jade-500" />
      </span>
      {NETWORK === "testnet" ? "Testnet" : NETWORK}
    </span>
  );
}

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

function CreateMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = [
    { href: "/circles/new", label: "New circle", sub: "Save together, take turns", icon: Users },
    { href: "/vaults/new", label: "New vault", sub: "Lock savings toward a goal", icon: Lock },
    { href: "/send", label: "Send to a vault", sub: "Money that arrives already saved", icon: Send },
    { href: "/spend", label: "Spend via QR", sub: "Pay in PHP or VND with Gaian", icon: ScanLine },
    { href: "/safe-pay", label: "Safe Pay", sub: "Escrow for tuition, rent, repairs or purchases", icon: ShieldCheck },
  ];
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            aria-label="Close menu"
            className="fixed inset-0 z-40 bg-jade-950/40 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed inset-x-3 bottom-[84px] z-50 rounded-[20px] border border-line bg-raised p-2 shadow-lift lg:hidden"
          >
            {items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                role="menuitem"
                onClick={onClose}
                className="flex items-center gap-3 rounded-[14px] p-3 hover:bg-surface-2"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <it.icon className="size-5" />
                </span>
                <span>
                  <span className="block font-semibold text-ink">{it.label}</span>
                  <span className="block text-small text-muted">{it.sub}</span>
                </span>
              </Link>
            ))}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const me = useMe();
  const hydrated = useApp((s) => s.hydrated);
  const publicPage = pathname.startsWith("/proof/") || pathname.startsWith("/send/");

  return (
    <div className="min-h-dvh bg-bg pt-8">
      <TestnetBanner />
      {/* Desktop sidebar */}
      <aside className="fixed top-8 bottom-0 left-0 hidden w-64 flex-col border-r border-line bg-surface px-4 py-5 lg:flex">
        <Link href="/" className="mb-8 px-2" aria-label="StackUp home">
          <Logo />
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-[12px] px-3 py-2.5 font-semibold transition-colors",
                  active ? "bg-primary text-primary-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                )}
              >
                <n.icon className="size-5 stroke-[1.75]" aria-hidden />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto rounded-[16px] bg-primary-soft p-4">
          <p className="text-small font-semibold text-jade-800 dark:text-jade-100">Save together. Across borders.</p>
          <p className="mt-1 text-small text-ink-2">Rules enforced by Soroban smart contracts on Stellar.</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-8 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:px-6">
            <Link href="/" className="lg:hidden" aria-label="StackUp home">
              <Logo size={28} />
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <span className="hidden sm:inline-flex">
                <NetworkPill />
              </span>
              <BalancePill />
              <span className="hidden sm:block">
                <CurrencySelect />
              </span>
              <ThemeToggle />
              <PersonaSwitcher />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-6 lg:pb-16">
          {!isConfigured ? (
            <NotConfigured />
          ) : !hydrated ? null : !me && !publicPage ? (
            <PersonaGate />
          ) : (
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              {children}
            </motion.div>
          )}
        </main>
      </div>

      {/* Mobile bottom tabs */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-[68px] max-w-md grid-cols-5 items-center">
          {MOBILE_TABS.map((n, i) =>
            n ? (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isActive(pathname, n.href) ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 text-[11px] font-semibold",
                  isActive(pathname, n.href) ? "text-primary" : "text-muted",
                )}
              >
                <n.icon className="size-5 stroke-[1.75]" aria-hidden />
                {n.label}
              </Link>
            ) : (
              <div key={i} className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setMenu((m) => !m)}
                  aria-expanded={menu}
                  aria-label={menu ? "Close create menu" : "Create: new circle, new vault, send"}
                  className="-mt-7 flex size-14 items-center justify-center rounded-full bg-primary text-primary-ink shadow-lift ring-4 ring-bg transition-transform active:scale-95"
                >
                  <motion.span animate={{ rotate: menu ? 45 : 0 }}>
                    {menu ? <X className="size-6" /> : <Plus className="size-6" />}
                  </motion.span>
                </button>
              </div>
            ),
          )}
        </div>
      </nav>
      {isConfigured && hydrated && <PokePopup />}
      <CreateMenu open={menu} onClose={() => setMenu(false)} />
    </div>
  );
}

function NotConfigured() {
  return (
    <div className="mx-auto max-w-lg rounded-[20px] border border-amber-500/40 bg-amber-500/10 p-6">
      <h1 className="flex items-center gap-2 text-h2 font-bold text-heading">
        <CircleDot className="size-6 text-amber-500" /> Almost there
      </h1>
      <p className="mt-2 text-ink-2">
        StackUp needs its testnet contracts. From the repository root run:
      </p>
      <pre className="num mt-3 overflow-x-auto rounded-[12px] bg-jade-950 p-4 text-small text-lime-300">
        scripts/setup.sh{"\n"}scripts/seed-demo.sh{"\n"}cd web && npm run dev
      </pre>
    </div>
  );
}
