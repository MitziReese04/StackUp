# Gaian live mode (design)

Status: **implemented** on `feat/gaian-live` (not yet committed). The decisions in §9 were answered; the sandbox findings are below and replace the open questions in §2.

## 0. Sandbox findings (2026-12-14)

- **Network:** chainId 148 is **Stellar testnet** in the sandbox. The order transaction's sequence number is Alice's testnet sequence + 1. Her account doesn't exist on mainnet, and neither do the deposit account or the issuer.
- **Asset:** `tokenAddress` = `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, which is **Circle's testnet USDC**. It is not StackUp's test USDC. Amounts use 7 decimals (`settlementAmountBaseUnits` 98818059 = 9.8818059).
- **Quote:** `amount` is **fiat**. 250000 VND came back as `settlementAmount` 9.8818059 USDC (rate 25805, fee $0.19 minimum).
- **Order XDR, `sourceAsset: "USDC"`:** source is the user's account; one `payment` of 9.8818059 USDC (Circle) to the shared deposit account `GCE3JK…RUD`; `MEMO_TEXT` is the order's `memo` (12 hex characters); fee 100; `maxTime` = `expiresAt`.
- **Order XDR, `sourceAsset: "XLM"`:** one `pathPaymentStrictReceive`, sending XLM (`sendMax` ≈ 4.20) and delivering exactly 9.8818059 USDC. The testnet exchange has liquidity at about 0.43 XLM per USDC.
- **Users:** `GET /api/v2/users/wallet/{address}` finds a user by wallet, so StackUp stores no mapping. Create Wallet accepts `chain: "stellar"`.
- **KYC:** sandbox KYC with fictitious passport data returns **APPROVED** immediately. Market access (PH, VN and the rest) turns APPROVED about a minute later. A quote can succeed before that.

Sources: developer.gaian.network v2 (introduction, concepts, authentication, QR payments guide, supported countries, errors), plus the API reference for Create User, Create Wallet, Submit KYC, KYC link, Market Access, Parse QR, Create Quote, Place Order, Verify Order and Order Status.

## 1. What the docs settle

| Question | Answer from the docs |
|---|---|
| Stellar chainId | **148** (the full list is 1, 10, 56, 137, 8453, 42161, 101 Solana, 148 Stellar). Stellar "settles in USDC only". |
| `encodedTransaction` | **Unsigned base64 XDR** on Stellar, for the payer to sign and broadcast. It is returned by **Place Order**, not Quote. The introduction diagram disagrees, but the schema is clear. |
| Memo | Place Order returns `memo`, and the same text is already set as `MEMO_TEXT` inside the XDR. All Stellar orders share **one** deposit address, so a payment without the memo can't be matched. |
| Expiry | The XDR is only valid until `expiresAt` (`tx_too_late` after that), and then verify returns `failed / ORDER_EXPIRED`. Quotes last 120 s and can be used once. |
| Payer | The quote takes `fromAddress` (the G… account), so the XDR's source is the user's account. |
| Asset | Place Order returns `tokenAddress` as `code:issuer` on Stellar, and `settlementAmount` (string) plus `settlementAmountBaseUnits`. |
| Users | `POST /api/v2/users` has no body and returns `userId`. `POST /users/{id}/wallets` takes `{address, chain}` and returns 409 if the address is already linked under our tenant. |
| KYC | Either `POST /users/{id}/kyc` (12 required fields, data sent directly, async status `PROCESSING`…) or `POST /users/{id}/kyc-url`, which returns a hosted Didit link. |
| Eligibility | `GET /users/{id}/markets` gives `APPROVED / PENDING / NOT_STARTED / REJECTED` for each of VN, PH, BR, TH, AR, PE, ID, CO. Check **market access**, not KYC status, before a quote. |
| Order status | 0 pending, 1 awaiting_deposit, 2 payment_received, 3 queued, 4 processing; terminal states are **10 completed, 20 failed, 21 cancelled, 22 expired**; 99 unknown. |
| Verify | Returns HTTP 200 with its own status: `0 pending` (send the same hash again), `1 verified`, `2 failed` plus a `reasonCode`. |
| Errors | Payment endpoints return `{success:false, error:{code, message}}`. User/KYC endpoints return `{message}`. Auth failures are 401 `Signature verification failed`. |

## 2. What the docs don't settle (check with the first sandbox calls)

1. **Which Stellar network chainId 148 uses in the sandbox (testnet or mainnet), and which USDC issuer.** This is the biggest risk.
   - Our USDC is a test token issued by our own admin account. Gaian will certainly expect a different asset in `tokenAddress`: on testnet probably Circle's testnet USDC, on mainnet real USDC.
   - If the sandbox XDR uses the **mainnet** passphrase, we must not sign it, because that's real money. The persona signer already refuses non-testnet XDR. Live mode would then be "quote only".
2. **Units of `amount`** in Create Quote. The example 250000 equals the VND amount in the QR, so it is most likely fiat. I'll send the fiat amount and check `fiatAmount` in the response.
3. Whether the sandbox auto-approves KYC, and which `chain` string Create Wallet expects for Stellar (probably `"stellar"`).
4. Whether QR Ph codes work in the sandbox. The only documented sandbox QR is a VietQR test code.

The first sandbox run that answers 1–3 would be: create user → add wallet → (KYC) → quote → place order, **without signing**, then decode the XDR. **I will only make sandbox calls after your OK, and only once your key is in `.env.local`.**

## 3. Gap report: `web/lib/gaian-server.ts` today vs the docs

| Area | Today | Docs | Change |
|---|---|---|---|
| Auth headers | `x-api-key`, `x-timestamp`, `x-signature` | `X-Gaian-Key`, `X-Gaian-Timestamp`, `X-Gaian-Signature` (+ optional `X-Request-ID`) | rename |
| Timestamp | milliseconds | **seconds** | fix |
| Signed string | `ts + method + path + payload` | `apiKey + METHOD + path + query + body + timestamp` | fix the order; add apiKey and query |
| Body | `JSON.stringify(body)` as given | **canonical**: top-level keys sorted, compact, and the exact same string sent as the body; empty for GET | sign and send the same canonical string |
| Digest | hex | **base64url with `=` padding kept** (`base64` then `+→-`, `/→_`; not Node's `base64url`) | fix |
| Secret | optional | required | live mode refuses to start without key + secret |
| Base URL / paths | env-configurable, `/v2/quotes`, `/v2/orders`, `/confirm` | `https://sandbox.gaian.network` + `/api/v2/quote`, `/api/v2/orders`, `/api/v2/orders/{id}/verify`, `GET /api/v2/orders/{id}` | hard-code the paths; drop `GAIAN_PATH_*` |
| Quote request | `{qrString, fiatAmount, walletAddress}` | `{qrString, amount, chainId: 148, settlementCurrency: "USDC", userId, fromAddress}` | build the real body |
| Quote response | guesses (`totalInToken`, `fee`, `bank`) | `settlementAmount`, `exchangeRate`, `protocolFeeUsd` + `minimumFeeUsd` + `tenantFeeUsd`, `qrInfo.{beneficiaryName, bankName, accountNumber}`, `expiresAt` (ISO) | map exactly; the fee is shown in **USD**, not fiat |
| Order response | `settlementAddress`, `amountInToken` | `depositAddress`, `encodedTransaction`, `memo`, `tokenAddress`, `settlementAmount`, `expiresAt` | map exactly |
| Payment | **we build our own Soroban token transfer** to the settlement address | the user **signs Gaian's XDR** (classic payment with memo) | replace; see §5 |
| Confirm | `POST …/confirm {txHash}` | `POST …/verify {transactionHash}`, retried while status is 0 | fix |
| Status | string guesses | numeric codes, see §1 | map: 0–1 → pending, 2–4 → processing, 10 → completed, 20–22 → failed, 99 → processing |
| Errors | `json.message ?? json.error` | two envelopes plus codes | read `error.code`, and turn the common ones (`USER_NOT_ELIGIBLE`, `QR_INVALID`, `CONFLICT`, `ERR_KYC_REQUIRED`, limits) into friendly text |
| Users | none | user + wallet + market access needed before a quote | new; see §4 |

