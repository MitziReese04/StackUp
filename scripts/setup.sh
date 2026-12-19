#!/usr/bin/env bash
# StackUp — one-shot testnet setup. Safe to re-run.
#
#  1. checks prerequisites
#  2. creates + funds identities (admin, alice, bob, carol, dave, school, charity, gaian-settlement, treasury)
#  3. builds and deploys the circle + vault contracts (reuses existing deployments unless REDEPLOY=1)
#  4. issues a test USDC asset from `admin` and deploys its Stellar Asset Contract
#  5. adds USDC trustlines and tops every persona up to 10,000 USDC; adds empty Circle testnet USDC
#     trustlines (Trustless Work requires one on every escrow role, and escrows settle in it)
#  6. generates TypeScript bindings into web/lib/bindings/
#  7. writes web/.env.local
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"

step "Checking prerequisites"
command -v stellar >/dev/null || die "stellar CLI not found. Install: https://developers.stellar.org/docs/tools/cli"
command -v cargo >/dev/null || die "cargo not found. Install Rust: https://rustup.rs"
command -v node >/dev/null || die "node not found. Install Node.js 20+"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 20 )) || die "Node.js 20+ required (found $(node -v))"
if command -v rustup >/dev/null && ! rustup target list --installed | grep -q wasm32v1-none; then
  info "adding rust target wasm32v1-none"
  rustup target add wasm32v1-none
fi
info "$(stellar --version | head -n1)"
info "$(cargo --version)"
info "node $(node -v)"

step "Creating & funding testnet identities"
for id in "${IDENTITIES[@]}"; do
  if stellar keys address "$id" >/dev/null 2>&1; then
    info "$id exists → $(addr "$id")"
  else
    stellar keys generate "$id" --network "$NETWORK" >/dev/null
    info "$id created → $(addr "$id")"
  fi
  fund_account "$(addr "$id")"
done

