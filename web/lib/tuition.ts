// Tuition escrows through Trustless Work (testnet): shared types and the browser client.
// The API key stays on the server: the browser only talks to /api/tuition/*.
import { FriendlyError } from "./errors";

export const SCHOOL_NAME = "Sampaguita Demo College";
export const MILESTONE = "Semester 1 enrolment confirmed";
/** Trustless Work's protocol fee, taken on release (testnet and mainnet). The school receives the rest. */
export const TW_FEE_PCT = 0.3;
/** Circle's testnet USDC: what Trustless Work escrows settle in (its fee wallet can't hold custom tokens). */
export const CIRCLE_USDC = { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" } as const;

export type TuitionAction = "deploy" | "fund" | "mark" | "approve" | "release";
export type TuitionStatus = "created" | "funded" | "marked" | "approved" | "released" | "disputed";

export interface TuitionEscrow {
  contractId: string;
  title: string;
  amount: string; // decimal USDC
  balance: string; // decimal USDC held by the escrow right now
  fee: string; // Trustless Work's 0.3%, taken on release
  schoolGets: string;
  approver: string; // the payer, who approves and releases
  school: string; // service provider and receiver
  milestone: { description: string; status: string; evidence: string; approved: boolean };
  status: TuitionStatus;
}

export interface TuitionOverview {
  enabled: boolean; // TRUSTLESS_WORK_API_KEY is set and the school persona is configured
  available: boolean; // Trustless Work's testnet API answered
  school: { name: string; address: string };
  feePct: number;
  escrows: TuitionEscrow[];
  error?: string;
}

export const feeOf = (amount: number) => Math.round(amount * TW_FEE_PCT * 1e5) / 1e7; // 0.3%, 7 decimals

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { "Content-Type": "application/json" }, cache: "no-store" });
  } catch {
    throw new FriendlyError("Couldn't reach StackUp's server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new FriendlyError(body.error ?? "Trustless Work is unavailable right now. Please try again.");
  return body as T;
}

export const tuition = {
  overview: (address: string) => call<TuitionOverview>(`/api/tuition?address=${encodeURIComponent(address)}`),
  /** Trustless Work's unsigned transaction for one step, already checked by our server. */
  build: (b: { action: TuitionAction; address: string; contractId?: string; amount?: number }) =>
    call<{ xdr: string }>("/api/tuition/build", { method: "POST", body: JSON.stringify(b) }),
  /** Checks the signed transaction again, then submits it through Trustless Work. */
  submit: (b: { action: TuitionAction; address: string; contractId?: string; amount?: number; signedXdr: string }) =>
    call<{ hash: string; contractId?: string }>("/api/tuition/submit", { method: "POST", body: JSON.stringify(b) }),
};
