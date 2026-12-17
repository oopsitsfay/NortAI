import { createPublicKey, generateKeyPairSync, verify as edVerify } from "node:crypto";
import { getBase58Decoder, getBase58Encoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { anchorMemo, MEMO_PROGRAM_ID, parseSolanaSecretKey, safeKeyError, SolanaAnchor, SolanaAnchorReader } from "../src/council/anchor";
import type { CouncilAnchor } from "../src/council/types";

function newSecret(): { secret: Uint8Array; address: string } {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const seed = Buffer.from(privateKey.export({ format: "jwk" }).d!, "base64url");
  const pub = Buffer.from(publicKey.export({ format: "jwk" }).x!, "base64url");
  return { secret: Uint8Array.from([...seed, ...pub]), address: getBase58Decoder().decode(pub) };
}

const BLOCKHASH = "EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N";
const RUN = { run_id: "cr_0123456789abcdef", head_hash: "0x" + "ab".repeat(32) };

type Call = { method: string; params: unknown[] };

function mockRpc(handlers: Record<string, (params: unknown[]) => unknown>) {
  const calls: Call[] = [];
  const fetchImpl = (async (_url: string, init: { body: string }) => {
    const { method, params } = JSON.parse(init.body) as Call;
    calls.push({ method, params });
    const h = handlers[method];
    const body = h ? { jsonrpc: "2.0", id: 1, result: h(params) } : { jsonrpc: "2.0", id: 1, error: { message: `no ${method}` } };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

function readShortVec(bytes: Uint8Array, at: number): [number, number] {
  let len = 0;
  let size = 0;
  for (;;) {
    const b = bytes[at + size]!;
    len |= (b & 0x7f) << (7 * size);
    size++;
    if ((b & 0x80) === 0) return [len, size];
  }
}

describe("Solana anchor", () => {
  it("reads base58 and JSON-array secret keys", () => {
    const { secret } = newSecret();
    const b58 = getBase58Decoder().decode(secret);
    expect(parseSolanaSecretKey(b58)).toEqual(secret);
    expect(parseSolanaSecretKey(JSON.stringify([...secret]))).toEqual(secret);
    expect(() => parseSolanaSecretKey("abc")).toThrow(/64-byte/);
  });

  it("never puts a mistyped key into its error or the log", () => {
    const { secret } = newSecret();
    const b58 = getBase58Decoder().decode(secret);
    const typo = b58.slice(0, 20) + "O" + b58.slice(21);
    let message = "";
    try {
      parseSolanaSecretKey(typo);
    } catch (err) {
      message = safeKeyError(err);
    }
    expect(message).toMatch(/1 character that base58 doesn't use/);
    expect(message).not.toContain(typo.slice(0, 12));
    expect(Buffer.from(message).toString("base64")).not.toContain(Buffer.from(typo.slice(0, 12)).toString("base64").slice(0, 8));

    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args.join(" "));
    try {
      expect(SolanaAnchor.fromEnv({ SOLANA_ANCHOR_KEY: typo })).toBeNull();
    } finally {
      console.warn = original;
    }
    expect(warnings.join("\n")).not.toContain(typo.slice(0, 12));
    expect(warnings.join("\n")).not.toMatch(/decode --/);
  });

  it("hides library error text, which can embed the key", () => {
    const leaky = Object.assign(new Error("Solana error #8078012; decode 'c2VjcmV0'"), { context: { __code: 8078012 } });
    expect(safeKeyError(leaky)).toBe("the key was rejected (Solana error 8078012)");
    expect(safeKeyError(new Error("anything"))).toBe("the key was rejected");
  });

  it("stays off without SOLANA_ANCHOR_KEY, and picks the cluster and RPC from the environment", () => {
    expect(SolanaAnchor.fromEnv({})).toBeNull();
    expect(SolanaAnchor.fromEnv({ SOLANA_ANCHOR_KEY: "not-a-key" })).toBeNull();
    const key = getBase58Decoder().decode(newSecret().secret);
    const main = SolanaAnchor.fromEnv({ SOLANA_ANCHOR_KEY: key, SOLANA_RPC_URL: "https://rpc.example" })!;
    expect(main.cluster).toBe("mainnet-beta");
    expect(main.rpcUrl).toBe("https://rpc.example");
    const dev = SolanaAnchor.fromEnv({ SOLANA_ANCHOR_KEY: key, SOLANA_ANCHOR_CLUSTER: "devnet", SOLANA_RPC_URL: "https://rpc.example" })!;
    expect(dev.cluster).toBe("devnet");
    expect(dev.rpcUrl).toBe("https://api.devnet.solana.com");
  });

  it("sends one signed memo transaction holding the run's head hash", async () => {
    const { secret, address } = newSecret();
    const { calls, fetchImpl } = mockRpc({
      getLatestBlockhash: () => ({ context: { slot: 1 }, value: { blockhash: BLOCKHASH, lastValidBlockHeight: 100 } }),
      sendTransaction: () => "sig-from-rpc",
    });
    const anchor = new SolanaAnchor({ secretKey: secret, fetch: fetchImpl });
    const a = await anchor.anchor(RUN, Date.parse("2026-12-15T12:00:00Z"));

    expect(a).toMatchObject({
      chain: "solana",
      cluster: "mainnet-beta",
      program: MEMO_PROGRAM_ID,
      memo: anchorMemo(RUN.run_id, RUN.head_hash),
      tx_signature: "sig-from-rpc",
      payer: address,
      explorer_url: "https://explorer.solana.com/tx/sig-from-rpc",
    });

    // The wire transaction: one signature by the payer over the message, which carries the memo.
    const send = calls.find((c) => c.method === "sendTransaction")!;
    const wire = Buffer.from(send.params[0] as string, "base64");
    const [nSigs, off] = readShortVec(wire, 0);
    expect(nSigs).toBe(1);
    const sig = wire.subarray(off, off + 64);
    const message = wire.subarray(off + 64);
    const pub = Buffer.from(getBase58Encoder().encode(address));
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: pub.toString("base64url") }, format: "jwk" });
    expect(edVerify(null, message, key, sig)).toBe(true);
    expect(message.includes(Buffer.from(anchorMemo(RUN.run_id, RUN.head_hash)))).toBe(true);
    expect(message.includes(Buffer.from(getBase58Encoder().encode(MEMO_PROGRAM_ID)))).toBe(true);
    expect(message.includes(Buffer.from(getBase58Encoder().encode(BLOCKHASH)))).toBe(true);
  });

  it("won't send two anchors within the minimum gap", async () => {
    const { fetchImpl } = mockRpc({
      getLatestBlockhash: () => ({ value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 } }),
      sendTransaction: () => "s",
    });
    const anchor = new SolanaAnchor({ secretKey: newSecret().secret, fetch: fetchImpl, minIntervalMs: 20_000 });
    await anchor.anchor(RUN, 1_000_000);
    await expect(anchor.anchor(RUN, 1_005_000)).rejects.toThrow(/skipped/);
    await expect(anchor.anchor(RUN, 1_021_000)).resolves.toBeTruthy();
  });
});

