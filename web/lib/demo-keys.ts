import "server-only";
import { Keypair } from "@stellar/stellar-sdk";

export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const PERSONA_IDS = ["alice", "bob", "carol", "dave", "school", "admin"] as const;
export type DemoPersona = (typeof PERSONA_IDS)[number];

export function isTestnet(): boolean {
  return (process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? TESTNET_PASSPHRASE) === TESTNET_PASSPHRASE;
}

export function isPersona(v: unknown): v is DemoPersona {
  return typeof v === "string" && (PERSONA_IDS as readonly string[]).includes(v);
}

/** Server-only: persona secret keys live in .env.local and never reach the browser. */
export function personaKeypair(id: DemoPersona): Keypair | null {
  const secrets: Record<DemoPersona, string | undefined> = {
    alice: process.env.DEMO_SECRET_ALICE,
    bob: process.env.DEMO_SECRET_BOB,
    carol: process.env.DEMO_SECRET_CAROL,
    dave: process.env.DEMO_SECRET_DAVE,
    school: process.env.DEMO_SECRET_SCHOOL,
    admin: process.env.DEMO_SECRET_ADMIN,
  };
  const s = secrets[id];
  if (!s) return null;
  try {
    return Keypair.fromSecret(s);
  } catch {
    return null;
  }
}
