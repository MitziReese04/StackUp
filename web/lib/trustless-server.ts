import "server-only";
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  nativeToScVal,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import {
  feeOf,
  cleanMilestone,
  cleanPayeeName,
  isPurpose,
  PAYEE_NAME,
  purposeOf,
  stackupFeeOf,
  STACKUP_FEE_PCT,
  TW_FEE_PCT,
  type PurposeId,
  type SafePayAction,
  type SafePayEscrow,
  type SafePayOverview,
  type SafePayStatus,
  type StepBody,
} from "./safe-pay";
import { shortAddress } from "./format";

// Safe Pay through Trustless Work (https://trustlesswork.com): escrow contracts on Soroban, driven through its REST
// API. The API returns unsigned transactions; StackUp checks each one here before anyone signs it,
// checks it again after signing, and submits it through Trustless Work so the escrow is indexed.
// Testnet only. The API key never leaves the server and is never logged.

const API = "https://dev.api.trustlesswork.com"; // Trustless Work's testnet API
const KEY = process.env.TRUSTLESS_WORK_API_KEY ?? "";
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
const HORIZON_URL = process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
const PASSPHRASE = process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015";
const TESTNET = PASSPHRASE === "Test SDF Network ; September 2015";
/** The default payee: the demo school persona. */
const SCHOOL = process.env.NEXT_PUBLIC_PERSONA_SCHOOL ?? "";
const ADMIN = process.env.NEXT_PUBLIC_PERSONA_ADMIN ?? "";
/** StackUp's treasury: the escrow's platform address, so Trustless Work sends it StackUp's platform fee on release. */
const TREASURY = process.env.NEXT_PUBLIC_TREASURY_ADDRESS ?? "";
/** New escrows: the treasury as platform with StackUp's fee, or (no treasury configured) the admin with none. */
const PLATFORM = TREASURY || ADMIN;
const NEW_FEE_PCT = TREASURY ? STACKUP_FEE_PCT : 0;

/**
 * The platform fee an escrow carries, as a percent. Trustless Work's API takes a percent (0.5) and
 * the contract stores basis points (50); accept either reading of StackUp's fee and nothing else.
 * Returns null for any other value.
 */
function platformFeePct(raw: unknown): number | null {
  const v = Number(raw);
  if (v === 0) return 0;
  if (v === STACKUP_FEE_PCT || v === STACKUP_FEE_PCT * 100) return STACKUP_FEE_PCT;
  return null;
}

/** Circle's testnet USDC, as a Stellar Asset Contract. Escrows must hold exactly this token. */
const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const DEPLOY_FN = "tw_new_single_release_escrow";
// Engagement ids: "stackup-safepay-<purpose>-<ms>". Escrows made before the rename used "stackup-tuition-<ms>".
const ENGAGEMENT_PREFIX = "stackup-safepay-";
const LEGACY_PREFIX = "stackup-tuition-";
const isOurs = (id: unknown) => typeof id === "string" && (id.startsWith(ENGAGEMENT_PREFIX) || id.startsWith(LEGACY_PREFIX));
function purposeFromEngagement(id: string): PurposeId {
  if (id.startsWith(LEGACY_PREFIX)) return "tuition";
  const p = id.slice(ENGAGEMENT_PREFIX.length).split("-")[0];
  return isPurpose(p) ? p : "other";
}
const engagementTime = (id: string) => Number(id.split("-").pop()) || 0;
const TIMEOUT_MS = 10_000;
const LIST_CACHE_MS = 15_000;
const MAX_AMOUNT = 1_000;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const safePayEnabled = () => Boolean(KEY && SCHOOL && ADMIN && TESTNET);

function requireEnabled() {
  if (!TESTNET) throw new HttpError(403, "Safe Pay only runs on Stellar testnet.");
  if (!KEY) throw new HttpError(503, "Safe Pay isn't set up: TRUSTLESS_WORK_API_KEY is missing.");
  if (!SCHOOL || !ADMIN) throw new HttpError(503, "The demo payee persona isn't configured. Run scripts/setup.sh.");
}

const stroops = (n: number) => BigInt(Math.round(n * 1e7));
const decimal = (v: bigint) => (Number(v) / 1e7).toFixed(7).replace(/\.?0+$/, "") || "0";

