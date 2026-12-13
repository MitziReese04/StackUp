#!/usr/bin/env bash
# StackUp — seed demo data on testnet. Run right before a demo (rounds are 60 s, the vault
# unlocks after VAULT_LOCK_SECS, default 180 s).
#
#  • "Barkada Circle": Alice, Bob, Carol, Dave · 50 USDC · 60-second rounds · everybody joined,
#    Dave already paid round 1 (Alice & Bob pay live during the demo, Carol skips).
#  • "Alice's Tuition 🎓" vault: target 2,000 · unlocks in 3 min · guardians Bob, Carol, Dave (2 of 3)
#    · 10% early-withdrawal penalty to charity · deposits from Bob (Zurich) and Dave (Dubai).
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

CIRCLE_ID="$(env_get NEXT_PUBLIC_CIRCLE_CONTRACT_ID)"
VAULT_ID="$(env_get NEXT_PUBLIC_VAULT_CONTRACT_ID)"
TOKEN_ID="$(env_get NEXT_PUBLIC_TOKEN_CONTRACT_ID)"
[[ -n "$CIRCLE_ID" && -n "$VAULT_ID" && -n "$TOKEN_ID" ]] || die "Run scripts/setup.sh first (web/.env.local is missing contract ids)."

PERIOD="${CIRCLE_PERIOD_SECS:-60}"
LOCK="${VAULT_LOCK_SECS:-180}"
ALICE="$(addr alice)"; BOB="$(addr bob)"; CAROL="$(addr carol)"; DAVE="$(addr dave)"
CHARITY="$(addr charity)"

step "Creating “Barkada Circle” (50 USDC, ${PERIOD}s rounds)"
CID="$(invoke "$CIRCLE_ID" alice create_circle \
  --creator "$ALICE" --token "$TOKEN_ID" --name "Barkada Circle" \
  --contribution "$((50 * UNIT))" --period_secs "$PERIOD" \
  --members "[\"$ALICE\",\"$BOB\",\"$CAROL\",\"$DAVE\"]")"
[[ "$CID" =~ ^[0-9]+$ ]] || die "create_circle failed"
info "circle #$CID"

for p in alice bob carol dave; do
  invoke "$CIRCLE_ID" "$p" join --circle_id "$CID" --member "$(addr "$p")" >/dev/null
  info "$p joined (50 USDC collateral locked)"
done
invoke "$CIRCLE_ID" dave contribute --circle_id "$CID" --member "$DAVE" >/dev/null
info "dave paid round 1"

step "Creating vault “Alice's Tuition 🎓” (unlocks in ${LOCK}s)"
UNLOCK="$(( $(date +%s) + LOCK ))"
VID="$(invoke "$VAULT_ID" alice create_vault \
  --owner "$ALICE" --token "$TOKEN_ID" --name "Alice's Tuition" --icon "🎓" \
  --target "$((2000 * UNIT))" --unlock_time "$UNLOCK" \
  --guardians "[\"$BOB\",\"$CAROL\",\"$DAVE\"]" --threshold 2 \
  --penalty_bps 1000 --penalty_to "$CHARITY")"
[[ "$VID" =~ ^[0-9]+$ ]] || die "create_vault failed"
info "vault #$VID"

invoke "$VAULT_ID" alice deposit --vault_id "$VID" --from "$ALICE" --amount "$((300 * UNIT))" --memo "My own savings - every peso counts" >/dev/null
info "alice deposited 300"
invoke "$VAULT_ID" bob deposit --vault_id "$VID" --from "$BOB" --amount "$((250 * UNIT))" --memo "Para sa tuition mo 💚 — Tito Bob, Zurich" >/dev/null
info "bob deposited 250"
invoke "$VAULT_ID" dave deposit --vault_id "$VID" --from "$DAVE" --amount "$((150 * UNIT))" --memo "Galingan mo sa school! — Kuya Dave, Dubai" >/dev/null
info "dave deposited 150"

printf '\n%s✔ Demo seeded.%s Circle #%s · Vault #%s\n' "$c_green" "$c_reset" "$CID" "$VID"
printf '  Open http://localhost:3000/circles/%s and http://localhost:3000/vaults/%s\n' "$CID" "$VID"
printf '  Family send link: http://localhost:3000/send/%s\n' "$VID"
