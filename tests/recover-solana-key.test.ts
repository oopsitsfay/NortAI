import { generateKeyPairSync } from "node:crypto";
import { getBase58Decoder, getBase58Encoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { isKeyFor, recoverKey } from "../scripts/recover-solana-key";

function newKey() {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const seed = Buffer.from(privateKey.export({ format: "jwk" }).d!, "base64url");
  const pub = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  const b58 = getBase58Decoder();
  return { secret: b58.decode(Uint8Array.from([...seed, ...pub])), address: new Uint8Array(pub) };
}

const swap = (s: string, i: number, ch: string) => s.slice(0, i) + ch + s.slice(i + 1);
const other = (ch: string | undefined) => (ch === "a" ? "b" : "a");

describe("recover a mistyped Solana key", () => {
  it("accepts only a key that matches its address", () => {
    const { secret, address } = newKey();
    expect(isKeyFor(secret, address)).toBe(true);
    expect(isKeyFor(secret, newKey().address)).toBe(false);
    expect(getBase58Encoder().encode(secret).length).toBe(64);
  });

  it("fixes a character base58 doesn't use", () => {
    const { secret, address } = newKey();
    expect(recoverKey(swap(secret, 31, "O"), address)).toBe(secret);
  });

  it("fixes a bad character plus one more typo", () => {
    const { secret, address } = newKey();
    const typo = swap(swap(secret, 31, "O"), 60, other(secret[60]));
    expect(recoverKey(typo, address)).toBe(secret);
  }, 120_000);

  it("fixes a single valid-looking typo, a dropped character and stray quotes", () => {
    const { secret, address } = newKey();
    expect(recoverKey(swap(secret, 10, other(secret[10])), address)).toBe(secret);
    expect(recoverKey(secret.slice(0, 40) + secret.slice(41), address)).toBe(secret);
    expect(recoverKey(` "${secret}" `, address)).toBe(secret);
  });
});
