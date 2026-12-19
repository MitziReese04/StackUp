#!/usr/bin/env node
// StackUp: end-to-end smoke test of a Trustless Work tuition escrow on Stellar TESTNET.
//
//   node scripts/trustless-smoke.mjs [amount] [--asset circle|stackup]   # default: 1 USDC, Circle
//
// --asset circle (default): Circle's testnet USDC. Alice swaps a little XLM for it on Stellar's
//   testnet exchange first if she needs to.
// --asset stackup: StackUp's own test USDC. Deploy, fund and approve work, but release fails:
//   Trustless Work's fee wallet has no trustline for a custom asset, so the 0.3% fee can't be paid.
//
// Alice deploys a single-release escrow (receiver: the demo school), funds it with StackUp test
// USDC, the school marks the milestone done, Alice approves and releases. Every step uses
// Trustless Work's testnet API (dev.api.trustlesswork.com): it returns an unsigned transaction,
// which this script checks, signs with the persona's demo key, and submits through
// Trustless Work's /helper/send-transaction. Balances are measured before and after, so any fee
// shows up.
//
// Reads everything (TRUSTLESS_WORK_API_KEY, persona addresses and DEMO_SECRET_* keys) from
// web/.env.local only. Never prints the API key or any secret key. Refuses to run anywhere but
// Stellar testnet and Trustless Work's testnet API.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "web/package.json"));
const { Horizon, Keypair, TransactionBuilder, Networks, StrKey, Address, scValToNative, Asset, Operation, BASE_FEE } = require("@stellar/stellar-sdk");

