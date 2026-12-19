# 3-minute demo script

**Before you present:** seeding takes about a minute. The round-1 countdown starts when the last member joins, near the end of the seed. Use timers that run out mid-demo:

```bash
CIRCLE_PERIOD_SECS=90 VAULT_LOCK_SECS=240 ./scripts/seed-demo.sh   # then start presenting right away
```

- Rounds then end about 1:10 into the talk.
- The vault unlocks shortly after the 3-minute mark.

The defaults are 60 s rounds and a 180 s unlock, which suit a quick rehearsal. Alice or Bob paying after the countdown still works; the payment is just recorded as *late*. The seed prints the new circle and vault IDs.

The seeded "Barkada Circle" has all four members joined, and **only Dave has already paid round 1**. That leaves Alice, Bob and Carol to pay on stage, and lets you show a missed round.

| Time | Persona | Action | What to say |
|---|---|---|---|
| 0:00 | — | Landing page | "Paluwagan, tontine, hui: billions of people save in circles, but they rely on trust and break across borders. StackUp puts the circle in a smart contract." |
| 0:20 | Alice 🇵🇭 | **Home** | Total saved in PHP, savings chart, the circle and the vault. |
| 0:35 | Alice | **Barkada Circle**, then **Contribute** | Transaction sheet: Preparing → Sign → Sending → Confirmed. Alice's seat on the ring turns green. "Dave in Dubai already paid." |
| 0:55 | Bob 🇨🇭 | Switch persona, then **Contribute** | "Bob pays from Zurich. Same USDC, no FX desk." Carol doesn't pay. |
| 1:05 | Bob | Tap **Carol** on the ring → **Poke Carol** | "No awkward group chat: one friendly kalabit." Optional. To show the happy path instead, switch to Carol, open her poke on Home and **Pay**: the Barkada Garden grows a leaf. |
| 1:10 | anyone | After the countdown, **Pay out** | Alice receives the full 200 USDC pot (confetti). Carol's seat shows she missed. "Nobody had to chase Carol: her collateral covered her share." |
| 1:25 | Carol 🇻🇳 | **Barkada Circle** → **Top up collateral** | "Her collateral is used up, so the app asks her to top it back up. If she doesn't, her own pot does it first when her turn comes: she'd get 150 instead of 200, and the 50 comes back to her at the end. Miss again with no collateral and it becomes debt that her pot pays off before she sees a cent." Optional; skip if short on time. |
| 1:40 | Bob | **Send** → Alice's Tuition, 50 USDC, memo "Para sa libro 📚" | The memo appears on Alice's memo wall. |
| 1:55 | Alice | **Vault** → **Withdraw early** | The penalty preview shows 10% going to charity. Cancel, or show it. |
| 2:10 | Alice → Bob/Carol | **Request emergency**, then two guardians **Approve** | "Two of three guardians approve, and Alice can make one penalty-free withdrawal." Optional. |
| 2:25 | Alice | **Spend** → **XLM, converted to USDC** → **Gaian sandbox test QR** (VietQR, ₫250,000) → **Get quote** → **Confirm & pay** | The quote shows about 9.88 USDC with a $0.19 Gaian fee, valid for 2 minutes. Alice signs Gaian's own Stellar transaction; the order goes from processing to *Completed* in about 10 s. "She paid a Vietnamese bank account in đồng: Gaian received exactly the USDC it asked for, converted from her XLM on Stellar's exchange." Open **View on stellar.expert** to show the path payment. |
| 2:45 | — | **Proof** → Alice's Tuition certificate → **Show QR** | "A visa officer or landlord can verify her savings straight from the chain. No bank letter needed." If time allows, open Carol's member proof: "It shows the missed round too. A record that hides debt wouldn't be worth verifying." |
| 3:00 | — | — | "StackUp: save together, across borders, less trust required." |

Once the vault unlocks, you can also show a normal **Withdraw** with no penalty.

**Optional: Paluwagan Simulator (about 40 s, no wallet).** Use it as an encore, or in place of the emergency segment. It also answers the question judges ask most: "what if someone takes the pot and disappears?" It runs at `/simulator` (**Simulator** in the top menu) and needs no persona, seed or testnet, so it works even if the chain is slow.

