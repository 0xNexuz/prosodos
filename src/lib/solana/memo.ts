import { base58Decode } from "../base58";

export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

function compactU16(n: number): number[] {
  const out: number[] = [];
  for (;;) {
    const b = n & 0x7f;
    n >>= 7;
    if (n) out.push(b | 0x80);
    else {
      out.push(b);
      return out;
    }
  }
}

/**
 * The message of a legacy Solana transaction with one instruction: a memo,
 * paid for and signed by `payer`. Written by hand so the server needs no SDK.
 */
export function memoMessage(payer: Uint8Array, blockhash: Uint8Array, memo: string): Uint8Array {
  const program = base58Decode(MEMO_PROGRAM)!;
  const data = new TextEncoder().encode(memo);
  if (payer.length !== 32 || blockhash.length !== 32) throw new Error("payer and blockhash must be 32 bytes");
  if (data.length > 500) throw new Error("memo too long");
  return Uint8Array.from([
    1, 0, 1, // 1 signature; 0 read-only signed; 1 read-only unsigned (the memo program)
    ...compactU16(2), ...payer, ...program,
    ...blockhash,
    ...compactU16(1), // one instruction
    1, // program is account index 1
    ...compactU16(0), // it touches no accounts
    ...compactU16(data.length), ...data,
  ]);
}

export function signedTransaction(signature: Uint8Array, message: Uint8Array): Uint8Array {
  return Uint8Array.from([...compactU16(1), ...signature, ...message]);
}
