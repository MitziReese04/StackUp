"use client";

import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, Globe, Lock, ShieldCheck, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CircleRing, type Seat } from "@/components/circle-ring";
import { TestnetBanner } from "@/components/app-shell";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/persona-switcher";
import { Button } from "@/components/ui/button";
import { PERSONAS } from "@/lib/config";
import { useApp } from "@/lib/store";
import { connectWallet } from "@/lib/wallet";

const PREVIEW = ["Alice", "Bob", "Carol", "Dave", "Eve", "Fay"];
const UNIT = BigInt(10_000_000);

function HeroPreview() {
  const [step, setStep] = useState(1);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s >= 7 ? 0 : s + 1)), 1400);
    return () => clearInterval(id);
  }, []);
  const paid = Math.min(step, 6);
  const seats: Seat[] = PREVIEW.map((name, i) => ({
    address: `GPREVIEW${name.toUpperCase()}`,
    name,
    state: i < paid ? "paid" : "unpaid",
    isRecipient: i === 2,
  }));
  return (
    <div className="relative mx-auto w-full max-w-[380px] rounded-[28px] bg-white/[0.06] p-5 ring-1 ring-white/10 backdrop-blur">
      <div className="mb-3 flex items-center justify-between text-small text-white/80">
        <span className="font-semibold text-white">Barkada Circle</span>
        <span className="rounded-full bg-lime-300 px-2 py-0.5 text-[11px] font-bold text-jade-900">Round 3 of 6</span>
      </div>
      <div className="rounded-[22px] bg-[#FAFCFB] p-3">
        <CircleRing
          seats={seats}
          pot={BigInt(paid) * BigInt(50) * UNIT}
          potMax={BigInt(300) * UNIT}
          secondsLeft={42 - step * 5}
          periodSecs={60}
        />
      </div>
      <p className="mt-3 text-center text-small text-white/75">
        Everyone pays 50 · the crowned member receives <span className="font-semibold text-gold-400">300 USDC</span>
      </p>
    </div>
  );
}

const FEATURES = [
  {
    icon: Users,
    title: "Savings Circles",
    text: "Paluwagan, tanda, susu, hui — the rotating group you know, with rules a smart contract enforces. Collateral covers anyone who skips.",
  },
  {
    icon: Lock,
    title: "Goal Vaults",
    text: "Lock savings toward a goal. Family abroad can add money that arrives already saved. Guardians can approve emergencies.",
  },
  {
    icon: BadgeCheck,
    title: "Proof of Savings",
    text: "A public, verifiable savings record — for visas, rentals, and a credit history for people without a bank account.",
  },
];

const STEPS = [
  ["Pick a circle or a goal", "Invite people you trust — or don't. The contract holds the money, not a person."],
  ["Save every round", "Pay from anywhere in the world for a fraction of a cent on Stellar."],
  ["Get paid, prove it", "Payouts happen automatically. Every payment becomes verifiable proof."],
];

const CORRIDORS = [
  ["🇨🇭", "Zurich", "🇵🇭", "Manila"],
  ["🇦🇪", "Dubai", "🇵🇭", "Cebu"],
  ["🇺🇸", "San Jose", "🇻🇳", "Ho Chi Minh City"],
];