// ------------------------------------------------------------------ Trustless Work REST

async function tw<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { "Content-Type": "application/json", "x-api-key": KEY },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    console.warn(`[trustless] ${method} ${path.split("?")[0]} unreachable`);
    throw new HttpError(503, "Trustless Work's testnet API isn't reachable right now. Nothing was moved; try again in a minute.");
  }
  const json = (await res.json().catch(() => ({}))) as { message?: unknown; status?: unknown };
  console.info(`[trustless] ${method} ${path.split("?")[0]} → ${res.status}`);
  if (res.ok) return json as T;
  if (res.status === 401 || res.status === 403) throw new HttpError(502, "Trustless Work rejected StackUp's API key.");
  if (res.status === 429) throw new HttpError(429, "Trustless Work is busy right now. Wait a minute and try again.");
  const msg = typeof json.message === "string" ? json.message : "";
  if (res.status >= 500 || !msg) throw new HttpError(502, "Trustless Work couldn't prepare this step. Please try again.");
  throw new HttpError(400, friendly(msg));
}

function friendly(msg: string): string {
  if (/does not have the required asset/i.test(msg)) {
    const role = msg.match(/role '(\w+)'/)?.[1];
    return `A wallet in this escrow${role ? ` (${role})` : ""} has no trustline for Circle's testnet USDC. Personas get one from scripts/setup.sh.`;
  }
  if (/already in dispute/i.test(msg)) return "Trustless Work couldn't release this escrow. Please try again.";
  return msg.slice(0, 200);
}

const payeeNameFor = (address: string, name = "") =>
  cleanPayeeName(name) || (address === SCHOOL ? PAYEE_NAME : shortAddress(address));
const titleFor = (purpose: PurposeId | undefined, payeeName: string) => `Safe Pay · ${purposeOf(purpose).label}: ${payeeName}`;

/** The payee must be able to receive Circle's testnet USDC, or the escrow could never be released. */
async function requirePayeeReady(payee: string, name: string): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${HORIZON_URL}/accounts/${payee}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch {
    throw new HttpError(503, "Couldn't check the payee's account on Stellar testnet. Nothing was moved; try again in a minute.");
  }
  if (res.status === 404) throw new HttpError(400, `${name}'s account isn't on Stellar testnet yet. Fund it with Friendbot first.`);
  const acct = (await res.json().catch(() => null)) as { balances?: Array<{ asset_code?: string; asset_issuer?: string }> } | null;
  if (!res.ok || !acct?.balances) throw new HttpError(503, "Couldn't check the payee's account on Stellar testnet. Nothing was moved; try again in a minute.");
  if (!acct.balances.some((b) => b.asset_code === "USDC" && b.asset_issuer === USDC_ISSUER)) {
    throw new HttpError(400, `${name} can't receive Circle's testnet USDC yet. They must add a USDC trustline (issuer ${shortAddress(USDC_ISSUER)}) to their wallet first.`);
  }
}

// ------------------------------------------------------------------ on-chain reads (simulation only)

const server = () => new rpc.Server(RPC_URL, { allowHttp: RPC_URL.startsWith("http://") });

async function simulate(contractId: string, fn: string, ...args: Parameters<Contract["call"]>[1][]) {
  const source = new Account(Keypair.random().publicKey(), "0"); // never signed or sent
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(fn, ...args))
    .setTimeout(30)
    .build();
  const sim = await server().simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim) || !sim.result) throw new HttpError(404, "Escrow not found on testnet.");
  return scValToNative(sim.result.retval);
}

interface ChainEscrow {
  amount: bigint;
  engagement_id: string;
  title: string;
  flags: { disputed: boolean; released: boolean; resolved: boolean };
  milestones: Array<{ approved: boolean; description: string; evidence: string; status: string }>;
  platform_fee: number;
  roles: { approver: string; dispute_resolver: string; platform: string; receiver: string; release_signer: string; service_provider: string };
  trustline: { address: string };
}

