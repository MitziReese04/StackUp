#!/usr/bin/env node
// StackUp: register the demo personas with the Gaian SANDBOX (user + Stellar wallet + KYC) and
// print their market access. Idempotent: existing users are found by wallet address.
//
//   node scripts/gaian-onboard.mjs            # all personas
//   node scripts/gaian-onboard.mjs alice bob  # some
//
// Reads GAIAN_API_KEY / GAIAN_API_SECRET / GAIAN_BASE_URL and NEXT_PUBLIC_PERSONA_* from
// web/.env.local. The key and secret are never printed. KYC data below is fictitious and is only
// ever sent to the sandbox: the script refuses any other base URL.

import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(ROOT, "web/.env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

const BASE = (env.GAIAN_BASE_URL || "https://sandbox.gaian.network").replace(/\/$/, "");
const KEY = env.GAIAN_API_KEY;
const SECRET = env.GAIAN_API_SECRET;
if (!KEY || !SECRET) die("GAIAN_API_KEY and GAIAN_API_SECRET must be set in web/.env.local.");
if (new URL(BASE).hostname !== "sandbox.gaian.network") die("This script only talks to the Gaian sandbox.");

// Fictitious sandbox identities. Passports, so no document images are needed.
const PERSONAS = {
  alice: { firstName: "Alice", lastName: "Stackupdemo", dateOfBirth: "1996-03-14", nationality: "PH", countryOfResidence: "PH", city: "Manila", nationalId: "P0000001A", occupation: "OCC11" },
  bob: { firstName: "Bob", lastName: "Stackupdemo", dateOfBirth: "1990-07-02", nationality: "PH", countryOfResidence: "CH", city: "Zurich", nationalId: "P0000002B", occupation: "OCC2" },
  carol: { firstName: "Carol", lastName: "Stackupdemo", dateOfBirth: "1993-11-21", nationality: "VN", countryOfResidence: "VN", city: "Ho Chi Minh City", nationalId: "P0000003C", occupation: "OCC9" },
  dave: { firstName: "Dave", lastName: "Stackupdemo", dateOfBirth: "1988-01-30", nationality: "PH", countryOfResidence: "AE", city: "Dubai", nationalId: "P0000004D", occupation: "OCC4" },
};

function die(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

/** Canonical body: top-level keys sorted, compact. The same string is signed and sent. */
function canonical(body) {
  if (body === undefined) return "";
  return JSON.stringify(Object.fromEntries(Object.keys(body).sort().map((k) => [k, body[k]])));
}

export async function gaian(method, path, body, query = "") {
  const payload = canonical(body);
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", SECRET)
    .update(KEY + method + path + query + payload + ts)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_"); // keep "=" padding
  const res = await fetch(BASE + path + (query ? `?${query}` : ""), {
    method,
    headers: {
      "content-type": "application/json",
      "X-Gaian-Key": KEY,
      "X-Gaian-Signature": sig,
      "X-Gaian-Timestamp": ts,
      "X-Request-ID": randomUUID(),
    },
    body: payload || undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const errText = (r) => `${r.status} ${JSON.stringify(r.json?.error ?? r.json?.message ?? r.json)}`;

async function onboard(name) {
  const address = env[`NEXT_PUBLIC_PERSONA_${name.toUpperCase()}`];
  const p = PERSONAS[name];
  if (!address || !p) return console.log(`- ${name}: unknown persona or address missing, skipped`);
  console.log(`\n▸ ${name} (${address.slice(0, 6)}…${address.slice(-4)})`);

  // 1. Find by wallet, or create user + wallet.
  let userId;
  const found = await gaian("GET", `/api/v2/users/wallet/${address}`);
  if (found.status === 200) {
    userId = found.json?.data?.id ?? found.json?.data?.userId;
    console.log(`  user exists: ${userId} · kycStatus ${found.json?.data?.kycStatus ?? "?"}`);
  } else if (found.status === 404) {
    const created = await gaian("POST", "/api/v2/users");
    if (created.status >= 300) return console.log(`  ✖ create user: ${errText(created)}`);
    userId = created.json?.data?.userId;
    console.log(`  created user ${userId}`);
    let w = await gaian("POST", `/api/v2/users/${userId}/wallets`, { address, chain: "stellar" });
    if (w.status === 400) {
      console.log(`  wallet with chain "stellar" refused (${errText(w)}); retrying without chain`);
      w = await gaian("POST", `/api/v2/users/${userId}/wallets`, { address });
    }
    if (w.status >= 300) return console.log(`  ✖ add wallet: ${errText(w)}`);
    console.log(`  wallet linked: chain=${w.json?.data?.chain ?? "?"} primary=${w.json?.data?.isPrimary}`);
  } else {
    return console.log(`  ✖ lookup: ${errText(found)}`);
  }

  // 2. KYC (sandbox, fictitious passport data). 409 = already on file.
  const kyc = await gaian("POST", `/api/v2/users/${userId}/kyc`, {
    email: `${name}.stackupdemo@example.com`,
    firstName: p.firstName,
    lastName: p.lastName,
    dateOfBirth: p.dateOfBirth,
    nationality: p.nationality,
    type: "PASSPORT",
    nationalId: p.nationalId,
    issueDate: "2022-01-10",
    expiryDate: "2032-01-09",
    addressLine1: "1 Demo Street",
    city: p.city,
    countryOfResidence: p.countryOfResidence,
    occupation: p.occupation,
  });
  if (kyc.status === 409) console.log("  KYC already on file");
  else if (kyc.status >= 300) console.log(`  ✖ KYC: ${errText(kyc)}`);
  else console.log(`  KYC submitted: ${kyc.json?.data?.kycStatus ?? "?"}`);

  // 3. Market access (PH and VN are the ones Spend uses). Approval follows KYC after a short delay.
  let mk = {};
  for (let i = 0; i < 12; i++) {
    const m = await gaian("GET", `/api/v2/users/${userId}/markets`);
    if (m.status >= 300) return console.log(`  ✖ markets: ${errText(m)}`);
    mk = m.json?.data?.markets ?? {};
    if (["PH", "VN"].every((c) => ["APPROVED", "REJECTED"].includes(mk[c]?.status))) break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  const fmt = (c) => `${c} ${mk[c]?.status ?? "?"}${mk[c]?.rejectReason ? ` (${mk[c].rejectReason})` : ""}`;
  console.log(`  markets: ${fmt("PH")} · ${fmt("VN")}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PERSONAS);
  for (const n of names) await onboard(n.toLowerCase());
}
