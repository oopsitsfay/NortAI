// Makes a new Solana wallet for SOLANA_ANCHOR_KEY and prints its public address.
// Run it on your own computer, send a little SOL to the address (0.01 SOL covers about 1,500 anchors),
// then paste the secret into Vercel (Settings > Environment Variables) and keep it secret.
import { generateKeyPairSync } from "node:crypto";
import { getBase58Decoder } from "@solana/kit";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const seed = Buffer.from(privateKey.export({ format: "jwk" }).d!, "base64url");
const pub = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
const b58 = getBase58Decoder();
console.log("SOLANA_ANCHOR_KEY (secret, paste into Vercel, never commit):");
console.log(b58.decode(Uint8Array.from([...seed, ...pub])));
console.log("");
console.log(`Wallet address (public, send SOL here): ${b58.decode(pub)}`);
