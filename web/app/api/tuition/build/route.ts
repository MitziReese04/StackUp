import { build } from "@/lib/trustless-server";
import { handle, readBody } from "../_util";

// Trustless Work's unsigned transaction for one escrow step, checked by StackUp before it's signed.
export async function POST(req: Request) {
  return handle(async () => build(await readBody(req)));
}
