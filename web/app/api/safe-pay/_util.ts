import { NextResponse } from "next/server";
import { isPurpose } from "@/lib/safe-pay";
import { HttpError } from "@/lib/trustless-server";

export async function handle<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error("[safe-pay]", e instanceof Error ? e.message : "error");
    return NextResponse.json({ error: "Trustless Work is unavailable right now. Nothing was moved; please try again." }, { status: 502 });
  }
}

const ACTIONS = ["deploy", "fund", "mark", "approve", "release"] as const;

/** Parses { action, address, contractId?, amount?, purpose?, milestone?, payee?, payeeName? } (and signedXdr when asked). */
export async function readBody(req: Request, withXdr = false) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
  const action = ACTIONS.find((a) => a === b.action);
  if (!action || typeof b.address !== "string") throw new HttpError(400, "Invalid request.");
  if (b.contractId !== undefined && typeof b.contractId !== "string") throw new HttpError(400, "Invalid escrow address.");
  if (withXdr && typeof b.signedXdr !== "string") throw new HttpError(400, "Missing signed transaction.");
  if (b.purpose !== undefined && !isPurpose(b.purpose)) throw new HttpError(400, "Unknown purpose.");
  if (b.milestone !== undefined && typeof b.milestone !== "string") throw new HttpError(400, "Invalid milestone.");
  if (b.payee !== undefined && typeof b.payee !== "string") throw new HttpError(400, "Invalid payee address.");
  if (b.payeeName !== undefined && typeof b.payeeName !== "string") throw new HttpError(400, "Invalid payee name.");
  return {
    action,
    address: b.address,
    contractId: b.contractId as string | undefined,
    amount: b.amount === undefined ? undefined : Number(b.amount),
    purpose: isPurpose(b.purpose) ? b.purpose : undefined,
    milestone: typeof b.milestone === "string" ? b.milestone : undefined,
    payee: b.payee as string | undefined,
    payeeName: b.payeeName as string | undefined,
    signedXdr: (b.signedXdr as string) ?? "",
  };
}
