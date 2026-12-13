import { HttpError, placeOrder } from "@/lib/gaian-server";
import { handle } from "../_util";

export async function POST(req: Request) {
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as { quoteId?: string; walletAddress?: string };
    if (!b.quoteId || !b.walletAddress) throw new HttpError(400, "Missing quote.");
    return placeOrder({ quoteId: b.quoteId, walletAddress: b.walletAddress });
  });
}
