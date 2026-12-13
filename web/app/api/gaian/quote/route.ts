import { StrKey } from "@stellar/stellar-sdk";
import { getQuote, HttpError } from "@/lib/gaian-server";
import { handle } from "../_util";

export async function POST(req: Request) {
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as { qrString?: string; fiatAmount?: number; walletAddress?: string };
    if (!b.qrString || typeof b.qrString !== "string") throw new HttpError(400, "Scan or choose a QR code first.");
    if (!b.walletAddress || !StrKey.isValidEd25519PublicKey(b.walletAddress)) throw new HttpError(400, "Invalid wallet address.");
    const fiat = Number(b.fiatAmount);
    if (!Number.isFinite(fiat) || fiat <= 0) throw new HttpError(400, "Enter an amount to pay.");
    return getQuote({ qrString: b.qrString, fiatAmount: fiat, walletAddress: b.walletAddress });
  });
}