## 4. Gaian user per persona or wallet

- **Identity key:** the Stellar address. One Gaian user per address, with that address added as its wallet (`chain: "stellar"`).
- **Storage:** a small server-only JSON file, `web/.data/gaian-users.json` (gitignored), mapping `address → userId`.
  - If the file is lost, Create Wallet returns 409 for an address we already linked. In that case the quote can identify the user by `walletAddress` instead of `userId`, because the docs allow exactly one of the two.
- **New route `GET /api/gaian/account?address=`:** returns `{ linked, markets: { PH, VN } }`, from Market Access.
- **New route `POST /api/gaian/account`:** takes `{ address }`, creates the user and adds the wallet. It is idempotent.
- **KYC, two options (your call):**
  - **A. Personas: a one-off script, `scripts/gaian-onboard.mjs`.** It registers Alice/Bob/Carol/Dave in the **sandbox** with clearly fictitious KYC data (a passport type, so no images are needed), then prints market access. Nothing about KYC appears in the UI.
  - **B. Hosted link for everyone.** A new route, `POST /api/gaian/account/kyc-url`, returns the Didit link and the Spend page shows "Verify with Gaian". This is the only real option for connected wallets.
  - My suggestion: **A for personas, B for connected wallets.**
- **Abuse guard:** the routes have no login, so account creation only accepts persona addresses or the connected wallet's address, and is rate-limited per address. Proving wallet ownership with a signed message is out of scope for this batch; it goes on the trust page's known limits.

