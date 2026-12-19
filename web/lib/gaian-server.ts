import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { Asset, BASE_FEE, Horizon, Memo, Operation, rpc, Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { STACKUP_SPEND_FEE_PCT, type GaianAccount, type GaianOrder, type GaianQuote, type OrderStatus, type SampleQr, type SourceAsset } from "./gaian";

// ------------------------------------------------------------------ configuration

export const GAIAN_MODE: "mock" | "live" = process.env.GAIAN_MODE === "live" ? "live" : "mock";
const SETTLEMENT = process.env.NEXT_PUBLIC_GAIAN_SETTLEMENT_ADDRESS ?? "";
/** StackUp's treasury: receives the Spend fee (mock mode) as a second payment in the user's transaction. */
const TREASURY = process.env.NEXT_PUBLIC_TREASURY_ADDRESS ?? "";
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
const HORIZON_URL = process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
const NETWORK_PASSPHRASE = process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015";
const MOCK_TOKEN_CODE = process.env.NEXT_PUBLIC_TOKEN_CODE ?? "USDC";
const MOCK_TOKEN_ISSUER = process.env.NEXT_PUBLIC_TOKEN_ISSUER ?? "";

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

/** The test QR documented by Gaian for its sandbox (VietQR, Techcombank). */
const SANDBOX_SAMPLE: SampleQr = {
  id: "gaian-sandbox-vietqr",
  label: "Gaian sandbox test QR",
  country: "Vietnam",
  flag: "🇻🇳",
  rail: "VietQR",
  merchant: "Gaian sandbox beneficiary",
  currency: "VND",
  suggestedFiat: 250000,
  qrString: "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B",
};

export function samples(): SampleQr[] {
  // Our QR Ph / VietQR samples are fictitious, so they only work against the mock.
  if (GAIAN_MODE === "live") return [SANDBOX_SAMPLE];
  return SAMPLE_DATA.map(({ bank: _bank, ...s }) => {
    void _bank;
    return s;
  });
}

// ------------------------------------------------------------------ shared helpers

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function mask(n: string) {
  return n.length <= 4 ? n : `${"•".repeat(Math.min(6, n.length - 4))}${n.slice(-4)}`;
}

function fiatLabel(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: currency === "VND" ? 0 : 2 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

/** "9.8818059" → 98818059n (7 decimals, Stellar's precision). */
function stroops(v: string): bigint {
  const m = /^(\d+)(?:\.(\d{0,7}))?$/.exec(v.trim());
  if (!m) throw new HttpError(502, "Gaian returned an invalid amount.");
  return BigInt(m[1]) * BigInt(10_000_000) + BigInt((m[2] ?? "").padEnd(7, "0") || "0");
}

const horizon = () => new Horizon.Server(HORIZON_URL);

interface ExpectedPayment {
  wallet: string;
  depositAddress: string;
  asset: string; // CODE:ISSUER
  amount: string;
  memo: string;
  sourceAsset: SourceAsset;
  expiresAt: number; // ms
  /** Mock mode only: StackUp's fee, which must be the second (and last) operation, to the treasury. */
  stackupFee?: string;
}

/**
 * Checks an unsigned payment XDR before the user is asked to sign it: it must pay exactly the
 * order (destination, asset, amount, memo) from the user's account, expire with the order, and be
 * built against the user's *testnet* account (its sequence number is the testnet sequence + 1).
 * When `stackupFee` is set (mock mode), a second payment of exactly that amount of the same asset to
 * StackUp's treasury is required, and nothing else. Returns the XLM sendMax for path payments.
 */
async function checkPaymentXdr(xdr: string, e: ExpectedPayment): Promise<{ sendMax?: string }> {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(xdr, NETWORK_PASSPHRASE);
    if (!(parsed instanceof Transaction)) throw new Error("fee bump");
    tx = parsed;
  } catch {
    throw new HttpError(502, "Gaian returned a transaction we can't read.");
  }
  const bad = (why: string) => new HttpError(502, `Payment disabled: Gaian's transaction ${why}.`);
  if (tx.source !== e.wallet) throw bad("isn't from your account");
  const withFee = Boolean(e.stackupFee && Number(e.stackupFee) > 0);
  if (tx.operations.length !== (withFee ? 2 : 1)) throw bad("has unexpected operations");
  if (withFee) {
    const feeOp = tx.operations[1];
    const [fc, fi] = e.asset.split(":");
    if (
      feeOp.type !== "payment" ||
      feeOp.source ||
      !TREASURY ||
      feeOp.destination !== TREASURY ||
      feeOp.asset.isNative() ||
      feeOp.asset.getCode() !== fc ||
      feeOp.asset.getIssuer() !== fi ||
      stroops(feeOp.amount) !== stroops(e.stackupFee!)
    ) {
      throw bad("has an unexpected StackUp fee payment");
    }
  }
  const memo = tx.memo.value === null || tx.memo.value === undefined ? "" : typeof tx.memo.value === "string" ? tx.memo.value : Buffer.from(tx.memo.value as Uint8Array).toString("utf8");
  if (tx.memo.type !== "text" || memo !== e.memo) throw bad("has the wrong memo");
  const maxTime = Number(tx.timeBounds?.maxTime ?? 0);
  if (!maxTime || maxTime * 1000 > e.expiresAt + 5_000) throw bad("doesn't expire with the order");
  const [code, issuer] = e.asset.split(":");
  const op = tx.operations[0];
  let sendMax: string | undefined;
  if (op.type === "payment") {
    if (e.sourceAsset !== "USDC") throw bad("is not the XLM conversion you chose");
    if (op.destination !== e.depositAddress) throw bad("pays a different address");
    if (op.asset.isNative() || op.asset.getCode() !== code || op.asset.getIssuer() !== issuer) throw bad("pays a different asset");
    if (stroops(op.amount) !== stroops(e.amount)) throw bad("pays a different amount");
  } else if (op.type === "pathPaymentStrictReceive") {
    if (e.sourceAsset !== "XLM" || !op.sendAsset.isNative()) throw bad("spends an unexpected asset");
    if (op.destination !== e.depositAddress) throw bad("pays a different address");
    if (op.destAsset.isNative() || op.destAsset.getCode() !== code || op.destAsset.getIssuer() !== issuer) throw bad("delivers a different asset");
    if (stroops(op.destAmount) !== stroops(e.amount)) throw bad("delivers a different amount");
    sendMax = op.sendMax;
  } else {
    throw bad(`uses an unsupported operation (${op.type})`);
  }
  // Testnet only: the sequence must follow the account's current *testnet* sequence.
  const account = await horizon()
    .loadAccount(e.wallet)
    .catch(() => null);
  if (!account) throw bad("is for an account that doesn't exist on testnet");
  if (BigInt(tx.sequence) !== BigInt(account.sequenceNumber()) + BigInt(1)) {
    throw bad("wasn't built for Stellar testnet (or another transaction from this account got there first)");
  }
  return { sendMax };
}

// ------------------------------------------------------------------ mock engine

const RATES = { PHP: 58.4, VND: 25_350 } as const; // fiat per 1 USDC (demo)
const MOCK_QUOTE_TTL_MS = 30_000;
const MOCK_ORDER_TTL_MS = 120_000;

interface StoredQuote extends GaianQuote {
  walletAddress: string;
  /** What goes to the settlement account; totalInToken minus StackUp's fee. */
  settlementInToken: string;
  /** StackUp's fee, to the treasury ("0" when the treasury isn't configured). */
  stackupFeeInToken: string;
}
interface StoredOrder extends GaianOrder {
  quote: StoredQuote;
  confirmedAt?: number;
  createdAt: number;
}

// Survives hot reloads in dev; a single server process is plenty for a demo.
const g = globalThis as unknown as { __gaian?: { quotes: Map<string, StoredQuote>; orders: Map<string, StoredOrder> } };
const store = (g.__gaian ??= { quotes: new Map(), orders: new Map() });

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
  const settle = Math.ceil(((args.fiatAmount + fee) / rate) * 1e7); // stroops to the settlement account
  const ours = TREASURY ? Math.ceil((settle * STACKUP_SPEND_FEE_PCT) / 100) : 0; // StackUp's fee, stroops
  const quote: StoredQuote = {
    quoteId: `q_${randomUUID()}`,
    fiatAmount: args.fiatAmount,
    fiatCurrency: bank.currency,
    totalInToken: ((settle + ours) / 1e7).toFixed(7),
    settlementInToken: (settle / 1e7).toFixed(7),
    stackupFeeInToken: (ours / 1e7).toFixed(7),
    feeLabel: `${fiatLabel(fee, bank.currency)} bank fee`,
    stackupFeeLabel: ours ? `${STACKUP_SPEND_FEE_PCT}% · ${(ours / 1e7).toFixed(2)} USDC` : null,
    rate,
    expiresAt: Date.now() + MOCK_QUOTE_TTL_MS,
    bank: { name: bank.name, accountName: bank.accountName, accountNumberMasked: mask(bank.accountNumber) },
    mode: "mock",
    walletAddress: args.walletAddress,
  };
  store.quotes.set(quote.quoteId, quote);
  const { walletAddress: _w, settlementInToken: _s, stackupFeeInToken: _f, ...pub } = quote;
  void _w;
  void _s;
  void _f;
  return pub;
}

