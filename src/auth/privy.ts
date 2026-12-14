// Sign-in with Privy for personal agents. The browser gets an access token from Privy (a JWT signed with the
// app's key) and sends it in the X-Privy-Token header; the server checks it against the app's public keys.
// Set PRIVY_APP_ID (or NEXT_PUBLIC_PRIVY_APP_ID, the same value the page uses). No secret is needed.
import { createRemoteJWKSet, jwtVerify } from "jose";

export interface PrivyUser {
  /** Privy's user id, e.g. "did:privy:cm…". */
  userId: string;
}

export type PrivyVerifier = (token: string) => Promise<PrivyUser | null>;

export function privyAppId(): string | null {
  return process.env.PRIVY_APP_ID || process.env.NEXT_PUBLIC_PRIVY_APP_ID || null;
}

export function validPrivyUserId(id: string): boolean {
  return /^did:privy:[A-Za-z0-9]{8,64}$/.test(id);
}

/** A verifier for one Privy app, or null when no app is set. */
export function createPrivyVerifier(appId: string | null = privyAppId()): PrivyVerifier | null {
  if (!appId) return null;
  const jwks = createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${encodeURIComponent(appId)}/jwks.json`));
  return async (token: string) => {
    try {
      const { payload } = await jwtVerify(token, jwks, { issuer: "privy.io", audience: appId });
      return typeof payload.sub === "string" && validPrivyUserId(payload.sub) ? { userId: payload.sub } : null;
    } catch {
      return null;
    }
  };
}
