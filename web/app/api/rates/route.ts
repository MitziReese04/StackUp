import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getOracleSnapshot } from "@/lib/reflector-server";

// Reflector oracle prices (USD) for XLM, USDC, EUR and CHF. Always 200: missing prices mean "demo rate".
export async function GET() {
  await connection();
  return NextResponse.json(await getOracleSnapshot(), { headers: { "Cache-Control": "no-store" } });
}