function publicOrder(o: StoredOrder): GaianOrder {
  return {
    orderId: o.orderId,
    status: o.status,
    amountInToken: o.amountInToken,
    fiatAmount: o.quote.fiatAmount,
    fiatCurrency: o.quote.fiatCurrency,
    txHash: o.txHash,
    payment: o.payment,
  };
}

/**
 * Mock order: an unsigned classic payment of our test USDC to the mock settlement account, with a
 * memo (the same shape Gaian returns), plus StackUp's fee as a second payment to the treasury.
 * Both are in one transaction, so the fee is paid only if the payment is.
 */
async function mockPlaceOrder(args: { quoteId: string; walletAddress: string; sourceAsset: SourceAsset }): Promise<GaianOrder> {
  const q = store.quotes.get(args.quoteId);
  if (!q) throw new HttpError(404, "Quote not found. Please get a new quote.");
  if (Date.now() > q.expiresAt) throw new HttpError(410, "This quote expired. Get a fresh quote.");
  if (q.walletAddress !== args.walletAddress) throw new HttpError(403, "This quote belongs to another wallet.");
  if (args.sourceAsset !== "USDC") throw new HttpError(400, "Mock mode pays in StackUp test USDC only.");
  if (!SETTLEMENT || !MOCK_TOKEN_ISSUER) throw new HttpError(500, "Gaian settlement account is not configured. Run scripts/setup.sh.");
  const account = await horizon()
    .loadAccount(args.walletAddress)
    .catch(() => null);
  if (!account) throw new HttpError(400, "This account isn't funded on testnet yet.");
  const orderId = `o_${randomUUID()}`;
  const memo = orderId.replace(/-/g, "").slice(2, 14);
  const expiresAt = Date.now() + MOCK_ORDER_TTL_MS;
  const asset = new Asset(MOCK_TOKEN_CODE, MOCK_TOKEN_ISSUER);
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE }).addOperation(
    Operation.payment({ destination: SETTLEMENT, asset, amount: q.settlementInToken }),
  );
  if (Number(q.stackupFeeInToken) > 0) builder.addOperation(Operation.payment({ destination: TREASURY, asset, amount: q.stackupFeeInToken }));
  const tx = builder
    .addMemo(Memo.text(memo))
    .setTimebounds(0, Math.floor(expiresAt / 1000))
    .build();
  const order: StoredOrder = {
    orderId,
    status: "pending",
    amountInToken: q.totalInToken,
    payment: {
      xdr: tx.toXDR(),
      depositAddress: SETTLEMENT,
      asset: `${MOCK_TOKEN_CODE}:${MOCK_TOKEN_ISSUER}`,
      amount: q.settlementInToken,
      memo,
      sourceAsset: "USDC",
      expiresAt,
    },
    quote: q,
    createdAt: Date.now(),
  };
  store.orders.set(order.orderId, order);
  store.quotes.delete(q.quoteId);
  return publicOrder(order);
}

