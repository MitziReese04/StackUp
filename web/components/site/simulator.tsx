"use client";

import { motion } from "framer-motion";
import { ArrowRight, Check, Coins, HandCoins, RotateCcw, TriangleAlert, UserX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CircleRing, type Seat } from "@/components/circle-ring";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { circleAfter, CONTRIBUTION, FULL_POT, MISSER, PLAYERS, settle, YOU, type SimState } from "@/lib/simulator";
import { cn } from "@/lib/utils";
import { TryDemoButton } from "./cta";

interface Question {
  ask: string;
  options: string[];
  answer: number;
  why: string;
}

interface Scene {
  title: string;
  text: string;
  button?: string;
  question?: Question;
  /** Payouts finished before this scene. */
  rounds: number;
  /** Who has paid the round on screen. "done" shows the round that was just paid out. */
  paid: "none" | "most" | "done";
}

const SCENES: Scene[] = [
  {
    title: "Four friends, one pot",
    text: `You're starting a paluwagan with Ramon, Liza and Jojo. Everyone pays ${CONTRIBUTION} USDC each round, and one person takes the ${FULL_POT} USDC pot. You're third in line. To join, each of you locks ${CONTRIBUTION} USDC as collateral. (To keep the numbers simple, this game leaves out StackUp's 0.5% payout fee.)`,
    button: `Lock ${CONTRIBUTION} USDC and start`,
    rounds: 0,
    paid: "none",
  },
  {
    title: "Round 1: Ramon's turn",
    text: "Time for everyone's first contribution.",
    button: `Pay ${CONTRIBUTION} USDC`,
    rounds: 0,
    paid: "none",
  },
  {
    title: `Ramon got ${FULL_POT} USDC`,
    text: "Everyone paid, so he received the full pot. So far, so good.",
    button: "Next round",
    rounds: 1,
    paid: "done",
  },
  {
    title: "Round 2: Liza's turn",
    text: "You paid. Jojo paid. Liza paid. Ramon went quiet, even after you poked him. 👉",
    question: {
      ask: "The deadline passes. What does Liza get?",
      options: [`${FULL_POT - CONTRIBUTION} USDC, one share is missing`, `The full ${FULL_POT} USDC`, "Nothing, the round is cancelled"],
      answer: 1,
      why: `Ramon's ${CONTRIBUTION} USDC collateral paid his share, so Liza still got the full pot. The miss goes on his public record.`,
    },
    rounds: 1,
    paid: "most",
  },
  {
    title: "Round 3: your turn!",
    text: "Three of you paid, but Ramon missed again. This time he has no collateral left.",
    question: {
      ask: "What happens to your pot?",
      options: [`You get ${FULL_POT - CONTRIBUTION}, and Ramon owes ${CONTRIBUTION}`, "The others pay extra to cover him", `You still get ${FULL_POT}`],
      answer: 0,
      why: `Collateral covers one missed round. After that, the missing ${CONTRIBUTION} USDC becomes Ramon's debt and your pot is short. Nobody else is charged for him.`,
    },
    rounds: 2,
    paid: "most",
  },
  {
    title: "Round 4: Jojo's turn",
    text: `Ramon missed a third time, so Jojo's pot is ${CONTRIBUTION} USDC short too. The circle is finished.`,
    question: {
      ask: "How much does Ramon owe now?",
      options: [`${CONTRIBUTION} USDC`, `${CONTRIBUTION * 3} USDC`, `${CONTRIBUTION * 2} USDC`],
      answer: 2,
      why: `He missed three rounds. Collateral covered the first, so he owes ${CONTRIBUTION * 2} USDC. Until he repays, he can't claim anything back.`,
    },
    rounds: 3,
    paid: "most",
  },
  {
    title: "What does Ramon do?",
    text: `He took a ${FULL_POT} USDC pot and owes ${CONTRIBUTION * 2}. Choose his ending. You can see the other one after.`,
    rounds: 4,
    paid: "done",
  },
];
const QUESTIONS = SCENES.filter((s) => s.question).length;

