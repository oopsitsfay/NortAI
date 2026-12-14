// The watch agent as this browser knows it. Without sign-in it lives only here; when signed in, the server
// keeps the real copy and this one mirrors its wallets so the chat can answer "how's my bag?".
import type { PortfolioScan, WatchAlert, WatchedToken, WatchRules } from "@/agents/wallet";

export const AGENT_LOCAL_KEY = "nortai:agent:v1";

export interface LocalAgent {
  name: string;
  wallets: string[];
  tokens: WatchedToken[];
  rules: Partial<WatchRules>;
  /** The last scan; its holdings go back to the server so the next scan can say what changed. */
  last_scan: PortfolioScan | null;
  alerts: WatchAlert[];
  /** Alerts after this time are new to the user. */
  seen_at: string | null;
}

export function emptyAgent(): LocalAgent {
  return { name: "", wallets: [], tokens: [], rules: {}, last_scan: null, alerts: [], seen_at: null };
}

export function loadAgent(): LocalAgent | null {
  try {
    const raw = window.localStorage.getItem(AGENT_LOCAL_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LocalAgent>;
    if (!v || typeof v.name !== "string") return null;
    return { ...emptyAgent(), ...v };
  } catch {
    return null;
  }
}

export function saveAgent(a: LocalAgent | null): void {
  try {
    if (a) window.localStorage.setItem(AGENT_LOCAL_KEY, JSON.stringify(a));
    else window.localStorage.removeItem(AGENT_LOCAL_KEY);
  } catch {
    // Storage full or blocked: the agent still works for this visit.
  }
}

/** The wallets "my bag" means in the chat. */
export function agentWallets(): string[] {
  if (typeof window === "undefined") return [];
  return loadAgent()?.wallets.slice(0, 5) ?? [];
}
