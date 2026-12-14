import { StrKey } from "@stellar/stellar-sdk";
import { connection } from "next/server";
import { HttpError, overview } from "@/lib/trustless-server";
import { handle } from "./_util";

// Safe Pay escrows for an address (payer or payee), with live on-chain status. Never 5xx for
// "Trustless Work is down": that comes back as { available: false } so the page can say so.
export async function GET(req: Request) {
  await connection();
  return handle(async () => {
    const address = new URL(req.url).searchParams.get("address") ?? "";
    if (!StrKey.isValidEd25519PublicKey(address)) throw new HttpError(400, "Invalid wallet address.");
    return overview(address);
  });
}
