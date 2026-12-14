import { StrKey } from "@stellar/stellar-sdk";
import { HttpError, placeOrder } from "@/lib/gaian-server";
import { handle } from "../_util";

export async function POST(req: Request) {
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as { quoteId?: string; walletAddress?: string; sourceAsset?: string };
    if (!b.quoteId) throw new HttpError(400, "Missing quote.");
    if (!b.walletAddress || !StrKey.isValidEd25519PublicKey(b.walletAddress)) throw new HttpError(400, "Invalid wallet address.");
    if (b.sourceAsset !== "USDC" && b.sourceAsset !== "XLM") throw new HttpError(400, "Choose USDC or XLM to pay with.");
    return placeOrder({ quoteId: b.quoteId, walletAddress: b.walletAddress, sourceAsset: b.sourceAsset });
  });
}
