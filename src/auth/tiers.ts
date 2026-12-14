// Non-custodial, hold-to-access utility token gating for Robinhood Chain (chain ID 4663).
// Flow:
//   1. POST /v1/auth/nonce  -> one-time EIP-191 sign-in challenge (5 min TTL)
//   2. POST /v1/auth/verify -> verifies EIP-191 signature, reads ERC-20 balanceOf() on chain 4663,
//                              resolves tier (free / holder / builder), and returns a signed bearer token.
//   3. Middleware attaches tier + enforces per-tier rate limits, bulk batch caps, and weekly
//      AI summary allowances without requiring staking, lockups, or custody.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createPublicClient, http, parseAbi, verifyMessage, type PublicClient } from "viem";
import { DEFAULT_ROBINHOOD_RPC_URL, ROBINHOOD_CHAIN_ID, robinhoodChain } from "../adapters/chain-rpc";

export type TierId = "free" | "holder" | "builder";

export interface TierPolicy {
  id: TierId;
  label: string;
  min_tokens: string; // human decimal string (e.g. "10000")
  min_balance_raw: bigint;
  rate_limit_per_min: number;
  max_bulk_assets: number;
  alerts_access: "public" | "realtime" | "realtime_webhooks";
  weekly_explain_quota: number;
  x402_discount_pct: number;
  description: string;
}

export interface TokenGateConfig {
  /** ERC-20 utility token address on Robinhood Chain (4663). Null = pre-launch mode. */
  tokenAddress: `0x${string}` | null;
  tokenSymbol: string;
  tokenDecimals: number;
  rpcUrl: string;
  authSecret: string;
  sessionTtlSec: number;
  holderMinTokens: number;
  builderMinTokens: number;
  /** Optional custom balance reader for deterministic testing or custom RPCs. */
  balanceReader?: (address: `0x${string}`) => Promise<bigint>;
}

const ERC20_BALANCE_ABI = parseAbi(["function balanceOf(address owner) view returns (uint256)"]);

export interface AuthSessionPayload {
  address: `0x${string}`;
  tier: TierId;
  balance_raw: string;
  issued_at: number;
  expires_at: number;
}

export interface RateLimitResult {
  allowed: boolean;
  tier: TierId;
  limit: number;
  remaining: number;
  resetAtSec: number;
}

export class TokenGateManager {
  readonly tokenAddress: `0x${string}` | null;
  readonly tokenSymbol: string;
  readonly tokenDecimals: number;
  readonly policies: Record<TierId, TierPolicy>;
  private readonly authSecret: string;
  private readonly sessionTtlSec: number;
  private readonly balanceReader: (address: `0x${string}`) => Promise<bigint>;
  private readonly nonces = new Map<string, { nonce: string; message: string; expiresAtMs: number }>();
  private readonly rateWindows = new Map<string, { count: number; windowStartMs: number }>();
  private readonly explainUsage = new Map<string, { count: number; weekKey: string }>();

