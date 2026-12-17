# Circle default handling

Status: **implemented** in `contracts/circle` (Batch 6), with the four suggestions in §13 adopted as written.
Scope: `contracts/circle` plus the matching web, bindings and docs changes.

---

## 1. The problem

`payout` covers a missed contribution from the member's collateral. Collateral is one contribution, so it covers exactly one miss:

```rust
let covered = min(m.collateral_left, c.contribution);
m.collateral_left -= covered;
m.defaulted = true;
c.pot += covered;
```

Three things go wrong after that:

1. **Silent shortfall.** Once a member's collateral is used up, every later miss has `covered = 0`, so later recipients get a smaller pot. Nothing records this.
2. **Defaulters still get paid in full.** When a defaulted member's own turn comes, they receive the whole pot even if they still owe the circle.
3. **No way to make good.** A defaulter can't pay back what they missed, and the members whose pots were short have no way to recover the difference.

## 2. The idea in one paragraph

Separate what a member *missed* from what their collateral *covered*.

- A miss that collateral doesn't cover becomes **debt**.
- Every round records its **real pot** and its **shortfall**.
- When a member with debt or depleted collateral receives their pot, the pot goes, in this order:
  1. to pay off their debt, into a circle **shortfall pool**;
  2. to refill their collateral back to one contribution;
  3. to the member, whatever is left.
- A defaulter can also **`repay`** at any time.
- Once the circle finishes, members whose pots were short claim from the pool **in proportion to how short their pot was**.
- Members with zero debt can claim their remaining collateral, even if they defaulted earlier and have since repaid.

Notation used below: `C` = `contribution`, `n` = number of members, full pot = `n × C`.

---

## 3. Storage changes

### `MemberStats`: new fields

| Field | Type | Meaning |
|---|---|---|
| `debt` | `i128` | Missed contributions that collateral did not cover. Paid off by the member's own pot or by `repay`. |
| `pot_short` | `i128` | How much below the full pot (`n × C`) this member's own payout was. Set once, in the round they receive. |
| `shortfall_claimed` | `i128` | Total this member has already taken from the shortfall pool. |

Existing fields keep their meaning, with one change:

- `defaulted` stays as a **public history flag** ("missed at least one round"). It is never cleared and **no longer blocks claiming collateral**; `debt` does that now.

### `CircleInfo`: new fields

| Field | Type | Meaning |
|---|---|---|
| `shortfall_pool` | `i128` | Money currently held for members whose pots were short (received − claimed). |
| `shortfall_received` | `i128` | Total ever paid into the pool. It only goes up and drives the proportional shares. |
| `total_short` | `i128` | Sum of every round's shortfall. |

### `PayoutRecord`: changed and new fields

| Field | Type | Meaning |
|---|---|---|
| `amount` | `i128` | **Changed:** the real gross pot for the round (contributions + collateral cover). |
| `shortfall` | `i128` | `n × C − amount`. |
| `debt_settled` | `i128` | How much of the recipient's debt their pot paid off. |
| `refilled` | `i128` | How much of their collateral their pot topped back up. |
| `net` | `i128` | What the recipient actually received. |

`round`, `recipient`, `time` and `defaults` stay as they are.

---

## 4. Functions

### `payout(circle_id)`: changed

Who can call it and when are unchanged: anyone, once everyone has paid or the deadline has passed. It now runs in three steps.

**Step 1: unpaid members.** For each member who hasn't paid this round:

```
covered   = min(collateral_left, C)
uncovered = C − covered
collateral_left −= covered
debt            += uncovered
defaulted = true; late += 1; last_paid_round = round + 1
pot += covered
emit Defaulted { round, covered, uncovered }
```

**Step 2: shortfall.**

```
shortfall = n × C − pot
recipient.pot_short += shortfall
total_short         += shortfall
```

**Step 3: splitting the recipient's pot.** `R` is the recipient. Each step that comes to zero is skipped: no transfer and no event.

