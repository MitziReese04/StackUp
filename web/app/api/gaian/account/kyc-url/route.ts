import { StrKey } from "@stellar/stellar-sdk";
import { getKycUrl, HttpError } from "@/lib/gaian-server";
import { handle } from "../../_util";

// Creates (or reuses) the Gaian sandbox user for this address and returns a hosted verification link.
// There is no login, so this is throttled per address; proving wallet ownership is a known limit.
const recent = new Map<string, number>();

export async function POST(req: Request) {
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as { address?: string };
    if (!b.address || !StrKey.isValidEd25519PublicKey(b.address)) throw new HttpError(400, "Invalid wallet address.");
    const last = recent.get(b.address) ?? 0;
    if (Date.now() - last < 30_000) throw new HttpError(429, "Please wait a moment before asking for another link.");
    recent.set(b.address, Date.now());
    return getKycUrl(b.address);
  });
}
