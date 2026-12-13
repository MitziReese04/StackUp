import { connection } from "next/server";
import { GAIAN_MODE, samples } from "@/lib/gaian-server";
import { handle } from "../_util";

export async function GET() {
  await connection();
  return handle(async () => ({ mode: GAIAN_MODE, samples: samples() }));
}