```
gross = pot

a) settled = min(R.debt, gross)
   R.debt −= settled
   shortfall_pool += settled; shortfall_received += settled
   emit DebtSettled { member: R, amount: settled, debt_left: R.debt }

b) refill = min(C − R.collateral_left, gross − settled)
   R.collateral_left += refill
   emit CollateralRefilled { member: R, amount: refill }

c) net = gross − settled − refill
   transfer net to R
   emit Payout { recipient: R, round, amount: net, pot: gross, shortfall }
```

Then it pushes the extended `PayoutRecord`, advances the round, and finishes the circle after the last round, as it does today.

### `repay(circle_id, member) -> i128`: new

- Needs the member's signature. The member must have joined.
- Allowed while the circle is **Active** or **Finished**. Otherwise fails with `NotActive`.
- Amount pulled from the member:
  - `debt`, which goes to `shortfall_pool` and `shortfall_received`;
  - **only while Active:** `C − collateral_left`, which goes to collateral. After Finished it would simply be claimed straight back, so it's skipped.
- If the total is 0, fails with `NothingToRepay`.
- Sets `debt = 0`, emits `Repaid { member, debt_paid, refilled }`, and returns the total paid.
- Repays the full amount. There are no partial repayments in this batch.

### `claim_collateral(circle_id, member) -> i128`: changed, same name

The name stays so the web needs fewer changes. It now pays out **both** remaining collateral and the member's share of the shortfall pool.

- **Requires:** the circle is Finished, the member joined, and `debt == 0`. Otherwise fails with the new `OutstandingDebt` error, which replaces `MemberDefaulted` here.
- **Collateral part:** if `collateral_claimed` is false and `collateral_left > 0`, pay `collateral_left`, set it to 0, mark it claimed, and emit `CollateralClaimed`.
- **Shortfall part** (only when `total_short > 0`):

  ```
  entitled  = min(pot_short, shortfall_received × pot_short / total_short)
  claimable = entitled − shortfall_claimed
  ```

  If `claimable > 0`, pay it, add it to `shortfall_claimed`, subtract it from `shortfall_pool`, and emit `ShortfallClaimed`.
- **Calling it again:** it can be called more than once, because the pool can grow when someone repays after the circle finishes.
- **Nothing to pay:**
  - `AlreadyClaimed` if the collateral was already claimed;
  - otherwise `NothingToClaim`.

  This keeps the existing "claim twice" behaviour.
- **Returns** the total paid.

**Why shares are worked out from cumulative totals:** a member's share depends only on cumulative totals, never on who claims first. The pool always holds enough:

```
Σ entitled ≤ shortfall_received
pool = received − Σ claimed ≥ Σ(entitled − claimed)
```

Rounding down leaves at most a few stroops of dust in the pool.

### Unchanged

`create_circle`, `join`, `contribute`, `cancel_circle` and every view function keep their logic. `get_member` and `get_circle` return the new fields automatically.

---

## 5. Errors (added at the end, nothing renumbered)

| Code | Name | When |
|---|---|---|
| 20 | `NothingToRepay` | `repay` with no debt and, while Active, full collateral. |
| 21 | `OutstandingDebt` | `claim_collateral` while `debt > 0`. |

`15 MemberDefaulted` stays in the enum so nothing is renumbered, but it is no longer emitted.

---

## 6. Events

### New

| Event | Topics | Data |
|---|---|---|
| `DebtSettled` | `circle_id`, `member` | `amount`, `debt_left` |
| `CollateralRefilled` | `circle_id`, `member` | `amount` |
| `Repaid` | `circle_id`, `member` | `debt_paid`, `refilled` |
| `ShortfallClaimed` | `circle_id`, `member` | `amount` |

### Changed

| Event | Change |
|---|---|
| `Defaulted` | New field `uncovered`. |
| `Payout` | `amount` now means what the recipient actually received (`net`). New fields `pot` (gross) and `shortfall`. |

---

## 7. Conservation rule

At every point:

```
token.balance(contract) == Σ members.collateral_left   (collateral_claimed == false)
                         + c.pot                        (contributions this round)
                         + c.shortfall_pool
                         + Σ members.held               (couldn't be delivered, see claim_held)
```

How each function keeps it:

