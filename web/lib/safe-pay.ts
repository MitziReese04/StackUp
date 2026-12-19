// Safe Pay: escrow payments through Trustless Work (testnet). Shared types and the browser client.
// The payer funds an escrow; the payee confirms the milestone; the payer releases it. The money can
// only go to the payee, and only when the payer says so. The API key stays on the server: the
// browser only talks to /api/safe-pay/*.
import { FriendlyError } from "./errors";

/** The default payee: the fictional demo school. The payer can pick a persona or any Stellar address instead. */
export const PAYEE_NAME = "Sampaguita Demo College";
/** Trustless Work's protocol fee, taken on release (testnet and mainnet). The payee receives the rest. */
export const TW_FEE_PCT = 0.3;
/**
 * StackUp's own fee on Safe Pay: Trustless Work's platform fee, also taken on release and sent to
 * StackUp's treasury (the escrow's platform address). Escrows made before it existed have none.
 */
export const STACKUP_FEE_PCT = 0.5;
/** Circle's testnet USDC: what Trustless Work escrows settle in (its fee wallet can't hold custom tokens). */
export const CIRCLE_USDC = { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" } as const;

export const PURPOSES = [
  { id: "tuition", label: "Tuition", emoji: "🎓", milestone: "Enrolment confirmed" },
  { id: "rent", label: "Rent / deposit", emoji: "🏠", milestone: "Keys handed over" },
  { id: "repair", label: "Home repair", emoji: "🔧", milestone: "Work finished" },
  { id: "purchase", label: "Purchase", emoji: "📦", milestone: "Item delivered" },
  { id: "other", label: "Other", emoji: "🤝", milestone: "" },
] as const;
export type PurposeId = (typeof PURPOSES)[number]["id"];
export const MILESTONE_MAX = 80;
export const PAYEE_NAME_MAX = 40;

export const purposeOf = (id: string | null | undefined) => PURPOSES.find((p) => p.id === id) ?? PURPOSES[PURPOSES.length - 1];
export const isPurpose = (v: unknown): v is PurposeId => typeof v === "string" && PURPOSES.some((p) => p.id === v);

/** Picks a purpose from a vault's name and icon (e.g. "Alice's Tuition 🎓" → tuition). */
export function purposeForVault(name: string, icon = ""): PurposeId {
  const t = `${name} ${icon}`.toLowerCase();
  if (/🎓|tuition|school|college|university|enrol/.test(t)) return "tuition";
  if (/🔧|🛠|repair|renovat|fix/.test(t)) return "repair";
  if (/🏠|🏡|rent|deposit|apartment|house|home\b/.test(t)) return "rent";
  if (/📦|🛒|buy|purchase|laptop|phone|car|bike/.test(t)) return "purchase";
  return "other";
}

/** Cleans a milestone: one line, no control characters, at most MILESTONE_MAX characters. */
export const cleanMilestone = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MILESTONE_MAX);

/** Cleans a payee name: one line, no control characters or colons (the escrow title ends in ": <name>"). */
export const cleanPayeeName = (s: string) =>
  s
    .replace(/[\u0000-\u001f\u007f:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, PAYEE_NAME_MAX)
    .trim();

export type SafePayAction = "deploy" | "fund" | "mark" | "approve" | "release";
export type SafePayStatus = "created" | "funded" | "marked" | "approved" | "released" | "disputed";

export interface SafePayEscrow {
  contractId: string;
  purpose: PurposeId;
  title: string;
  amount: string; // decimal USDC
  balance: string; // decimal USDC held by the escrow right now
  fee: string; // Trustless Work's 0.3%, taken on release
  stackupFee: string; // StackUp's platform fee, taken on release ("0" on escrows made before the fee)
  stackupFeePct: number;
  payeeGets: string; // after both fees
  payer: string; // approves and releases
  payee: string; // service provider and receiver
  payeeName: string; // the name the payer gave, read from the escrow's title
  milestone: { description: string; status: string; evidence: string; approved: boolean };
  status: SafePayStatus;
}

export interface SafePayOverview {
  enabled: boolean; // TRUSTLESS_WORK_API_KEY is set and the payee persona is configured
  available: boolean; // Trustless Work's testnet API answered
  payee: { name: string; address: string }; // the DEFAULT payee (the demo school), not the only one
  feePct: number;
  stackupFeePct: number; // for new escrows
  escrows: SafePayEscrow[];
  error?: string;
}

export const feeOf = (amount: number) => Math.round(amount * TW_FEE_PCT * 1e5) / 1e7; // 0.3%, 7 decimals
/** StackUp's Safe Pay fee on an amount, at 7 decimals. */
export const stackupFeeOf = (amount: number, pct = STACKUP_FEE_PCT) => Math.round(amount * pct * 1e5) / 1e7;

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

export interface StepBody {
  action: SafePayAction;
  address: string;
  contractId?: string;
  amount?: number;
  purpose?: PurposeId;
  milestone?: string;
  payee?: string; // deploy: the payee's address (default: the demo school)
  payeeName?: string; // deploy
}

export const safePay = {
  overview: (address: string) => call<SafePayOverview>(`/api/safe-pay?address=${encodeURIComponent(address)}`),
  /** Trustless Work's unsigned transaction for one step, already checked by our server. */
  build: (b: StepBody) => call<{ xdr: string }>("/api/safe-pay/build", { method: "POST", body: JSON.stringify(b) }),
  /** Checks the signed transaction again, then submits it through Trustless Work. */
  submit: (b: StepBody & { signedXdr: string }) =>
    call<{ hash: string; contractId?: string }>("/api/safe-pay/submit", { method: "POST", body: JSON.stringify(b) }),
};
