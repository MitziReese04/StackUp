"use client";

import { rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert, ExternalLink, LoaderCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { EXPERT_URL, NETWORK_PASSPHRASE } from "@/lib/config";
import { friendlyError, type ContractKind } from "@/lib/errors";
import { useRefreshAll } from "@/lib/queries";
import { useMe } from "@/lib/store";
import { horizon, type SignTransaction } from "@/lib/stellar";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";
import { Button } from "./ui/button";
import { Sheet } from "./ui/sheet";

type Step = "preparing" | "sign" | "sending" | "confirmed";
const STEPS: Array<[Step, string]> = [
  ["preparing", "Preparing"],
  ["sign", "Sign"],
  ["sending", "Sending to Stellar"],
  ["confirmed", "Confirmed"],
];

export interface TxHelpers {
  /** Build (simulate) → sign → submit → wait. Returns the parsed result and tx hash. */
  send: <T>(build: () => Promise<AssembledTransaction<T>>) => Promise<{ result: T; hash: string }>;
  /**
   * Sign a ready-made classic transaction exactly as given (e.g. a Gaian payment, which must keep
   * its memo), submit it to Horizon and return the hash. Advances the step indicator.
   */
  sendXdr: (xdr: string) => Promise<{ hash: string }>;
  /**
   * Sign a ready-made transaction exactly as given and return it signed, without submitting it
   * (e.g. a Trustless Work escrow step, which is submitted through Trustless Work). Call `track`
   * with the hash once it has landed so the sheet can link it.
   */
  signXdr: (xdr: string) => Promise<string>;
  track: (hash: string) => void;
  /** A signer that advances the step indicator; for classic transactions. */
  sign: SignTransaction;
  setStep: (s: Step) => void;
  address: string;
}

export interface TxOptions<R = unknown> {
  title: string;
  kind?: ContractKind;
  amount?: { units: bigint; tone?: "default" | "gold" | "coral"; caption?: string };
  action: (h: TxHelpers) => Promise<R>;
  successTitle?: string | ((r: R) => string);
  successText?: string | ((r: R) => string);
  /** Replaces `amount` once confirmed, e.g. with what the contract actually paid. */
  successAmount?: (r: R) => { units: bigint; tone?: "default" | "gold" | "coral"; caption?: string } | null;
  next?: { label: string; href?: string; onClick?: () => void };
  onSuccess?: (r: R, hash: string) => void;
}

interface TxState {
  open: boolean;
  step: Step;
  error: string | null;
  hash: string | null;
  result: unknown;
  opts: TxOptions | null;
}

const TxContext = createContext<{ run: <R>(o: TxOptions<R>) => void; busy: boolean; open: boolean } | null>(null);

export function useTx() {
  const ctx = useContext(TxContext);
  if (!ctx) throw new Error("useTx must be used inside <TxProvider>");
  return ctx;
}

/** Turn a Horizon submission failure into its result codes (matched by friendlyError). */
function horizonError(e: unknown): string {
  const codes = (e as { response?: { data?: { extras?: { result_codes?: { transaction?: string; operations?: string[] } } } } })?.response?.data?.extras
    ?.result_codes;
  if (!codes) return e instanceof Error ? e.message : String(e);
  return [codes.transaction, ...(codes.operations ?? [])].filter(Boolean).join(" ");
}

export function TxProvider({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const refresh = useRefreshAll();
  const [s, setS] = useState<TxState>({ open: false, step: "preparing", error: null, hash: null, result: null, opts: null });
  const meRef = useRef(me);
  useEffect(() => {
    meRef.current = me;
  }, [me]);

  const execute = useCallback(
    async (opts: TxOptions) => {
      const who = meRef.current;
      setS({ open: true, step: "preparing", error: null, hash: null, result: null, opts });
      if (!who) {
        setS((x) => ({ ...x, error: "Choose a demo persona or connect a wallet first." }));
        return;
      }
      const setStep = (step: Step) => setS((x) => ({ ...x, step }));
      let lastHash = "";
      const sign: SignTransaction = async (xdr, o) => {
        setStep("sign");
        const r = await who.sign(xdr, o);
        setStep("sending");
        return r;
      };
      const helpers: TxHelpers = {
        address: who.address,
        setStep,
        sign,
        send: async (build) => {
          setStep("preparing");
          const tx = await build();
          if (tx.simulation && rpc.Api.isSimulationError(tx.simulation)) {
            throw new Error(tx.simulation.error);
          }
          const sent = await tx.signAndSend({ signTransaction: sign, force: true });
          const hash = sent.sendTransactionResponse?.hash ?? "";
          lastHash = hash;
          return { result: sent.result, hash };
        },
        signXdr: async (xdr) => {
          const { signedTxXdr } = await sign(xdr, { networkPassphrase: NETWORK_PASSPHRASE, address: who.address });
          return signedTxXdr;
        },
        track: (hash) => {
          lastHash = hash;
        },
        sendXdr: async (xdr) => {
          const { signedTxXdr } = await sign(xdr, { networkPassphrase: NETWORK_PASSPHRASE, address: who.address });
          try {
            const res = await horizon().submitTransaction(TransactionBuilder.fromXDR(signedTxXdr, NETWORK_PASSPHRASE));
            lastHash = res.hash;
            return { hash: res.hash };
          } catch (e) {
            throw new Error(horizonError(e));
          }
        },
      };
      try {
        const result = await opts.action(helpers);
        setS((x) => ({ ...x, step: "confirmed", hash: lastHash || null, result }));
        refresh();
        opts.onSuccess?.(result, lastHash);
      } catch (e) {
        console.error("[tx]", e);
        setS((x) => ({ ...x, error: friendlyError(e, opts.kind) }));
      }
    },
    [refresh],
  );

  const run = useCallback(<R,>(o: TxOptions<R>) => void execute(o as TxOptions), [execute]);
  const busy = s.open && !s.error && s.step !== "confirmed";
  const done = s.step === "confirmed" && !s.error;
  const o = s.opts;
  const resolve = (v: string | ((r: never) => string) | undefined) =>
    typeof v === "function" ? (v as (r: unknown) => string)(s.result) : v;
  const amount = (done && o?.successAmount ? o.successAmount(s.result as never) : null) ?? o?.amount;

  return (
    <TxContext.Provider value={{ run, busy, open: s.open }}>
      {children}
      <Sheet
        open={s.open}
        onOpenChange={(open) => setS((x) => ({ ...x, open }))}
        dismissible={!busy}
        title={done ? (resolve(o?.successTitle) ?? "Done!") : (o?.title ?? "")}
        description={done ? resolve(o?.successText) : undefined}
      >
        {amount && (
          <div className="mb-5 rounded-[16px] bg-surface-2 p-4">
            {amount.caption && <p className="label-micro mb-1 text-muted">{amount.caption}</p>}
            <Amount units={amount.units} size="lg" tone={done && amount.tone ? amount.tone : "default"} />
          </div>
        )}

        <ol className="space-y-1" aria-label="Transaction progress">
          {STEPS.map(([key, label], i) => {
            const cur = STEPS.findIndex(([k]) => k === s.step);
            const state = s.error && i === cur ? "error" : i < cur || done ? "done" : i === cur ? "active" : "todo";
            return (
              <li key={key} className="flex items-center gap-3 py-1.5" aria-current={state === "active" ? "step" : undefined}>
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full border-2 transition-colors",
                    state === "done" && "border-primary bg-primary text-primary-ink",
                    state === "active" && "border-primary text-primary",
                    state === "todo" && "border-line-strong text-muted",
                    state === "error" && "border-coral-500 bg-coral-500 text-white",
                  )}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {state === "done" ? (
                      <motion.span key="d" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.2 }}>
                        <Check className="size-4 stroke-[3]" />
                      </motion.span>
                    ) : state === "active" ? (
                      <motion.span key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                        <LoaderCircle className="size-4 animate-spin" />
                      </motion.span>
                    ) : state === "error" ? (
                      <CircleAlert key="e" className="size-4" />
                    ) : (
                      <span key="t" className="text-[11px] font-bold">
                        {i + 1}
                      </span>
                    )}
                  </AnimatePresence>
                </span>
                <span className={cn("text-body", state === "todo" ? "text-muted" : "font-semibold text-ink")}>
                  {label}
                  {state === "active" && key === "sign" && (
                    <span className="ml-2 text-small font-normal text-muted">Approve in your wallet…</span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>

        {s.error && (
          <div role="alert" className="mt-4 flex gap-3 rounded-[14px] border border-coral-500/30 bg-coral-500/10 p-3.5 text-coral-700 dark:text-coral-500">
            <CircleAlert className="mt-0.5 size-5 shrink-0" />
            <p className="text-small font-medium">{s.error}</p>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          {s.error && o && (
            <Button className="flex-1" onClick={() => execute(o)}>
              <RotateCcw /> Try again
            </Button>
          )}
          {done && s.hash && (
            <Button variant="secondary" className="flex-1" asChild>
              <a href={`${EXPERT_URL}/tx/${s.hash}`} target="_blank" rel="noreferrer">
                View on stellar.expert <ExternalLink />
              </a>
            </Button>
          )}
          {done && o?.next && (
            o.next.href ? (
              <Button className="flex-1" asChild onClick={() => setS((x) => ({ ...x, open: false }))}>
                <Link href={o.next.href}>{o.next.label}</Link>
              </Button>
            ) : (
              <Button
                className="flex-1"
                onClick={() => {
                  setS((x) => ({ ...x, open: false }));
                  o.next?.onClick?.();
                }}
              >
                {o.next.label}
              </Button>
            )
          )}
          {(done || s.error) && !o?.next && (
            <Button variant={s.error ? "secondary" : "primary"} className="flex-1" onClick={() => setS((x) => ({ ...x, open: false }))}>
              {s.error ? "Close" : "Done"}
            </Button>
          )}
        </div>
      </Sheet>
    </TxContext.Provider>
  );
}
