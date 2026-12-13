import { Address, StrKey, nativeToScVal, scValToNative, type xdr } from "@stellar/stellar-sdk";
import { AssembledTransaction, basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { NextResponse } from "next/server";
import { isTestnet, personaKeypair, TESTNET_PASSPHRASE } from "@/lib/demo-keys";

const UNIT = BigInt(10_000_000);
const DRIP = BigInt(1_000) * UNIT;
const MAX_BALANCE = BigInt(5_000) * UNIT;

/** Mints 1,000 test USDC to a connected wallet (testnet only, admin = asset issuer). */
export async function POST(req: Request) {
  if (!isTestnet()) return NextResponse.json({ error: "Faucet is testnet only." }, { status: 403 });
  const { address } = (await req.json().catch(() => ({}))) as { address?: string };
  if (!address || !StrKey.isValidEd25519PublicKey(address)) {
    return NextResponse.json({ error: "Invalid Stellar address." }, { status: 400 });
  }
  const admin = personaKeypair("admin");
  const contractId = process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID;
  const rpcUrl = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
  if (!admin || !contractId) return NextResponse.json({ error: "Run scripts/setup.sh first." }, { status: 500 });

  const opts = { contractId, networkPassphrase: TESTNET_PASSPHRASE, rpcUrl };
  try {
    const bal = await AssembledTransaction.build<bigint>({
      ...opts,
      method: "balance",
      args: [new Address(address).toScVal()],
      parseResultXdr: (v: xdr.ScVal) => BigInt(scValToNative(v)),
    });
    if (bal.result >= MAX_BALANCE) {
      return NextResponse.json({ error: "You already have plenty of test USDC." }, { status: 429 });
    }
    const tx = await AssembledTransaction.build<null>({
      ...opts,
      method: "mint",
      args: [new Address(address).toScVal(), nativeToScVal(DRIP, { type: "i128" })],
      parseResultXdr: () => null,
      publicKey: admin.publicKey(),
      signTransaction: basicNodeSigner(admin, TESTNET_PASSPHRASE).signTransaction,
    });
    const sent = await tx.signAndSend();
    return NextResponse.json({ ok: true, hash: sent.sendTransactionResponse?.hash });
  } catch (e) {
    const msg = String(e);
    const friendly = /trustline/i.test(msg) ? "Add a USDC trustline first." : "Couldn't mint test USDC right now.";
    return NextResponse.json({ error: friendly }, { status: 400 });
  }
}
