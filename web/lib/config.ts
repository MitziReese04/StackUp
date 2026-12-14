// Public, browser-safe configuration. Values come from web/.env.local (written by scripts/setup.sh).
// NEXT_PUBLIC_* values are inlined at build time, so each one is referenced explicitly.

export const NETWORK = process.env.NEXT_PUBLIC_NETWORK ?? "testnet";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
export const HORIZON_URL = process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
export const NETWORK_PASSPHRASE =
  process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ?? "Test SDF Network ; September 2015";
export const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

export const CIRCLE_CONTRACT_ID = process.env.NEXT_PUBLIC_CIRCLE_CONTRACT_ID ?? "";
export const VAULT_CONTRACT_ID = process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID ?? "";
export const TOKEN_CONTRACT_ID = process.env.NEXT_PUBLIC_TOKEN_CONTRACT_ID ?? "";
export const TOKEN_CODE = process.env.NEXT_PUBLIC_TOKEN_CODE ?? "USDC";
export const TOKEN_ISSUER = process.env.NEXT_PUBLIC_TOKEN_ISSUER ?? "";
export const TOKEN_DECIMALS = 7;

export const CHARITY_ADDRESS = process.env.NEXT_PUBLIC_CHARITY_ADDRESS ?? "";
export const GAIAN_SETTLEMENT_ADDRESS = process.env.NEXT_PUBLIC_GAIAN_SETTLEMENT_ADDRESS ?? "";

/** Reflector price oracles (SEP-40) on testnet, read-only. https://reflector.network */
export const REFLECTOR_FEEDS = {
  crypto: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63", // external CEX/DEX prices (XLM, USDC, …), base USD
  fx: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W", // foreign exchange (EUR, CHF, …), base USD
} as const;

/** Trustless Work's single-release escrow deployer on testnet (each Safe Pay escrow is its own contract). */
export const TRUSTLESS_WORK_DEPLOYER = "CDHBR6AFWLSLZGAQSXGYRBUEMZHV4AYHH7EAXVOU5VKOV3P5LSERR37D";

export const EXPERT_URL = "https://stellar.expert/explorer/testnet";

export const isConfigured = Boolean(CIRCLE_CONTRACT_ID && VAULT_CONTRACT_ID && TOKEN_CONTRACT_ID);

export type PersonaId = "alice" | "bob" | "carol" | "dave" | "school" | "admin";

export interface Persona {
  id: PersonaId;
  name: string;
  city: string;
  country: string;
  flag: string;
  currency: string;
  address: string;
}

export const PERSONAS: Persona[] = [
  {
    id: "alice",
    name: "Alice",
    city: "Manila",
    country: "Philippines",
    flag: "🇵🇭",
    currency: "PHP",
    address: process.env.NEXT_PUBLIC_PERSONA_ALICE ?? "",
  },
  {
    id: "bob",
    name: "Bob",
    city: "Zurich",
    country: "Switzerland",
    flag: "🇨🇭",
    currency: "CHF",
    address: process.env.NEXT_PUBLIC_PERSONA_BOB ?? "",
  },
  {
    id: "carol",
    name: "Carol",
    city: "Ho Chi Minh City",
    country: "Vietnam",
    flag: "🇻🇳",
    currency: "VND",
    address: process.env.NEXT_PUBLIC_PERSONA_CAROL ?? "",
  },
  {
    id: "dave",
    name: "Dave",
    city: "Dubai",
    country: "UAE",
    flag: "🇦🇪",
    currency: "AED",
    address: process.env.NEXT_PUBLIC_PERSONA_DAVE ?? "",
  },
  {
    // Fictional demo school: the payee for Safe Pay escrows (Trustless Work). Not a saver.
    id: "school",
    name: "Sampaguita Demo College",
    city: "Manila",
    country: "Philippines",
    flag: "🏫",
    currency: "PHP",
    address: process.env.NEXT_PUBLIC_PERSONA_SCHOOL ?? "",
  },
  {
    id: "admin",
    name: "Admin",
    city: "Testnet",
    country: "Stellar",
    flag: "🛠️",
    currency: "USD",
    address: process.env.NEXT_PUBLIC_PERSONA_ADMIN ?? "",
  },
];

/** Personas who save: circle members, guardians, certificate holders (not the demo school or admin). */
export const SAVER_PERSONAS = PERSONAS.filter((p) => p.id !== "admin" && p.id !== "school");

/** Known addresses get friendly names everywhere in the UI. */
export function knownName(address: string): { name: string; flag?: string } | null {
  const p = PERSONAS.find((x) => x.address && x.address === address);
  if (p) return { name: p.name, flag: p.flag };
  if (address && address === CHARITY_ADDRESS) return { name: "Charity fund", flag: "💚" };
  if (address && address === GAIAN_SETTLEMENT_ADDRESS) return { name: "Gaian settlement" };
  if (address && address === VAULT_CONTRACT_ID) return { name: "Vault contract" };
  if (address && address === CIRCLE_CONTRACT_ID) return { name: "Circle contract" };
  return null;
}