export default function Landing() {
  const router = useRouter();
  const setIdentity = useApp((s) => s.setIdentity);

  const tryDemo = () => {
    setIdentity({ kind: "persona", id: "alice" });
    router.push("/home");
  };
  const connect = async () => {
    try {
      const address = await connectWallet();
      setIdentity({ kind: "wallet", address });
      router.push("/home");
    } catch {
      toast.error("Wallet connection was cancelled.");
    }
  };

  return (
    <div className="min-h-dvh bg-bg pt-8">
      <TestnetBanner />
      <section className="relative overflow-hidden bg-jade-900 text-white">
        <div className="dots-map absolute inset-0 opacity-90" aria-hidden />
        <div
          className="absolute -top-40 -right-40 size-[520px] rounded-full bg-jade-600/40 blur-3xl"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
          <nav className="flex h-20 items-center justify-between">
            <Logo inverse />
            <div className="flex items-center gap-2">
              <ThemeToggle className="text-white/80 hover:bg-white/10 hover:text-white" />
              <Button variant="outlineLight" size="sm" asChild>
                <Link href="/proof">Proof of Savings</Link>
              </Button>
            </div>
          </nav>
          <div className="grid grid-cols-1 items-center gap-12 pt-8 pb-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:pt-14 lg:pb-28">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-small font-semibold text-lime-300 ring-1 ring-white/15">
                <Globe className="size-4" /> For families and friends across borders
              </span>
              <h1 className="mt-5 text-[40px] leading-[44px] font-bold tracking-tight sm:text-[52px] sm:leading-[56px]">
                Save together.
                <br />
                Across borders.
                <br />
                <span className="text-lime-300">No trust required.</span>
              </h1>
              <p className="mt-5 max-w-lg text-[17px] leading-7 text-white/80">
                Savings circles and locked goals whose rules enforce themselves — so nobody can run off with the pot.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button variant="lime" size="lg" onClick={tryDemo}>
                  Try the demo <ArrowRight />
                </Button>
                <Button variant="outlineLight" size="lg" onClick={connect}>
                  <Wallet /> Connect wallet
                </Button>
              </div>
              <p className="mt-4 text-small text-white/60">
                No wallet needed — you&apos;ll be {PERSONAS[0].name} in {PERSONAS[0].city} {PERSONAS[0].flag}. Switch persona anytime.
              </p>
            </motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, delay: 0.1 }}>
              <HeroPreview />
            </motion.div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.06 }}
              className="rounded-[20px] border border-line bg-surface p-6 shadow-card transition-transform duration-200 hover:-translate-y-0.5"
            >
              <span className="flex size-12 items-center justify-center rounded-[14px] bg-primary-soft text-primary">
                <f.icon className="size-6 stroke-[1.75]" />
              </span>
              <h3 className="mt-4 text-h3 font-semibold text-heading">{f.title}</h3>
              <p className="mt-2 text-ink-2">{f.text}</p>
            </motion.div>
          ))}
        </div>

        <h2 className="mt-20 text-center text-h1 font-bold text-heading">How it works</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="relative rounded-[20px] bg-surface-2 p-6">
              <span className="num flex size-10 items-center justify-center rounded-full bg-primary text-[16px] font-bold text-primary-ink">
                {i + 1}
              </span>
              <h3 className="mt-4 text-h3 font-semibold text-heading">{t}</h3>
              <p className="mt-1 text-ink-2">{d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-20 rounded-[24px] bg-jade-900 p-6 text-white sm:p-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-h2 font-bold">Remittances that save</h2>
              <p className="mt-1 text-white/75">Send to a goal instead of a wallet — the money arrives already locked.</p>
            </div>
            <span className="flex items-center gap-1.5 text-small text-lime-300">
              <ShieldCheck className="size-4" /> Settles in ~5 seconds
            </span>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {CORRIDORS.map(([f1, c1, f2, c2]) => (
              <div key={c1} className="flex items-center justify-between rounded-[16px] bg-white/[0.07] px-4 py-3 ring-1 ring-white/10">
                <span className="text-small">
                  <span className="text-[22px]" aria-hidden>{f1}</span> <span className="ml-1 text-white/85">{c1}</span>
                </span>
                <ArrowRight className="size-4 text-lime-300" aria-label="to" />
                <span className="text-small">
                  <span className="mr-1 text-white/85">{c2}</span> <span className="text-[22px]" aria-hidden>{f2}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-small text-muted sm:flex-row sm:px-8">
          <Logo size={26} />
          <span>Built on Stellar · Soroban · Gaian</span>
        </div>
      </footer>
    </div>
  );
}
