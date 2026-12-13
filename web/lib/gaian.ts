// Typed Gaian client for the browser. It only ever talks to our own Next.js route handlers
// (/api/gaian/*), which hold any API key and pick mock or live mode on the server.

export type OrderStatus = "pending" | "processing" | "completed" | "failed";

export interface GaianQuote {
  quoteId: string;
  fiatAmount: number;
  fiatCurrency: string;
  totalInToken: string; // decimal string, token units (USDC)
  fee: number; // in fiat
  rate: number; // fiat per 1 USDC
  expiresAt: number; // unix ms
  bank: { name: string; accountName: string; accountNumberMasked: string };
  mode: "mock" | "live";
}

export interface GaianOrder {
  orderId: string;
  status: OrderStatus;
  settlementAddress: string;
  amountInToken: string;
  fiatAmount?: number;
  fiatCurrency?: string;
  txHash?: string;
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
  samples: () => call<{ mode: "mock" | "live"; samples: SampleQr[] }>("/samples"),

  getQuote: (args: { qrString: string; fiatAmount: number; walletAddress: string }) =>
    call<GaianQuote>("/quote", { method: "POST", body: JSON.stringify(args) }),

  placeOrder: (args: { quoteId: string; walletAddress: string }) =>
    call<GaianOrder>("/orders", { method: "POST", body: JSON.stringify(args) }),

  /** Tell Gaian the on-chain payment was sent so it can verify and settle in fiat. */
  confirmPayment: (orderId: string, txHash: string) =>
    call<GaianOrder>(`/orders/${encodeURIComponent(orderId)}/confirm`, {
      method: "POST",
      body: JSON.stringify({ txHash }),
    }),

  getOrder: (orderId: string) => call<GaianOrder>(`/orders/${encodeURIComponent(orderId)}`),
};