/** Reads a StackUp Safe Pay escrow from the chain and refuses anything else. */
async function readEscrow(contractId: string): Promise<{ e: ChainEscrow; balance: bigint }> {
  if (!StrKey.isValidContract(contractId)) throw new HttpError(400, "Invalid escrow address.");
  const [e, balance] = await Promise.all([
    simulate(contractId, "get_escrow") as Promise<ChainEscrow>,
    simulate(USDC_SAC, "balance", nativeToScVal(Address.fromString(contractId), { type: "address" })) as Promise<bigint>,
  ]);
  if (!isSafePay(e)) throw new HttpError(403, "That isn't a StackUp Safe Pay escrow.");
  return { e, balance: BigInt(balance ?? 0) };
}

function isSafePay(e: ChainEscrow): boolean {
  const payee = e?.roles?.receiver;
  return (
    isOurs(e?.engagement_id) &&
    StrKey.isValidEd25519PublicKey(payee) &&
    e.roles?.service_provider === payee &&
    payee !== e.roles?.approver &&
    payee !== ADMIN &&
    (!TREASURY || payee !== TREASURY) &&
    e.roles?.dispute_resolver === ADMIN &&
    e.roles?.approver === e.roles?.release_signer &&
    e.trustline?.address === USDC_SAC &&
    // Before StackUp's fee: admin as platform, no fee. Since: the treasury as platform, StackUp's fee.
    ((e.roles?.platform === ADMIN && platformFeePct(e.platform_fee) === 0) ||
      (Boolean(TREASURY) && e.roles?.platform === TREASURY && platformFeePct(e.platform_fee) === STACKUP_FEE_PCT))
  );
}

function statusOf(e: ChainEscrow, balance: bigint): SafePayStatus {
  const m = e.milestones[0];
  if (e.flags.released) return "released";
  if (e.flags.disputed) return "disputed";
  if (m?.approved) return "approved";
  if (balance >= e.amount && m?.status === "Completed") return "marked";
  if (balance >= e.amount) return "funded";
  return "created";
}

function view(contractId: string, e: ChainEscrow, balance: bigint): SafePayEscrow {
  const amount = Number(e.amount) / 1e7;
  const fee = feeOf(amount);
  const stackupFeePct = platformFeePct(e.platform_fee) ?? 0;
  const stackupFee = stackupFeeOf(amount, stackupFeePct);
  const m = e.milestones[0] ?? { description: "", status: "pending", evidence: "", approved: false };
  return {
    contractId,
    purpose: purposeFromEngagement(e.engagement_id),
    title: e.title,
    amount: decimal(e.amount),
    balance: decimal(balance),
    fee: fee.toFixed(7).replace(/\.?0+$/, ""),
    stackupFee: stackupFee.toFixed(7).replace(/\.?0+$/, "") || "0",
    stackupFeePct,
    payeeGets: (amount - fee - stackupFee).toFixed(7).replace(/\.?0+$/, ""),
    payer: e.roles.approver,
    payee: e.roles.receiver,
    payeeName: payeeNameFor(e.roles.receiver, e.title.includes(": ") ? e.title.slice(e.title.lastIndexOf(": ") + 2) : ""),
    milestone: { description: m.description, status: m.status, evidence: m.evidence, approved: m.approved },
    status: statusOf(e, balance),
  };
}

// ------------------------------------------------------------------ transaction checks

interface Expect {
  action: SafePayAction;
  signer: string;
  payer: string;
  payee: string;
  contractId?: string;
  amount?: bigint; // deploy: the escrow amount; fund: the amount sent
  purpose?: PurposeId; // deploy
  milestone?: string; // deploy
  payeeName?: string; // deploy
}

/** Finds the escrow struct (the object with roles + amount) inside decoded call arguments. */
function findEscrow(v: unknown): ChainEscrow | null {
  if (!v || typeof v !== "object") return null;
  if ("roles" in v && "amount" in v && "engagement_id" in v) return v as ChainEscrow;
  for (const x of Array.isArray(v) ? v : Object.values(v)) {
    const f = findEscrow(x);
    if (f) return f;
  }
  return null;
}

/**
 * Checks Trustless Work's transaction (before signing, and again after): Stellar testnet, the
 * expected signer as source with its next sequence number, exactly one call to the expected
 * contract and function, and for deploy/fund the roles, asset and amount StackUp asked for.
 */
