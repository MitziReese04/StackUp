"use client";

import { motion } from "framer-motion";
import { Sprout } from "lucide-react";
import { gardenFor, type Garden } from "@/lib/garden";
import type { CircleBundle } from "@/lib/queries";
import { Card } from "./ui/card";

const W = 320;
const H = 250;
const GROUND = 206;
const X = W / 2;
const GROW = { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const };

type P = [number, number];

/** Point and direction (degrees) at `t` on a quadratic curve. */
function along([a, b, c]: [P, P, P], t: number) {
  const u = 1 - t;
  const at = (i: 0 | 1) => u * u * a[i] + 2 * u * t * b[i] + t * t * c[i];
  const d = (i: 0 | 1) => 2 * u * (b[i] - a[i]) + 2 * t * (c[i] - b[i]);
  return { x: at(0), y: at(1), angle: (Math.atan2(d(1), d(0)) * 180) / Math.PI };
}

const place = (x: number, y: number, angle: number): React.CSSProperties => ({
  transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(1)}deg)`,
  transition: "transform 0.9s cubic-bezier(0.16, 1, 0.3, 1)",
});

function Plant({ g, me }: { g: Garden; me?: string }) {
  const n = g.branches.length;
  const height = 44 + 100 * g.progress;
  const size = n <= 4 ? 24 : n <= 8 ? 17 : 12;
  return (
    <>
      <motion.path
        initial={false}
        animate={{ d: `M ${X} ${GROUND} Q ${X - 5} ${GROUND - height / 2} ${X} ${GROUND - height}` }}
        transition={GROW}
        fill="none"
        stroke="var(--color-jade-600)"
        strokeWidth={5}
        strokeLinecap="round"
      />
      {g.branches.map((b, i) => {
        const side = i % 2 ? 1 : -1;
        const reach = 26 + 74 * (b.leaves.length / n);
        const y0 = GROUND - height * (0.3 + (0.7 * (i + 1)) / n);
        const tip: P = [X + side * reach, b.wilted ? y0 + reach * 0.3 : y0 - reach * 0.42];
        const curve: [P, P, P] = [[X, y0], [X + side * reach * 0.55, b.wilted ? y0 - reach * 0.25 : y0 - 2], tip];
        const end = along(curve, 1);
        return (
          <g key={b.address}>
            <motion.path
              initial={false}
              animate={{ d: `M ${curve[0].join(" ")} Q ${curve[1].join(" ")} ${curve[2].join(" ")}` }}
              transition={GROW}
              fill="none"
              stroke={b.wilted ? "var(--color-amber-700)" : "var(--color-jade-500)"}
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            {b.leaves.map((leaf, k) => {
              const p = along(curve, 0.25 + (0.75 * (k + 1)) / Math.max(b.leaves.length, 1));
              const turn = b.leaves.length === k + 1 && !b.flower ? 0 : k % 2 ? 48 : -48;
              return (
                <g key={k} style={place(p.x, p.y, p.angle + turn)}>
                  <motion.path
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ ...GROW, delay: k * 0.05 }}
                    style={{ originX: 0, originY: 0.5 }}
                    d={`M0 0 Q ${size * 0.45} ${-size * 0.55} ${size} 0 Q ${size * 0.45} ${size * 0.55} 0 0 Z`}
                    fill={b.wilted ? "var(--color-amber-500)" : leaf === "late" ? "var(--color-lime-300)" : "var(--color-jade-400)"}
                  />
                </g>
              );
            })}
            {b.flower && (
              <g style={place(end.x, end.y, 0)}>
                <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...GROW, delay: 0.4 + i * 0.08 }}>
                  {[0, 72, 144, 216, 288].map((a) => (
                    <ellipse key={a} cx={0} cy={-size * 0.42} rx={size * 0.3} ry={size * 0.42} transform={`rotate(${a})`} fill="var(--color-gold-400)" />
                  ))}
                  <circle r={size * 0.22} fill="var(--color-gold-600)" />
                </motion.g>
              </g>
            )}
            {b.address === me && (
              <text
                x={end.x + side * (b.wilted ? 6 : b.leaves.length ? size + 6 : 5)}
                y={end.y + (b.wilted ? size + 8 : b.leaves.length ? -size * 0.3 : 2)}
                textAnchor={b.wilted ? "middle" : side > 0 ? "start" : "end"}
                className="fill-ink text-[11px] font-bold"
              >
                You
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

/** The circle's shared plant. See lib/garden.ts for the rules. */
export function CircleGarden({ b, me }: { b: CircleBundle; me?: string }) {
  const g = gardenFor(b);
  if (!g) return null;
  const mine = g.branches.find((x) => x.address === me);
  const others = g.wilted - (mine?.wilted ? 1 : 0);
  const care = mine?.wilted
    ? "Your branch is wilting. Make up the missed payment to bring it back."
    : others > 0
      ? `${others === 1 ? "One branch needs" : `${others} branches need`} care. ${others === 1 ? "It recovers" : "They recover"} once the missed payment is made up.`
      : null;
  return (
    <Card className="grid items-center gap-x-8 gap-y-2 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto w-full max-w-[320px]" role="img" aria-label={`Barkada Garden: ${g.title}. ${g.paid} of ${g.total} payments made.${care ? ` ${care}` : ""}`}>
        <ellipse cx={X} cy={GROUND + 30} rx={110} ry={9} fill="var(--primary-soft-2)" />
        {g.stage === "seed" ? (
          <ellipse cx={X} cy={GROUND - 5} rx={9} ry={6} fill="var(--color-gold-600)" transform={`rotate(-18 ${X} ${GROUND - 5})`} />
        ) : (
          <Plant g={g} me={me} />
        )}
        <path d={`M ${X - 36} ${GROUND + 2} h 72 l -8 30 q -1 4 -5 4 h -46 q -4 0 -5 -4 Z`} fill="var(--color-jade-700)" />
        <rect x={X - 41} y={GROUND - 3} width={82} height={10} rx={5} fill="var(--color-jade-600)" />
      </svg>
      <div className="pb-2 text-center sm:text-left">
        <p className="flex items-center justify-center gap-1.5 text-small font-semibold text-primary sm:justify-start">
          <Sprout className="size-4" aria-hidden /> Barkada Garden
        </p>
        <h2 className="mt-1 text-h3 font-semibold text-heading">{g.title}</h2>
        <p className="mt-1 text-ink-2">
          {g.stage === "seed" ? (
            "It sprouts once every member has joined."
          ) : (
            <>
              <span className="num font-semibold text-ink">{g.paid}</span> of <span className="num">{g.total}</span> payments made. {g.finished ? "You finished this circle together." : "Every payment grows a leaf, and the plant flowers when the circle finishes."}
            </>
          )}
        </p>
        {care && <p className="mt-3 rounded-[14px] bg-amber-500/12 p-3 text-small text-ink">{care}</p>}
      </div>
    </Card>
  );
}
