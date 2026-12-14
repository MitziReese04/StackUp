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
| 1:10 | anyone | After the countdown, **Pay out** | Alice receives the full 200 USDC pot (confetti). Carol's seat shows she missed. "Nobody had to chase Carol: her collateral covered her share." |
| 1:25 | Carol 🇻🇳 | **Barkada Circle** → **Top up collateral** | "Her collateral is used up, so the app asks her to top it back up. If she doesn't, her own pot does it first when her turn comes: she'd get 150 instead of 200, and the 50 comes back to her at the end. Miss again with no collateral and it becomes debt that her pot pays off before she sees a cent." Optional; skip if short on time. |
| 1:40 | Bob | **Send** → Alice's Tuition, 50 USDC, memo "Para sa libro 📚" | The memo appears on Alice's memo wall. |
| 1:55 | Alice | **Vault** → **Withdraw early** | The penalty preview shows 10% going to charity. Cancel, or show it. |
| 2:10 | Alice → Bob/Carol | **Request emergency**, then two guardians **Approve** | "Two of three guardians approve, and Alice can make one penalty-free withdrawal." Optional. |
| 2:25 | Alice | **Spend** → sample QR Ph (sari-sari store) → ₱500 | Quote, then Pay, then the order goes from processing to completed. "She paid a Manila merchant in pesos straight from USDC." |
| 2:45 | — | **Proof** → Alice's Tuition certificate → **Show QR** | "A visa officer or landlord can verify her savings straight from the chain. No bank letter needed." If time allows, open Carol's member proof: "It shows the missed round too. A record that hides debt wouldn't be worth verifying." |
| 3:00 | — | — | "StackUp: save together, across borders, no trust required." |

Once the vault unlocks, you can also show a normal **Withdraw** with no penalty.

**What changed with debt handling:** a missed round no longer costs the member their collateral for good. Their own pot refills it (or they top it up with **Repay**), so a one-time miss ends at net zero while staying on their public record. Misses beyond the collateral become debt, which their pot or a repayment pays into a pool for the members whose pots were short. See [default-handling.md](design/default-handling.md).