| Action | What to say |
|---|---|
| **Simulator** → **Lock 50 USDC and start** | "Four friends, 50 USDC a round, a 200 USDC pot. Ramon goes first, takes the pot, then stops paying." |
| Round 2: answer **The full 200 USDC** | "His collateral covers his first miss, so Liza still gets the whole pot." |
| Round 3: answer **You get 150, and Ramon owes 50** | "Collateral covers one miss. After that it becomes his debt. Nobody else is charged for him." |
| Round 4: answer **100 USDC** → **See how it ends** → **He repays 100** | "Everyone breaks even, and his three misses stay on his public record." |
| **What if he disappears?** | "Here you and Jojo each lose 50. The contract blocks his claim and shows his debt publicly, but it can't force him to pay. So we limit the damage and make it visible, and the lesson is to give the early turns to people with a good record." |

The numbers match the circle contract for the same story (see `web/lib/simulator.ts`). Don't open on this: it starts at "Four friends, one pot" and takes a minute if you read every answer, so click straight to the answers above.

**Optional: Safe Pay escrow (Trustless Work, about 45 s).** Tuition is the example; Safe Pay also covers rent deposits, home repairs and purchases. Use this in place of the emergency segment, or as an encore.

| Persona | Action | What to say |
|---|---|---|
| Alice | **Vault** → **Pay safely with escrow** (or **Safe Pay**). The purpose is already **🎓 Tuition** with "Enrolment confirmed"; 50 USDC → **Create & fund escrow** | "Safe Pay works for rent, repairs or purchases too; for tuition the milestone is enrolment. The fee is shown up front: on release Trustless Work keeps 0.3% and StackUp 0.5%, so the payee gets 49.60. The escrow is paid from her wallet in Circle's testnet USDC; StackUp swaps a little XLM if she's short." The card shows *Waiting for Sampaguita Demo College to confirm*. |
| Sampaguita Demo College 🏫 | Switch persona: Home shows **Confirm “Enrolment confirmed” for Alice** → **Confirm** → **Confirm** on the Safe Pay page | "The payee can't take the money. It can only confirm it did its part." |
| Alice | **Safe Pay** → **Approve & release** | "Only Alice can release it, and it can only go to the payee." Open the escrow on stellar.expert. |

Needs `TRUSTLESS_WORK_API_KEY` in `web/.env.local` and the `school` persona from `./scripts/setup.sh`. If Trustless Work's testnet API is down, the Safe Pay page says so and pauses new steps; skip the segment.

**Spend runs against Gaian's sandbox** (`GAIAN_MODE=live` in `web/.env.local`).

Before the demo:
- Register the personas once with `node scripts/gaian-onboard.mjs`.
- Check that Spend shows "Gaian sandbox · testnet" and "Verified with Gaian's sandbox for PH and VN".

Each payment costs the persona about 4.2 testnet XLM. The beneficiary is Gaian's sandbox test account, so no real bank payout happens. An example completed payment: [f8e03a…8866](https://stellar.expert/explorer/testnet/tx/f8e03a39e619b82b590bd22ffde12187b23d7ced84849f91fda5781428838866).

**In mock mode** (`GAIAN_MODE=mock`, the default), the Spend step changes:
- **Payer and samples:** pay from Alice's wallet or from an unlocked vault (StackUp test USDC), and use one of the sample QR Ph or VietQR codes, e.g. the sari-sari store, ₱500.
- **Quote:** mock rates and a ₱15 bank fee, valid for 30 s.
- **Payout:** the transfer to the `gaian-settlement` account is real on testnet, but the bank payout is simulated. The order completes about 4 s after the payment.

After changing the mode, restart `npm run dev`.

**What changed with debt handling:** a missed round no longer costs the member their collateral for good. Their own pot refills it (or they top it up with **Repay**), so a one-time miss ends at net zero while staying on their public record. Misses beyond the collateral become debt, which their pot or a repayment pays into a pool for the members whose pots were short. See [default-handling.md](design/default-handling.md).
