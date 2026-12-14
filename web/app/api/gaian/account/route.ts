import { StrKey } from "@stellar/stellar-sdk";
import { connection } from "next/server";
import { getAccount, HttpError } from "@/lib/gaian-server";
import { handle } from "../_util";

export async function GET(req: Request) {
  await connection();
  return handle(async () => {
    const address = new URL(req.url).searchParams.get("address") ?? "";
    if (!StrKey.isValidEd25519PublicKey(address)) throw new HttpError(400, "Invalid wallet address.");
    return getAccount(address);
  });
}