async function checkXdr(xdrB64: string, x: Expect): Promise<void> {
  let tx;
  try {
    tx = TransactionBuilder.fromXDR(xdrB64, PASSPHRASE);
  } catch {
    throw new HttpError(502, "Trustless Work returned a transaction that isn't for Stellar testnet.");
  }
  const bad = (why: string) => {
    console.warn(`[trustless] rejected ${x.action} transaction: ${why}`);
    return new HttpError(502, `StackUp refused Trustless Work's transaction: ${why}.`);
  };
  if (!("source" in tx) || tx.source !== x.signer) throw bad("it isn't from your account");
  if (tx.operations.length !== 1) throw bad("it has more than one operation");
  const ic = (tx.operations[0] as { func?: { invokeContract?: { contractAddress: unknown; functionName: unknown; args: unknown[] } } }).func
    ?.invokeContract;
  if (!ic) throw bad("it isn't a contract call");
  const target = Address.fromScAddress(ic.contractAddress as never).toString();
  const fn = String(ic.functionName);
  const args = (ic.args as never[]).map((a) => scValToNative(a));

  // A testnet account's next sequence number: a mainnet transaction can't match it.
  const acct = await server().getAccount(x.signer).catch(() => null);
  if (!acct) throw bad("your account isn't on testnet");
  if (BigInt(tx.sequence) !== BigInt(acct.sequenceNumber()) + BigInt(1)) throw bad("its sequence number doesn't match your testnet account");

  if (x.action === "deploy") {
    if (fn !== DEPLOY_FN) throw bad(`it calls ${fn}, not the escrow deployer`);
    if (args[0] !== x.signer) throw bad("it deploys for another account");
    const e = findEscrow(args);
    if (!e) throw bad("it has no escrow settings");
    const want = { approver: x.signer, release_signer: x.signer, receiver: x.payee, service_provider: x.payee, platform: PLATFORM, dispute_resolver: ADMIN };
    for (const [k, v] of Object.entries(want)) if (e.roles[k as keyof ChainEscrow["roles"]] !== v) throw bad(`its ${k} role is wrong`);
    if (BigInt(e.amount) !== x.amount) throw bad("its amount is wrong");
    if (e.trustline?.address !== USDC_SAC) throw bad("it isn't in Circle's testnet USDC");
    if (platformFeePct(e.platform_fee) !== NEW_FEE_PCT) throw bad("its platform fee isn't StackUp's");
    if (!String(e.engagement_id).startsWith(`${ENGAGEMENT_PREFIX}${x.purpose}-`)) throw bad("it isn't a StackUp Safe Pay escrow");
    if (e.milestones?.length !== 1 || e.milestones[0].description !== x.milestone) throw bad("its milestone is wrong");
    if (e.title !== titleFor(x.purpose, x.payeeName ?? "")) throw bad("its title is wrong");
    return;
  }
  const fns: Record<Exclude<SafePayAction, "deploy">, string> = {
    fund: "fund_escrow",
    mark: "change_milestone_status",
    approve: "approve_milestone",
    release: "release_funds",
  };
  if (target !== x.contractId) throw bad("it calls a different contract");
  if (fn !== fns[x.action]) throw bad(`it calls ${fn}, not ${fns[x.action]}`);
  // fund_escrow(signer, escrow, amount) · release_funds(release_signer, fee_wallet)
  // approve_milestone(index, approver) · change_milestone_status(index, status, evidence, service_provider)
  const actor = x.action === "approve" || x.action === "mark" ? args[args.length - 1] : args[0];
  if (actor !== x.signer) throw bad("it acts for another account");
  if ((x.action === "approve" || x.action === "mark") && Number(args[0]) !== 0) throw bad("it targets another milestone");
  if (x.action === "fund" && BigInt(args[args.length - 1] as bigint) !== x.amount) throw bad("it funds a different amount");
}

// ------------------------------------------------------------------ public API

let listCache = new Map<string, { at: number; v: SafePayOverview }>();

interface TwListItem {
  contractId?: string;
  engagementId?: string;
  createdAt?: unknown;
}