const env = Object.fromEntries(
  readFileSync(join(ROOT, "web/.env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

const API = "https://dev.api.trustlesswork.com"; // Trustless Work testnet API
const KEY = env.TRUSTLESS_WORK_API_KEY;
const PASSPHRASE = Networks.TESTNET;
const HORIZON = "https://horizon-testnet.stellar.org";
const EXPERT = "https://stellar.expert/explorer/testnet";
const CIRCLE_USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const args = process.argv.slice(2);
const assetArg = args.includes("--asset") ? args[args.indexOf("--asset") + 1] : "circle";
if (!["circle", "stackup"].includes(assetArg)) die("--asset must be circle or stackup.");
const ISSUER = assetArg === "circle" ? CIRCLE_USDC_ISSUER : env.NEXT_PUBLIC_TOKEN_ISSUER;
const AMOUNT = Number(args.find((a) => /^[0-9.]+$/.test(a)) ?? 1);

if (!KEY) die("TRUSTLESS_WORK_API_KEY must be set in web/.env.local.");
if ((env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? PASSPHRASE) !== PASSPHRASE) die("Testnet only: NEXT_PUBLIC_NETWORK_PASSPHRASE isn't testnet.");
if (new URL(API).hostname !== "dev.api.trustlesswork.com") die("Testnet only: refusing a non-testnet Trustless Work API.");
if (!ISSUER) die("Run scripts/setup.sh first (NEXT_PUBLIC_TOKEN_ISSUER missing).");
if (!(AMOUNT > 0 && AMOUNT <= 100)) die("Amount must be between 0 and 100 USDC.");

function die(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}
function who(id) {
  const address = env[`NEXT_PUBLIC_PERSONA_${id.toUpperCase()}`];
  const secret = env[`DEMO_SECRET_${id.toUpperCase()}`];
  if (!address || !secret) die(`${id} isn't configured in web/.env.local. Run scripts/setup.sh.`);
  return { id, address, keypair: () => Keypair.fromSecret(secret) };
}

const alice = who("alice");
const school = who("school");
const admin = who("admin");
// StackUp's platform fee, as the app sets it (web/lib/safe-pay.ts STACKUP_FEE_PCT), paid to the treasury.
const STACKUP_FEE_PCT = 0.5;
const TREASURY = env.NEXT_PUBLIC_TREASURY_ADDRESS;
if (!TREASURY) die("NEXT_PUBLIC_TREASURY_ADDRESS is missing. Run scripts/setup.sh.");

async function tw(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", "x-api-key": KEY },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  if (!res.ok) die(`${method} ${path} → ${res.status} ${JSON.stringify(json).slice(0, 400)}`);
  return json;
}

/** Checks Trustless Work's unsigned transaction before signing: testnet, right source, one contract call. */
function check(xdrB64, signer, expect) {
  const tx = TransactionBuilder.fromXDR(xdrB64, PASSPHRASE);
  if (tx.source !== signer.address) die(`source is ${tx.source}, expected ${signer.id}`);
  if (tx.operations.length !== 1 || tx.operations[0].type !== "invokeHostFunction") die("expected exactly one contract call");
  // stellar-sdk 17: operations are plain XDR objects
  const ic = tx.operations[0].func?.invokeContract;
  if (!ic) die("expected a contract call");
  const target = Address.fromScAddress(ic.contractAddress).toString();
  const name = String(ic.functionName);
  if (expect.contractId && target !== expect.contractId) die(`calls ${target}, expected the escrow ${expect.contractId}`);
  if (expect.fn && name !== expect.fn) die(`calls ${name}, expected ${expect.fn}`);
  if (expect.args) console.log(`    args: ${JSON.stringify(ic.args.map((x) => scValToNative(x)), (_, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  console.log(`    checked: testnet · source ${signer.id} · ${target.slice(0, 6)}… ${name}`);
  return tx;
}

async function signAndSend(label, unsigned, signer, expect = {}) {
  console.log(`▸ ${label}`);
  const tx = check(unsigned, signer, expect);
  tx.sign(signer.keypair());
  const hash = Buffer.from(tx.hash()).toString("hex");
  const res = await tw("POST", "/helper/send-transaction", { signedXdr: tx.toXDR() });
  if (res.status && res.status !== "SUCCESS") die(`${label}: ${JSON.stringify(res).slice(0, 300)}`);
  console.log(`    ✔ ${EXPERT}/tx/${hash}`);
  return { hash, res };
}

async function usdc(address) {
  const acct = await new Horizon.Server(HORIZON).loadAccount(address);
  const b = acct.balances.find((x) => x.asset_code === "USDC" && x.asset_issuer === ISSUER);
  return b ? Number(b.balance) : 0;
}

/** Circle USDC only: swap XLM for the missing amount on the testnet exchange (path payment to self). */
async function ensureCircleUsdc(signer, need) {
  const have = await usdc(signer.address);
  if (have >= need) return;
  const horizon = new Horizon.Server(HORIZON);
  const dest = new Asset("USDC", CIRCLE_USDC_ISSUER);
  const want = (need - have + 0.01).toFixed(7);
  const paths = await horizon.strictReceivePaths([Asset.native()], dest, want).call();
  if (!paths.records.length) die("No XLM → Circle USDC path on the testnet exchange right now.");
  const sendMax = (Number(paths.records[0].source_amount) * 1.05).toFixed(7);
  const acct = await horizon.loadAccount(signer.address);
  const tx = new TransactionBuilder(acct, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax, destination: signer.address, destAsset: dest, destAmount: want, path: [] }))
    .setTimeout(60)
    .build();
  tx.sign(signer.keypair());
  const r = await horizon.submitTransaction(tx);
  console.log(`▸ swapped ≤${sendMax} XLM for ${want} Circle USDC (${signer.id}) ${EXPERT}/tx/${r.hash}`);
}

if (assetArg === "circle") await ensureCircleUsdc(alice, AMOUNT);
const before = { alice: await usdc(alice.address), school: await usdc(school.address), treasury: await usdc(TREASURY) };
console.log(`Trustless Work smoke test · ${AMOUNT} USDC (${assetArg}) · alice ${alice.address.slice(0, 6)}… → school ${school.address.slice(0, 6)}…`);

// 1. Deploy (Alice signs; nothing moves)
const deploy = await tw("POST", "/deployer/single-release", {
  signer: alice.address,
  engagementId: `stackup-smoke-${Date.now()}`,
  title: "StackUp smoke test: tuition escrow",
  description: "Testnet smoke test of a StackUp tuition escrow. No real value.",
  roles: {
    approver: alice.address,
    serviceProvider: school.address,
    platformAddress: TREASURY,
    releaseSigner: alice.address,
    disputeResolver: admin.address,
    receiver: school.address,
  },
  amount: AMOUNT,
  platformFee: STACKUP_FEE_PCT,
  milestones: [{ description: "Semester 1 enrolment confirmed" }],
  trustline: { address: ISSUER, symbol: "USDC" },
});
const { res: deployed } = await signAndSend("deploy escrow (alice)", deploy.unsignedTransaction, alice);
const contractId = deployed.contractId;
if (!contractId || !StrKey.isValidContract(contractId)) die(`no contractId in deploy response: ${JSON.stringify(deployed).slice(0, 300)}`);
console.log(`    escrow ${EXPERT}/contract/${contractId}`);
console.log(`    trustline as stored: ${JSON.stringify(deployed.escrow?.trustline)} · platformFee ${deployed.escrow?.platformFee}`);

// 2. Fund (Alice)
const fund = await tw("POST", "/escrow/single-release/fund-escrow", { contractId, signer: alice.address, amount: AMOUNT });
await signAndSend("fund escrow (alice)", fund.unsignedTransaction, alice, { contractId, fn: "fund_escrow", args: true });
const afterFund = await usdc(alice.address);

// 3. School marks the milestone done
const mark = await tw("POST", "/escrow/single-release/change-milestone-status", {
  contractId,
  milestoneIndex: "0",
  newStatus: "Completed",
  newEvidence: "Enrolment confirmed for Semester 1 (demo)",
  serviceProvider: school.address,
});
await signAndSend("mark milestone completed (school)", mark.unsignedTransaction, school, { contractId });

// 4. Alice approves
const approve = await tw("POST", "/escrow/single-release/approve-milestone", { contractId, milestoneIndex: "0", approver: alice.address });
await signAndSend("approve milestone (alice)", approve.unsignedTransaction, alice, { contractId });

// 5. Alice releases
const release = await tw("POST", "/escrow/single-release/release-funds", { contractId, releaseSigner: alice.address });
const { hash: releaseHash } = await signAndSend("release funds (alice)", release.unsignedTransaction, alice, { contractId });

const after = { alice: await usdc(alice.address), school: await usdc(school.address), treasury: await usdc(TREASURY) };
const received = +(after.school - before.school).toFixed(7);
const toTreasury = +(after.treasury - before.treasury).toFixed(7);
console.log("\nResult");
console.log(`  escrow contract   ${EXPERT}/contract/${contractId}`);
console.log(`  release tx        ${EXPERT}/tx/${releaseHash}`);
console.log(`  alice paid        ${+(before.alice - afterFund).toFixed(7)} USDC`);
console.log(`  school received   ${received} USDC`);
console.log(`  fees on release   ${+(AMOUNT - received).toFixed(7)} USDC (${(((AMOUNT - received) / AMOUNT) * 100).toFixed(2)}%)`);
console.log(`  StackUp treasury  ${toTreasury} USDC (${((toTreasury / AMOUNT) * 100).toFixed(2)}%, expected ${STACKUP_FEE_PCT}%)`);
console.log(`  Trustless Work    ${+(AMOUNT - received - toTreasury).toFixed(7)} USDC`);
