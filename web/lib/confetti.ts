"use client";

import confetti from "canvas-confetti";

const reduce = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Gold + jade burst for payouts. */
export function payoutConfetti() {
  if (reduce()) return;
  const colors = ["#F5B83D", "#FFD47A", "#0E7C5A", "#6FC9A0", "#C6F36B"];
  confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors, zIndex: 90 });
  setTimeout(() => confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0 }, colors, zIndex: 90 }), 200);
  setTimeout(() => confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1 }, colors, zIndex: 90 }), 350);
}

/** A small celebratory pop for milestones. */
export function smallConfetti() {
  if (reduce()) return;
  confetti({
    particleCount: 50,
    spread: 55,
    startVelocity: 30,
    origin: { y: 0.5 },
    colors: ["#0E7C5A", "#6FC9A0", "#C6F36B", "#F5B83D"],
    zIndex: 90,
  });
}