/** Escrows where `address` is the payer or the payee, newest first, with live on-chain status. */
export async function overview(address: string): Promise<SafePayOverview> {
  const base: SafePayOverview = { enabled: safePayEnabled(), available: false, payee: { name: PAYEE_NAME, address: SCHOOL }, feePct: TW_FEE_PCT, stackupFeePct: NEW_FEE_PCT, escrows: [] };
  if (!base.enabled) return base;
  const hit = listCache.get(address);
  if (hit && Date.now() - hit.at < LIST_CACHE_MS) return hit.v;

  // Anyone can be a payer in one escrow and a payee in another, so ask for both roles.
  const byRole = async (role: "approver" | "serviceProvider"): Promise<TwListItem[]> => {
    const r = await tw<unknown>("GET", `/helper/get-escrows-by-role?role=${role}&roleAddress=${address}`);
    return Array.isArray(r) ? (r as TwListItem[]) : ((r as { data?: TwListItem[] }).data ?? []);
  };
  let items: TwListItem[];
  try {
    items = (await Promise.all([byRole("approver"), byRole("serviceProvider")])).flat();
  } catch (e) {
    return { ...base, error: e instanceof Error ? e.message : "Trustless Work is unavailable." };
  }
  const ids = [
    ...new Set(
      items
        .filter((i) => typeof i.contractId === "string" && isOurs(i.engagementId))
        .sort((a, b) => engagementTime(String(b.engagementId)) - engagementTime(String(a.engagementId))) // ids end in a timestamp
        .map((i) => i.contractId as string),
    ),
  ].slice(0, 20);
  const escrows = (
    await Promise.all(
      ids.map(async (id) => {
        try {
          const { e, balance } = await readEscrow(id);
          return view(id, e, balance);
        } catch {
          return null;
        }
      }),
    )
  ).filter((x): x is SafePayEscrow => x !== null);
  const v = { ...base, available: true, escrows };
  listCache.set(address, { at: Date.now(), v });
  return v;
}

function forget(...addresses: string[]) {
  for (const a of addresses) listCache.delete(a);
  if (listCache.size > 200) listCache = new Map();
}

/** Validates who may do what, and the amounts, from the chain. Returns the checks for checkXdr. */
async function expectFor(b: StepBody): Promise<Expect> {
  requireEnabled();
  if (!StrKey.isValidEd25519PublicKey(b.address)) throw new HttpError(400, "Invalid wallet address.");
  if (b.action === "deploy") {
    const payee = b.payee ?? SCHOOL;
    if (!StrKey.isValidEd25519PublicKey(payee)) throw new HttpError(400, "That payee address isn't a valid Stellar address (it starts with G).");
    if (payee === b.address) throw new HttpError(400, "You can't pay yourself. Pick another payee.");
    if (b.address === ADMIN || payee === ADMIN) throw new HttpError(400, "StackUp's admin resolves disputes, so it can't be the payer or the payee.");
    if (TREASURY && (b.address === TREASURY || payee === TREASURY)) throw new HttpError(400, "StackUp's treasury collects the platform fee, so it can't be the payer or the payee.");
    const amount = Number(b.amount);
    if (!(amount >= 1 && amount <= MAX_AMOUNT)) throw new HttpError(400, `Payments must be between 1 and ${MAX_AMOUNT} USDC.`);
    if (!isPurpose(b.purpose)) throw new HttpError(400, "Pick what you're paying for.");
    const milestone = cleanMilestone(typeof b.milestone === "string" ? b.milestone : "");
    if (milestone.length < 3) throw new HttpError(400, "Describe what the payee must confirm (at least 3 characters).");
    return {
      action: "deploy",
      signer: b.address,
      payer: b.address,
      payee,
      payeeName: payeeNameFor(payee, b.payeeName),
      amount: stroops(amount),
      purpose: b.purpose,
      milestone,
    };
  }
  const { e, balance } = await readEscrow(b.contractId ?? "");
  const x = { signer: b.address, payer: e.roles.approver, payee: e.roles.receiver, contractId: b.contractId };
  const st = statusOf(e, balance);
  const need = (ok: boolean, who: string, when: string) => {
    if (!ok) throw new HttpError(403, `Only ${who} can do this${when ? `, ${when}` : ""}.`);
  };
  switch (b.action) {
    case "fund":
      need(b.address === e.roles.approver, "the payer", "");
      if (st !== "created") throw new HttpError(409, "This escrow is already funded.");
      return { ...x, action: "fund", amount: e.amount - balance };
    case "mark":
      need(b.address === e.roles.service_provider, "the payee", "");
      if (st !== "funded") throw new HttpError(409, st === "created" ? "Wait until the escrow is funded." : "Already confirmed.");
      return { ...x, action: "mark" };
    case "approve":
      need(b.address === e.roles.approver, "the payer", "");
      if (st !== "marked") throw new HttpError(409, st === "approved" ? "Already approved." : "Wait for the payee to confirm.");
      return { ...x, action: "approve" };
    case "release":
      need(b.address === e.roles.release_signer, "the payer", "");
      if (st !== "approved") throw new HttpError(409, st === "released" ? "Already released." : "Approve the milestone first.");
      return { ...x, action: "release" };
  }
}

