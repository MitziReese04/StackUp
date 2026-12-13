import { FeeBumpTransaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { NextResponse } from "next/server";
import { isPersona, isTestnet, personaKeypair, TESTNET_PASSPHRASE } from "@/lib/demo-keys";

/**
 * Signs a transaction for a demo persona. TESTNET ONLY.
 * The browser builds the transaction and sends the XDR here; the persona's secret key never
 * leaves the server. Refuses to run unless the configured network is testnet, and only signs
 * transactions whose source account is that persona.
 */
export async function POST(req: Request) {
  if (!isTestnet()) {
    return NextResponse.json({ error: "Demo signing is disabled outside testnet." }, { status: 403 });
  }
  let body: { persona?: unknown; xdr?: unknown; networkPassphrase?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body.networkPassphrase !== undefined && body.networkPassphrase !== TESTNET_PASSPHRASE) {
    return NextResponse.json({ error: "Only testnet transactions can be signed." }, { status: 400 });
  }
  if (!isPersona(body.persona) || typeof body.xdr !== "string") {
    return NextResponse.json({ error: "Unknown persona." }, { status: 400 });
  }
  const kp = personaKeypair(body.persona);
  if (!kp) {
    return NextResponse.json({ error: "This persona isn't configured. Run scripts/setup.sh." }, { status: 500 });
  }

  let tx;
  try {
    tx = TransactionBuilder.fromXDR(body.xdr, TESTNET_PASSPHRASE);
  } catch {
    return NextResponse.json({ error: "Invalid transaction." }, { status: 400 });
  }
  const source = tx instanceof FeeBumpTransaction ? tx.feeSource : tx.source;
  if (source !== kp.publicKey()) {
    return NextResponse.json({ error: "This transaction isn't from the selected persona." }, { status: 403 });
  }
  tx.sign(kp);
  return NextResponse.json({ signedTxXdr: tx.toXDR() });
}
