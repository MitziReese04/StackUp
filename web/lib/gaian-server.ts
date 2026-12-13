import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { rpc } from "@stellar/stellar-sdk";
import type { GaianOrder, GaianQuote, OrderStatus, SampleQr } from "./gaian";

// ------------------------------------------------------------------ configuration

export const GAIAN_MODE: "mock" | "live" = process.env.GAIAN_MODE === "live" ? "live" : "mock";
const SETTLEMENT = process.env.NEXT_PUBLIC_GAIAN_SETTLEMENT_ADDRESS ?? "";
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";

// ------------------------------------------------------------------ sample QR codes
// EMVCo-format strings (the format used by VietQR and QR Ph). Accounts are fictitious.

function tlv(id: string, value: string) {
  return id + String(value.length).padStart(2, "0") + value;
}
function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return (crc & 0xffff).toString(16).toUpperCase().padStart(4, "0");
}
function emv(parts: Array<[string, string]>) {
  const body = parts.map(([k, v]) => tlv(k, v)).join("") + "6304";
  return body + crc16(body);
}

interface BankInfo {
  name: string;
  accountName: string;
  accountNumber: string;
  currency: "PHP" | "VND";
}

const SAMPLE_DATA: Array<SampleQr & { bank: BankInfo }> = [
  {
    id: "qrph-sari",
    label: "Aling Nena's Sari-Sari Store",
    country: "Philippines",
    flag: "🇵🇭",
    rail: "QR Ph",
    merchant: "Aling Nena's Sari-Sari",
    currency: "PHP",
    suggestedFiat: 1500,
    qrString: emv([
      ["00", "01"],
      ["01", "11"],
      ["28", tlv("00", "ph.ppmi.p2m") + tlv("01", "GCSHPHM2XXX") + tlv("03", "09171234567")],
      ["52", "5411"],
      ["53", "608"],
      ["58", "PH"],
      ["59", "ALING NENAS SARI-SARI"],
      ["60", "QUEZON CITY"],
    ]),
    bank: { name: "GCash", accountName: "Aling Nena's Sari-Sari", accountNumber: "09171234567", currency: "PHP" },
  },
  {
    id: "qrph-tuition",
    label: "St. Mary's Academy — tuition",
    country: "Philippines",
    flag: "🇵🇭",
    rail: "QR Ph",
    merchant: "St. Mary's Academy",
    currency: "PHP",
    suggestedFiat: 12500,
    qrString: emv([
      ["00", "01"],
      ["01", "11"],
      ["28", tlv("00", "ph.ppmi.p2m") + tlv("01", "BNORPHMMXXX") + tlv("03", "004561237890")],
      ["52", "8211"],
      ["53", "608"],
      ["58", "PH"],
      ["59", "ST MARYS ACADEMY"],
      ["60", "MANILA"],
    ]),
    bank: { name: "BDO Unibank", accountName: "St. Mary's Academy Inc.", accountNumber: "004561237890", currency: "PHP" },
  },
  {
    id: "vietqr-pho",
    label: "Phở Hà Nội 24",
    country: "Vietnam",
    flag: "🇻🇳",
    rail: "VietQR",
    merchant: "Phở Hà Nội 24",
    currency: "VND",
    suggestedFiat: 185000,
    qrString: emv([
      ["00", "01"],
      ["01", "11"],
      ["38", tlv("00", "A000000727") + tlv("01", tlv("00", "970436") + tlv("01", "1023456789")) + tlv("02", "QRIBFTTA")],
      ["53", "704"],
      ["58", "VN"],
      ["59", "PHO HA NOI 24"],
      ["60", "HO CHI MINH"],
    ]),
    bank: { name: "Vietcombank", accountName: "CONG TY PHO HA NOI 24", accountNumber: "1023456789", currency: "VND" },
  },
];

export function samples(): SampleQr[] {
  return SAMPLE_DATA.map(({ bank: _bank, ...s }) => {
    void _bank;
    return s;
  });
}

// ------------------------------------------------------------------ mock engine

const RATES = { PHP: 58.4, VND: 25_350 } as const; // fiat per 1 USDC (demo)
const QUOTE_TTL_MS = 30_000;

interface StoredQuote extends GaianQuote {
  walletAddress: string;
}
interface StoredOrder extends GaianOrder {
  quote: StoredQuote;
  confirmedAt?: number;
  createdAt: number;
}

// Survives hot reloads in dev; a single server process is plenty for a demo.
const g = globalThis as unknown as { __gaian?: { quotes: Map<string, StoredQuote>; orders: Map<string, StoredOrder> } };
const store = (g.__gaian ??= { quotes: new Map(), orders: new Map() });

function mask(n: string) {
  return n.length <= 4 ? n : `${"•".repeat(Math.min(6, n.length - 4))}${n.slice(-4)}`;
}

