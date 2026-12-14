import { HttpError, verifyPayment } from "@/lib/gaian-server";
import { handle } from "../../../_util";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(async () => {
    const b = (await req.json().catch(() => ({}))) as { transactionHash?: string };
    if (!b.transactionHash) throw new HttpError(400, "Missing transaction hash.");
    return verifyPayment(id, b.transactionHash);
  });
}