  constructor(opts: Partial<TokenGateConfig> = {}) {
    const rawAddr = opts.tokenAddress !== undefined ? opts.tokenAddress : ((process.env.UTILITY_TOKEN_ADDRESS as `0x${string}` | undefined) ?? null);
    this.tokenAddress = rawAddr && /^0x[0-9a-fA-F]{40}$/.test(rawAddr) ? rawAddr : null;
    this.tokenSymbol = opts.tokenSymbol ?? process.env.UTILITY_TOKEN_SYMBOL ?? "NORT";
    this.tokenDecimals = opts.tokenDecimals ?? Number(process.env.UTILITY_TOKEN_DECIMALS ?? 18);
    this.authSecret = opts.authSecret ?? process.env.AUTH_SECRET ?? randomBytes(32).toString("hex");
    this.sessionTtlSec = opts.sessionTtlSec ?? 3600;

    const holderMin = opts.holderMinTokens ?? Number(process.env.HOLDER_TIER_MIN_TOKENS ?? 10_000);
    const builderMin = opts.builderMinTokens ?? Number(process.env.BUILDER_TIER_MIN_TOKENS ?? 100_000);
    const scale = 10n ** BigInt(this.tokenDecimals);

    this.policies = {
      free: {
        id: "free",
        label: "Free / Public",
        min_tokens: "0",
        min_balance_raw: 0n,
        rate_limit_per_min: 30,
        max_bulk_assets: 5,
        alerts_access: "public",
        weekly_explain_quota: 0,
        x402_discount_pct: 0,
        description: "Open access to single-asset proofs, live session clocks, public explorer, and up to 5 assets per bulk call.",
      },
      holder: {
        id: "holder",
        label: "Holder",
        min_tokens: String(holderMin),
        min_balance_raw: BigInt(holderMin) * scale,
        rate_limit_per_min: 180,
        max_bulk_assets: 40,
        alerts_access: "realtime",
        weekly_explain_quota: 25,
        x402_discount_pct: 25,
        description: "Hold-to-access (non-custodial): all 36 Chainlink-fed tokens in one bulk call, higher rate limits, real-time alert feeds, and a funded weekly AI summary allowance.",
      },
      builder: {
        id: "builder",
        label: "Builder / Protocol",
        min_tokens: String(builderMin),
        min_balance_raw: BigInt(builderMin) * scale,
        rate_limit_per_min: 600,
        max_bulk_assets: 250,
        alerts_access: "realtime_webhooks",
        weekly_explain_quota: 150,
        x402_discount_pct: 50,
        description: "Protocol-grade limits: full 212+ Stock Token bulk queries, webhook alert slots, 50% x402 discount, and a larger funded weekly AI summary allowance.",
      },
    };

    if (opts.balanceReader) {
      this.balanceReader = opts.balanceReader;
    } else {
      const rpcUrl = opts.rpcUrl ?? process.env.ROBINHOOD_RPC_URL ?? DEFAULT_ROBINHOOD_RPC_URL;
      const client: PublicClient = createPublicClient({
        chain: robinhoodChain,
        transport: http(rpcUrl, { timeout: 10_000, retryCount: 1 }),
      });
      this.balanceReader = async (address: `0x${string}`): Promise<bigint> => {
        if (!this.tokenAddress) return 0n;
        return (await client.readContract({
          address: this.tokenAddress,
          abi: ERC20_BALANCE_ABI,
          functionName: "balanceOf",
          args: [address],
        })) as bigint;
      };
    }
  }

  get isActive(): boolean {
    return this.tokenAddress !== null;
  }

  /** Issues a one-time EIP-191 challenge message for a wallet address. */
  issueNonce(address: string, nowMs = Date.now()): { address: `0x${string}`; nonce: string; message: string; expires_at: string } | null {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
    const norm = address.toLowerCase();
    const nonce = randomBytes(16).toString("hex");
    const expiresAtMs = nowMs + 5 * 60_000;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const message = [
      "NortAI Non-Custodial Access Verification",
      `Chain: Robinhood Chain (${ROBINHOOD_CHAIN_ID})`,
      `Address: ${address}`,
      `Nonce: ${nonce}`,
      `Expires: ${expiresAt}`,
      "Statement: Sign to verify wallet ownership for hold-to-access API tiers. No transaction or token approval is requested.",
    ].join("\n");

    this.nonces.set(norm, { nonce, message, expiresAtMs });
    return { address: address as `0x${string}`, nonce, message, expires_at: expiresAt };
  }

  resolveTierFromBalance(balanceRaw: bigint): TierId {
    if (balanceRaw >= this.policies.builder.min_balance_raw && this.policies.builder.min_balance_raw > 0n) return "builder";
    if (balanceRaw >= this.policies.holder.min_balance_raw && this.policies.holder.min_balance_raw > 0n) return "holder";
    return "free";
  }

  /** Verifies a signed nonce, checks live ERC-20 balanceOf() on Robinhood Chain, and mints a bearer token. */
  async verifyWalletAndIssueToken(
    address: string,
    signature: string,
    nowMs = Date.now(),
  ): Promise<
    | { ok: true; token: string; session: AuthSessionPayload; policy: TierPolicy; token_gating_active: boolean }
    | { ok: false; code: string; message: string }
  > {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
      return { ok: false, code: "invalid_address", message: "Expected a 0x-prefixed 40-hex-char EVM address." };
    }
    const norm = address.toLowerCase();
    const entry = this.nonces.get(norm);
    if (!entry) {
      return { ok: false, code: "nonce_missing", message: "No active nonce found for this address. Request POST /v1/auth/nonce first." };
    }
    if (nowMs > entry.expiresAtMs) {
      this.nonces.delete(norm);
      return { ok: false, code: "nonce_expired", message: "Sign-in nonce expired. Request a new nonce." };
    }

    let validSig = false;
    try {
      validSig = await verifyMessage({
        address: address as `0x${string}`,
        message: entry.message,
        signature: signature as `0x${string}`,
      });
    } catch {
      validSig = false;
    }
    if (!validSig) {
      return { ok: false, code: "invalid_signature", message: "EIP-191 signature did not recover the claimed wallet address." };
    }
    // Consume nonce (prevents replay).
    this.nonces.delete(norm);

