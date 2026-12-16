# Ecosystem tools for "Build Your Bridge": what's realistic before Dec 20

Status: research written 2026-12-14 (6 days before the deadline). **Decided and built:** Reflector (web-only, merged in PR #4) and Trustless Work (**Safe Pay** escrows for tuition, rent, repairs and purchases, `feat/trustless-work`; see [§4](#4-trustless-work-build-plan-and-findings)). Passkey Kit is skipped.

**Recommendation:** use **Reflector** and **Trustless Work**. Don't add Passkey Kit before Dec 20.

> **Bonus rules.** The "Build Your Bridge" bonus counts only **Reflector, Trustless Work, Passkey Kit / Smart Wallets and ZK on Soroban**. Gaian and Stellar Wallets Kit don't count, so Trustless Work is our second bonus tool and dropping it is not an option.

---

## 1. Reflector (price oracle)

### What exists on testnet (checked on-chain, 2026-12-14)

reflector.network/docs is client-rendered and didn't load for our fetcher. So I found the feeds by calling them directly on testnet with read-only `stellar contract invoke --send=no` simulations (`base`, `decimals`, `resolution`, `assets`, `lastprice`). All three feeds are live: `last_timestamp` was 2026-12-14 08:05 UTC.

| Feed | Testnet contract | Base | Decimals | Resolution | History kept | Assets |
|---|---|---|---|---|---|---|
| External CEX/DEX | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` | `Other("USD")` | 14 | 300 s | 24 h | BTC, ETH, USDT, XRP, SOL, **USDC**, ADA, AVAX, DOT, MATIC, LINK, DAI, ATOM, **XLM**, UNI, EURC |
| Foreign exchange | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | `Other("USD")` | 14 | 300 s | 24 h | **EUR**, GBP, **CHF**, CAD, MXN, ARS, BRL, THB, XAU |
| Stellar DEX | `CAVLP5DH2GJPZMVO7IJY4CVOD5MWEFTJFVPD2YY2FQXOQHRGHK4D6HLP` | `Stellar(CA2E53…GHY7)` | 14 | 300 s | 24 h | 9 testnet SACs. It does **not** include Circle testnet USDC (`CBIELTK6…`) or native XLM (`CDLZFC3S…`). |

For reference, the mainnet CEX/DEX feed is `CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN` (from the reflector-contract README).

Sample prices from today:

| Asset | Raw price | In USD (raw / 10^14) |
|---|---|---|
| XLM | 12344565879166 | $0.1234 |
| USDC | 99973424318854 | $0.9997 |
| EUR | 108200000000000 | $1.082 (EUR → USD) |
| CHF | 116381628482306 | $1.1638 (CHF → USD) |

**PHP, VND and AED all return `null`.** The FX feed has no rate for our two main corridors, the Philippines and Vietnam.

### Interface (SEP-40)
- Reads: `lastprice(asset) -> Option<PriceData{price: i128, timestamp: u64}>`, `price(asset, ts)`, `prices(asset, n)`, `twap(asset, n)`, `decimals()`, `resolution()`, `assets()`, `base()`.
- `Asset` is `Stellar(Address)` or `Other(Symbol)`.
- The free "Pulse" feeds need no payment to read. The paid "Beam" tier (XRF subscriptions) isn't needed.
- The README says to reject stale prices by comparing `timestamp` with the ledger time.

### Web, contract, or both
- **Web, the main use:** there's no REST API or JS SDK. We'd simulate `lastprice` through Soroban RPC, the same way we already read our own contracts. We'd add a server route `/api/rates` that caches for 60 s, so the browser doesn't hit RPC on every render.
- **Contract, optional:** the vault or circle contract could call `lastprice` through a `contractclient`. Nothing in StackUp needs prices to enforce a rule. Circles and vaults are denominated in USDC by design. A contract integration would be a show-off feature, not a real need. It would also change the public interface, which means a redeploy plus a reseed.

### Most meaningful use in StackUp
1. **Live rates in `web/lib/rates.ts`** for the currencies Reflector covers.
   - Today `DEMO_RATES` is fully hard-coded.
   - EUR and CHF would become real, derived from the oracle: local per USDC = `USDC_usd / EUR_usd`.
   - USD would use the real USDC peg (0.9997 rather than exactly 1).
   - PHP, VND and AED have no oracle feed, so they stay demo rates. The UI would label every rate as "Reflector · 3 min ago" or "demo rate".
2. **XLM on Spend.**
   - Live mode pays from XLM through a path payment. Next to the Gaian quote we'd show the Reflector XLM/USD reference: "≈ 4.16 XLM at oracle price; Gaian quote 4.16 XLM incl. DEX slippage".
   - In mock mode, Reflector would price the XLM source instead of using a fixed rate.
   - This is the clearest demo moment, because it ties the oracle to an actual payment.
3. **Gaian mock rates.**
   - `RATES = { PHP: 58.4, VND: 25_350 }` in `gaian-server.ts` can't come from Reflector, because those currencies aren't in the feed.
   - We'd keep them, and only make the USD leg (the USDC peg) oracle-based.
   - This is a limit we should state honestly in the README, not hide.

### Effort, risks, demo
- **Effort: 4–6 h.**
  - About 2 h for the `/api/rates` route and a `useRates()` hook that falls back to `DEMO_RATES`.
  - About 1 h for the Spend XLM reference line.
  - About 1 h for the "source and age" labels in the currency picker.
  - About 1–2 h for docs (README, trust, how-it-works) and a screenshot.
- **Risks:**
  - Testnet feeds could stall. We'd mitigate with a staleness check (older than 15 min falls back to the demo rate, labelled).
  - The headline corridors (PHP, VND) stay hard-coded, so the bonus story is "XLM, USDC, EUR, CHF are live; PHP and VND are demo".
  - We'd use a simulation-only read with any funded account as the source. A dedicated read-only key is cleanest, and no secrets reach the browser.
- **Demo:**
  - Switch the currency to EUR or CHF: the amounts update and a "Reflector oracle · updated 2 min ago" tag appears.
  - On Spend with XLM selected, the oracle reference appears next to the Gaian quote.
  - Show the contract ID on the Trust page with a stellar.expert link.

---

## 2. Passkey Kit (smart wallets)

### What it needs on testnet
Sources: the kalepail/passkey-kit README, `demo/README.md`, `relayer-proxy/README.md` and `docs/deployments-testnet-2026-07-11.md`.

- **The repo is archived** (2026-07-31). Development moved to `github.com/stellar/passkey-kit`, which I haven't read yet. The npm `passkey-kit` package continues. There is no audit, and the README says to review it yourself before holding value. Its sibling `smart-account-kit` is built on the audited OpenZeppelin contracts, but uses a different, incompatible auth model.
- **Smart wallet:** there's one instance per user, deployed from a pinned testnet WASM hash `fdefad64…c903f0` (v1). Deploy fees come from a deployer keypair; the canonical public one is `GC2C7AWL…SXFO`.
- **Fee sponsor (required):** the wallet is a C-address, so it can never be a transaction source. Every write goes through **OpenZeppelin Relayer Channels** (`https://channels.openzeppelin.com/testnet`).
  - The server needs `RELAYER_BASE_URL` and `RELAYER_API_KEY`. The kit's relayer-proxy Worker can mint one key per IP via `/gen`.
  - The proxy only sponsors calls to **allowlisted contracts** (`ALLOWED_WALLET_CONTRACT_IDS`, `ALLOWED_WALLET_FUNCTIONS`, and so on). We'd have to add our circle and vault IDs, and re-add them after every `REDEPLOY`.
- **Indexer:** the Mercury passkey-indexer, which is keyless (`testnet.mercurydata.app/rest/passkey-indexer`). No Launchtube, and no other JWTs.

### Can it sign our calls and hold our USDC?
- **Our contract calls:** in principle yes. Our contracts use `member.require_auth()` on an `Address`, and that works for C-addresses through the wallet's `__check_auth`. `kit.sign(assembledTx)` signs every wallet auth entry.
  - The docs only show SAC transfers, never a custom contract, so this is **undocumented for our case**. We'd have to prove it with a spike.
- **Our test USDC:** yes. Our token is a classic asset with a SAC. A C-address holds SAC balances in contract storage and needs no trustline.
  - We'd fund the wallet with a SAC `transfer` from admin. Friendbot and `changeTrust` don't apply.
- **What breaks:** everything in the app that assumes a G-account:
  - the tx-sheet's `signAndSend` with the user as source, and `sendXdr`;
  - Horizon balance reads and XLM balance;
  - the Gaian live flow, which builds a classic payment from a G-address and checks that the transaction source equals the wallet;
  - the persona switcher's assumptions;
  - activity and event lookups by account.

  Each of these needs a smart-wallet branch.

### Effort to add a third sign-in option
- **Effort: 16–24 h, with high variance.**
  - About 4 h: spike creating a wallet and running `circle.contribute` signed with a passkey through the relayer.
  - About 3 h: relayer and allowlist setup, plus a server route holding the relayer key.
  - About 6–8 h: a second submit path in tx-sheet (`kit.sign` then server `send`) and C-address balance reads.
  - About 3 h: sign-in UI, plus funding the wallet with test USDC.
  - Docs, screenshots, and a fallback for flows that won't work (Gaian live, XLM).
- **Risks:**
  - The upstream repo just moved, and the examples are thin.
  - The relayer allowlist means a third party has to keep sponsoring our contracts.
  - WebAuthn on the Vercel domain vs localhost: `rpId` defaults to the origin, so passkeys made on localhost won't work on the deployed site.
  - It touches the most central component (tx-sheet) six days before the deadline.
- **Demo:** "Sign in with Face ID", which creates a wallet with no seed phrase and no XLM, then contribute to a circle with a fingerprint. It's very impressive when it works, but it's the riskiest item here.

---

## 3. Trustless Work (escrow)

Sources: docs.trustlesswork.com, the API REST pages, the React SDK, roles, trustlines and testnet tokens.

- **Testnet:** yes.
  - API: `https://dev.api.trustlesswork.com`, with Swagger at `/docs`.
  - Mainnet API is `api.trustlesswork.com`, and mainnet keys are only "post-audit".
- **API key:** required for writes, sent as an `x-api-key` header.
  - **The user creates it**: connect a wallet at `dapp.trustlesswork.com`, fill in name, email and use case, then Settings → API Keys → Testnet. The page describes no approval wait, and the key is shown once.
  - It would go in `web/.env.local` as a server-only `TRUSTLESS_WORK_API_KEY`. The React SDK wants it as `NEXT_PUBLIC_…`, so we'd skip the SDK and call the REST API from a Next route, keeping the key server-side.
  - Rate limit: 50 requests per 60 s.
- **Flow:** every write returns an **unsigned XDR**. The role's wallet signs it, then we submit through `POST /helper/send-transaction {signedXdr}`. This is the same pattern as our live Gaian flow (server builds, client signs unchanged).
  1. `POST /deployer/single-release`: creates a standalone escrow contract (roles, amount, platformFee, milestones, trustline `{address: issuer, symbol}`).
  2. `POST /escrow/single-release/fund-escrow {contractId, signer, amount}`. **Anyone** can fund.
  3. `change-milestone-status` by the service provider (marks it done), then `approve-milestone` by the approver.
  4. `POST /escrow/single-release/release-funds {contractId, releaseSigner}`.
  5. Optional: `dispute-escrow` / `resolve-dispute` by the dispute resolver.
- **Assets:** "any Stellar-issued asset". The trustline field takes an issuer plus a code, so **our StackUp test USDC should work**. Every participant must hold a trustline to it, and all our personas already do.
  - The mainnet protocol fee is 0.3%. The testnet fee is undocumented.
  - Docs spell the platform key both `plataformAddress` and `platformAddress`, so we'd check Swagger.

### How it fits StackUp: "tuition escrow"
A saver's vault unlocks, and they choose "Pay tuition".

- StackUp deploys a single-release escrow with these roles:
  - **receiver and service provider:** a "school" persona (we could reuse the existing `charity` key, or add a `school` key);
  - **approver and release signer:** the saver;
  - **dispute resolver:** admin;
  - **platformAddress:** admin, with a 0% fee.
- The saver funds it from the withdrawn vault USDC.
- The school marks "Semester 1 enrolled".
- The saver approves and releases. The proof page then shows the escrow contract and each step's tx hash.
- This matches StackUp's story: savings that leave the app go to the purpose they were saved for, under rules nobody can quietly break.

### Effort, risks, demo
- **Effort: 10–14 h.**
  - About 1 h: the user creates the API key, plus a smoke test with curl (deploy, fund, approve, release on testnet).
  - About 3 h: a server adapter, `lib/trustless-server.ts`, mirroring `gaian-server.ts` (key only in env, logs only method, path and status).
  - About 4–5 h: a "Pay tuition" flow on the vault detail page. It would withdraw, then deploy, then fund (signed through the existing tx-sheet `sendXdr`-style helper, submitted through the helper endpoint), with school and approver steps via persona switching.
  - About 2 h: an escrow card on Proof, with links to the Trustless Work escrow viewer.
  - About 2 h: docs and a screenshot.
  - **No contract change and no redeploy.**
- **Risks:**
  - It depends on a third-party API that is rate-limited, and the testnet service could be down during judging. A mock fallback like Gaian's would help.
  - The XDR comes from their server, so we should run the same pre-sign checks we added for Gaian (source = wallet, expected contract or function, amount). That's slightly harder for Soroban invocations than for classic payments.
  - The v1 docs vs the newer "v2" docs are unclear, so we'd check Swagger first.
  - The user must create the key; I won't.
- **Demo:**
  - Vault unlocked → "Pay tuition ₱… to Ateneo (demo school)" → escrow created and funded.
  - Switch to the school persona → "Mark enrolled".
  - Back to the saver → "Approve & release".
  - The school's balance goes up, and the Proof page lists the escrow contract on stellar.expert.

---

## Comparison

| | Reflector | Trustless Work | Passkey Kit |
|---|---|---|---|
| Testnet ready | Yes. 3 live feeds, verified today | Yes, dev API | Yes, but the repo is archived and has moved |
| Needs a key or service | None (read-only RPC) | API key (user creates it) | Relayer key, plus an allowlist of our contracts |
| Contract change or redeploy | No (web-only) | No | No contract change, but tx-sheet is rewired |
| Effort | 4–6 h | 10–14 h | 16–24 h |
| Risk | Low; PHP/VND not covered | Medium; third-party API uptime | High |
| Demo value | Medium (real prices, oracle line on Spend) | High (new user story: savings → tuition) | High, if it works |

## Recommendation: Reflector + Trustless Work

1. **Reflector first (day 1).**
   - It's cheap, has no keys, and nothing it touches can break.
   - It honestly upgrades rates we currently hard-code (XLM, USDC peg, EUR, CHF).
   - We'll be explicit in the README and UI that PHP and VND stay demo rates, because Reflector's testnet FX feed doesn't carry them.
2. **Trustless Work second (days 2–4).**
   - It adds a feature that fits the product story, and needs no contract redeploy.
   - It reuses our "server builds unsigned XDR, client signs" pattern from Gaian.
3. **Skip Passkey Kit for this deadline.**
   - It has the best wow factor but the highest risk.
   - It touches every signing path and needs a third-party sponsor allowlist that resets with every redeploy.
   - The upstream repo moved in July.
   - We can list it as "next" in the README.

### Decisions
- Both picks are approved, in this order: Reflector, then Trustless Work. Passkey Kit is skipped.
- Reflector is **web-only**: no contract change and no redeploy.
- Trustless Work gets a **new `school` persona**, the fictional *Sampaguita Demo College*. It appears in the persona switcher, but not in circle member, guardian or certificate lists.
- The user put the testnet `TRUSTLESS_WORK_API_KEY` in `web/.env.local`.

---

## 4. Trustless Work: build plan and findings

### Flow (as built)

- **Safe Pay.** First built as "Tuition", then generalised: the payer picks a purpose (Tuition, Rent / deposit, Home repair, Purchase, Other) that prefills the one milestone, and picks the payee: the school persona (default), another saver persona, or any Stellar address with a Circle testnet USDC trustline. Engagement ids are `stackup-safepay-<purpose>-<ms>`; older `stackup-tuition-…` escrows still show up. `/tuition` redirects to `/safe-pay`.

- **API:** Trustless Work's **v1 testnet API** at `https://dev.api.trustlesswork.com`, which is where the key works. Its live Swagger spec is at `/docs-json`. The docs mix v1 and v2 (`beta.api…`), with different paths and field names; v1 is what we use.
- **Escrow:** single-release, one milestone ("Semester 1 enrolment confirmed").
  - Payload: `roles` is an **object** (`approver`, `serviceProvider`, `platformAddress`, `releaseSigner`, `disputeResolver`, `receiver`).
  - `trustline` is an **object** `{ address: <issuer G…>, symbol: "USDC" }`. An array fails with "Issuer cannot be null", and a SAC address fails with "Issuer is invalid".
  - Amounts are plain decimal USDC: 1 means 1 USDC, 10,000,000 stroops on-chain.
- **Roles:**
  - approver and release signer: the payer;
  - service provider and receiver: `school`;
  - platform and dispute resolver: `admin`, with platform fee 0.
- **Steps:** each step is `POST` build → our server checks the unsigned XDR → the persona or wallet signs → our server re-checks → `POST /helper/send-transaction`. The deploy's response carries the new `contractId`.
  - Deploy goes through Trustless Work's deployer `CDHBR6…R37D` (`tw_new_single_release_escrow`). Each escrow is its own contract.
  - Contract calls: `fund_escrow(signer, escrow, amount)`, `change_milestone_status(index, status, evidence, service_provider)`, `approve_milestone(index, approver)`, `release_funds(release_signer, trustless_work_address)`.
- **Demo clicks:**
  1. Alice: **Pay tuition** (swap XLM → Circle USDC if needed, deploy, fund).
  2. School: **Confirm enrolment**.
  3. Alice: **Approve & release**.

  The vault page links to it with a note that it's paid from the wallet. Home shows whose turn it is.
- **If Trustless Work is down:**
  - 10 s timeouts;
  - a banner on `/tuition`, with new steps disabled;
  - the rest of the app is unaffected;
  - the order is create, then fund, so a failed create moves no money;
  - an unfunded escrow offers **Fund escrow** again.

### Findings

1. **The fee wallet needs a trustline, so custom tokens can't be released.** `release_funds` pays Trustless Work's **0.3% protocol fee** (testnet too) to `trustless_work_address`, a wallet the API fills in.
   - Their fee wallets, for example `GA6KH5…CK7G` and `GACFPW…WZ3U`, only trust Circle USDC, EURC and one other USDC.
   - An escrow in **StackUp's own test USDC** deploys, funds and approves, but release always fails. The contract returns `Error(Contract, #13)`, and the API reports it as "Escrow already in dispute", which is misleading.
   - Simulating the same release with a fee address that *does* hold our token succeeds.
   - The first smoke-test escrow is stuck this way with 1 StackUp test USDC (no value): [`CA3Q5QS6TJCH5LKOS6YI4PE33HGDYFWIBQXBVVSBI3BN6GTJT4QISPWB`](https://stellar.expert/explorer/testnet/contract/CA3Q5QS6TJCH5LKOS6YI4PE33HGDYFWIBQXBVVSBI3BN6GTJT4QISPWB).
   - **Decision:** escrows use **Circle's testnet USDC**, paid from the wallet (not vault savings), with a one-transaction XLM → Circle USDC top-up.
2. **Every role needs a Circle USDC trustline.** The deploy endpoint checks every role's wallet in parallel for a trustline to Circle's testnet USDC, whatever issuer the escrow uses. So the reported role is random ("receiver", "platformAddress" …). `setup.sh` now adds empty Circle USDC trustlines to all personas, the school and admin.
3. **The fee is 0.3% on release:** 1 USDC → 0.997 to the receiver and 0.003 to Trustless Work. It's shown in the UI before paying and after release.
4. **Proof (smoke test, Circle testnet USDC):**
   - escrow [`CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q`](https://stellar.expert/explorer/testnet/contract/CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q)
   - release [`4d2fe1ab7ff10d315a627a710472cd47e4b0fb3cb0a1990d852136f968fb33d5`](https://stellar.expert/explorer/testnet/tx/4d2fe1ab7ff10d315a627a710472cd47e4b0fb3cb0a1990d852136f968fb33d5)
   - A browser run through the UI (2 USDC → 1.994 / 0.006): escrow [`CBYEWY…YE73`](https://stellar.expert/explorer/testnet/contract/CBYEWY4CGB6NAJWSMN4RBZMY5HPCTECCVKZHED4MH35ES6EL7XGLYE73).
5. **Stellar SDK 17** exposes operations as plain XDR objects: `op.func.invokeContract.{contractAddress, functionName, args}`, and `tx.hash()` is a byte array. The checks use those.