function seatsAt(round: number, paid: Scene["paid"], joined: boolean): Seat[] {
  return PLAYERS.map((name, i) => ({
    address: name,
    name,
    isRecipient: joined && i === round,
    state: !joined ? "waiting" : paid === "none" ? "unpaid" : i === MISSER && round > 0 ? "defaulted" : "paid",
  }));
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

function Scoreboard({ state, final, started }: { state: SimState; final: boolean; started: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={final ? "How everyone finished" : "Members"}>
      {PLAYERS.map((name, i) => {
        const m = state.members[i];
        return (
          <li key={name} className={cn("rounded-[14px] border p-3", i === YOU ? "border-primary bg-primary-soft" : "border-line bg-surface")}>
            <span className="flex items-center gap-2 font-semibold text-heading">
              <Avatar address={name} name={name} size={24} /> {name}
            </span>
            {final ? (
              <span className={cn("num mt-1.5 block text-h3 font-semibold", m.net < 0 ? "text-coral-700 dark:text-coral-500" : "text-ink")}>
                {signed(m.net)} <span className="text-[11px] font-normal text-muted">USDC</span>
              </span>
            ) : (
              <span className="mt-1.5 block text-small text-ink-2">
                Collateral <b className="num text-ink">{started ? m.collateral : 0}</b>
              </span>
            )}
            {m.debt > 0 && <span className="num block text-small font-semibold text-coral-700 dark:text-coral-500">Owes {m.debt}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function PaluwaganSimulator() {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [repays, setRepays] = useState<boolean | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Bring the new scene into view and move focus to it, but not on first load.
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    const target = window.matchMedia("(min-width: 1024px)").matches ? card.current : heading.current;
    const top = target?.getBoundingClientRect().top ?? 0;
    if (top < 96 || top > window.innerHeight / 2) target?.scrollIntoView({ block: "start" });
  }, [step, repays]);

  const scene = SCENES[step];
  const q = scene.question;
  const answered = picked !== null;
  const ended = repays !== null;
  const go = (to: number) => {
    moved.current = true;
    setPicked(null);
    setStep(to);
  };
  const choose = (v: boolean) => {
    moved.current = true;
    setRepays(v);
  };
  const restart = () => {
    setScore(0);
    setRepays(null);
    go(0);
  };

  // Answering a question pays the round out.
  const rounds = scene.rounds + (q && answered ? 1 : 0);
  const started = step > 0;
  const state = ended ? settle(repays) : circleAfter(rounds);
  const shown = Math.min(scene.paid === "done" || (q && answered) ? rounds - 1 : scene.rounds, PLAYERS.length - 1);
  const pot =
    scene.paid === "none" ? 0 : scene.paid === "done" || answered ? state.rounds[shown].pot : CONTRIBUTION * (PLAYERS.length - 1);

  return (
    <div ref={card} className="scroll-mt-28 overflow-hidden rounded-[24px] border border-line bg-surface shadow-card">
      <div className="flex items-center gap-3 border-b border-line px-5 py-3 sm:px-8">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-label="Game progress"
          aria-valuemin={0}
          aria-valuemax={SCENES.length}
          aria-valuenow={ended ? SCENES.length : step}
        >
          <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${((ended ? SCENES.length : step) / SCENES.length) * 100}%` }} />
        </div>
        <span className="num text-small font-semibold text-ink-2">
          {score}/{QUESTIONS} right
        </span>
      </div>

      <div className="grid gap-x-10 gap-y-5 p-5 sm:p-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:items-center">
        <CircleRing
          className="max-w-[230px] lg:max-w-[340px]"
          seats={seatsAt(shown, scene.paid, started)}
          pot={BigInt(pot) * BigInt(10_000_000)}
          potMax={BigInt(FULL_POT) * BigInt(10_000_000)}
          centerLabel={`of ${FULL_POT} USDC pot`}
        />

        <motion.div key={`${step}-${repays}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="min-h-[300px] lg:min-h-[340px]">
          {ended ? (
            <Ending repays={repays} score={score} heading={heading} onSwitch={() => choose(!repays)} onRestart={restart} />
          ) : (
            <>
              <h2 ref={heading} tabIndex={-1} className="scroll-mt-28 text-h2 font-bold text-heading outline-none">
                {scene.title}
              </h2>
              <p className="mt-2 text-ink-2">{scene.text}</p>

              {q && (
                <fieldset className="mt-5">
                  <legend className="font-semibold text-ink">{q.ask}</legend>
                  <div className="mt-3 space-y-2">
                    {q.options.map((o, i) => {
                      const right = answered && i === q.answer;
                      const wrong = answered && i === picked && i !== q.answer;
                      return (
                        <button
                          key={o}
                          type="button"
                          disabled={answered}
                          onClick={() => {
                            setPicked(i);
                            if (i === q.answer) setScore((s) => s + 1);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-3 rounded-[14px] border p-3 text-left font-medium text-ink transition-colors",
                            !answered && "border-line-strong hover:border-primary hover:bg-primary-soft",
                            right && "border-primary bg-primary-soft",
                            wrong && "border-coral-500/50 bg-coral-500/10",
                            answered && !right && !wrong && "border-line opacity-60",
                          )}
                        >
                          {o}
                          {right && <Check className="size-5 shrink-0 text-primary" aria-label="Correct answer" />}
                          {wrong && <X className="size-5 shrink-0 text-coral-700 dark:text-coral-500" aria-label="Your answer, not correct" />}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              <div aria-live="polite">
                {q && answered && (
                  <p className="mt-4 rounded-[14px] bg-surface-2 p-3 text-small text-ink">
                    <strong>{picked === q.answer ? "Correct!" : "Not quite."}</strong> {q.why}
                  </p>
                )}
              </div>

              {step === SCENES.length - 1 ? (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <Button size="lg" onClick={() => choose(true)}>
                    <HandCoins /> He repays {CONTRIBUTION * 2}
                  </Button>
                  <Button size="lg" variant="dangerSoft" onClick={() => choose(false)}>
                    <UserX /> He disappears
                  </Button>
                </div>
              ) : scene.button ? (
                <Button size="lg" className="mt-6 w-full sm:w-auto" onClick={() => go(step + 1)}>
                  {step < 2 && <Coins />} {scene.button}
                </Button>
              ) : (
                answered && (
                  <Button size="lg" className="mt-4 w-full sm:w-auto" onClick={() => go(step + 1)}>
                    {step === SCENES.length - 2 ? "See how it ends" : "Next round"} <ArrowRight />
                  </Button>
                )
              )}
            </>
          )}
        </motion.div>
      </div>

      <div className="border-t border-line bg-surface-2 p-4 sm:px-8 sm:py-5">
        {ended && <p className="mb-3 text-small font-semibold text-ink-2">Gain or loss for each person, after collateral is returned</p>}
        <Scoreboard state={state} final={ended} started={started} />
      </div>
    </div>
  );
}

function Ending({
  repays,
  score,
  heading,
  onSwitch,
  onRestart,
}: {
  repays: boolean;
  score: number;
  heading: React.Ref<HTMLHeadingElement>;
  onSwitch: () => void;
  onRestart: () => void;
}) {
  return (
    <>
      <p className="num text-small font-semibold text-primary dark:text-jade-300">
        You got {score} of {QUESTIONS} right
      </p>
      <h2 ref={heading} tabIndex={-1} className="mt-1 scroll-mt-32 text-h2 font-bold text-heading outline-none">
        {repays ? "Everyone breaks even 💚" : "Ramon walks away with your money"}
      </h2>
      <p className="mt-2 text-ink-2">
        {repays
          ? `Ramon's ${CONTRIBUTION * 2} USDC goes to you and Jojo, whose pots were short. Nobody lost money, but his three missed rounds stay on his public record.`
          : `You and Jojo each end ${CONTRIBUTION} USDC down. The contract blocks Ramon from claiming and shows his debt publicly, but it can't force him to pay.`}
      </p>
      <p className="mt-4 flex gap-2 rounded-[14px] bg-amber-500/12 p-3 text-small text-ink">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-500" aria-hidden />
        <span>
          <strong>The lesson:</strong> collateral covers one missed round per person. Save with people you trust, and give the early turns to those with a good record.
        </span>
      </p>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <TryDemoButton to="/circles/new" variant="primary">
          Start a real circle
        </TryDemoButton>
        <Button size="lg" variant="secondary" onClick={onSwitch}>
          {repays ? "What if he disappears?" : "What if he repays?"}
        </Button>
        <Button size="lg" variant="ghost" onClick={onRestart}>
          <RotateCcw /> Play again
        </Button>
      </div>
      <p className="mt-3 text-small text-muted">
        &ldquo;Real&rdquo; means on Stellar&apos;s test network, still with no real money.{" "}
        <Link href="/how-it-works#circles" className="font-semibold text-primary hover:underline dark:text-jade-300">
          Read every rule
        </Link>
      </p>
    </>
  );
}