function decodeBank(qr: string): BankInfo | null {
  const s = SAMPLE_DATA.find((x) => x.qrString === qr.trim());
  if (s) return s.bank;
  // Unknown EMVCo QR: infer currency from tag 53 (608 = PHP, 704 = VND) and merchant from tag 59.
  const cur = qr.match(/5303(\d{3})/)?.[1];
  const currency = cur === "704" ? "VND" : cur === "608" ? "PHP" : null;
  if (!currency || !qr.startsWith("000201")) return null;
  const name = qr.match(/59(\d{2})/);
  const merchant = name ? qr.substr(qr.indexOf(name[0]) + 4, Number(name[1])) : "Merchant";
  return { name: currency === "VND" ? "VietQR bank" : "QR Ph bank", accountName: merchant, accountNumber: "0000000000", currency };
}

function mockQuote(args: { qrString: string; fiatAmount: number; walletAddress: string }): GaianQuote {
  const bank = decodeBank(args.qrString);
  if (!bank) throw new HttpError(400, "We couldn't read this QR code. Try a VietQR or QR Ph code.");
  if (!(args.fiatAmount > 0)) throw new HttpError(400, "Enter an amount to pay.");
  const rate = RATES[bank.currency];
  const fee = bank.currency === "VND" ? 5_000 : 15; // bank processing fee, in fiat
  const tokens = (args.fiatAmount + fee) / rate;
  const quote: StoredQuote = {
    quoteId: `q_${randomUUID()}`,
    fiatAmount: args.fiatAmount,
    fiatCurrency: bank.currency,
    totalInToken: (Math.ceil(tokens * 1e7) / 1e7).toFixed(7),
    fee,
    rate,
    expiresAt: Date.now() + QUOTE_TTL_MS,
    bank: { name: bank.name, accountName: bank.accountName, accountNumberMasked: mask(bank.accountNumber) },
    mode: "mock",
    walletAddress: args.walletAddress,
  };
  store.quotes.set(quote.quoteId, quote);
  return strip(quote);
}

function strip(q: StoredQuote): GaianQuote {
  const { walletAddress: _w, ...rest } = q;
  void _w;
  return rest;
}

function publicOrder(o: StoredOrder): GaianOrder {
  return {
    orderId: o.orderId,
    status: o.status,
    settlementAddress: o.settlementAddress,
    amountInToken: o.amountInToken,
    fiatAmount: o.quote.fiatAmount,
    fiatCurrency: o.quote.fiatCurrency,
    txHash: o.txHash,
  };
}

function mockPlaceOrder(args: { quoteId: string; walletAddress: string }): GaianOrder {
  const q = store.quotes.get(args.quoteId);
  if (!q) throw new HttpError(404, "Quote not found. Please get a new quote.");
  if (Date.now() > q.expiresAt) throw new HttpError(410, "This quote expired. Get a fresh quote.");
  if (q.walletAddress !== args.walletAddress) throw new HttpError(403, "This quote belongs to another wallet.");
  if (!SETTLEMENT) throw new HttpError(500, "Gaian settlement account is not configured. Run scripts/setup.sh.");
  const order: StoredOrder = {
    orderId: `o_${randomUUID()}`,
    status: "pending",
    settlementAddress: SETTLEMENT,
    amountInToken: q.totalInToken,
    quote: q,
    createdAt: Date.now(),
  };
  store.orders.set(order.orderId, order);
  store.quotes.delete(q.quoteId);
  return publicOrder(order);
}

async function mockConfirm(orderId: string, txHash: string): Promise<GaianOrder> {
  const o = store.orders.get(orderId);
  if (!o) throw new HttpError(404, "Order not found.");
  if (!/^[0-9a-f]{64}$/i.test(txHash)) throw new HttpError(400, "Invalid transaction hash.");
  // Verify the payment actually landed on testnet before settling.
  const server = new rpc.Server(RPC_URL);
  let res = await server.getTransaction(txHash);
  for (let i = 0; i < 8 && res.status === rpc.Api.GetTransactionStatus.NOT_FOUND; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    res = await server.getTransaction(txHash);
  }
  if (res.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    o.status = "failed";
    throw new HttpError(400, "We couldn't verify the payment on Stellar.");
  }
  o.txHash = txHash;
  o.confirmedAt = Date.now();
  return mockGetOrder(orderId);
}

function mockGetOrder(orderId: string): GaianOrder {
  const o = store.orders.get(orderId);
  if (!o) throw new HttpError(404, "Order not found.");
  if (o.confirmedAt && o.status !== "failed") {
    const elapsed = Date.now() - o.confirmedAt;
    const next: OrderStatus = elapsed < 1500 ? "pending" : elapsed < 4000 ? "processing" : "completed";
    o.status = next;
  }
  return publicOrder(o);
}

