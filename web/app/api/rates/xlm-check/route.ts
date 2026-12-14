import { NextResponse } from "next/server";
import { connection } from "next/server";
import { deliveryAsset } from "@/lib/gaian-server";
import { xlmCheck } from "@/lib/reflector-server";

// Fair-price check for paying a Gaian quote with XLM: Reflector's oracle price vs Stellar's exchange.
export async function GET(req: Request) {
  await connection();
  const amount = Number(new URL(req.url).searchParams.get("amount"));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return NextResponse.json({ error: "Invalid amount." }, { status: 400 });
  }
  return NextResponse.json(await xlmCheck(amount, deliveryAsset()), { headers: { "Cache-Control": "no-store" } });
}