describe("Solana anchor check", () => {
  const payer = "Payer1111111111111111111111111111111111111";
  const anchor: CouncilAnchor = {
    chain: "solana",
    cluster: "mainnet-beta",
    program: MEMO_PROGRAM_ID,
    memo: anchorMemo(RUN.run_id, RUN.head_hash),
    tx_signature: "sig1",
    payer,
    sent_at: "2026-12-15T12:00:00.000Z",
    explorer_url: "https://explorer.solana.com/tx/sig1",
  };
  const tx = (memo: string, err: unknown = null, feePayer = payer) => ({
    slot: 42,
    blockTime: 1_797_000_000,
    meta: { err },
    transaction: {
      message: {
        accountKeys: [{ pubkey: feePayer, signer: true }],
        instructions: [
          { programId: "ComputeBudget111111111111111111111111111111", data: "x" },
          { programId: MEMO_PROGRAM_ID, program: "spl-memo", parsed: memo },
        ],
      },
    },
  });
  const reader = (result: unknown) => new SolanaAnchorReader({ fetch: mockRpc({ getTransaction: () => result }).fetchImpl, env: {} });
  const now = Date.parse("2026-12-15T12:00:30Z");

  it("confirms a transaction whose memo names the run's head hash", async () => {
    const r = await reader(tx(anchor.memo)).check(anchor, RUN, now);
    expect(r.status).toBe("confirmed");
    expect(r.slot).toBe(42);
  });

  it("catches a memo for a different head, a different payer, and a failed transaction", async () => {
    expect((await reader(tx(anchorMemo(RUN.run_id, "0x" + "cd".repeat(32)))).check(anchor, RUN, now)).status).toBe("mismatch");
    expect((await reader(tx(anchor.memo, null, "Other111111111111111111111111111111111111111")).check(anchor, RUN, now)).status).toBe("mismatch");
    expect((await reader(tx(anchor.memo, { InstructionError: [0, "x"] })).check(anchor, RUN, now)).status).toBe("failed");
    // An anchor copied onto another run doesn't match that run's head.
    expect((await reader(tx(anchor.memo)).check(anchor, { ...RUN, head_hash: "0x" + "ee".repeat(32) }, now)).status).toBe("mismatch");
  });

  it("reports a just-sent transaction as pending, and an old unknown one as missing", async () => {
    expect((await reader(null).check(anchor, RUN, now)).status).toBe("pending");
    expect((await reader(null).check(anchor, RUN, now + 10 * 60_000)).status).toBe("missing");
  });
});