step "Building contracts"
mkdir -p "$WASM_OUT"
(cd "$CONTRACTS_DIR" && stellar contract build --out-dir "$WASM_OUT" >"$CONTRACTS_DIR/out/build.log" 2>&1) || { cat "$CONTRACTS_DIR/out/build.log"; die "contract build failed"; }
ls "$WASM_OUT"/*.wasm | sed 's/^/  /'

# deploy_contract NAME WASM ENV_KEY REQUIRED_FN [-- constructor args...]
# Reuses the deployment in .env.local if it still exists and has REQUIRED_FN (so an older build is replaced).
deploy_contract() {
  local name="$1" wasm="$2" key="$3" need="$4" existing
  shift 4
  existing="$(env_get "$key")"
  if [[ -n "$existing" && "${REDEPLOY:-0}" != "1" ]] &&
     stellar contract info interface --id "$existing" --network "$NETWORK" 2>/dev/null | grep -q "$need"; then
    info "reusing $name → $existing" >&2
    echo "$existing"
    return
  fi
  local id
  id="$(stellar contract deploy --wasm "$wasm" --source admin --network "$NETWORK" --alias "$name" "$@" 2>/dev/null | tail -n1 | tr -d '\r')"
  [[ "$id" == C* ]] || die "deploying $name failed"
  info "deployed $name → $id" >&2
  echo "$id"
}

step "Deploying contracts"
latest_ledger() {
  curl -s -X POST "$RPC_URL" -H 'Content-Type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' | grep -o '"sequence":[0-9]*' | grep -o '[0-9]*$'
}
OLD_CIRCLE="$(env_get NEXT_PUBLIC_CIRCLE_CONTRACT_ID)"
OLD_VAULT="$(env_get NEXT_PUBLIC_VAULT_CONTRACT_ID)"
DEPLOY_LEDGER="$(latest_ledger)"
(( PAYOUT_FEE_BPS >= 0 && PAYOUT_FEE_BPS <= 100 )) || die "PAYOUT_FEE_BPS must be 0–100 (100 = 1%)."
info "payout fee: $PAYOUT_FEE_BPS bps → treasury $(addr treasury)"
CIRCLE_ID="$(deploy_contract stackup_circle "$WASM_OUT/stackup_circle.wasm" NEXT_PUBLIC_CIRCLE_CONTRACT_ID get_fee \
  -- --fee_bps "$PAYOUT_FEE_BPS" --fee_to "$(addr treasury)")"
VAULT_ID="$(deploy_contract stackup_vault "$WASM_OUT/stackup_vault.wasm" NEXT_PUBLIC_VAULT_CONTRACT_ID get_vault)"
# The app reads events from this ledger onward (no database — events are the history).
START_LEDGER="$(env_get NEXT_PUBLIC_START_LEDGER)"
if [[ "$CIRCLE_ID" != "$OLD_CIRCLE" || "$VAULT_ID" != "$OLD_VAULT" ]]; then
  START_LEDGER="${DEPLOY_LEDGER:-0}"   # fresh deployment: nothing older exists
elif [[ -z "$START_LEDGER" ]]; then
  START_LEDGER=0                      # unknown: scan the RPC's whole retention window
fi

step "Deploying test USDC (issued by admin)"
ADMIN_ADDR="$(addr admin)"
ASSET="USDC:$ADMIN_ADDR"
TOKEN_ID="$(stellar contract id asset --asset "$ASSET" --network "$NETWORK" | tr -d '\r')"
if stellar contract asset deploy --asset "$ASSET" --source admin --network "$NETWORK" --alias usdc >/dev/null 2>&1; then
  info "deployed USDC SAC → $TOKEN_ID"
else
  info "USDC SAC already deployed → $TOKEN_ID"
fi

step "Adding trustlines & topping up balances"
for id in "${PERSONAS[@]}" charity gaian-settlement treasury; do
  stellar tx new change-trust --source "$id" --line "$ASSET" --network "$NETWORK" >/dev/null 2>&1 || true
done
# Trustless Work checks that every escrow role (personas, school, admin as dispute resolver, treasury as platform)
# can hold Circle's testnet USDC. Empty trustlines; 0.5 XLM reserve each.
for id in "${PERSONAS[@]}" admin treasury; do
  stellar tx new change-trust --source "$id" --line "$CIRCLE_USDC" --network "$NETWORK" >/dev/null 2>&1 || true
done
TARGET=$((10000 * UNIT))
for id in "${PERSONAS[@]}"; do
  bal="$(view "$TOKEN_ID" "$id" balance --id "$(addr "$id")" || echo 0)"
  bal="${bal:-0}"
  if (( bal < TARGET )); then
    invoke "$TOKEN_ID" admin mint --to "$(addr "$id")" --amount "$((TARGET - bal))" >/dev/null
    info "$id topped up to 10,000 USDC"
  else
    info "$id has $((bal / UNIT)) USDC"
  fi
done

step "Generating TypeScript bindings → web/lib/bindings/"
if [[ ! -d "$WEB_DIR/node_modules" ]]; then info "installing web dependencies (npm install)"; (cd "$WEB_DIR" && npm install --no-audit --no-fund >/dev/null); fi
for c in circle vault; do
  tmp="$WASM_OUT/bindings-$c"
  node "$WEB_DIR/node_modules/@stellar/stellar-sdk/bin/stellar-js" generate --wasm "$WASM_OUT/stackup_$c.wasm" \
    --contract-name "stackup-$c" --output-dir "$tmp" --overwrite >/dev/null
  mkdir -p "$WEB_DIR/lib/bindings/$c"
  cp "$tmp"/src/*.ts "$WEB_DIR/lib/bindings/$c/"
  node "$ROOT_DIR/scripts/fix-bindings.mjs" "$WEB_DIR/lib/bindings/$c"
  info "web/lib/bindings/$c"
done

step "Writing web/.env.local"
GAIAN_MODE_VAL="$(env_get GAIAN_MODE)"; GAIAN_MODE_VAL="${GAIAN_MODE_VAL:-mock}"
GAIAN_KEY_VAL="$(env_get GAIAN_API_KEY)"
GAIAN_SECRET_VAL="$(env_get GAIAN_API_SECRET)"
GAIAN_URL_VAL="$(env_get GAIAN_BASE_URL)"
TW_KEY_VAL="$(env_get TRUSTLESS_WORK_API_KEY)"
{
  echo "# Generated by scripts/setup.sh — TESTNET ONLY. Do not commit."
  echo "NEXT_PUBLIC_NETWORK=testnet"
  echo "NEXT_PUBLIC_RPC_URL=$RPC_URL"
  echo "NEXT_PUBLIC_HORIZON_URL=$HORIZON_URL"
  echo "NEXT_PUBLIC_NETWORK_PASSPHRASE=$NETWORK_PASSPHRASE"
  echo "NEXT_PUBLIC_CIRCLE_CONTRACT_ID=$CIRCLE_ID"
  echo "NEXT_PUBLIC_VAULT_CONTRACT_ID=$VAULT_ID"
  echo "NEXT_PUBLIC_TOKEN_CONTRACT_ID=$TOKEN_ID"
  echo "NEXT_PUBLIC_START_LEDGER=$START_LEDGER"
  echo "NEXT_PUBLIC_TOKEN_CODE=USDC"
  echo "NEXT_PUBLIC_TOKEN_ISSUER=$ADMIN_ADDR"
  echo "NEXT_PUBLIC_CHARITY_ADDRESS=$(addr charity)"
  echo "NEXT_PUBLIC_GAIAN_SETTLEMENT_ADDRESS=$(addr gaian-settlement)"
  echo "NEXT_PUBLIC_TREASURY_ADDRESS=$(addr treasury)"
  echo "NEXT_PUBLIC_PERSONA_ADMIN=$ADMIN_ADDR"
  for p in "${PERSONAS[@]}"; do
    echo "NEXT_PUBLIC_PERSONA_$(upper "$p")=$(addr "$p")"
  done
  echo ""
  echo "# Server-only secrets (never exposed to the browser)"
  echo "DEMO_SECRET_ADMIN=$(stellar keys secret admin)"
  for p in "${PERSONAS[@]}"; do
    echo "DEMO_SECRET_$(upper "$p")=$(stellar keys secret "$p")"
  done
  echo ""
  echo "# Gaian: mock (default) or live"
  echo "GAIAN_MODE=$GAIAN_MODE_VAL"
  echo "GAIAN_API_KEY=$GAIAN_KEY_VAL"
  echo "GAIAN_API_SECRET=$GAIAN_SECRET_VAL"
  echo "GAIAN_BASE_URL=$GAIAN_URL_VAL"
  echo ""
  echo "# Trustless Work (tuition escrows), testnet API key from dapp.trustlesswork.com"
  echo "TRUSTLESS_WORK_API_KEY=$TW_KEY_VAL"
} | tr -d '\r' >"$ENV_FILE"
info "wrote $ENV_FILE"

printf '\n%s✔ Setup complete.%s Next: scripts/seed-demo.sh && cd web && npm run dev\n' "$c_green" "$c_reset"
