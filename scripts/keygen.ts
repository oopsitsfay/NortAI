// Makes a new EIP-712 signing key for EVIDENCE_SIGNER_KEY and prints its public address.
// Run it on your own computer, paste the key into Vercel (Settings > Environment Variables) and keep it secret.
// Anyone checking nortAI's records can pin the printed address as the expected signer.
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const key = generatePrivateKey();
const address = privateKeyToAccount(key).address;
console.log("EVIDENCE_SIGNER_KEY (secret, paste into Vercel, never commit):");
console.log(key);
console.log("");
console.log(`Signer address (public): ${address}`);