describe("council with a Solana anchor", () => {
  it("anchors each run, and verify checks the memo on Solana", async () => {
    const { StockTokenCouncil } = await import("../src/council/council");
    const { makeCoinGeckoClient } = await import("./fixtures/coingecko-fixture.js");
    const { makeMockService, SIGNER_KEY } = await import("./fixtures/mock-service.js");
    const { secret, address } = newSecret();
    let memoOnChain = "";
    const { fetchImpl } = mockRpc({
      getLatestBlockhash: () => ({ value: { blockhash: BLOCKHASH, lastValidBlockHeight: 1 } }),
      sendTransaction: () => "sigC",
      getTransaction: () => ({
        slot: 7,
        blockTime: null,
        meta: { err: null },
        transaction: { message: { accountKeys: [{ pubkey: address }], instructions: [{ programId: MEMO_PROGRAM_ID, parsed: memoOnChain }] } },
      }),
    });
    const council = new StockTokenCouncil({
      coingecko: makeCoinGeckoClient(),
      evidence: makeMockService(),
      signerPrivateKey: SIGNER_KEY,
      anchor: new SolanaAnchor({ secretKey: secret, fetch: fetchImpl }),
      anchorReader: new SolanaAnchorReader({ fetch: fetchImpl, env: {} }),
    });
    const run = await council.run(["NVDA"]);
    expect(run.anchor?.memo).toBe(anchorMemo(run.run_id, run.head_hash));
    expect(run.anchor?.payer).toBe(address);

    memoOnChain = run.anchor!.memo;
    const ok = await council.verify(run);
    expect(ok.valid).toBe(true);
    expect(ok.anchor?.status).toBe("confirmed");
    expect(ok.checks.find((c) => c.name === "solana_anchor")?.passed).toBe(true);

    memoOnChain = anchorMemo(run.run_id, "0x" + "00".repeat(32));
    const bad = await council.verify(run);
    expect(bad.valid).toBe(false);
    expect(bad.anchor?.status).toBe("mismatch");

    // A second run within the gap isn't anchored, and says why.
    const next = await council.run(["NVDA"], { fresh: true });
    expect(next.anchor).toBeNull();
    expect(next.anchor_note).toMatch(/Not anchored/);
  });
});

describe("Solana RPC errors", () => {
  it("says plainly when the anchor wallet can't pay the fee", async () => {
    const { describeRpcError } = await import("../src/council/anchor");
    expect(describeRpcError({ message: "Transaction simulation failed", data: { err: "AccountNotFound" } })).toMatch(/no SOL to pay the fee \(AccountNotFound\)/);
    expect(describeRpcError({ message: "Transaction simulation failed", data: { err: { InstructionError: [0, "Custom"] } } })).toBe(
      'Transaction simulation failed: {"InstructionError":[0,"Custom"]}',
    );
    expect(describeRpcError({ message: "Blockhash not found" })).toBe("Blockhash not found");
  });
});
