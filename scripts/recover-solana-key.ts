// Finds and fixes a mistyped Solana secret key, using the wallet address it belongs to.
// Run on your own computer:  npm run recover:solana -- <wallet address>
// It asks for the key without showing it, tries every small fix, and only accepts a key
// whose public half is the address and whose private half really produces it.
// The fixed key is written to solana-anchor-key.txt (git-ignored). Nothing is sent anywhere.
import { createPrivateKey, createPublicKey } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { getBase58Encoder } from "@solana/kit";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const PKCS8_ED25519 = Buffer.from("302e020100300506032b657004220420", "hex");
const OUT_FILE = "solana-anchor-key.txt";
const b58 = getBase58Encoder();

function decode(text: string): Uint8Array | null {
  try {
    return new Uint8Array(b58.encode(text));
  } catch {
    return null;
  }
}

function publicKeyFromSeed(seed: Uint8Array): Buffer {
  const key = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519, seed]), format: "der", type: "pkcs8" });
  return Buffer.from(createPublicKey(key).export({ format: "jwk" }).x!, "base64url");
}

/** True when the text is a 64-byte key for this address and its private half produces the address. */
export function isKeyFor(text: string, address: Uint8Array): boolean {
  const bytes = decode(text);
  if (!bytes || bytes.length !== 64) return false;
  const pub = bytes.subarray(32);
  if (!Buffer.from(pub).equals(Buffer.from(address))) return false;
  return publicKeyFromSeed(bytes.subarray(0, 32)).equals(Buffer.from(address));
}

function* withBadCharsReplaced(text: string, bad: number[]): Generator<string> {
  if (bad.length === 0) {
    yield text;
    return;
  }
  const [first, ...rest] = bad as [number, ...number[]];
  for (const ch of ALPHABET) {
    yield* withBadCharsReplaced(text.slice(0, first) + ch + text.slice(first + 1), rest);
  }
}

function* oneEdit(text: string): Generator<string> {
  for (let i = 0; i < text.length; i++) {
    for (const ch of ALPHABET) if (ch !== text[i]) yield text.slice(0, i) + ch + text.slice(i + 1);
  }
  for (let i = 0; i < text.length; i++) yield text.slice(0, i) + text.slice(i + 1);
  for (let i = 0; i <= text.length; i++) for (const ch of ALPHABET) yield text.slice(0, i) + ch + text.slice(i);
  for (let i = 0; i + 1 < text.length; i++) yield text.slice(0, i) + text[i + 1] + text[i] + text.slice(i + 2);
}

/** Tries the key as is, then with its non-base58 characters replaced, then with one more edit anywhere. */
export function recoverKey(raw: string, address: Uint8Array): string | null {
  const text = raw.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  const bad = [...text].flatMap((ch, i) => (ALPHABET.includes(ch) ? [] : [i]));
  if (bad.length > 3) return null;
  const bases = [...withBadCharsReplaced(text, bad)];
  for (const candidate of bases) if (isKeyFor(candidate, address)) return candidate;
  for (const base of bases) for (const candidate of oneEdit(base)) if (isKeyFor(candidate, address)) return candidate;
  return null;
}

function describeChanges(from: string, to: string): string {
  if (from.length !== to.length) return `the fix adds or removes a character (yours had ${from.length}, the real key has ${to.length})`;
  const diffs = [...to].flatMap((ch, i) => (ch === from[i] ? [] : [`character ${i + 1}: you had "${from[i]}", it should be "${ch}"`]));
  return diffs.join("; ");
}

async function askHidden(question: string): Promise<string> {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString("utf8");
  }
  process.stdout.write(question);
  const muted = new Writable({ write: (_c, _e, cb) => cb() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  const answer = await new Promise<string>((resolve) => rl.question("", resolve));
  rl.close();
  process.stdout.write("\n");
  return answer;
}

async function main() {
  const addressText = process.argv[2]?.trim();
  const address = addressText ? decode(addressText) : null;
  if (!address || address.length !== 32) {
    console.error("Usage: npm run recover:solana -- <wallet address>");
    process.exit(1);
  }
  const raw = await askHidden("Paste the secret key you have (it won't be shown), then press Enter: ");
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
  const bad = [...cleaned].flatMap((ch, i) => (ALPHABET.includes(ch) ? [] : [`${i + 1} ("${ch}")`]));
  console.log(`Length: ${cleaned.length} characters (a Solana secret key is usually 87 or 88).`);
  if (bad.length) console.log(`Not valid in a Solana key: position ${bad.join(", ")}.`);
  console.log("Searching for the fix (this can take a minute)...");

  const fixed = recoverKey(cleaned, address);
  if (!fixed) {
    console.log("No fix found with up to one change besides the invalid characters.");
    console.log("Look for another copy of the key: the keygen output, a note, or a screenshot.");
    process.exit(2);
  }
  writeFileSync(OUT_FILE, `${fixed}\n`, { mode: 0o600 });
  console.log(fixed === cleaned ? "Your key is already correct for this address." : `Found it. ${describeChanges(cleaned, fixed)}.`);
  console.log(`The correct key is saved in ${OUT_FILE}. It belongs to ${addressText}.`);
  console.log("Import it into Phantom or Solflare (Import private key) to move the SOL, then delete the file.");
}

if (process.argv[1] && /recover-solana-key\.[cm]?[jt]s$/.test(process.argv[1])) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