/** Asks Trustless Work for one step's unsigned transaction and checks it. */
export async function build(b: StepBody): Promise<{ xdr: string }> {
  const x = await expectFor(b);
  let r: { unsignedTransaction?: string };
  switch (x.action) {
    case "deploy": {
      const amount = Number(x.amount) / 1e7;
      const payeeName = x.payeeName ?? payeeNameFor(x.payee);
      await requirePayeeReady(x.payee, payeeName);
      r = await tw("POST", "/deployer/single-release", {
        signer: x.signer,
        engagementId: `${ENGAGEMENT_PREFIX}${x.purpose}-${Date.now()}`,
        title: titleFor(x.purpose, payeeName),
        description: `StackUp Safe Pay escrow on Stellar testnet. The payee confirms "${x.milestone}", then the payer releases the money.`,
        roles: {
          approver: x.signer,
          serviceProvider: x.payee,
          platformAddress: PLATFORM,
          releaseSigner: x.signer,
          disputeResolver: ADMIN,
          receiver: x.payee,
        },
        amount,
        platformFee: NEW_FEE_PCT, // percent; Trustless Work sends it to the platform address on release
        milestones: [{ description: x.milestone }],
        trustline: { address: USDC_ISSUER, symbol: "USDC" },
      });
      break;
    }
    case "fund":
      r = await tw("POST", "/escrow/single-release/fund-escrow", { contractId: x.contractId, signer: x.signer, amount: Number(x.amount) / 1e7 });
      break;
    case "mark":
      r = await tw("POST", "/escrow/single-release/change-milestone-status", {
        contractId: x.contractId,
        milestoneIndex: "0",
        newStatus: "Completed",
        newEvidence: "Confirmed by the payee",
        serviceProvider: x.signer,
      });
      break;
    case "approve":
      r = await tw("POST", "/escrow/single-release/approve-milestone", { contractId: x.contractId, milestoneIndex: "0", approver: x.signer });
      break;
    case "release":
      r = await tw("POST", "/escrow/single-release/release-funds", { contractId: x.contractId, releaseSigner: x.signer });
      break;
  }
  if (typeof r.unsignedTransaction !== "string") throw new HttpError(502, "Trustless Work didn't return a transaction.");
  await checkXdr(r.unsignedTransaction, x);
  return { xdr: r.unsignedTransaction };
}

/** Re-checks the signed transaction and submits it through Trustless Work (which indexes the escrow). */
export async function submit(b: StepBody & { signedXdr: string }): Promise<{ hash: string; contractId?: string }> {
  const x = await expectFor(b);
  await checkXdr(b.signedXdr, x);
  const tx = TransactionBuilder.fromXDR(b.signedXdr, PASSPHRASE);
  if (!tx.signatures.length) throw new HttpError(400, "The transaction isn't signed.");
  const hash = Buffer.from(tx.hash()).toString("hex");
  const r = await tw<{ status?: string; contractId?: string; message?: string }>("POST", "/helper/send-transaction", { signedXdr: b.signedXdr });
  if (r.status && r.status !== "SUCCESS") throw new HttpError(502, friendly(r.message ?? "Stellar didn't accept the transaction."));
  forget(x.payer, x.payee);
  if (x.action === "deploy") {
    if (!r.contractId || !StrKey.isValidContract(r.contractId)) throw new HttpError(502, "Trustless Work didn't return the new escrow's address.");
    return { hash, contractId: r.contractId };
  }
  return { hash };
}
