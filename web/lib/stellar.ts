import {
  Address,
  BASE_FEE,
  Asset,
  Horizon,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { AssembledTransaction, type SignTransaction } from "@stellar/stellar-sdk/contract";
import {
  CIRCLE_CONTRACT_ID,
  HORIZON_URL,
  NETWORK_PASSPHRASE,
  RPC_URL,
  TOKEN_CODE,
  TOKEN_CONTRACT_ID,
  TOKEN_ISSUER,
  VAULT_CONTRACT_ID,
} from "./config";
import { Client as CircleClient } from "./bindings/circle";
import { Client as VaultClient } from "./bindings/vault";

export type { SignTransaction };

let _server: rpc.Server | null = null;
export function server(): rpc.Server {
  if (!_server) _server = new rpc.Server(RPC_URL, { allowHttp: RPC_URL.startsWith("http://") });
  return _server;
}

let _horizon: Horizon.Server | null = null;
export function horizon(): Horizon.Server {
  if (!_horizon) _horizon = new Horizon.Server(HORIZON_URL);
  return _horizon;
}

function baseOptions(publicKey?: string, signTransaction?: SignTransaction) {
  return {
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    allowHttp: RPC_URL.startsWith("http://"),
    publicKey,
    signTransaction,
  };
}

/** Read-only clients are cached; signing clients are created per action. */
const readers: { circle?: CircleClient; vault?: VaultClient } = {};

export function circleClient(publicKey?: string, signTransaction?: SignTransaction): CircleClient {
  if (!publicKey) {
    readers.circle ??= new CircleClient({ contractId: CIRCLE_CONTRACT_ID, ...baseOptions() });
    return readers.circle;
  }
  return new CircleClient({ contractId: CIRCLE_CONTRACT_ID, ...baseOptions(publicKey, signTransaction) });
}

export function vaultClient(publicKey?: string, signTransaction?: SignTransaction): VaultClient {
  if (!publicKey) {
    readers.vault ??= new VaultClient({ contractId: VAULT_CONTRACT_ID, ...baseOptions() });
    return readers.vault;
  }
  return new VaultClient({ contractId: VAULT_CONTRACT_ID, ...baseOptions(publicKey, signTransaction) });
}

// ---------------------------------------------------------------- token (Stellar Asset Contract)

function tokenCall<T>(
  method: string,
  args: xdr.ScVal[],
  publicKey?: string,
  signTransaction?: SignTransaction,
): Promise<AssembledTransaction<T>> {
  return AssembledTransaction.build<T>({
    contractId: TOKEN_CONTRACT_ID,
    method,
    args,
    parseResultXdr: (v: xdr.ScVal) => scValToNative(v) as T,
    ...baseOptions(publicKey, signTransaction),
  });
}

export async function tokenBalance(address: string): Promise<bigint> {
  const tx = await tokenCall<bigint>("balance", [new Address(address).toScVal()]);
  return BigInt(tx.result ?? 0);
}

export function tokenTransfer(
  from: string,
  to: string,
  amount: bigint,
  signTransaction: SignTransaction,
): Promise<AssembledTransaction<null>> {
  return tokenCall<null>(
    "transfer",
    [new Address(from).toScVal(), new Address(to).toScVal(), nativeToScVal(amount, { type: "i128" })],
    from,
    signTransaction,
  );
}

// ---------------------------------------------------------------- classic helpers (wallet users)

export const usdcAsset = () => new Asset(TOKEN_CODE, TOKEN_ISSUER);

export interface AccountStatus {
  exists: boolean;
  hasTrustline: boolean;
  xlm: number;
}

export async function accountStatus(address: string): Promise<AccountStatus> {
  try {
    const acc = await horizon().loadAccount(address);
    const hasTrustline = acc.balances.some(
      (b) => "asset_code" in b && b.asset_code === TOKEN_CODE && "asset_issuer" in b && b.asset_issuer === TOKEN_ISSUER,
    );
    const native = acc.balances.find((b) => b.asset_type === "native");
    return { exists: true, hasTrustline, xlm: native ? Number(native.balance) : 0 };
  } catch {
    return { exists: false, hasTrustline: false, xlm: 0 };
  }
}

/** Build, sign and submit a classic changeTrust for test USDC. Returns the tx hash. */
export async function addUsdcTrustline(address: string, sign: SignTransaction): Promise<string> {
  const account = await horizon().loadAccount(address);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: usdcAsset() }))
    .setTimeout(120)
    .build();
  const { signedTxXdr } = await sign(tx.toXDR(), { networkPassphrase: NETWORK_PASSPHRASE, address });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, NETWORK_PASSPHRASE);
  const res = await horizon().submitTransaction(signed);
  return res.hash;
}

/** Wait for a submitted transaction hash to be confirmed on-chain. */
export async function waitForTx(hash: string, timeoutMs = 30_000): Promise<rpc.Api.GetTransactionResponse> {
  const start = Date.now();
  for (;;) {
    const r = await server().getTransaction(hash);
    if (r.status !== rpc.Api.GetTransactionStatus.NOT_FOUND) return r;
    if (Date.now() - start > timeoutMs) throw new Error("Transaction still pending: timeout");
    await new Promise((res) => setTimeout(res, 1200));
  }
}

export { CircleClient, VaultClient };
