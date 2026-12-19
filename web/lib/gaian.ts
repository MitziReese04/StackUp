// Typed Gaian client for the browser. It only ever talks to our own Next.js route handlers
// (/api/gaian/*), which hold the API key and pick mock or live (sandbox) mode on the server.

export type OrderStatus = "pending" | "processing" | "completed" | "failed";
export type GaianMode = "mock" | "live";

/** How the on-chain payment is funded. Mock: our test USDC (wallet or unlocked vault).
 *  Live: Circle's testnet USDC, or XLM converted to USDC on the Stellar DEX. */
export type SourceAsset = "USDC" | "XLM";

/** StackUp's fee on Spend payments in mock mode, paid to StackUp's treasury in the same transaction. */
export const STACKUP_SPEND_FEE_PCT = 0.5;

export interface GaianQuote {
  quoteId: string;
  fiatAmount: number;
  fiatCurrency: string;
  totalInToken: string; // decimal string, USDC to deliver (fees included)
  feeLabel: string; // e.g. "₱15" (mock bank fee) or "$0.19" (Gaian fee, USD)
  /** StackUp's fee, already inside totalInToken: e.g. "0.5% · 0.13 USDC", or null when there is none. */
  stackupFeeLabel: string | null;
  rate: number; // fiat per 1 USDC
  expiresAt: number; // unix ms
  bank: { name: string; accountName: string; accountNumberMasked: string };
  mode: GaianMode;
}

/** What the wallet must sign: Gaian's (or the mock's) unsigned Stellar transaction, already checked by our server. */
export interface PaymentInstructions {
  xdr: string;
  depositAddress: string;
  asset: string; // CODE:ISSUER delivered to the deposit address
  amount: string; // decimal string
  memo: string;
  sourceAsset: SourceAsset;
  sendMax?: string; // XLM orders: the most XLM the path payment may spend
  expiresAt: number; // unix ms
}

export interface GaianOrder {
  orderId: string;
  status: OrderStatus;
  amountInToken: string;
  fiatAmount?: number;
  fiatCurrency?: string;
  txHash?: string;
  payment?: PaymentInstructions;
  failureReason?: string;
}

export interface GaianAccount {
  mode: GaianMode;
  /** Live: is this address linked to a Gaian sandbox user? */
  linked: boolean;
  /** Live: market access for the countries Spend serves. */
  markets: Record<string, "APPROVED" | "PENDING" | "NOT_STARTED" | "REJECTED" | "UNKNOWN">;
  /** Live: the USDC asset Gaian settles in on Stellar, and this account's balances. */
  settlementAsset?: string;
  balances?: { usdc: string | null; xlm: string }; // usdc null = no trustline
}

export interface SampleQr {
  id: string;
  label: string;
  country: string;
  flag: string;
  rail: string;
  merchant: string;
  qrString: string;
  suggestedFiat: number;
  currency: string;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/gaian${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Gaian request failed (${res.status})`);
  return body;
}

export const gaian = {
  samples: () => call<{ mode: GaianMode; samples: SampleQr[] }>("/samples"),

  account: (address: string) => call<GaianAccount>(`/account?address=${encodeURIComponent(address)}`),

  /** Live only: a hosted Gaian identity-verification link for a connected wallet. */
  kycUrl: (address: string) => call<{ url: string }>("/account/kyc-url", { method: "POST", body: JSON.stringify({ address }) }),

  getQuote: (args: { qrString: string; fiatAmount: number; walletAddress: string }) =>
    call<GaianQuote>("/quote", { method: "POST", body: JSON.stringify(args) }),

  placeOrder: (args: { quoteId: string; walletAddress: string; sourceAsset: SourceAsset }) =>
    call<GaianOrder>("/orders", { method: "POST", body: JSON.stringify(args) }),

  /** Hand Gaian the hash of the signed payment so it can match it and pay the merchant. */
  verify: (orderId: string, transactionHash: string) =>
    call<GaianOrder>(`/orders/${encodeURIComponent(orderId)}/verify`, {
      method: "POST",
      body: JSON.stringify({ transactionHash }),
    }),

  getOrder: (orderId: string) => call<GaianOrder>(`/orders/${encodeURIComponent(orderId)}`),
};
