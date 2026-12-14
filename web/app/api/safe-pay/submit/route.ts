import { submit } from "@/lib/trustless-server";
import { handle, readBody } from "../_util";

// Re-checks a signed escrow transaction and submits it through Trustless Work.
export async function POST(req: Request) {
  return handle(async () => submit(await readBody(req, true)));
}