// ------------------------------------------------------------------ live adapter
// Gaian's v2 API: quote (QR + fiat amount + wallet) → order (returns settlement address) →
// wallet pays on-chain → notify with tx hash. Requests are HMAC-signed.
// Paths are configurable because they must be confirmed against Gaian's API reference.

const LIVE = {
  baseUrl: process.env.GAIAN_BASE_URL ?? "",
  apiKey: process.env.GAIAN_API_KEY ?? "",
  apiSecret: process.env.GAIAN_API_SECRET ?? "",
  paths: {
    quote: process.env.GAIAN_PATH_QUOTE ?? "/v2/quotes",
    orders: process.env.GAIAN_PATH_ORDERS ?? "/v2/orders",
  },
};

async function live<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  if (!LIVE.baseUrl || !LIVE.apiKey) throw new HttpError(500, "GAIAN_BASE_URL and GAIAN_API_KEY must be set for live mode.");
  const payload = body === undefined ? "" : JSON.stringify(body);
  const ts = String(Date.now());
  const headers: Record<string, string> = { "content-type": "application/json", "x-api-key": LIVE.apiKey, "x-timestamp": ts };
  if (LIVE.apiSecret) {
    headers["x-signature"] = createHmac("sha256", LIVE.apiSecret).update(`${ts}${method}${path}${payload}`).digest("hex");
  }
  const res = await fetch(LIVE.baseUrl.replace(/\/$/, "") + path, { method, headers, body: payload || undefined, cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new HttpError(res.status, String(json.message ?? json.error ?? "Gaian request failed"));
  return (json.data ?? json) as T;
}

type Loose = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const status = (v: unknown): OrderStatus => {
  const s = str(v).toLowerCase();
  if (["completed", "settled", "success", "paid"].includes(s)) return "completed";
  if (["processing", "verifying", "in_progress"].includes(s)) return "processing";
  if (["failed", "expired", "cancelled", "rejected"].includes(s)) return "failed";
  return "pending";
};

function mapLiveOrder(o: Loose): GaianOrder {
  return {
    orderId: str(o.orderId ?? o.id),
    status: status(o.status),
    settlementAddress: str(o.settlementAddress ?? o.depositAddress ?? o.walletAddress),
    amountInToken: str(o.amountInToken ?? o.tokenAmount ?? o.amount),
    fiatAmount: o.fiatAmount !== undefined ? num(o.fiatAmount) : undefined,
    fiatCurrency: o.fiatCurrency ? str(o.fiatCurrency) : undefined,
    txHash: o.txHash ? str(o.txHash) : undefined,
  };
}

// ------------------------------------------------------------------ public API

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function getQuote(args: { qrString: string; fiatAmount: number; walletAddress: string }): Promise<GaianQuote> {
  if (GAIAN_MODE === "mock") return mockQuote(args);
  const q = await live<Loose>("POST", LIVE.paths.quote, args);
  const bank = (q.bank ?? q.bankInfo ?? {}) as Loose;
  return {
    quoteId: str(q.quoteId ?? q.codeId ?? q.id),
    fiatAmount: num(q.fiatAmount),
    fiatCurrency: str(q.fiatCurrency ?? q.currency),
    totalInToken: str(q.totalInToken ?? q.total),
    fee: num(q.fee),
    rate: num(q.rate ?? q.exchangeRate),
    expiresAt: q.expiresAt ? new Date(str(q.expiresAt)).getTime() : Date.now() + QUOTE_TTL_MS,
    bank: {
      name: str(bank.name ?? bank.bankName),
      accountName: str(bank.accountName),
      accountNumberMasked: str(bank.accountNumberMasked ?? mask(str(bank.accountNumber))),
    },
    mode: "live",
  };
}

export async function placeOrder(args: { quoteId: string; walletAddress: string }): Promise<GaianOrder> {
  if (GAIAN_MODE === "mock") return mockPlaceOrder(args);
  return mapLiveOrder(await live<Loose>("POST", LIVE.paths.orders, args));
}

export async function confirmPayment(orderId: string, txHash: string): Promise<GaianOrder> {
  if (GAIAN_MODE === "mock") return mockConfirm(orderId, txHash);
  return mapLiveOrder(await live<Loose>("POST", `${LIVE.paths.orders}/${encodeURIComponent(orderId)}/confirm`, { txHash }));
}

export async function getOrder(orderId: string): Promise<GaianOrder> {
  if (GAIAN_MODE === "mock") return mockGetOrder(orderId);
  return mapLiveOrder(await live<Loose>("GET", `${LIVE.paths.orders}/${encodeURIComponent(orderId)}`));
}