    let balanceRaw = 0n;
    if (this.tokenAddress) {
      try {
        balanceRaw = await this.balanceReader(address as `0x${string}`);
      } catch (err) {
        return {
          ok: false,
          code: "balance_read_failed",
          message: `Could not read ${this.tokenSymbol} balanceOf on Robinhood Chain: ${err instanceof Error ? err.message : String(err)}`,
        };
      }
    }

    const tier: TierId = this.tokenAddress ? this.resolveTierFromBalance(balanceRaw) : "free";
    const nowSec = Math.floor(nowMs / 1000);
    const payload: AuthSessionPayload = {
      address: address as `0x${string}`,
      tier,
      balance_raw: balanceRaw.toString(),
      issued_at: nowSec,
      expires_at: nowSec + this.sessionTtlSec,
    };

    const token = this.signToken(payload);
    return {
      ok: true,
      token,
      session: payload,
      policy: this.policies[tier],
      token_gating_active: this.isActive,
    };
  }

  private signToken(payload: AuthSessionPayload): string {
    const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const mac = createHmac("sha256", this.authSecret).update(body).digest("base64url");
    return `evl_${body}.${mac}`;
  }

  verifyBearerToken(token: string, nowMs = Date.now()): AuthSessionPayload | null {
    if (!token.startsWith("evl_")) return null;
    const raw = token.slice(4);
    const dot = raw.indexOf(".");
    if (dot <= 0) return null;
    const body = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    const expected = createHmac("sha256", this.authSecret).update(body).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AuthSessionPayload;
      if (Math.floor(nowMs / 1000) >= payload.expires_at) return null;
      return payload;
    } catch {
      return null;
    }
  }

  /** `minLimit` raises the tier's limit for this call (used for the website's own page requests). */
  checkRateLimit(key: string, tier: TierId, nowMs = Date.now(), minLimit = 0): RateLimitResult {
    const limit = Math.max(this.policies[tier].rate_limit_per_min, minLimit);
    const windowMs = 60_000;
    const existing = this.rateWindows.get(key);
    if (!existing || nowMs - existing.windowStartMs >= windowMs) {
      this.rateWindows.set(key, { count: 1, windowStartMs: nowMs });
      return {
        allowed: true,
        tier,
        limit,
        remaining: Math.max(0, limit - 1),
        resetAtSec: Math.ceil((nowMs + windowMs) / 1000),
      };
    }
    const nextCount = existing.count + 1;
    existing.count = nextCount;
    return {
      allowed: nextCount <= limit,
      tier,
      limit,
      remaining: Math.max(0, limit - nextCount),
      resetAtSec: Math.ceil((existing.windowStartMs + windowMs) / 1000),
    };
  }

  /** Tracks weekly funded AI summary allowance per wallet. */
  consumeExplainQuota(walletAddress: string, tier: TierId, nowMs = Date.now()): { allowed: boolean; used: number; quota: number } {
    const quota = this.policies[tier].weekly_explain_quota;
    const weekKey = String(Math.floor(nowMs / (7 * 86_400_000)));
    const key = walletAddress.toLowerCase();
    const entry = this.explainUsage.get(key);
    const used = entry && entry.weekKey === weekKey ? entry.count : 0;
    if (used >= quota) return { allowed: false, used, quota };
    this.explainUsage.set(key, { count: used + 1, weekKey });
    return { allowed: true, used: used + 1, quota };
  }

  /** Public description of active tiers for /v1/tiers and the web explorer. */
  describePublicTiers() {
    return {
      mode: this.isActive ? "active" : "pre_launch",
      chain_id: ROBINHOOD_CHAIN_ID,
      token_address: this.tokenAddress,
      token_symbol: this.tokenSymbol,
      token_decimals: this.tokenDecimals,
      custody_model: "non_custodial_balance_check",
      note: this.isActive
        ? "Sign a free EIP-191 message at /v1/auth/nonce -> /v1/auth/verify to unlock hold-to-access tiers based on live on-chain balanceOf()."
        : "Pre-launch mode: UTILITY_TOKEN_ADDRESS is not set yet. All callers receive free-tier access; set UTILITY_TOKEN_ADDRESS on Robinhood Chain (4663) to activate hold-to-access tiers.",
      tiers: (["free", "holder", "builder"] as TierId[]).map((id) => {
        const p = this.policies[id];
        return {
          id: p.id,
          label: p.label,
          min_tokens: p.min_tokens,
          rate_limit_per_min: p.rate_limit_per_min,
          max_bulk_assets: p.max_bulk_assets,
          alerts_access: p.alerts_access,
          weekly_explain_quota: p.weekly_explain_quota,
          x402_discount_pct: p.x402_discount_pct,
          description: p.description,
        };
      }),
    };
  }
}
