// Circle's testnet USDC in the browser wallet: balance, and a one-transaction top-up that adds the
// trustline if needed and swaps XLM for the missing amount on Stellar's testnet exchange.
import { Asset, BASE_FEE, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK_PASSPHRASE } from "./config";
import { horizon } from "./stellar";
import { FriendlyError } from "./errors";
import { CIRCLE_USDC } from "./safe-pay";

const asset = () => new Asset(CIRCLE_USDC.code, CIRCLE_USDC.issuer);
const SLIPPAGE = 1.05; // the swap may cost up to 5% more XLM than quoted, never more

export interface CircleUsdcWallet {
  trustline: boolean;
  usdc: number;
  xlm: number;
}

export async function circleUsdcWallet(address: string): Promise<CircleUsdcWallet> {
  const acct = await horizon().loadAccount(address);
  const line = acct.balances.find(
    (b) => "asset_code" in b && b.asset_code === CIRCLE_USDC.code && "asset_issuer" in b && b.asset_issuer === CIRCLE_USDC.issuer,
  );
  const native = acct.balances.find((b) => b.asset_type === "native");
  return { trustline: Boolean(line), usdc: line ? Number(line.balance) : 0, xlm: native ? Number(native.balance) : 0 };
}

/** XLM the testnet exchange wants right now for `usdc` Circle USDC, or null if there's no path. */
export async function xlmFor(usdc: number): Promise<number | null> {
  if (!(usdc > 0)) return 0;
  const paths = await horizon().strictReceivePaths([Asset.native()], asset(), usdc.toFixed(7)).call();
  const best = paths.records.map((p) => Number(p.source_amount)).filter((n) => n > 0);
  return best.length ? Math.min(...best) : null;
}

/**
 * The transaction that makes `need` Circle USDC available in the wallet: a trustline if missing,
 * then a path payment to self from XLM for the shortfall. Null when the wallet already has enough.
 */
export async function circleUsdcTopUpXdr(address: string, need: number): Promise<{ xdr: string; xlmMax: number } | null> {
  const w = await circleUsdcWallet(address);
  const short = Math.max(0, need - w.usdc);
  if (w.trustline && short <= 0) return null;
  const acct = await horizon().loadAccount(address);
  const b = new TransactionBuilder(acct, { fee: String(Number(BASE_FEE) * 2), networkPassphrase: NETWORK_PASSPHRASE });
  if (!w.trustline) b.addOperation(Operation.changeTrust({ asset: asset() }));
  let xlmMax = 0;
  if (short > 0) {
    const want = Math.ceil(short * 1e7) / 1e7;
    const quote = await xlmFor(want);
    if (quote === null) throw new FriendlyError("Stellar's testnet exchange has no XLM → USDC offers right now. Try again later.");
    xlmMax = Math.ceil(quote * SLIPPAGE * 1e7) / 1e7;
    if (xlmMax > w.xlm - 3) throw new FriendlyError(`Not enough XLM: the swap needs up to ${xlmMax.toFixed(2)} XLM.`);
    b.addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: xlmMax.toFixed(7),
        destination: address,
        destAsset: asset(),
        destAmount: want.toFixed(7),
        path: [],
      }),
    );
  }
  return { xdr: b.setTimeout(120).build().toXDR(), xlmMax };
}
