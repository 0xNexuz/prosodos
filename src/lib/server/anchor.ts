import { createHash } from "node:crypto";
import { base58Decode, base58Encode } from "../base58";
import { parseMemo, type StampNetwork } from "../proof";
import { memoMessage, signedTransaction } from "../solana/memo";
import { devnetRpc, mainnetRpc, UserError } from "./compute";
import { publicKeyFromSeed, signDetached, verifyDetached } from "./ed25519";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The stamping key, for Solana devnet only. It pays the tiny test-network fee so
 * owners and checkers never need funds, and its signature is what "stamped by
 * Prosodos" means.
 *
 * It is derived from a server secret so no key ever has to be typed, pasted or
 * stored in a file: ANCHOR_SECRET_KEY if set (any long random text), otherwise
 * the CoinGecko key. Changing that secret changes the stamping address, and
 * links stamped before the change will no longer check out.
 */
function seed(): Uint8Array {
  const secret = process.env.ANCHOR_SECRET_KEY?.trim() || process.env.COINGECKO_API_KEY?.trim();
  if (!secret) throw new UserError("Stamping is not set up on this server yet.", 503);
  return new Uint8Array(createHash("sha256").update(`prosodos:devnet-stamp:v1:${secret}`).digest());
}

export const anchorAddress = (): string => base58Encode(publicKeyFromSeed(seed()));

/**
 * Where stamps are written. Devnet by default, where fees are free. Setting
 * STAMP_NETWORK=mainnet writes permanent stamps instead; the stamping address
 * must then hold a little real SOL (each stamp costs a fraction of a cent).
 */
export const stampNetwork = (): StampNetwork => (process.env.STAMP_NETWORK === "mainnet" ? "mainnet" : "devnet");
const rpcFor = (network: StampNetwork) => (network === "mainnet" ? mainnetRpc() : devnetRpc());

/** Prosodos's signature over the stamp text. Checkable offline, with no network at all. */
export const seal = (memo: string): string => base58Encode(signDetached(seed(), new TextEncoder().encode(memo)));
export function sealIsValid(memo: string, sealB58: string): boolean {
  const sig = base58Decode(sealB58);
  return !!sig && verifyDetached(publicKeyFromSeed(seed()), new TextEncoder().encode(memo), sig);
}

export async function anchorBalanceSol(): Promise<number> {
  const res = await rpcFor(stampNetwork()).call<{ value: number }>("getBalance", [anchorAddress(), { commitment: "confirmed" }]);
  return res.value / 1e9;
}

/** Write `memo` to Solana and wait until the network confirms it. Returns the transaction signature. */
export async function stamp(memo: string): Promise<string> {
  const network = stampNetwork();
  const rpc = rpcFor(network);
  const key = seed();
  const payer = publicKeyFromSeed(key);
  const address = base58Encode(payer);

  const balance = await rpc.call<{ value: number }>("getBalance", [address, { commitment: "confirmed" }]);
  if (balance.value < 10_000 && network === "mainnet") throw new UserError("The stamping wallet needs topping up. Please try again later.", 503);
  if (balance.value < 10_000) {
    // Devnet SOL is free. Ask the faucet once; it is often busy, so failure here is expected.
    try {
      await rpc.call<string>("requestAirdrop", [address, 1_000_000_000]);
      await sleep(4000);
    } catch {
      throw new UserError("The stamping wallet is out of test funds. Please try again shortly.", 503);
    }
  }

  const { value } = await rpc.call<{ value: { blockhash: string } }>("getLatestBlockhash", [{ commitment: "confirmed" }]);
  const message = memoMessage(payer, base58Decode(value.blockhash)!, memo);
  const tx = signedTransaction(signDetached(key, message), message);
  const signature = await rpc.call<string>("sendTransaction", [Buffer.from(tx).toString("base64"), { encoding: "base64", preflightCommitment: "confirmed" }]);

  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const st = await rpc.call<{ value: ({ confirmationStatus?: string; err: unknown } | null)[] }>("getSignatureStatuses", [[signature]]);
    const s = st.value[0];
    if (s?.err) throw new Error("stamp transaction failed on chain");
    if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return signature;
  }
  throw new UserError("The network is slow to confirm the stamp. Please try again.", 504);
}

export interface StampRecord {
  kind: "sample" | "owner";
  wallet: string;
  fingerprint: string;
  /** Unix seconds when the network recorded it. */
  stampedAt: number | null;
  /** True when the transaction was signed by this server's stamping key. */
  byProsodos: boolean;
}

interface MemoTx {
  blockTime: number | null;
  meta: { err: unknown } | null;
  transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[]; instructions: { program?: string; programId?: string; parsed?: unknown }[] } };
}

/** Read a stamp back from devnet. Returns null when the transaction is missing, failed, or is not a Prosodos stamp. */
export async function readStamp(signature: string, network: StampNetwork = "devnet"): Promise<StampRecord | null> {
  const tx = await rpcFor(network).call<MemoTx | null>("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
  if (!tx || !tx.meta || tx.meta.err) return null;
  const memo = tx.transaction.message.instructions.find((i) => i.program === "spl-memo" && typeof i.parsed === "string");
  const parsed = memo ? parseMemo(memo.parsed as string) : null;
  if (!parsed) return null;
  const signer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey;
  return { ...parsed, stampedAt: tx.blockTime, byProsodos: signer === anchorAddress() };
}
