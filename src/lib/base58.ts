const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Decode(input: string): Uint8Array | null {
  if (!input) return null;
  let n = 0n;
  for (const ch of input) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const ch of input) {
    if (ch === "1") bytes.unshift(0);
    else break;
  }
  return Uint8Array.from(bytes);
}

/** True for a base58 string that decodes to exactly 32 bytes. */
export function isSolanaAddress(input: string): boolean {
  if (typeof input !== "string" || input.length < 32 || input.length > 44) return false;
  return base58Decode(input)?.length === 32;
}