| Function | Money in / out | State change |
|---|---|---|
| `join` | +C in | collateral +C |
| `contribute` | +C in | pot +C |
| `payout` | −net out | pot → 0, collateral −covered +refill, pool +settled; and `net = pot + covered − settled − refill` |
| `payout` or `cancel_circle`, transfer refused | nothing out | held +amount |
| `claim_held` | −held out | held → 0 |
| `repay` | +(debt + refill) in | pool +debt, collateral +refill |
| `claim_collateral` | −(collateral + share) out | collateral −collateral, pool −share |
| `cancel_circle` | −refunds out | collateral −refunds |

The tests check this after **every** state-changing call.

---

## 8. Worked examples

These use 4 members and `C` = 50, so the full pot is 200.

### A. A covered miss before the member's own turn

Carol (who receives in round 3) misses round 1.

- **Round 1:** Carol's collateral covers her 50 and goes to 0; she's marked defaulted with debt 0. The recipient gets the full 200.
- **Round 3, Carol's turn:** her pot is 200, she has no debt, so 50 of it refills her collateral and she receives 150.
- **At the end:** Carol claims her 50 collateral back.
- **Carol's totals:** she paid 150 in contributions plus 50 collateral = 200, and received 150 + 50 = 200, so she ends at net 0. That's the same as an honest member. Her record still shows the miss (`defaulted`, `late`).

### B. Misses after the member's turn, collateral exhausted

Alice receives in round 1, then misses rounds 2, 3 and 4.

| Round | Alice's collateral | Covered | Uncovered → Alice's debt | Pot | Short |
|---|---|---|---|---|---|
| 2 (Bob) | 50 → 0 | 50 | 0 | 200 | 0 |
| 3 (Carol) | 0 | 0 | 50 | 150 | 50 |
| 4 (Dave) | 0 | 0 | 50 → total 100 | 150 | 50 |

- **At the end:** `total_short` = 100 and the pool is 0. Alice can't claim anything (`OutstandingDebt`).
- **Alice repays 100:** the pool goes to 100. Carol and Dave each claim 50 and are made whole.
- **Alice repays only part:** in this batch `repay` is full-amount only, so a partial recovery can only come from Alice's own pot covering part of her debt. In that case Carol and Dave each get `received × 50 / 100`.

### C. A miss in the recipient's own round

Bob misses round 2, which is his own turn.

- His collateral covers 50, so the pot is 200.
- Step 3b then refills his collateral by 50 from that same pot, and he receives 150.
- This matches example A, just within a single round.

---

## 9. Edge cases

| Case | Behaviour |
|---|---|
| Recipient's debt is bigger than their pot | `settled = gross`, refill 0, net 0, no transfer. The rest of the debt carries on. |
| Last round | Collateral is still refilled from the pot, then claimed at the end. This keeps one rule for every round. |
| Debt never repaid | Members with short pots share the pool in proportion to their shortfall. The rest of the loss stays with them. A few stroops of rounding dust can remain in the contract. |
| Debt repaid after some members have claimed | Their next `claim_collateral` picks up the extra; shares come from cumulative totals. |
| `repay` after Finished | Debt only, no refill. |
| `repay` by someone who hasn't joined | `NotJoined`. |
| `total_short == 0` | The shortfall part is skipped, with no division. |
| Cancelled or Forming circles | Unaffected: debt can only arise while a circle is Active. |
| `contribute` after the round has paid out | Unchanged: the round has already moved on, so the miss is final. |

---

## 10. Behaviour changes to existing features

1. **A member who missed a covered payment gets their collateral back** at the end, refilled from their own pot. Today they lose it. Financially they end at net 0, the same as an honest member, and the miss stays on their public record.
2. `PayoutRecord.amount` is now the real gross pot. `Payout.amount` is now what the recipient actually received.
3. `claim_collateral` is blocked by `debt` rather than `defaulted`, can pay a shortfall share on top of collateral, and can be called more than once while the pool grows.
4. **The interface changes:** new fields on `CircleInfo`, `MemberStats` and `PayoutRecord`, a new function, new errors and new or changed events. This needs regenerated bindings now, and later `REDEPLOY=1 ./scripts/setup.sh`, `seed-demo.sh` and a restart of `npm run dev`.