async function mockVerify(orderId: string, txHash: string): Promise<GaianOrder> {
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

// ------------------------------------------------------------------ live adapter (Gaian v2)
// Docs: developer.gaian.network/v2. Requests are HMAC-SHA256 signed over
// apiKey + METHOD + path + query + canonicalBody + timestamp, sent as base64url *with* padding.

const LIVE = {
  baseUrl: (process.env.GAIAN_BASE_URL || "https://sandbox.gaian.network").replace(/\/$/, ""),
  apiKey: process.env.GAIAN_API_KEY ?? "",
  apiSecret: process.env.GAIAN_API_SECRET ?? "",
  chainId: Number(process.env.GAIAN_CHAIN_ID || 148), // Stellar
  /** Circle's testnet USDC: what the Gaian sandbox settles in on Stellar. */
  settlementAsset: process.env.GAIAN_STELLAR_USDC || "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
};
/** StackUp only ever pays on testnet, so payments are only allowed against Gaian's sandbox. */
const SANDBOX = (() => {
  try {
    return new URL(LIVE.baseUrl).hostname === "sandbox.gaian.network";
  } catch {
    return false;
  }
})();

function canonical(body: Record<string, unknown> | undefined): string {
  if (body === undefined) return "";
  return JSON.stringify(Object.fromEntries(Object.keys(body).sort().map((k) => [k, body[k]])));
}

type Loose = Record<string, unknown>;

/** Turn Gaian error codes into messages for people. Never includes request details. */
function friendly(status: number, code: string, message: string): string {
  if (status === 401) return "Gaian rejected StackUp's API credentials. Check GAIAN_API_KEY and GAIAN_API_SECRET.";
  switch (code) {
    case "QR_INVALID":
    case "QR_UNSUPPORTED_TEMPLATE":
      return "Gaian couldn't read this QR code. Try scanning it again.";
    case "QR_COUNTRY_MISMATCH":
    case "COUNTRY_INVALID":
    case "ERR_UNSUPPORTED_COUNTRY":
    case "DESTINATION_NOT_AVAILABLE":
    case "ERR_COUNTRY_BLOCKED":
      return "Gaian can't pay to this country right now.";
    case "USER_NOT_ELIGIBLE":
    case "ERR_KYC_REQUIRED":
    case "NATIONALITY_REQUIRED":
    case "ERR_NATIONALITY_REQUIRED":
      return "This account isn't verified with Gaian for this country yet.";
    case "CONFLICT":
      return "This quote expired or was already used. Get a fresh quote.";
    case "ERR_AMOUNT_BELOW_MIN":
      return "That amount is below Gaian's minimum.";
    case "ERR_AMOUNT_ABOVE_MAX":
    case "ERR_DAILY_LIMIT_EXCEEDED":
    case "ERR_SPEND_LIMIT_EXCEEDED":
    case "ERR_TENANT_NON_KYB_LIMIT_EXCEEDED":
      return "That's over the payment limit for this account.";
    case "ACCOUNT_INVALID":
      return "The merchant's bank account in this QR isn't valid.";
    case "RATE_UNAVAILABLE":
    case "PROVIDER_UNAVAILABLE":
    case "ERR_PAYMENT_UNAVAILABLE":
      return "Gaian can't price this payment right now. Try again in a moment.";
    case "RATE_LIMITED":
    case "ERR_USER_RATE_LIMIT_EXCEEDED":
      return "Too many requests to Gaian. Wait a moment and try again.";
  }
  if (status >= 500) return "Gaian is unavailable right now. Please try again.";
  return message || "Gaian couldn't complete that request.";
}

async function live<T = Loose>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<{ status: number; data: T }> {
  if (!LIVE.apiKey || !LIVE.apiSecret) throw new HttpError(500, "Gaian live mode needs GAIAN_API_KEY and GAIAN_API_SECRET in web/.env.local.");
  const payload = canonical(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", LIVE.apiSecret)
    .update(LIVE.apiKey + method + path + "" + payload + ts)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_"); // padding stays
  const requestId = randomUUID();
  const res = await fetch(LIVE.baseUrl + path, {
    method,
    headers: {
      "content-type": "application/json",
      "X-Gaian-Key": LIVE.apiKey,
      "X-Gaian-Signature": signature,
      "X-Gaian-Timestamp": ts,
      "X-Request-ID": requestId,
    },
    body: payload || undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Loose;
  if (!res.ok || json.success === false) {
    const err = (json.error ?? {}) as Loose;
    const code = String(err.code ?? "");
    // Log only what helps support: method, path, status, Gaian's code and the request id.
    console.warn(`[gaian] ${method} ${path} → ${res.status} ${code} (request ${requestId})`);
    const e = new HttpError(res.status >= 500 ? 502 : res.status, friendly(res.status, code, String(err.message ?? json.message ?? "")));
    (e as HttpError & { gaianStatus?: number }).gaianStatus = res.status;
    throw e;
  }
  return { status: res.status, data: (json.data ?? json) as T };
}

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** Order Status codes → our four UI states. */
function mapStatus(code: unknown): OrderStatus {
  const n = num(code);
  if (n === 10) return "completed";
  if (n === 20 || n === 21 || n === 22) return "failed";
  if (n === 2 || n === 3 || n === 4 || n === 99) return "processing";
  return "pending";
}

/** Find the Gaian user linked to a Stellar address (Gaian looks users up by wallet). Optionally create + link one. */
async function resolveUser(address: string, create: boolean): Promise<string | null> {
  try {
    const { data } = await live<Loose>("GET", `/api/v2/users/wallet/${address}`);
    return str(data.id ?? data.userId) || null;
  } catch (e) {
    if (!(e instanceof HttpError) || (e as HttpError & { gaianStatus?: number }).gaianStatus !== 404) throw e;
  }
  if (!create) return null;
  const { data: user } = await live<Loose>("POST", "/api/v2/users");
  const userId = str(user.userId ?? user.id);
  await live("POST", `/api/v2/users/${userId}/wallets`, { address, chain: "stellar" });
  return userId;
}

async function liveQuote(args: { qrString: string; fiatAmount: number; walletAddress: string }): Promise<GaianQuote> {
  const userId = await resolveUser(args.walletAddress, true);
  const { data: q } = await live<Loose>("POST", "/api/v2/quote", {
    qrString: args.qrString,
    amount: args.fiatAmount, // fiat, in the QR's currency
    chainId: LIVE.chainId,
    settlementCurrency: "USDC",
    userId: userId ?? undefined,
    fromAddress: args.walletAddress,
  });
  const info = (q.qrInfo ?? {}) as Loose;
  const detail = (info.detailedQrInfo ?? {}) as Loose;
  // Gaian's own fees, and the tenant fee: StackUp's partner share, set in Gaian's partner dashboard.
  const feeUsd = ["protocolFeeUsd", "minimumFeeUsd"].reduce((s, k) => s + num(q[k]), 0);
  const tenantUsd = num(q.tenantFeeUsd);
  return {
    quoteId: str(q.quoteId),
    fiatAmount: num(q.fiatAmount),
    fiatCurrency: str(q.fiatCurrency),
    totalInToken: str(q.settlementAmount),
    feeLabel: `$${feeUsd.toFixed(2)} Gaian fee`,
    stackupFeeLabel: tenantUsd > 0 ? `$${tenantUsd.toFixed(2)} (partner fee via Gaian)` : null,
    rate: num(q.exchangeRate),
    expiresAt: q.expiresAt ? new Date(str(q.expiresAt)).getTime() : Date.now() + 120_000,
    bank: {
      name: str(info.bankName ?? detail.bankName),
      accountName: str(info.beneficiaryName ?? detail.recipientName),
      accountNumberMasked: mask(str(info.accountNumber ?? detail.bankAccountNumber)),
    },
    mode: "live",
  };
}

async function livePlaceOrder(args: { quoteId: string; walletAddress: string; sourceAsset: SourceAsset }): Promise<GaianOrder> {
  if (!SANDBOX) throw new HttpError(403, "Payments are disabled: StackUp only pays on Stellar testnet, through Gaian's sandbox.");
  const { data: o } = await live<Loose>("POST", "/api/v2/orders", { quoteId: args.quoteId, sourceAsset: args.sourceAsset });
  const payment = {
    xdr: str(o.encodedTransaction),
    depositAddress: str(o.depositAddress),
    asset: str(o.tokenAddress),
    amount: str(o.settlementAmount),
    memo: str(o.memo),
    sourceAsset: args.sourceAsset,
    expiresAt: o.expiresAt ? new Date(str(o.expiresAt)).getTime() : Date.now() + 120_000,
  };
  if (num(o.chainId) !== LIVE.chainId) throw new HttpError(502, "Payment disabled: Gaian's order isn't for Stellar.");
  if (payment.asset !== LIVE.settlementAsset) throw new HttpError(502, `Payment disabled: Gaian asked for ${payment.asset}, not testnet USDC.`);
  const { sendMax } = await checkPaymentXdr(payment.xdr, { ...payment, wallet: args.walletAddress });
  return {
    orderId: str(o.orderId),
    status: mapStatus(o.status),
    amountInToken: payment.amount,
    payment: { ...payment, sendMax },
  };
}

async function liveVerify(orderId: string, txHash: string): Promise<GaianOrder> {
  if (!/^[0-9a-f]{64}$/i.test(txHash)) throw new HttpError(400, "Invalid transaction hash.");
  const path = `/api/v2/orders/${encodeURIComponent(orderId)}/verify`;
  // 0 = pending (Gaian hasn't seen it on-chain yet: resend the same hash), 1 = verified, 2 = failed.
  for (let i = 0; i < 10; i++) {
    const { data } = await live<Loose>("POST", path, { transactionHash: txHash });
    const s = num(data.status);
    if (s === 1) break;
    if (s === 2) {
      const reason = str(data.reasonCode);
      throw new HttpError(400, reason === "ORDER_EXPIRED" ? "The order expired before the payment arrived. Get a fresh quote." : `Gaian couldn't verify the payment${reason ? ` (${reason})` : ""}.`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { ...(await liveGetOrder(orderId)), txHash };
}

async function liveGetOrder(orderId: string): Promise<GaianOrder> {
  const { data: o } = await live<Loose>("GET", `/api/v2/orders/${encodeURIComponent(orderId)}`);
  const status = mapStatus(o.status);
  return {
    orderId: str(o.orderId),
    status,
    amountInToken: str(o.settlementAmount),
    fiatAmount: o.fiatAmount !== undefined ? num(o.fiatAmount) : undefined,
    fiatCurrency: o.fiatCurrency ? str(o.fiatCurrency) : undefined,
    txHash: o.transactionHash ? str(o.transactionHash) : undefined,
    failureReason: status === "failed" ? str(o.statusLabel) : undefined,
  };
}

async function liveAccount(address: string): Promise<GaianAccount> {
  const userId = await resolveUser(address, false);
  const markets: GaianAccount["markets"] = { PH: "NOT_STARTED", VN: "NOT_STARTED" };
  if (userId) {
    const { data } = await live<Loose>("GET", `/api/v2/users/${userId}/markets`);
    const m = (data.markets ?? {}) as Record<string, Loose>;
    for (const c of Object.keys(markets)) markets[c] = (str(m[c]?.status) || "UNKNOWN") as GaianAccount["markets"][string];
  }
  const [code, issuer] = LIVE.settlementAsset.split(":");
  const acct = await horizon()
    .loadAccount(address)
    .catch(() => null);
  const bal = acct?.balances ?? [];
  const usdc = bal.find((b) => "asset_code" in b && b.asset_code === code && "asset_issuer" in b && b.asset_issuer === issuer);
  const xlm = bal.find((b) => b.asset_type === "native");
  return {
    mode: "live",
    linked: !!userId,
    markets,
    settlementAsset: LIVE.settlementAsset,
    balances: { usdc: usdc ? usdc.balance : null, xlm: xlm ? xlm.balance : "0" },
  };
}

// ------------------------------------------------------------------ public API

export async function getQuote(args: { qrString: string; fiatAmount: number; walletAddress: string }): Promise<GaianQuote> {
  return GAIAN_MODE === "mock" ? mockQuote(args) : liveQuote(args);
}

export async function placeOrder(args: { quoteId: string; walletAddress: string; sourceAsset: SourceAsset }): Promise<GaianOrder> {
  if (GAIAN_MODE === "live") return livePlaceOrder(args);
  const order = await mockPlaceOrder(args);
  const stackupFee = store.orders.get(order.orderId)?.quote.stackupFeeInToken;
  await checkPaymentXdr(order.payment!.xdr, { ...order.payment!, wallet: args.walletAddress, stackupFee });
  return order;
}

export async function verifyPayment(orderId: string, txHash: string): Promise<GaianOrder> {
  return GAIAN_MODE === "mock" ? mockVerify(orderId, txHash) : liveVerify(orderId, txHash);
}

export async function getOrder(orderId: string): Promise<GaianOrder> {
  return GAIAN_MODE === "mock" ? mockGetOrder(orderId) : liveGetOrder(orderId);
}

export async function getAccount(address: string): Promise<GaianAccount> {
  if (GAIAN_MODE === "mock") return { mode: "mock", linked: false, markets: {} };
  return liveAccount(address);
}

/** Live only: a hosted identity-verification link (creates + links the Gaian user if needed). */
export async function getKycUrl(address: string): Promise<{ url: string }> {
  if (GAIAN_MODE === "mock") throw new HttpError(400, "Identity verification is only needed in Gaian live mode.");
  const userId = await resolveUser(address, true);
  const { data } = await live<Loose>("POST", `/api/v2/users/${userId}/kyc-url`, {});
  const url = str(data.url);
  if (!/^https:\/\//.test(url)) throw new HttpError(502, "Gaian didn't return a verification link.");
  return { url };
}

/** The asset ("CODE:ISSUER") an XLM-funded order delivers: Circle testnet USDC in live mode, StackUp test USDC in mock. */
export function deliveryAsset(): string {
  return GAIAN_MODE === "live" ? LIVE.settlementAsset : `${MOCK_TOKEN_CODE}:${MOCK_TOKEN_ISSUER}`;
}
