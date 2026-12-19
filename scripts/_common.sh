#!/usr/bin/env bash
# Shared helpers for StackUp scripts. Sourced, not executed.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS_DIR="$ROOT_DIR/contracts"
WEB_DIR="$ROOT_DIR/web"
WASM_OUT="$CONTRACTS_DIR/out"
ENV_FILE="$WEB_DIR/.env.local"

NETWORK="${STELLAR_NETWORK:-testnet}"
RPC_URL="${STELLAR_RPC_URL:-https://soroban-testnet.stellar.org}"
NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
HORIZON_URL="https://horizon-testnet.stellar.org"

PERSONAS=(alice bob carol dave school) # school: Sampaguita Demo College, the fictional tuition-escrow receiver
IDENTITIES=(admin alice bob carol dave school charity gaian-settlement treasury)
# StackUp's revenue: `treasury` receives the circle payout fee, the Safe Pay platform fee and the Spend fee.
# The payout fee is fixed in the circle contract at deploy (basis points, at most 100 = 1%).
PAYOUT_FEE_BPS="${PAYOUT_FEE_BPS:-50}"
# Circle's testnet USDC: what Gaian live mode and Trustless Work escrows use
CIRCLE_USDC="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
UNIT=10000000 # 7 decimals

c_green=$'\033[32m'; c_dim=$'\033[2m'; c_red=$'\033[31m'; c_yellow=$'\033[33m'; c_reset=$'\033[0m'
step() { printf '\n%s▸ %s%s\n' "$c_green" "$*" "$c_reset"; }
info() { printf '  %s%s%s\n' "$c_dim" "$*" "$c_reset"; }
warn() { printf '  %s! %s%s\n' "$c_yellow" "$*" "$c_reset"; }
die() { printf '%s✖ %s%s\n' "$c_red" "$*" "$c_reset" >&2; exit 1; }

if [[ "$NETWORK" != "testnet" ]]; then
  die "StackUp demo scripts only run on testnet (STELLAR_NETWORK=$NETWORK)."
fi

addr() { stellar keys address "$1"; }

# Uppercase. (macOS ships bash 3.2, which has no ${var^^}.)
upper() { printf '%s' "$1" | tr '[:lower:]' '[:upper:]'; }

# Read KEY=value from web/.env.local
env_get() {
  [[ -f "$ENV_FILE" ]] || return 0
  grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- || true
}

# Run a contract call and print its (trimmed) result.
invoke() {
  local id="$1" source="$2"; shift 2
  stellar contract invoke --id "$id" --source "$source" --network "$NETWORK" -- "$@" 2>/dev/null | tr -d '"\r'
}

# Run a read-only contract call.
view() {
  local id="$1" source="$2"; shift 2
  stellar contract invoke --id "$id" --source "$source" --network "$NETWORK" --send=no -- "$@" 2>/dev/null | tr -d '"\r'
}

# Fund an account with Friendbot if it does not exist yet (curl works where the CLI's client may not).
fund_account() {
  local a="$1"
  if curl -sf -o /dev/null "$HORIZON_URL/accounts/$a"; then
    return 0
  fi
  curl -sf -o /dev/null "https://friendbot.stellar.org/?addr=$a" || die "Friendbot could not fund $a"
}
