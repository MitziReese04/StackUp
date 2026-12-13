"use client";

// Real-wallet support via Stellar Wallets Kit (Freighter/Varial, xBull, Albedo, LOBSTR, …).
// Loaded lazily so the kit never runs during server rendering.
import type { SignTransaction } from "./stellar";
import { NETWORK_PASSPHRASE } from "./config";

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;
let kitPromise: Promise<Kit> | null = null;

async function kit(): Promise<Kit> {
  if (!kitPromise) {
    kitPromise = (async () => {
      const [{ StellarWalletsKit }, { defaultModules }, { Networks }] = await Promise.all([
        import("@creit.tech/stellar-wallets-kit/sdk"),
        import("@creit.tech/stellar-wallets-kit/modules/utils"),
        import("@creit.tech/stellar-wallets-kit/types"),
      ]);
      StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
      return StellarWalletsKit;
    })();
  }
  return kitPromise;
}

/** Opens the wallet picker and returns the connected address. */
export async function connectWallet(): Promise<string> {
  const k = await kit();
  const { address } = await k.authModal();
  return address;
}

export async function disconnectWallet(): Promise<void> {
  try {
    const k = await kit();
    await k.disconnect();
  } catch {
    /* nothing connected */
  }
}

export function walletSigner(address: string): SignTransaction {
  return async (txXdr, opts) => {
    const k = await kit();
    const { signedTxXdr } = await k.signTransaction(txXdr, {
      networkPassphrase: opts?.networkPassphrase ?? NETWORK_PASSPHRASE,
      address,
    });
    return { signedTxXdr, signerAddress: address };
  };
}
