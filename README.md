# StackUp

**Save together. Across borders. Less trust required.**

**🌐 Live site: [www.stackupsave.xyz](https://www.stackupsave.xyz)** · try the demo there with no wallet, or connect Freighter, xBull, Albedo or LOBSTR on testnet.

![The StackUp website at www.stackupsave.xyz](docs/screenshots/website-desktop.png)

### ▶️ Promo video

[![Play the StackUp promo video on YouTube](https://img.youtube.com/vi/B06Or8Wesrc/maxresdefault.jpg)](https://youtu.be/B06Or8Wesrc)

*Click the image to play the video on YouTube.*

StackUp runs savings circles (paluwagan / tontine / hui / ROSCA) and locked goal vaults as Soroban smart contracts on Stellar **testnet**.

- **Circles.** Friends in Manila, Zurich, Ho Chi Minh City and Dubai each put in USDC every round, and one member takes the whole pot. Every member posts collateral when they join. If someone misses a round, their collateral covers it automatically. If someone never joins, the creator can cancel and everyone who joined is refunded.
- **Poke and Barkada Garden.** Tap a member who hasn't paid to send a friendly preset reminder; it pops up the next time they open Home or a circle page. Each circle shares a plant that grows with every payment, wilts on an unpaid miss, and flowers when the circle finishes.
- **Paluwagan Simulator.** A one-minute game, no wallet needed, that shows what happens when someone takes the pot and stops paying.
- **Goal vaults.** You lock savings until a date. Family anywhere can top the vault up with a memo. Leaving early costs a penalty, which goes to a charity address. Guardians can approve a penalty-free emergency release, which covers one withdrawal.
- **Proof of Savings.** Every vault and member gets a public certificate, built only from on-chain state and events. There is no database.
- **Spend.** Scan a QR Ph or VietQR code and pay in pesos or đồng straight from your USDC, through the Gaian adapter (mock mode by default).
- **Safe Pay (escrow).** Pay for something big (tuition, a rent deposit, a home repair, a purchase) through a [Trustless Work](https://trustlesswork.com) escrow: the payee confirms they've done their part, then you release the money. It can only ever go to the payee, and only when you say so.

> ⚠️ **Testnet prototype. Unaudited. Not for real money.** The persona signing route refuses to run on any network except testnet.

### What's real vs mocked

| Part | Status | Details |
|---|---|---|
| Circle contract | **Real**, deployed on testnet | [`CAJBTG…OKCS`](https://stellar.expert/explorer/testnet/contract/CAJBTGTR2XC6XJLW5HZAJUFHRK4V5JHKR4PPDAIYED3V5NRSROGPOKCS) |
| Vault contract | **Real**, deployed on testnet | [`CC3EWY…K6DL`](https://stellar.expert/explorer/testnet/contract/CC3EWYNVHRBBSWI3PJ6PHOQ5G76YWHUMRQZ3HQ7MGZVWIHAW33M7K6DL) |
| USDC | **Test token** | A Stellar asset issued by the StackUp admin account ([`GCCOMV…3BAI`](https://stellar.expert/explorer/testnet/account/GCCOMVKEYEMQ55GIZD7H7OODU7IEY2XNNHZOWO4O4JXWCB2JAZHD3BAI)), wrapped as a Soroban token ([`CCS76I…AWIV`](https://stellar.expert/explorer/testnet/contract/CCS76IKFKVV5ZSYCSBO4LF2EPE5YMOMO3UE5XX2GRDIOXHKAJ5PHAWIV)). It is not Circle's USDC and has no real value. |
| Wallet signing | **Real** | Stellar Wallets Kit (Freighter, xBull, …) signs real testnet transactions. |
| Persona demo signer | **Demo shortcut** | `/api/demo/sign` signs as Alice, Bob, Carol, Dave or Admin with keys held on the server, so a demo needs no wallet. Testnet only. |
| Proof of Savings | **Real on-chain data** | Balances, deposits and member records are read from contract storage; history and charts come from contract events through Soroban RPC. There is no database. |
| Gaian (Spend) | **Mock by default** | In mock mode the on-chain transfer of StackUp test USDC is real but the bank payout is simulated. Live mode uses **Gaian's sandbox** on Stellar testnet: real API calls and real testnet payments, paid in XLM or Circle's testnet USDC. |
| Exchange rates | **Live for USD, EUR, CHF** · **demo for PHP, VND, AED** | USD, EUR and CHF come from **Reflector's price oracles** on Stellar testnet and show their source and age ("Reflector · 2 min ago"). Reflector has no PHP, VND or AED feed, so those are fixed rates labelled "demo rate". If Reflector can't be reached, every currency falls back to a labelled demo rate. |
| XLM fair-price check (Spend) | **Real oracle data** | When you pay a Gaian quote with XLM, Spend compares Reflector's XLM price with what Stellar's exchange would charge right now. |
| Safe Pay escrow | **Real**, Trustless Work testnet | Real Trustless Work escrow contracts on testnet, in **Circle's testnet USDC**, paid from the wallet (not vault savings). Trustless Work takes a **0.3% fee on release**. The school is a fictional demo persona. Proof: escrow [`CDDFQT…IZ2Q`](https://stellar.expert/explorer/testnet/contract/CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q), release [`4d2fe1…33d5`](https://stellar.expert/explorer/testnet/tx/4d2fe1ab7ff10d315a627a710472cd47e4b0fb3cb0a1990d852136f968fb33d5). |

These IDs are the reference deployment of the current contracts (17 December 2026). `setup.sh` gives each developer their own contracts and saves the addresses in `web/.env.local`, so yours will differ. The app's `/trust` page always links the live addresses.

### Stellar ecosystem tools

StackUp uses two of the "Build Your Bridge" ecosystem tools, **Reflector** and **Trustless Work**, plus Stellar Wallets Kit and Gaian.

| Tool | What StackUp uses it for |
|---|---|
| [Trustless Work](https://trustlesswork.com) | Safe Pay escrows (tuition, rent, repairs, purchases): single-release escrow contracts deployed, funded, approved and released through Trustless Work's testnet API, with every transaction checked by StackUp before signing. See [Tuition escrow](#tuition-escrow-trustless-work). |
| [Reflector](https://reflector.network) | Live USD, EUR and CHF rates, plus the XLM fair-price check on Spend. Read-only contract calls to the testnet CEX/DEX feed [`CCYOZJ…RN63`](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) and FX feed [`CCSSOH…NV4W`](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W). See [Exchange rates](#exchange-rates-reflector). |
| [Gaian](https://gaian.network) | Spend: pay QR Ph and VietQR merchants from USDC or XLM. See [Gaian adapter](#gaian-adapter). |
| [Stellar Wallets Kit](https://stellarwalletskit.dev) | *Connect wallet*: Freighter, xBull, Albedo, LOBSTR and others sign real testnet transactions. |

### How StackUp is different

Other Stellar savings projects, such as Chancha+, Vaquita, PigFi and RemitLend, each focus on part of the problem. StackUp combines four pieces in one app:

1. **A paluwagan circle** with collateral, debt tracking and repayment, enforced by a contract.
2. **Remittance straight into a locked goal**: family abroad sends USDC directly into a vault with a memo.
3. **Guardian-approved emergency access**: two of three guardians can unlock one penalty-free withdrawal.
4. **A verifiable savings record**: a public certificate anyone can check against the chain.

A certificate proves what the contracts recorded. It does not prove identity or creditworthiness.

### Fees and revenue

StackUp earns from three small fees. Each one is shown before anyone commits money, and each goes to StackUp's `treasury` testnet account (`NEXT_PUBLIC_TREASURY_ADDRESS`).

| Fee | Rate | How it's charged |
|---|---|---|
| **Circle payout fee** | 0.5% of each pot (`PAYOUT_FEE_BPS=50`) | Written into the circle contract at deploy (`__constructor(fee_bps, fee_to)`) and capped at 1% in code. Each circle copies the rate when it's created, so members see it before they join, and nobody can change it later: the contract still has no admin. `payout` takes it from the pot first, then settles debt and refills collateral. If the fee transfer fails, the fee is skipped, so it can never block a payout. A 200 USDC pot → 1 USDC fee, 199 USDC to the recipient. |
| **Safe Pay platform fee** | 0.5% on release | Trustless Work's platform fee: the escrow's platform address is the treasury and `platformFee` is 0.5, so Trustless Work sends it on release, next to its own 0.3%. 100 USDC in escrow → 99.20 to the payee, 0.50 to StackUp, 0.30 to Trustless Work. Escrows created before the fee keep 0%. |
| **Spend fee** | 0.5% | Mock mode: a second payment to the treasury in the same transaction as the merchant payment, so it's paid only if the payment is. Live mode: StackUp's share is Gaian's *tenant fee*, set in Gaian's partner dashboard; the quote shows it on its own line. |

Collateral, repayments, refunds, vault deposits and withdrawals carry no StackUp fee, and the vault's early-withdrawal penalty still goes to charity. Without `NEXT_PUBLIC_TREASURY_ADDRESS` (for example on a host not yet updated after `setup.sh`), new Safe Pay escrows and Spend payments carry no StackUp fee, and circles from a contract deployed before the fee show none.

---

## Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Contracts](#contracts)
- [The web app](#the-web-app)
- [Fees and revenue](#fees-and-revenue)
- [Gaian adapter](#gaian-adapter)
- [Exchange rates (Reflector)](#exchange-rates-reflector)
- [Safe Pay escrow (Trustless Work)](#safe-pay-escrow-trustless-work)
- [Design system — StackUp Green](#design-system--stackup-green)
- [Screenshots](#screenshots)
- [3-minute demo script](docs/demo-script.md) (separate doc)
- [Known limits](#known-limits)
- [Security notes](#security-notes)
- [Windows notes](#windows-notes)
- [Troubleshooting](#troubleshooting)

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js client)"]
    UI["Screens<br/>Home · Circles · Vaults · Send · Spend · Proof"]
    Kit["Stellar Wallets Kit<br/>(Freighter, xBull, …)"]
    Bind["Generated TS bindings<br/>lib/bindings/{circle,vault}"]
  end

  subgraph Server["Next.js route handlers (server only)"]
    Sign["/api/demo/sign<br/>persona keys from .env.local<br/>testnet-only guard"]
    Faucet["/api/demo/faucet<br/>mint test USDC"]
    Gaian["/api/gaian/*<br/>quote · orders · verify · account"]
    Rates["/api/rates<br/>oracle prices · XLM fair-price check"]
    SafePay["/api/safe-pay/*<br/>build · check · submit"]
  end

  subgraph Stellar["Stellar testnet"]
    RPC["Soroban RPC<br/>simulate · send · getEvents"]
    Circle["stackup-circle<br/>(Soroban)"]
    Vault["stackup-vault<br/>(Soroban)"]
    USDC["Test USDC<br/>(Stellar Asset Contract)"]
    Reflector["Reflector oracles<br/>CEX/DEX + FX feeds"]
    Escrow["Trustless Work escrows<br/>(one contract per payment)"]
  end

  GaianAPI["Gaian sandbox API<br/>(live mode)"]
  TWAPI["Trustless Work API<br/>(testnet)"]
  Mock["Mock adapter<br/>(GAIAN_MODE=mock)"]

  UI --> Bind -->|build + simulate tx| RPC
  UI -->|persona: XDR| Sign -->|signed XDR| UI
  UI -->|wallet: XDR| Kit -->|signed XDR| UI
  UI -->|send signed tx| RPC
  RPC --> Circle & Vault
  Circle & Vault -->|token::Client transfer| USDC
  UI -->|Proof pages: state + events| RPC
  UI --> Gaian
  Gaian --> GaianAPI
  Gaian --> Mock
  Gaian -->|verify payment tx| RPC
  UI --> Rates
  Rates -->|simulate lastprice, read-only| RPC
  RPC --> Reflector
  UI -->|sign checked XDR| SafePay
  SafePay --> TWAPI -->|deploy · fund · approve · release| Escrow
  SafePay -->|get_escrow, read-only| RPC
```

**How a transaction flows:**

1. The browser builds the transaction from the generated bindings and simulates it.
2. It is signed in one of two ways:
   - by the connected wallet, or
   - in demo persona mode, by `/api/demo/sign`. The browser sends the XDR plus a persona name, and the server signs with a key it holds.
3. The browser submits the signed transaction and polls until it confirms.

Raw XDR and stack traces never reach the user. Every error goes through `lib/errors.ts` and comes out as a plain-language message.

**Where history comes from:**

- The contracts emit typed `#[contractevent]`s on every state change.
- The Activity feeds, savings chart and Proof pages read those events with `getEvents` on the Soroban RPC. `lib/events.ts` decodes every event of both contracts; `lib/activity.ts` turns them into friendly feed rows (for example "Bob joined Barkada Circle · 50 USDC collateral locked"). Runs of joins to the same circle are merged into one row, and long feeds show the newest entries with a *Show all* toggle.
- The RPC node keeps roughly 7 days of events and only scans a limited ledger range per request. `lib/events.ts` therefore queries in parallel 8,000-ledger windows, starting from `NEXT_PUBLIC_START_LEDGER` (written by `setup.sh` at deploy time).
- Balances, members, deposits and payouts are read straight from contract storage, so they never expire.

**Repository layout:**

```
contracts/
  circle/   stackup-circle — savings circles (src/lib.rs, src/test.rs)
  vault/    stackup-vault  — goal vaults   (src/lib.rs, src/test.rs)
scripts/
  _common.sh       shared helpers (testnet-only guard)
  setup.sh         identities → build → deploy → USDC → bindings → web/.env.local
  seed-demo.sh     the "Barkada Circle" + "Alice's Tuition" demo data
  seed-clean.sh    fresh contracts only: one finished circle, one ongoing circle, one vault
  fix-bindings.mjs strips .js import suffixes from generated bindings
web/
  app/(marketing)  landing page, how it works, simulator, trust, about, FAQ
  app/(app)        home, circles, vaults, send, spend, proof
  app/api          demo signer, faucet, Gaian route handlers
  components/      UI kit, circle ring, poke pop-up, garden, simulator, tx sheet, certificate, …
  lib/             stellar, events, queries, actions, gaian, bindings, …
```

---

## Prerequisites

| Tool | Version used | Install |
|---|---|---|
| Rust | 1.100+ with the `wasm32v1-none` target | `rustup target add wasm32v1-none` |
| Stellar CLI | 30.x | <https://developers.stellar.org/docs/tools/cli/install-cli> |
| Node.js | 20+ (npm 10+) | <https://nodejs.org> |
| bash + curl | any (macOS's built-in bash 3.2 works) | macOS/Linux built-in; Git Bash on Windows |

---

## Quick start

```bash
# 1. Contracts: unit tests (39 tests)
cd contracts && cargo test && cd ..

# 2. Testnet: identities, deploy, test USDC, bindings, web/.env.local
bash scripts/setup.sh

# 3. Demo data (run this right before you present: see the demo script)
bash scripts/seed-demo.sh     # or seed-clean.sh on fresh contracts, to also show a finished circle

# 4. Web app
cd web
npm run dev            # http://localhost:3000
# or: npm run build && npm start
```

**`setup.sh`** is idempotent. Run it again and it reuses the deployed contracts and the USDC asset, and tops every persona back up to 10,000 USDC.

- `REDEPLOY=1 bash scripts/setup.sh` deploys fresh contracts.
- These Stellar CLI identities are created on first run:
  - `admin`, the USDC issuer
  - the four personas: `alice`, `bob`, `carol`, `dave`
  - `school`, the fictional *Sampaguita Demo College*, the default payee for Safe Pay escrows
  - `charity`, which receives early-withdrawal penalties
  - `gaian-settlement`, which receives Spend payments in mock mode

  All of them are funded through Friendbot.

**`seed-demo.sh`** creates a new circle and vault every time it runs. Tune its timing with:

- `CIRCLE_PERIOD_SECS`: round length, default `60`.
- `VAULT_LOCK_SECS`: time until the vault unlocks, default `180`.

**`seed-clean.sh`** seeds freshly deployed contracts with one finished circle ("Office Paluwagan", everyone on time), one ongoing circle ("Barkada Circle") and one "Alice's Tuition 🎓" vault. It refuses to run if the circle contract already has circles, unless you set `FORCE=1`. It takes the same timing settings; `OFFICE_PERIOD_SECS` (default `3600`) sets the finished circle's round length.

**Checks:**

```bash
cd contracts && cargo test                     # 39 passed (30 circle + 9 vault)
cd web && npm run lint && npm run build        # 0 errors
```

---

## Environment variables

`setup.sh` writes `web/.env.local`. You only need to edit it for Gaian live mode and for Safe Pay (`TRUSTLESS_WORK_API_KEY`). The circle payout fee is set when `setup.sh` deploys the contract: `PAYOUT_FEE_BPS=100 REDEPLOY=1 bash scripts/setup.sh` (0–100 basis points; default 50 = 0.5%).

| Variable | Exposed to browser | Purpose |
|---|---|---|
| `NEXT_PUBLIC_NETWORK`, `NEXT_PUBLIC_NETWORK_PASSPHRASE` | yes | Always testnet |
| `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_HORIZON_URL` | yes | Soroban RPC and Horizon endpoints |
| `NEXT_PUBLIC_CIRCLE_CONTRACT_ID`, `NEXT_PUBLIC_VAULT_CONTRACT_ID` | yes | Deployed contracts |
| `NEXT_PUBLIC_TOKEN_CONTRACT_ID`, `NEXT_PUBLIC_TOKEN_CODE`, `NEXT_PUBLIC_TOKEN_ISSUER` | yes | Test USDC (SAC) |
| `NEXT_PUBLIC_START_LEDGER` | yes | First ledger to scan for events (`0` = the RPC's whole retention window) |
| `NEXT_PUBLIC_CHARITY_ADDRESS`, `NEXT_PUBLIC_GAIAN_SETTLEMENT_ADDRESS` | yes | Penalty recipient and mock-mode settlement |
| `NEXT_PUBLIC_TREASURY_ADDRESS` | yes | StackUp's treasury: receives the payout, Safe Pay and Spend fees (see [Fees and revenue](#fees-and-revenue)) |
| `NEXT_PUBLIC_PERSONA_{ADMIN,ALICE,BOB,CAROL,DAVE,SCHOOL}` | yes | Public addresses only |
| `DEMO_SECRET_{ADMIN,ALICE,BOB,CAROL,DAVE,SCHOOL}` | **no** | Persona secret keys, read only by `/api/demo/*` (and `scripts/trustless-smoke.mjs`) |
| `GAIAN_MODE` | **no** | `mock` (default) or `live` |
| `GAIAN_API_KEY`, `GAIAN_API_SECRET` | **no** | Live-mode credentials (both required). `setup.sh` keeps them when it rewrites the file. |
| `GAIAN_BASE_URL` | **no** | Defaults to `https://sandbox.gaian.network`. Payments are refused for any other host. |
| `GAIAN_CHAIN_ID`, `GAIAN_STELLAR_USDC` | **no** | Optional overrides: Stellar chain id (`148`) and the USDC Gaian settles in (Circle testnet USDC) |
| `TRUSTLESS_WORK_API_KEY` | **no** | Trustless Work **testnet** API key (request one at [dapp.trustlesswork.com](https://dapp.trustlesswork.com), Settings → API Keys → Testnet). Without it the Safe Pay page explains it isn't set up. `setup.sh` keeps it when it rewrites the file. |

`.env.local` is gitignored. Never commit it.

---

## Contracts

The shared rules for both contracts:

- **Authorization:** every user action calls `require_auth()`.
- **Validation and errors:** inputs are validated, and failures are typed `#[contracterror]` codes.
- **Storage:**
  - Records live in persistent `DataKey` storage. Each touch extends the TTL to 60 days (threshold: 30 days).
  - Counters live in instance storage.
- **Money:** amounts are `i128` in 7-decimal stroops, with no floating point. Transfers go through `token::Client`.
- **Events:** every state change emits a `#[contractevent]`.

### `stackup-circle`

| Function | Auth | What it does |
|---|---|---|
| `__constructor(fee_bps, fee_to)` | — (deploy only) | Fixes StackUp's payout fee for every circle in this contract: `fee_bps` of each pot (at most 100 = 1%, otherwise `InvalidFee`) to `fee_to`. Runs once; there is no function to change it. |
| `create_circle(creator, token, name, contribution, period_secs, members) -> u32` | creator | Creates a *Forming* circle. The creator must be in `members` (2–12, unique), otherwise `CreatorNotMember`. Requires `contribution > 0`, `period_secs ≥ 30` and `name` of 1–48 chars. The member order is the payout order. The circle copies the contract's fee (`fee_bps`, `fee_to`). |
| `join(circle_id, member)` | member | Locks collateral equal to **one contribution**. Once everyone has joined, the circle becomes *Active* and round 1's deadline starts. |
| `contribute(circle_id, member)` | member | Pays this round's contribution into the pot. It is *on time* if made before the deadline, otherwise *late*. Late payments are still accepted until payout. |
| `payout(circle_id)` | anyone | Allowed once everyone has paid, or after the deadline. Anyone who hasn't paid is covered from their collateral and marked **defaulted**; whatever collateral can't cover becomes their **debt**, and the round records its real pot and shortfall. StackUp's fee comes off the pot first (recorded as `fee`). The rest first pays off the recipient's own debt (into the circle's shortfall pool), then refills their collateral to one contribution; they receive the rest. After the last round the circle is *Finished*. |
| `claim_collateral(circle_id, member) -> i128` | member | After *Finished*, for members with no debt (`OutstandingDebt` otherwise): returns remaining collateral plus a pro-rata share of the shortfall pool for members whose pots were short. Can be called again if late repayments grow the pool. |
| `repay(circle_id, member) -> i128` | member | Pays off all debt into the shortfall pool and, while *Active*, tops collateral back up to one contribution (`NothingToRepay` if there's nothing to pay). |
| `cancel_circle(circle_id, caller) -> u32` | creator | Only while *Forming*, only by the creator (`NotCreator` otherwise). Refunds the collateral of every member who joined, sets the status to *Cancelled* and returns how many members were refunded. Use it when someone never joins. |
| `claim_held(circle_id, member) -> i128` | member | Collects a pot or refund that couldn't be delivered (`NothingHeld` if there is none). If the token refuses a transfer during `payout` or `cancel_circle` (frozen account, missing trustline), the money is set aside as the member's `held` balance, so one account can't block the circle. Works in any status. |
| `nudge(circle_id, from, to, message)` | from | A friendly poke ("kalabit"). Only while *Active*, between members, and only if `to` hasn't paid the current round. Each member can nudge each other member once per round. `message` is the index (0–3) of a preset text in `web/lib/poke.ts`; there is no free text because events are public. Moves no money. |
| `get_circle`, `get_member`, `get_payouts`, `circles_of`, `circle_count`, `get_fee` | — | Views. |

**Events:** `circle_created`, `joined`, `circle_started`, `contributed` (with an `on_time` flag), `payout`, `defaulted`, `collateral_claimed`, `circle_finished`, `collateral_refunded` (one per refunded member), `circle_cancelled`, `debt_settled`, `collateral_refilled`, `repaid`, `shortfall_claimed`, `nudged`, `funds_held`, `held_claimed`. `defaulted` carries `covered` and `uncovered`; `payout` carries what was paid to the recipient, or set aside for them if a `funds_held` event comes with it (`amount`), the gross `pot`, the `shortfall` and StackUp's `fee`.

**Statuses:** `0` Forming · `1` Active · `2` Finished · `3` Cancelled.

**Errors:** `1` CircleNotFound · `2` InvalidMemberCount · `3` DuplicateMember · `4` InvalidAmount · `5` InvalidPeriod · `6` InvalidName · `7` NotMember · `8` AlreadyJoined · `9` NotForming · `10` NotActive · `11` NotJoined · `12` AlreadyPaid · `13` RoundNotOver · `14` NotFinished · `15` MemberDefaulted · `16` AlreadyClaimed · `17` NothingToClaim · `18` NotCreator · `19` CreatorNotMember · `20` NothingToRepay · `21` OutstandingDebt · `22` CannotNudgeSelf · `23` AlreadyNudged · `24` InvalidMessage · `25` NothingHeld · `26` InvalidFee. (`15` is no longer emitted: debt, not default history, now blocks claims.)

**Debts and shortfalls.** The contract keeps `token balance = unclaimed collateral + this round's pot + shortfall pool + held money` at all times (the fee leaves the contract at payout); the default-handling tests check it after every step. A one-time covered miss ends at net zero for the member (their own pot refills the collateral) but stays on their public record. Full design and worked examples: [docs/design/default-handling.md](docs/design/default-handling.md).

### `stackup-vault`

| Function | Auth | What it does |
|---|---|---|
| `create_vault(owner, token, name, icon, target, unlock_time, guardians, threshold, penalty_bps, penalty_to) -> u32` | owner | Requires a future `unlock_time`. Up to 5 unique guardians, none of them the owner. `1 ≤ threshold ≤ guardians` when there are guardians. `penalty_bps ≤ 5000`. |
| `deposit(vault_id, from, amount, memo)` | from | **Anyone** can deposit. The memo is 64 chars or fewer and is stored on-chain with the depositor and the time. |
| `withdraw(vault_id, amount)` | owner | After `unlock_time`, or before it once guardians approved an emergency. Using the emergency consumes it: the approval, request, reason and approvals reset, so one approval = one penalty-free withdrawal. |
| `early_withdraw(vault_id, amount) -> penalty` | owner | Before unlock, `penalty_bps` of the amount goes to `penalty_to`. The penalty is 0 if the vault is unlocked or an emergency has been approved; using an approved emergency before unlock consumes it, as in `withdraw`. |
| `request_emergency(vault_id, reason)` | owner | Asks the guardians for a penalty-free release (reason ≤ 120 chars). Asking again replaces the request and clears earlier approvals. |
| `approve_emergency(vault_id, guardian)` / `revoke_emergency(vault_id, guardian)` | guardian | Approving requires an open emergency request (`EmergencyNotRequested` otherwise). Once approvals reach `threshold`, the emergency is approved. |
| `get_vault`, `get_deposits(vault_id, start, limit)`, `vaults_of`, `vaults_funded_by`, `vault_count` | — | Views. |

**Events:** `vault_created`, `deposited`, `withdrawn`, `early_withdrawn`, `emergency_requested`, `emergency_approved`, `emergency_revoked`.

**Errors:** `1` VaultNotFound · `2` InvalidAmount · `3` InvalidUnlockTime · `4` InvalidPenalty · `5` InvalidGuardians · `6` InvalidThreshold · `7` InvalidName · `8` MemoTooLong · `9` InsufficientBalance · `10` VaultLocked · `11` NotGuardian · `12` AlreadyApproved · `13` NotApproved · `14` EmergencyAlreadyApproved · `15` NoGuardians · `16` ReasonTooLong · `17` EmergencyNotRequested.

### Tests

39 unit tests: 30 for the circle contract (`contracts/circle/src/test.rs`) and 9 for the vault contract (`contracts/vault/src/test.rs`).

| # | Test | Contract |
|---|---|---|
| 1 | `full_circle_no_defaults`: every member receives the pot once and all collateral is returned | circle |
| 2 | `missed_payment_is_covered_by_collateral`: the recipient still gets the full pot; the missed member's own pot later refills their collateral, so they end at net 0 | circle |
| 3 | `late_contribution_counts_as_late`: a contribution after the deadline counts as late | circle |
| 4 | `payout_before_deadline_requires_everyone` | circle |
| 5 | `invalid_inputs_and_errors`: invalid inputs return typed errors | circle |
| 6 | `actions_require_member_auth`: actions fail without the member's signature | circle |
| 7 | `cancel_refunds_everyone_who_joined`: cancelling a forming circle refunds everyone who joined and closes it | circle |
| 8 | `cancel_with_nobody_joined`: works and refunds nothing | circle |
| 9 | `only_creator_can_cancel`: only the creator, and only with their signature | circle |
| 10 | `cannot_cancel_once_active` | circle |
| 11 | `creator_must_be_a_member` | circle |
| 12 | `default_after_payout_with_collateral_exhausted`: misses after receiving become debt, later pots are recorded as short, claims are blocked until the debt is repaid, then short members are made whole | circle |
| 13 | `multiple_defaults_in_one_round`: two misses in one round: one covered, one uncovered; the recipient's pot settles their debt and refills collateral | circle |
| 14 | `own_round_miss_is_refilled`: missing your own round: collateral covers it, then your pot refills it | circle |
| 15 | `repay_settles_debt_and_refills_collateral`: repay while active pays debt and refills collateral; `NothingToRepay`; signature required | circle |
| 16 | `recipient_pot_settles_debt_then_refills`: pot → debt → collateral → recipient, in that order | circle |
| 17 | `pot_smaller_than_debt_pays_nothing`: a recipient whose debt exceeds their pot receives nothing | circle |
| 18 | `shortfall_shared_pro_rata`: repaid shortfall goes to short members; claim order doesn't matter | circle |
| 19 | `partial_recovery_is_split_by_shortfall`: when only part of the shortfall is recovered, it's split by how short each pot was; only rounding dust stays | circle |
| 20 | `no_double_counting`: no double payouts, claims or repays; pool = received − claimed | circle |
| 21 | `conservation_across_full_circle`: balance = collateral + pot + pool after every step; nothing created or lost | circle |
| 22 | `deposits_and_withdraw_after_unlock`: deposits from several people, then a withdrawal after unlock | vault |
| 23 | `early_withdraw_pays_penalty`: the penalty goes to the charity address | vault |
| 24 | `guardian_emergency_two_of_three`: 2-of-3 approval unlocks one penalty-free withdrawal, then the vault locks again; revoke works | vault |
| 25 | `invalid_inputs`: invalid inputs return typed errors | vault |
| 26 | `actions_require_auth`: actions fail without the right signer | vault |
| 27 | `approve_requires_emergency_request`: guardians can't approve an emergency the owner never requested | vault |
| 28 | `emergency_covers_one_early_withdraw`: one approval covers exactly one early withdrawal; a new request needs fresh approvals | vault |
| 29 | `withdraw_after_unlock_keeps_emergency_state`: after unlock, withdrawals don't consume an approved emergency | vault |
| 30 | `nudge_once_per_round_until_paid`: one poke per sender and target each round; not once they've paid | circle |
| 31 | `nudge_rejects_invalid_calls`: outsiders, yourself, unknown messages, inactive circles, missing signature | circle |
| 32 | `undeliverable_pot_is_held_and_circle_continues`: a frozen recipient's pot is set aside, the circle finishes, they collect it once | circle |
| 33 | `undeliverable_refund_does_not_block_cancel`: everyone else is refunded; the frozen member collects later | circle |
| 34 | `claim_held_needs_the_members_signature` | circle |
| 35 | `new_request_clears_earlier_approvals`: changing the reason starts the guardian vote again | vault |
| 36 | `payout_fee_goes_to_the_treasury`: a 0.5% circle sends 1 USDC of a 200 USDC pot to the treasury; the fee is not a shortfall | circle |
| 37 | `payout_fee_is_taken_before_debt_and_refill`: pot → fee → debt → collateral → recipient | circle |
| 38 | `payout_fee_above_one_percent_is_rejected_at_deploy` | circle |
| 39 | `failed_fee_transfer_never_blocks_the_payout`: a frozen treasury means no fee, never a stuck circle | circle |

---

## The web app

The app runs on Next.js 16 (App Router, Turbopack, Cache Components), React 19, Tailwind v4, Framer Motion, React Query and Zustand.

| Route | Screen |
|---|---|
| `/` | Marketing home: hero, live testnet stats, the problem, the four products, a circle payout calculator, remittances, the top questions |
| `/how-it-works` | Every circle and vault rule in plain words, the Gaian flow, and a contract-function reference for developers |
| `/simulator` | Paluwagan Simulator: a one-minute guessing game about a four-person circle where someone stops paying. Runs in the browser with the circle contract's rules (`web/lib/simulator.ts`); no wallet, chain or money |
| `/faq` | All questions by topic (`web/components/site/faq-items.tsx`). Every answer has its own link, e.g. `/faq#poke` |
| `/trust` | What the contracts guarantee, the live contract addresses with stellar.expert links, the test suite, and known limits |
| `/about` | The savings traditions StackUp builds on, its principles, and "Try as …" buttons for each demo persona |
| `/home` | Total saved (in your currency), savings chart, your circles and vaults, activity: your money plus milestones of your circles (created, joined, started, finished, cancelled) and guardian requests; alerts to pay, pay out, repay debt and claim |
| `/circles`, `/circles/new`, `/circles/[id]` | Circle list; poke members who haven't paid, with a pop-up for whoever was poked; the Barkada Garden; 3-step create wizard (drag to reorder payout order); live circle ring with countdown, contribute / payout / claim (collateral plus any shortfall share), repay or top up collateral with a confirm step, debt and short pots shown per member and per round, cancel while forming (creator), Activity tab with the circle's full event history |
| `/vaults`, `/vaults/new`, `/vaults/[id]` | Vault list; create wizard (target, unlock, guardians, penalty); progress ring with 25/50/75/100% milestone markers (with USDC amounts) and a one-time celebration when the goal is reached, memo wall, withdraw / early withdraw / emergency, vault history (withdrawals, emergency requests, approvals and revokes), *Share with family* panel with QR code and link (`/vaults/[id]#share`) |
| `/send`, `/send/[vaultId]` | Top up anyone's vault with a memo, with the amount shown in local currency. If your only vaults are your own, it explains why and links to each vault's share panel |
| `/spend` | Scan a QR Ph / VietQR code (camera or sample), get a quote, pay from USDC (or XLM in live mode, with a Reflector fair-price check), track the order |
| `/safe-pay` | Pay into a Trustless Work escrow for tuition, rent / deposit, a home repair, a purchase or anything else (prefilled milestone, editable; fee shown up front), to the demo school, another persona or any Stellar address; confirm as the payee, approve and release as the payer; escrow progress and stellar.expert links. The old `/tuition` URL redirects here |
| `/proof`, `/proof/vault/[id]`, `/proof/member/[address]` | Proof of Savings certificates: copy link, QR, download PNG, print. Verified history includes circle joins, missed rounds, repayments and completed circles, and guardian-approved emergency withdrawals. Member certificates always show a payment record (on time · late · missed) and any outstanding debt, read from contract storage |

**Personas.** Use the switcher at the top right:

| Persona | Location | Role |
|---|---|---|
| Alice | Manila 🇵🇭 | Vault owner and circle member |
| Bob | Zurich 🇨🇭 | Circle member and vault guardian |
| Carol | Ho Chi Minh City 🇻🇳 | Circle member and vault guardian |
| Dave | Dubai 🇦🇪 | Circle member and vault guardian |
| Sampaguita Demo College | Manila 🏫 | Fictional school, the default payee: receives Safe Pay escrows and confirms the milestone. Not offered as a circle member, guardian or certificate holder |
| Admin | — | USDC issuer; platform and dispute resolver on Safe Pay escrows |

Choose **Connect wallet** to use your own testnet wallet through Stellar Wallets Kit. **Get 1,000 test USDC** adds the trustline and mints test funds.

**Every transaction opens the transaction sheet.** It moves through *Preparing → Sign → Sending to Stellar → Confirmed* and links to the transaction on stellar.expert. On error it shows a friendly message and a **Try again** button.

**Other features:**

- Light and dark themes.
- Layouts from 375px phones (bottom tab bar) up to desktop (sidebar).
- Respects `prefers-reduced-motion`.

---

## Gaian adapter

The browser calls only `/api/gaian/*`. The API key and secret never leave the server (`lib/gaian-server.ts` is `server-only`), and they are never logged.

| Function | Route | Notes |
|---|---|---|
| `getQuote({ qrString, fiatAmount, walletAddress })` | `POST /api/gaian/quote` | Live: Gaian decodes the QR and returns the USDC amount (fees included), rate and beneficiary. Quotes last 120 s (mock: 30 s) and can be used once. |
| `placeOrder({ quoteId, walletAddress, sourceAsset })` | `POST /api/gaian/orders` | Returns an **unsigned Stellar transaction**: a payment to the deposit address, with the order's memo. The server checks it first (see below). |
| *(user signs and submits)* | — | The transaction sheet signs that XDR unchanged (`sendXdr`) and submits it to Horizon. |
| `verify(id, hash)` | `POST /api/gaian/orders/[id]/verify` | Live: Gaian's verify, retried while it reports *pending*. Mock: the hash is checked on Soroban RPC. |
| `getOrder(id)` | `GET /api/gaian/orders/[id]` | `pending → processing → completed` (or `failed`) |
| `account(address)` | `GET /api/gaian/account` | Live: whether the address is linked to a Gaian user, market access for PH and VN, and balances. |
| `kycUrl(address)` | `POST /api/gaian/account/kyc-url` | Live, connected wallets: a hosted Gaian identity-verification link. |

**Before anyone signs**, the server decodes the transaction and refuses the order unless all of these hold:

- the source is the user's account;
- there is one operation: a `payment`, or for XLM a `pathPaymentStrictReceive` (mock mode adds exactly one more: StackUp's fee, the exact quoted amount of the same asset, to the treasury);
- it pays the order's deposit address the exact asset and amount;
- the memo matches;
- it expires with the order;
- its sequence number follows the account's **testnet** sequence, so it can't be a mainnet transaction.

Live payments are also refused unless `GAIAN_BASE_URL` is Gaian's sandbox.

**`GAIAN_MODE=mock` (default).** A realistic simulation with no external calls:

- Three sample merchant QRs: two QR Ph and one VietQR.
- Demo rates of ₱58.40 and ₫25,350 per USD, and fees of ₱15 / ₫5,000. These stay fixed because Reflector has no PHP or VND feed (see [Exchange rates](#exchange-rates-reflector)).
- The order is a classic payment of StackUp's test USDC to the `gaian-settlement` testnet account, built in the same shape as Gaian's, plus StackUp's 0.5% Spend fee as a second payment to the treasury in the same transaction.
- You can pay from the wallet or from an unlocked vault.
- Orders complete about 4 s after the on-chain payment is confirmed.

**`GAIAN_MODE=live` (Gaian sandbox, Stellar testnet).** Uses Gaian's v2 API at `https://sandbox.gaian.network`.

- **Signing.** Each request is signed with HMAC-SHA256 over `apiKey + METHOD + path + query + body + timestamp`, using sorted compact JSON and a timestamp in seconds. The signature is sent as base64url with padding in `X-Gaian-Signature`, alongside `X-Gaian-Key` and `X-Gaian-Timestamp`.
- **Chain and asset.** Stellar is `chainId` 148. The sandbox settles in **Circle's testnet USDC** (`USDC:GBBD47…LFLA5`), not StackUp's test USDC, so vault savings can't be spent in live mode. You can pay with:
  - **XLM**: Gaian's transaction becomes a path payment through Stellar's testnet exchange that delivers exactly the USDC amount. Personas already hold XLM from Friendbot.
  - **Circle testnet USDC**: needs a trustline to `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` and funds from Circle's testnet faucet (faucet.circle.com, *Stellar Testnet*).
- **Users.** Gaian links a user to each Stellar address and looks users up by wallet (`GET /api/v2/users/wallet/{address}`), so StackUp stores no mapping.
  - **Personas:** register them once with `node scripts/gaian-onboard.mjs`. The script uses fictitious passport KYC data and refuses any base URL other than the sandbox. Market access becomes *APPROVED* within about a minute.
  - **Connected wallets:** the Spend page offers Gaian's hosted verification link.
- **Samples.** The only sample QR is the test VietQR code that Gaian documents for its sandbox. Our fictitious QR Ph samples only work in mock mode.

---

## Exchange rates (Reflector)

[Reflector](https://reflector.network) publishes SEP-40 price oracles as Soroban contracts. StackUp reads them **from the server, web-only**: the contracts don't use prices, and nothing is signed or paid.

| Feed (testnet) | Contract | Used for |
|---|---|---|
| External CEX/DEX prices | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` | `USDC` (the dollar peg) and `XLM` |
| Foreign exchange | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | `EUR`, `CHF` |

How it works:

- **Reads.** `lib/reflector-server.ts` simulates `lastprice(Asset::Other(symbol))` through Soroban RPC with a throwaway source account. A simulation needs no key, no funded account and no fee.
  - Prices have 14 decimals and are quoted in USD. The feeds update every 5 minutes.
  - Results are cached on the server for 60 s (20 s after a failure), and each read times out after 6 s.
- **Rates.** `GET /api/rates` returns the latest prices.
  - `lib/rates.ts` turns them into local currency per USDC: USD = USDC/USD, EUR = (USDC/USD) ÷ (EUR/USD), CHF likewise.
  - `useRates()` refreshes every minute.
  - Every converted amount carries a tag. "Reflector · 3 min ago" links to the feed on stellar.expert; anything else says "demo rate".
- **Fallback.** A price older than 15 minutes counts as stale and isn't used. If Reflector or the route is unreachable, that currency silently becomes a labelled demo rate. Pages never break or block on the oracle.
- **Not covered.** PHP, VND and AED have no Reflector feed on testnet, so they stay fixed demo rates. So do the Gaian mock's ₱/₫ rates. Live Gaian quotes use Gaian's own rate.
- **XLM fair-price check.** On Spend with XLM selected, `GET /api/rates/xlm-check?amount=` compares two numbers:
  - the XLM the quote's USDC should cost at Reflector's XLM and USDC prices;
  - what Stellar's exchange would charge right now (Horizon `strict-receive` paths into the asset Gaian settles in).

  Within 3% counts as fair. Above that, the card warns that you'd pay above market. It never blocks paying.

  **Testnet's exchange isn't a real market:** XLM buys far more testnet USDC there than its real price would (about 4.2 XLM for 10 USDC, against about 81 XLM at the oracle price). The card says so.

---

## Safe Pay escrow (Trustless Work)

[Trustless Work](https://trustlesswork.com) deploys escrow contracts on Soroban through a REST API. StackUp uses its **testnet** API (`https://dev.api.trustlesswork.com`) for **Safe Pay**: paying for something big, where the money is released only once the payee has delivered. Tuition is the showcase example.

**Escrow:** single-release, one milestone, in **Circle's testnet USDC** (`USDC:GBBD47…LFLA5`). The payer picks a purpose, which prefills the milestone (editable, up to 80 characters):

| Purpose | Milestone the payee confirms |
|---|---|
| 🎓 Tuition | Enrolment confirmed |
| 🏠 Rent / deposit | Keys handed over |
| 🔧 Home repair | Work finished |
| 📦 Purchase | Item delivered |
| 🤝 Other | Custom text |

| Role | Who |
|---|---|
| Approver and release signer | The payer (Alice, or any connected wallet) |
| Service provider and receiver (the payee) | The payee the payer picks: `school`, the fictional *Sampaguita Demo College* (default), another saver persona, or any Stellar address |
| Platform and dispute resolver | StackUp's `admin`, with a **0% platform fee** |

**Flow on `/safe-pay`:**

1. **Create & fund escrow** (payer). The payer picks the purpose and the payee. StackUp first checks that the payee's account exists on testnet and has a trustline for Circle's testnet USDC. If the wallet is short of Circle USDC, one transaction adds the trustline if needed and swaps XLM for the rest on Stellar's testnet exchange (at most 5% above the quote). Then the escrow is deployed and funded.
2. **Confirm** (payee). The payee opens Safe Pay as that persona, or with that wallet. The milestone is marked *Completed*, with evidence text; the payer sees "Waiting for <payee> to confirm" until then.
3. **Approve & release** (payer). The payee receives the amount minus Trustless Work's fee.

The vault page has a **Pay safely with escrow** button that picks the purpose from the vault (Alice's 🎓 Tuition vault → Tuition), with a note that it's paid from the wallet, not from vault savings. Home shows alerts when it's the payee's turn to confirm or the payer's turn to release. The old `/tuition` URL redirects to `/safe-pay?purpose=tuition`.

**Fees.** Trustless Work takes a **0.3% protocol fee on release**, on testnet too, and StackUp adds a **0.5% platform fee** (the escrow's platform address is StackUp's treasury). Both are shown before you pay and after release. For example, 2 USDC in escrow → 1.984 USDC to the payee, 0.01 USDC to StackUp and 0.006 USDC to Trustless Work. Escrows created before the platform fee was added carry none.

**Safety: StackUp checks every transaction Trustless Work builds.** Trustless Work's API returns unsigned transactions. `lib/trustless-server.ts` checks each one before it's signed, and again after signing:

- it's for Stellar testnet: the source is the expected signer, and its sequence number is that account's next one on testnet;
- it has exactly one contract call, to the expected contract (the escrow, or Trustless Work's deployer) and function;
- the signer is the right role, and the milestone index is 0;
- for deploy and fund: the roles above, Circle's testnet USDC, the amount asked for, the chosen purpose and milestone text, StackUp's 0.5% platform fee to the treasury, and (on deploy) the chosen payee's address and name.

Escrow status is read **from the chain** (`get_escrow` and the escrow's USDC balance), and only StackUp Safe Pay escrows are accepted (including ones created before the rename). The signed transaction is submitted through Trustless Work's `send-transaction`, which indexes the escrow. The API key stays on the server, and logs show only method, path and status.

**If Trustless Work is down.** Calls time out after 10 s. The Safe Pay page shows a banner ("Trustless Work's testnet API isn't reachable right now…") and disables new steps; the rest of the app is unaffected. The steps run in the order create, then fund, so a failed create moves no money. If funding fails, the USDC stays in the wallet, and the escrow card offers **Fund escrow** again.

**Why Circle's testnet USDC, not StackUp's test USDC.** A release pays Trustless Work's 0.3% fee to Trustless Work's fee wallet. That wallet has no trustline for a custom asset, so an escrow in StackUp's own test USDC can be deployed, funded and approved, but **never released**: the contract fails with error #13, which the API reports as "Escrow already in dispute". Trustless Work also checks that every role's wallet holds a Circle testnet USDC trustline. `setup.sh` adds empty ones.

**Smoke test.** `node scripts/trustless-smoke.mjs [amount] [--asset circle|stackup]` runs the whole flow with the persona keys: deploy → fund → mark → approve → release. It checks each transaction, prints stellar.expert links, and measures the fee. It reads keys only from `web/.env.local` and refuses anything but testnet.

Proof of a completed run from before StackUp's platform fee (1 USDC → 0.997 to the school, 0.003 Trustless Work fee). With the fee, the script also reports the treasury's 0.5%:

- escrow [`CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q`](https://stellar.expert/explorer/testnet/contract/CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q)
- release [`4d2fe1ab…33d5`](https://stellar.expert/explorer/testnet/tx/4d2fe1ab7ff10d315a627a710472cd47e4b0fb3cb0a1990d852136f968fb33d5)

---

## Design system — StackUp Green

The type is Plus Jakarta Sans for UI text and Geist Mono for numbers, addresses and hashes. Radii are 20px for cards and 12px for controls. Shadows are green-tinted.

| Token | Hex | Use |
|---|---|---|
| `jade-50` | `#ecf8f2` | Tinted surfaces |
| `jade-100` | `#d3f0e1` | Chips, hover |
| `jade-200` | `#a8e0c4` | Borders on tint |
| `jade-300` | `#6fc9a0` | Dark-mode accents |
| `jade-400` | `#3daf7e` | Dark-mode primary |
| `jade-500` | `#169467` | Brand |
| `jade-600` | `#0e7c5a` | Primary buttons (light) |
| `jade-700` | `#0a6449` | Pressed, links |
| `jade-800` | `#084c38` | Hero gradient |
| `jade-900` | `#06382a` | Hero gradient |
| `jade-950` | `#03211a` | Dark background |
| `lime-300` | `#c6f36b` | Highlights, "your turn" |
| `gold-400` / `gold-600` | `#f5b83d` / `#a86f00` | Payouts, achievements |
| `sky-500` / `sky-700` | `#2f9bd6` / `#1d6f9e` | Info, cross-border |
| `coral-500` / `coral-700` | `#e5534b` / `#b8322b` | Errors, defaults |
| `amber-500` / `amber-700` | `#e8961e` / `#9a5f05` | Late, warnings |
| `n-50` … `n-900` | `#fafcfb` … `#0f1a15` | Green-tinted neutrals |
| `paper` | `#fffdf7` | Certificate paper |

All tokens are CSS variables in `web/app/globals.css`, with light and dark values, exposed to Tailwind through `@theme inline`.

Country flags (🇵🇭 🇨🇭 🇻🇳 🇦🇪) use a self-hosted flag-only font, `web/public/fonts/TwemojiCountryFlags.woff2`, so they render on Windows too, which has no flag emoji. It comes from [country-flag-emoji-polyfill](https://github.com/talkjs/country-flag-emoji-polyfill) (MIT). The flag art is from [Twemoji](https://github.com/twitter/twemoji), © Twitter, licensed CC-BY 4.0. Its `unicode-range` covers only flag code points, so no other text is affected.

---

## Screenshots

Taken before poke, Barkada Garden and the simulator were added. Captured on Stellar testnet with the seeded demo data, in light mode at 1440×900 unless noted.

**Landing:** the marketing home with live testnet stats.

![Landing page](docs/screenshots/landing-desktop.png)

**Home (Alice):** total saved, savings chart, "your turn" alerts (pay, pay out, repay debt, claim), and your circles and vaults.

![Home dashboard](docs/screenshots/home-desktop.png)

**Circle (Alice):** the live circle ring with round status, missed rounds, and the recipient's expected payout ("up to 200, 100 if paid out now") when misses or a collateral refill will reduce the pot.

![Circle ring with countdown](docs/screenshots/circle-desktop.png)

**Circle debt (Alice):** Alice owes 50 USDC for a missed round her collateral couldn't cover. The "You owe" panel offers Repay (debt plus collateral top-up), her stats show what she owes, and the Members tab shows the Owes and Pot short chips.

![Circle debt panel and members](docs/screenshots/circle-debt-desktop.png)

**Vault (Alice):** progress ring, milestone markers, lock status and guardians.

![Vault overview](docs/screenshots/vault-desktop.png)

**Vault memo wall and share panel (Alice):** deposits with family messages, and the QR code and link to share with family.

![Vault memo wall and share panel](docs/screenshots/vault-share-desktop.png)

**Send (Bob):** topping up Alice's vault with a message. It arrives already locked.

![Send with memo](docs/screenshots/send-desktop.png)

**Spend (Alice, live Gaian sandbox):** step 1 of paying a QR code. Alice is verified with Gaian's sandbox and pays in XLM, which Stellar's exchange converts to the testnet USDC Gaian settles in. Proof of a completed sandbox payment (₫250,000 paid with 4.16 XLM → 9.8818059 USDC): [f8e03a…8866 on stellar.expert](https://stellar.expert/explorer/testnet/tx/f8e03a39e619b82b590bd22ffde12187b23d7ced84849f91fda5781428838866).

![Spend](docs/screenshots/spend-desktop.png)

**Safe Pay (Alice, Trustless Work testnet):** paying into an escrow with a purpose (Tuition prefills "Enrolment confirmed"), the 0.3% Trustless Work fee shown up front, and escrow progress: funded, confirmed by the payee, approved and paid. Proof of a completed escrow: [`CDDFQT…IZ2Q`](https://stellar.expert/explorer/testnet/contract/CDDFQTNJU3TRKRUPRXC6YMV4JQYB26BEJU36DDVOWY65BHPFZZ6YIZ2Q) and its [release transaction](https://stellar.expert/explorer/testnet/tx/4d2fe1ab7ff10d315a627a710472cd47e4b0fb3cb0a1990d852136f968fb33d5).

![Safe Pay escrow](docs/screenshots/safe-pay-desktop.png)

**Proof of Savings:** the public certificate for a vault, built only from on-chain data.

![Proof of Savings certificate](docs/screenshots/proof-desktop.png)

**Member certificate (Alice):** the payment record shows outstanding debt and on-time, late and missed payments across all her circles, read from contract storage; the verified history lists missed rounds.

![Member certificate with payment record](docs/screenshots/proof-member-desktop.png)

**Trust & security:** what the contracts guarantee.

![Trust page](docs/screenshots/trust-desktop.png)

**Mobile (375px) and dark mode:**

| Home · mobile | Circle · mobile |
|---|---|
| <img src="docs/screenshots/home-mobile.png" alt="Home on mobile" width="300"> | <img src="docs/screenshots/circle-mobile.png" alt="Circle on mobile" width="300"> |

| Home · dark | Vault · dark |
|---|---|
| <img src="docs/screenshots/home-dark.png" alt="Home in dark mode" width="420"> | <img src="docs/screenshots/vault-dark.png" alt="Vault in dark mode" width="420"> |

---

## Known limits

- Testnet only, with a test USDC token. Nothing here has real value.
- The contracts are tested (39 unit tests) but have not had an independent security audit.
- Gaian runs in mock mode by default: the on-chain transfer is real, the bank payout is simulated. Live mode talks to Gaian's **sandbox**, which settles in Circle's testnet USDC, so vault savings (StackUp test USDC) can only be spent in mock mode. The Gaian account routes have no login: anyone can request a verification link for any address (throttled), and wallet ownership isn't proven.
- Collateral covers one missed round per member. Further misses become debt that the member's own pot pays off first, or that they repay. A member who has already received the pot and never repays leaves later recipients short; they share whatever is recovered.
- **Event history is limited.** The Soroban RPC node keeps only about 7 days of events, so older activity drops out of feeds, charts and certificates. Keeping it would need an indexer. Balances, deposits and member records (including debt) always come from contract storage and are never lost.
- Memos on vault deposits are stored publicly on-chain.
- Safe Pay escrows use **Circle's testnet USDC** from the wallet, not vault savings (StackUp test USDC): Trustless Work's fee wallet can't receive a custom token, so such an escrow could never be released. Trustless Work charges **0.3% on release**, and StackUp's platform fee is **0.5%**. Their testnet API is a third-party dependency: when it's down, the Safe Pay page says so and pauses new steps. The escrow list comes from Trustless Work's index (no StackUp database); each escrow's status is read from the chain.
- Only USD, EUR and CHF amounts use live rates (Reflector). PHP, VND and AED are fixed demo rates, because Reflector's testnet feeds don't cover them. The Reflector contract IDs are testnet-only, so on any other network every rate is a labelled demo rate.

---

## Security notes

- **Persona secret keys** live only in `web/.env.local` as `DEMO_SECRET_*`, with no `NEXT_PUBLIC_` prefix. They are read only by `lib/demo-keys.ts` (`server-only`).
- **`/api/demo/sign`** refuses to sign when any of these is true:
  - The network passphrase isn't testnet.
  - The persona name is unknown.
  - The transaction's source account isn't that persona's address (403).

  It has no login and doesn't check *what* the transaction does, so anyone who can reach the app can sign as any persona, including `admin`. Run it locally, or lock the route down before you host the app publicly.
- **`/api/demo/faucet`** mints only on testnet, and only when the balance is under 5,000 USDC.
- **Gaian credentials** are read only in route handlers. In live mode they are never bundled into client code.
- **Scripts:** `scripts/_common.sh` exits unless `NETWORK=testnet`.

---

## Windows notes

- Run the scripts from **Git Bash**, not PowerShell. They need `bash`, `curl`, `grep` and `sed`.
- Make sure `stellar`, `cargo` and `node` are all on Git Bash's `PATH`. For example, if the toolchain is in a custom folder:
  ```bash
  export RUSTUP_HOME="/d/dev-tools/rustup" CARGO_HOME="/d/dev-tools/cargo"
  export PATH="$CARGO_HOME/bin:/d/dev-tools/stellar:$PATH"
  ```
- If disk space is tight, set `CARGO_TARGET_DIR` to a drive with room. A Soroban build target folder grows to about 2 GB.
- `npm`/`npx` from Git Bash may need the Windows Node path, e.g. `export PATH="/c/Program Files/nodejs:$PATH"`.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| The app can't load circles after pulling new code | The contracts changed. Run `REDEPLOY=1 bash scripts/setup.sh`, seed again and restart `npm run dev`. Old circles and vaults don't carry over. |
| "StackUp isn't configured yet" banner | Run `bash scripts/setup.sh`, then restart `npm run dev`. |
| *Round not over yet* (#13) right after the countdown hits 0 | Ledger time trails wall-clock time by a few seconds. The UI follows the ledger clock; wait a moment and press **Pay out** again. |
| Activity or Proof history is empty | The RPC node keeps about 7 days of events. Re-run `seed-demo.sh` for fresh activity. Balances and deposits always come from contract storage. |
| Friendbot errors in `setup.sh` | Testnet Friendbot is rate-limited. Wait a minute and re-run (the script is idempotent). |
| Testnet was reset | `REDEPLOY=1 bash scripts/setup.sh && bash scripts/seed-demo.sh` |
