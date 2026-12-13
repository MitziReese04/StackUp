import { getOrder } from "@/lib/gaian-server";
import { handle } from "../../_util";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => getOrder(id));
}