---

## 11. Tests (`contracts/circle/src/test.rs`)

A helper `assert_conserved(&ctx, id)` checks the rule in section 7. The new tests call it after every state-changing call.

| Test | Covers |
|---|---|
| `default_before_payout_is_refilled_from_own_pot` | Example A: refill, net, claim at the end, net 0 for the defaulter. |
| `default_after_payout_with_collateral_exhausted` | Example B: debt builds up, short pots are recorded, `OutstandingDebt`, repay after Finished, shorted members claim their shortfall. |
| `multiple_defaults_in_one_round` | Two members miss the same round: both covered, one uncovered, correct pot and shortfall. |
| `own_round_miss_is_refilled` | Example C. |
| `repay_settles_debt_and_refills_collateral` | While Active: debt + refill. After Finished: debt only. `NothingToRepay`, `NotJoined`, and failure without the member's signature. |
| `recipient_debt_larger_than_pot` | Net 0, no transfer, remaining debt carries over. |
| `shortfall_shared_pro_rata` | Two shorted members and an unrepaid debt: proportional shares, the order of claims doesn't matter, a later repay is picked up by a second claim. |
| `no_double_counting` | Claiming twice (`AlreadyClaimed`), shortfall claimed twice (no extra money), repay twice (`NothingToRepay`), `Σ shortfall_claimed ≤ shortfall_received`. |
| `conservation_across_full_circle` | A 4-member circle with misses before and after payout and a repay. The rule is checked after every step, and at the end the contract holds only dust (0 when every debt is repaid). |

**Existing tests that change:**
- `missed_payment_is_covered_by_collateral`: Carol can now claim her refilled collateral instead of getting `MemberDefaulted`, and the round amounts are updated.
- `full_circle_no_defaults`: adds the new zero fields (`debt`, `pot_short`, `shortfall`) and the conservation checks.
- `invalid_inputs_and_errors`: adds the `repay` and claim error paths.

Implemented as 10 new circle tests (also `recipient_pot_settles_debt_then_refills`, `pot_smaller_than_debt_pays_nothing` and `partial_recovery_is_split_by_shortfall`), for **29 tests** in total: 21 circle + 8 vault at the time.

---

## 12. Web, bindings and docs follow-up (same batch)

- **Bindings:** regenerate from a local wasm build, as in Batch 2. No deploy.
- **Circle page:**
  - The member stats show **Debt** and **Pot shortfall** when they aren't zero.
  - A **Repay** button appears for members with debt, or with depleted collateral while the circle is Active. It shows the amount and has a confirm step.
  - **Claim** shows collateral plus shortfall share. A "debt must be repaid first" note shows when it's blocked.
  - The rounds timeline shows each round's shortfall.
- **Home alerts:** "You owe X to Barkada Circle: repay"; "Claim your shortfall share".
- **Activity feeds** (`lib/activity.ts`): friendly rows for `DebtSettled`, `CollateralRefilled`, `Repaid` and `ShortfallClaimed`, and `Defaulted` shows the uncovered part.
- **Proof (member):** debt repayments show as verified history.
- **`lib/errors.ts`:** friendly messages for errors 20 and 21.
- **Docs** (README, trust, how-it-works, landing FAQ): the new function, errors, events and rules, and the test count. The trust page's known limit changes to: "a member who misses after their collateral is used builds up debt. Their own pot pays it off first. If they never repay, the members whose pots were short share whatever is recovered."

---

## 13. Decisions

1. **Partial repayment:** should `repay` take an `amount`, or is full-only fine for now? I suggest full-only for this batch.
2. **Refill on the last round:** refill then claim (one rule for every round), or pay the full amount straight away? I suggest refill then claim.
3. **One claim function or two:** merge the shortfall into `claim_collateral` (one button), or add a separate `claim_shortfall`? I suggest merging.
4. **Pool timing:** pay shortfall shares only after Finished, or top up later short pots straight from the pool during the circle? I suggest after Finished, because shares are only final then.
