// Every contract error code → a human-friendly message. Never show raw XDR to users.

export const CIRCLE_ERRORS: Record<number, string> = {
  1: "We couldn't find that circle.",
  2: "A circle needs between 2 and 12 members.",
  3: "Each member can only appear once in the circle.",
  4: "The amount must be more than zero.",
  5: "Rounds must be at least 30 seconds long.",
  6: "Give your circle a name (up to 48 characters).",
  7: "You're not a member of this circle.",
  8: "You've already joined this circle.",
  9: "This circle has already started — joining is closed.",
  10: "This circle isn't active right now.",
  11: "Join the circle first, then you can contribute.",
  12: "You've already paid this round. Nice!",
  13: "The round isn't over yet — wait for everyone to pay or for the deadline.",
  14: "Collateral can be claimed once the circle has finished.",
  15: "Collateral was used to cover a missed payment, so there's nothing to return.",
  16: "You've already claimed your collateral.",
  17: "There's no collateral left to claim.",
  18: "Only the person who created this circle can cancel it.",
  19: "You need to be one of the circle's members to create it.",
  20: "There's nothing to repay: you have no debt and your collateral is full.",
  21: "Repay what you owe this circle first, then you can claim.",
  22: "You can't poke yourself.",
  23: "You've already poked them this round. Give them a little time.",
  24: "Pick one of the preset messages.",
  25: "There's no money set aside for you in this circle.",
};

export const VAULT_ERRORS: Record<number, string> = {
  1: "We couldn't find that vault.",
  2: "Enter an amount greater than zero.",
  3: "The unlock date must be in the future.",
  4: "The early-withdrawal penalty can be at most 50%.",
  5: "Guardians must be unique, up to 5, and can't include the owner.",
  6: "The approval threshold must be between 1 and the number of guardians.",
  7: "Give your goal a name (up to 48 characters).",
  8: "Keep the message to 64 characters or fewer.",
  9: "The vault doesn't have that much saved.",
  10: "This vault is still locked. Withdraw early (with a penalty) or ask your guardians.",
  11: "Only this vault's guardians can do that.",
  12: "You've already approved this request.",
  13: "You haven't approved this request yet.",
  14: "Guardians already approved — the vault is open for a penalty-free withdrawal.",
  15: "This vault has no guardians to ask.",
  16: "Keep the reason to 120 characters or fewer.",
  17: "The owner hasn't asked for an emergency unlock, so there's nothing to approve yet.",
};

export type ContractKind = "circle" | "vault" | "token" | "other";

const PATTERNS: Array<[RegExp, string]> = [
  [/trustline entry is missing|missing trustline|op_no_trust/i, "This account can't hold USDC yet. Add a USDC trustline first."],
  [/balance is not sufficient|resulting balance is not within|underfunded|insufficient/i, "Not enough USDC in this wallet for that."],
  [/Error\(Auth|InvalidAction|authorization|not authorized|require_auth/i, "This action needs the right person to sign it. Check which persona or wallet is active."],
  [/account not found|Account not found/i, "This account isn't funded on testnet yet."],
  [/user declined|rejected|cancel/i, "You cancelled the signature request."],
  [/tx_bad_seq|bad sequence/i, "Another transaction was in flight. Please try again."],
  [/tx_too_late/i, "The payment window closed before it was sent. Get a fresh quote."],
  [/op_over_source_max|op_too_few_offers/i, "The XLM price moved before the payment went through. Get a fresh quote."],
  [/timeout|timed out|still pending/i, "Stellar is taking longer than usual. Please try again in a moment."],
  [/Failed to fetch|NetworkError|ECONN/i, "We couldn't reach the Stellar network. Check your connection."],
];

/** Extract the contract error code from a simulation/submission error message. */
export function contractErrorCode(message: string): number | null {
  const m = message.match(/Error\(Contract, #(\d+)\)/) ?? message.match(/"?contract"?\s*[,:]\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

/** An error whose message is already written for people (e.g. from our own API routes): shown as is. */
export class FriendlyError extends Error {}

export function friendlyError(err: unknown, kind: ContractKind = "other"): string {
  if (err instanceof FriendlyError) return err.message;
  const raw =
    err instanceof Error
      ? `${err.name}: ${err.message}`
      : typeof err === "string"
        ? err
        : (() => {
            try {
              return JSON.stringify(err);
            } catch {
              return String(err);
            }
          })();
  const code = contractErrorCode(raw);
  if (code !== null) {
    if (kind === "circle" && CIRCLE_ERRORS[code]) return CIRCLE_ERRORS[code];
    if (kind === "vault" && VAULT_ERRORS[code]) return VAULT_ERRORS[code];
    if (kind === "token") {
      if (code === 10) return "Not enough USDC in this wallet for that.";
      if (code === 13) return "This account can't hold USDC yet. Add a USDC trustline first.";
    }
  }
  for (const [re, msg] of PATTERNS) if (re.test(raw)) return msg;
  return "Something went wrong. Please try again.";
}