## 5. Signing `encodedTransaction` in our transaction sheet

- **Server, Place Order.** After Gaian answers, the server **decodes the XDR** and rejects the order unless all of these hold:
  - the network passphrase is **testnet**;
  - the source is the user's address;
  - there is one operation, a `payment` to `depositAddress` of `tokenAddress` for `settlementAmount` (or a `pathPaymentStrictReceive` if we ever allow XLM);
  - the memo equals `memo`;
  - the time bounds end at or before `expiresAt`.

  The browser then receives `{ orderId, xdr, memo, depositAddress, asset, amount, expiresAt }`.
- **Tx sheet: a new helper `h.sendXdr(xdr)` next to `h.send`.**
  - It moves the step indicator through Sign, Sending and Confirmed.
  - Personas sign through `/api/demo/sign`, which already checks testnet and the source account. Wallets sign through Stellar Wallets Kit.
  - The signed XDR is submitted to **Horizon**, because this is a classic transaction, not Soroban. It returns the hash.
  - The XDR is never modified, since changing the memo or fee would break matching.
- **Spend page flow:**
  1. Quote, with a 120 s countdown and a "Get a new quote" button when it runs out.
  2. Pay: Place Order → `sendXdr` → verify (the server retries while the status is 0).
  3. Poll order status, as today.
- **Funding source:**
  - The vault option needs a vault withdrawal first. That only works if Gaian's `tokenAddress` equals our test USDC, which is unlikely.
  - So in live mode the source is the **wallet only**, and the page shows the balance of the asset Gaian asks for, plus "Add trustline" if the account has none.
  - The vault → wallet → pay path stays in mock mode.

## 6. What stays in mock mode (the default)

- `GAIAN_MODE=mock` behaves exactly as today for users: sample QR Ph and VietQR codes, simulated bank payout, and the real testnet transfer of our test USDC to `gaian-settlement`.
- Internally, mock mode switches to the **same order shape**. The mock builds a classic testnet payment XDR (our USDC to `gaian-settlement`, with a memo) and goes through the same `sendXdr`/verify code. That gives one code path and lets mock exercise it.
- The sample QRs stay mock-only. In live mode the sample list is just the documented sandbox VietQR code; you can also scan or paste a real code.
- No Gaian user, KYC or market check happens in mock mode.

## 7. Environment variables

| Variable | Change |
|---|---|
| `GAIAN_MODE` | unchanged (`mock` default, `live`) |
| `GAIAN_API_KEY` | sent as `X-Gaian-Key` |
| `GAIAN_API_SECRET` | **required in live mode**; `setup.sh` now keeps it across runs ✅ |
| `GAIAN_BASE_URL` | defaults to `https://sandbox.gaian.network` |
| `GAIAN_CHAIN_ID` | new, default `148` |
| `GAIAN_PATH_QUOTE`, `GAIAN_PATH_ORDERS` | **removed**, because the paths are now known |

Secrets are read only in `gaian-server.ts` (`server-only`). They are never logged: the error handler logs the Gaian error code and request ID, never headers or the signed string. Nothing goes into the browser bundle.

## 8. Files touched (estimate)

- `web/lib/gaian-server.ts`: signer, canonical body, live adapter, XDR checks, user store, mock order shape.
- `web/lib/gaian.ts`: new types (order with `xdr`, account/markets).
- `web/app/api/gaian/*`:
  - `quote`: resolve the user and check market access.
  - `orders`: return the checked XDR.
  - `orders/[id]/verify`: renamed from `confirm`.
  - `orders/[id]`: status mapping.
  - new `account` and `account/kyc-url`.
- `web/components/tx-sheet.tsx`: `sendXdr`.
- `web/app/(app)/spend/page.tsx`: live states (not verified, pending, quote countdown, wallet-only source, sandbox VietQR).
- `scripts/gaian-onboard.mjs` (option A), `scripts/setup.sh` (done), `.gitignore` (`web/.data/`).
- README (Gaian section, env table, real-vs-mocked row), trust page (live mode limits).
- Tests: none in Rust, since this is web only. Lint and build. A small unit check for the signature against the docs' recipe, run with node, not committed.

## 9. Decisions needed

1. **KYC approach:** A + B as suggested, or only one of them?
2. **Sandbox calls:** OK to make the first discovery calls (create user, wallet, quote, place order, no signing) once your key is in `.env.local`, to settle §2?
3. **If the sandbox XDR turns out to be mainnet:** stop at "quote and order only, payment disabled", or something else?
4. **User store:** is a gitignored JSON file in `web/.data/` fine, or should it be in-memory only (re-link on every server restart)?
