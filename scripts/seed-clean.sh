#!/usr/bin/env bash
# StackUp — seed a clean demo on FRESH testnet contracts (after REDEPLOY=1 ./scripts/setup.sh).
# Refuses to run if the circle contract already has circles, so it never makes duplicates.
# FORCE=1 skips that check.
#
#  • "Office Paluwagan": Alice, Bob, Carol, Dave · 50 USDC · 4 rounds, everyone paid on time,
#    all collateral claimed. Finished. Rounds are 1 hour long so slow testnet calls never count
#    as late; each payout runs as soon as everyone has paid.
#  • "Barkada Circle": same members · 50 USDC · 60-second rounds · everybody joined,
#    Dave already paid round 1 (ongoing, same as seed-demo.sh).
#  • "Alice's Tuition 🎓" vault: target 2,000 · unlocks in 3 min · guardians Bob, Carol, Dave (2 of 3)
#    · 10% early-withdrawal penalty to charity · deposits from Bob (Zurich) and Dave (Dubai).
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

CIRCLE_ID="$(env_get NEXT_PUBLIC_CIRCLE_CONTRACT_ID)"
VAULT_ID="$(env_get NEXT_PUBLIC_VAULT_CONTRACT_ID)"
TOKEN_ID="$(env_get NEXT_PUBLIC_TOKEN_CONTRACT_ID)"
[[ -n "$CIRCLE_ID" && -n "$VAULT_ID" && -n "$TOKEN_ID" ]] || die "Run scripts/setup.sh first (web/.env.local is missing contract ids)."

OFFICE_PERIOD="${OFFICE_PERIOD_SECS:-3600}"
PERIOD="${CIRCLE_PERIOD_SECS:-60}"
LOCK="${VAULT_LOCK_SECS:-180}"
MEMBERS=(alice bob carol dave)
ALICE="$(addr alice)"; BOB="$(addr bob)"; CAROL="$(addr carol)"; DAVE="$(addr dave)"
CHARITY="$(addr charity)"

step "Checking that the contracts are fresh"
COUNT="$(view "$CIRCLE_ID" alice circle_count)" || die "Couldn't read circle_count from $CIRCLE_ID."
[[ "$COUNT" =~ ^[0-9]+$ ]] || die "Couldn't read circle_count from $CIRCLE_ID."
if (( COUNT > 0 )); then
  [[ "${FORCE:-0}" == "1" ]] || die "The circle contract already has $COUNT circle(s). Run REDEPLOY=1 ./scripts/setup.sh first, or FORCE=1 to seed anyway."
  warn "The circle contract already has $COUNT circle(s); seeding anyway (FORCE=1)."
else
  info "no circles yet"
fi

# create_joined_circle NAME PERIOD → sets CID to a circle that everyone has joined
create_joined_circle() {
  CID="$(invoke "$CIRCLE_ID" alice create_circle \
    --creator "$ALICE" --token "$TOKEN_ID" --name "$1" \
    --contribution "$((50 * UNIT))" --period_secs "$2" \
    --members "[\"$ALICE\",\"$BOB\",\"$CAROL\",\"$DAVE\"]")" || die "create_circle failed"
  [[ "$CID" =~ ^[0-9]+$ ]] || die "create_circle failed"
  info "circle #$CID"
  local p
  for p in "${MEMBERS[@]}"; do
    invoke "$CIRCLE_ID" "$p" join --circle_id "$CID" --member "$(addr "$p")" >/dev/null || die "$p couldn't join circle #$CID"
    info "$p joined (50 USDC collateral locked)"
  done
}

step "Creating “Office Paluwagan” (50 USDC, 4 rounds, all on time)"
create_joined_circle "Office Paluwagan" "$OFFICE_PERIOD"
OFFICE_CID="$CID"
for round in 1 2 3 4; do
  for p in "${MEMBERS[@]}"; do
    invoke "$CIRCLE_ID" "$p" contribute --circle_id "$OFFICE_CID" --member "$(addr "$p")" >/dev/null || die "$p couldn't pay round $round"
  done
  invoke "$CIRCLE_ID" alice payout --circle_id "$OFFICE_CID" >/dev/null || die "payout failed in round $round"
  info "round $round: everyone paid, ${MEMBERS[round - 1]} received the pot"
done
for p in "${MEMBERS[@]}"; do
  invoke "$CIRCLE_ID" "$p" claim_collateral --circle_id "$OFFICE_CID" --member "$(addr "$p")" >/dev/null || die "$p couldn't claim collateral"
  info "$p claimed their collateral back"
done

step "Creating “Barkada Circle” (50 USDC, ${PERIOD}s rounds)"
create_joined_circle "Barkada Circle" "$PERIOD"
BARKADA_CID="$CID"
invoke "$CIRCLE_ID" dave contribute --circle_id "$BARKADA_CID" --member "$DAVE" >/dev/null || die "dave couldn't pay round 1"
info "dave paid round 1"

step "Creating vault “Alice's Tuition 🎓” (unlocks in ${LOCK}s)"
UNLOCK="$(( $(date +%s) + LOCK ))"
VID="$(invoke "$VAULT_ID" alice create_vault \
  --owner "$ALICE" --token "$TOKEN_ID" --name "Alice's Tuition" --icon "🎓" \
  --target "$((2000 * UNIT))" --unlock_time "$UNLOCK" \
  --guardians "[\"$BOB\",\"$CAROL\",\"$DAVE\"]" --threshold 2 \
  --penalty_bps 1000 --penalty_to "$CHARITY")" || die "create_vault failed"
[[ "$VID" =~ ^[0-9]+$ ]] || die "create_vault failed"
info "vault #$VID"

invoke "$VAULT_ID" alice deposit --vault_id "$VID" --from "$ALICE" --amount "$((300 * UNIT))" --memo "My own savings - every peso counts" >/dev/null || die "alice's deposit failed"
info "alice deposited 300"
invoke "$VAULT_ID" bob deposit --vault_id "$VID" --from "$BOB" --amount "$((250 * UNIT))" --memo "Para sa tuition mo 💚 — Tito Bob, Zurich" >/dev/null || die "bob's deposit failed"
info "bob deposited 250"
invoke "$VAULT_ID" dave deposit --vault_id "$VID" --from "$DAVE" --amount "$((150 * UNIT))" --memo "Galingan mo sa school! — Kuya Dave, Dubai" >/dev/null || die "dave's deposit failed"
info "dave deposited 150"

printf '\n%s✔ Clean demo seeded.%s\n' "$c_green" "$c_reset"
printf '  Finished circle: #%s  http://localhost:3000/circles/%s\n' "$OFFICE_CID" "$OFFICE_CID"
printf '  Ongoing circle:  #%s  http://localhost:3000/circles/%s\n' "$BARKADA_CID" "$BARKADA_CID"
printf '  Vault:           #%s  http://localhost:3000/vaults/%s\n' "$VID" "$VID"
