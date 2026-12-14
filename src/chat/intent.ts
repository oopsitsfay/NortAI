// Chat mode: turns one message into a plan of what the agents should look up. Pure rules, no network,
// so the chat works without an AI model; when one is set, it can plan instead (see service.ts) and this
// is the fallback.
import { guessNetwork, type TokenNetwork } from "../markets/token-check";

export type TokenFocus = "full" | "holders" | "creator" | "liquidity" | "chart";
export type RadarFocus = "gainers" | "losers" | "memes" | "pools" | "brief";

/** How the user named a token: a contract address, or a name/symbol to search for. */
export type TokenRef =
  | { kind: "address"; address: string; network: TokenNetwork | null }
  | { kind: "query"; query: string; network: TokenNetwork | null }
  | { kind: "context" };

export type ChatStep =
  | { tool: "token"; token: TokenRef; focus: TokenFocus }
  | { tool: "compare"; a: TokenRef; b: TokenRef }
  | { tool: "radar"; focus: RadarFocus }
  | { tool: "stocks" }
  /** A wallet's tokens and their risk: addresses from the message, or the user's own ("my bag"). */
  | { tool: "wallet"; wallets: string[] | "context" }
  | { tool: "help"; reason: "greeting" | "unknown" | "need_token" | "need_wallet" };

export interface ChatContextToken {
  network: TokenNetwork;
  address: string;
  symbol: string | null;
}

export interface ChatContext {
  /** The token the conversation is about, so "who holds it?" works as a follow-up. */
  token?: ChatContextToken | null;
  /** The user's own wallets (from their watch agent), so "how's my bag?" works. */
  wallets?: string[] | null;
}

export const MAX_CHAT_MESSAGE = 500;

const SOLANA_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM_RE = /^0x[0-9a-fA-F]{40}$/;

const NETWORK_HINTS: [RegExp, TokenNetwork][] = [
  [/\b(?:on|in)\s+(?:solana|sol)\b/i, "solana"],
  [/\b(?:on|in)\s+base\b/i, "base"],
  [/\b(?:on|in)\s+(?:eth|ethereum|mainnet)\b/i, "eth"],
  [/\b(?:on|in)\s+(?:bsc|bnb|bnb chain|binance)\b/i, "bsc"],
];

const TOPIC = {
  holders: /\b(holders?|whales?|top wallets?|distribution|concentrat\w*|who (?:holds|owns))\b/i,
  creator: /\b(dev|devs|developer|creator|deployer|team wallet|insiders?)\b/i,
  liquidity: /\b(liquidity|liq|lp|pools?|locked)\b/i,
  chart: /\b(chart|candles?|graph|price action)\b/i,
  safety: /\b(safe|safety|rug\w*|scam|honeypot|check|scan|legit|risk\w*|audit|trust|dyor|look at|analy[sz]e)\b/i,
  price: /\b(price|worth|cost|trading at)\b/i,
  compare: /\b(vs\.?|versus|compare|compared|or)\b/i,
  gainers: /\b(gainers?|pumping|pumps?|top movers?|movers|going up|winners?|mooning|green)\b/i,
  losers: /\b(losers?|dumping|bleeding|going down|red|crash\w*|falling)\b/i,
  memes: /\b(memes?|memecoins?)\b/i,
  pools: /\b(hot pools?|trending|new pools?|hot pairs?|pairs|new launches|launches)\b/i,
  brief: /\b(market|brief|mood|sentiment|overview|today|happening|vibe|how'?s it going)\b/i,
  stocks: /\b(stocks?|xstocks?|tokeni[sz]ed stocks?|equit\w+)\b/i,
  greeting: /^\s*(hi|hey|hello|yo|gm|sup|hola|help|what can you do\??|who are you\??)\s*[!.?]*\s*$/i,
  wallet: /\b(wallets?|portfolio|holdings|bags?|positions)\b|\bwhat (?:do|does)\b.*\b(?:hold|own)\b/i,
  mine: /\b(my|mine|i|i'm|im)\b/i,
  // A follow-up about the token already on the table.
  pronoun: /\b(it|this|that|this token|that token|the token|this coin|that coin|this one|that one)\b/i,
};

/** Words that are never a token name in these questions. */
const STOP = new Set(
  (
    "a an the is are was were be been it its this that these those what whats which who whom whose how why when where " +
    "do does did can could should would will shall may might must i me my we you your yo our they them their he she " +
    "of on in at to for from by with about into over under and or but vs versus compare compared than then so if " +
    "safe safety rug rugs rugged rugpull scam honeypot check scan legit risk risky audit trust dyor look analyze analyse " +
    "holders holder whales whale top wallets wallet distribution who holds owns dev devs developer creator deployer team insiders " +
    "liquidity liq lp pool pools locked chart candles candle graph price action worth cost trading token tokens coin coins " +
    "please pls plz tell show give me any some one ok okay thanks thank hey hi hello gm good bad buy sell hold now today " +
    "solana sol base eth ethereum bsc bnb chain mainnet network contract address ca mint not no yes really still just also " +
    "sold selling sell sells dumped dumping pump pumping pumped mooning moon going up down out much many more most less least " +
    "market markets brief mood sentiment overview happening vibe vibes overall right whole crypto"
  ).split(" "),
);

function cleanWord(w: string): string {
  return w.replace(/^[^\w$]+|[^\w]+$/g, "");
}

/** Contract addresses in the message, in order. */
export function findAddresses(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\s,;()[\]{}<>"'`|]+/)) {
    const w = raw.replace(/^[^0-9A-Za-z]+|[^0-9A-Za-z]+$/g, "");
    if ((SOLANA_RE.test(w) && /\d/.test(w)) || EVM_RE.test(w)) if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** Token names the user probably means: $CASHTAGS first, then words that aren't question words. */
export function findTokenNames(text: string): string[] {
  const tags = [...text.matchAll(/\$([A-Za-z][A-Za-z0-9]{1,14})\b/g)].map((m) => m[1]!);
  if (tags.length) return [...new Set(tags.map((t) => t.toUpperCase()))].slice(0, 2);
  const words = text
    .split(/[\s,;:!?()[\]{}"]+/)
    .map(cleanWord)
    .filter((w) => /^[A-Za-z][A-Za-z0-9]{1,14}$/.test(w) && !STOP.has(w.toLowerCase()));
  return [...new Set(words)].slice(0, 2);
}

function networkHint(text: string): TokenNetwork | null {
  for (const [re, net] of NETWORK_HINTS) if (re.test(text)) return net;
  return null;
}

function tokenFocus(text: string): TokenFocus {
  if (TOPIC.creator.test(text)) return "creator";
  if (TOPIC.holders.test(text)) return "holders";
  if (TOPIC.chart.test(text)) return "chart";
  if (TOPIC.liquidity.test(text) && !TOPIC.safety.test(text)) return "liquidity";
  return "full";
}

/** One message (and what the chat is already about) to a list of steps for the agents. */
export function planMessage(message: string, context: ChatContext = {}): ChatStep[] {
  const text = message.trim().slice(0, MAX_CHAT_MESSAGE);
  if (!text || TOPIC.greeting.test(text)) return [{ tool: "help", reason: "greeting" }];
  const hint = networkHint(text);
  const addresses = findAddresses(text);
  const ref = (a: string): TokenRef => ({ kind: "address", address: a, network: hint ?? guessNetwork(a) });

  // Wallets: "check wallet <address>", "what does <address> hold?", "how's my bag?".
  const aboutWallet = TOPIC.wallet.test(text) && !/\btop wallets?\b|\bwho (?:holds|owns)\b/i.test(text);
  if (aboutWallet && addresses.length >= 1 && addresses.every((a) => SOLANA_RE.test(a))) return [{ tool: "wallet", wallets: addresses.slice(0, 5) }];
  if (aboutWallet && addresses.length === 0 && TOPIC.mine.test(text)) {
    return [context.wallets?.length ? { tool: "wallet", wallets: "context" } : { tool: "help", reason: "need_wallet" }];
  }

  // Two tokens and a comparison word: compare them.
  if (addresses.length >= 2) return [{ tool: "compare", a: ref(addresses[0]!), b: ref(addresses[1]!) }];
  if (addresses.length === 1) return [{ tool: "token", token: ref(addresses[0]!), focus: tokenFocus(text) }];

  // Market-wide questions, unless the message is clearly about one named token.
  const names = findTokenNames(text);
  const hasCashtag = /\$[A-Za-z]/.test(text);
  const marketWords = TOPIC.gainers.test(text) || TOPIC.losers.test(text) || TOPIC.memes.test(text) || TOPIC.pools.test(text);
  const aboutToken = TOPIC.safety.test(text) || TOPIC.holders.test(text) || TOPIC.creator.test(text) || TOPIC.chart.test(text) || TOPIC.price.test(text);

  if (names.length >= 2 && TOPIC.compare.test(text)) {
    return [{ tool: "compare", a: { kind: "query", query: names[0]!, network: hint }, b: { kind: "query", query: names[1]!, network: hint } }];
  }
  if (!hasCashtag && marketWords && !(aboutToken && names.length > 0)) {
    const steps: ChatStep[] = [];
    if (TOPIC.gainers.test(text)) steps.push({ tool: "radar", focus: "gainers" });
    if (TOPIC.losers.test(text)) steps.push({ tool: "radar", focus: "losers" });
    if (TOPIC.memes.test(text)) steps.push({ tool: "radar", focus: "memes" });
    if (TOPIC.pools.test(text)) steps.push({ tool: "radar", focus: "pools" });
    return steps.slice(0, 2);
  }
  if (TOPIC.stocks.test(text) && !hasCashtag) return [{ tool: "stocks" }];
  if (TOPIC.brief.test(text) && !hasCashtag && !aboutToken && names.length === 0) return [{ tool: "radar", focus: "brief" }];

  // Follow-ups: "who holds it?", "did the dev sell?", "show the chart".
  const followUp = (TOPIC.pronoun.test(text) || names.length === 0) && (aboutToken || TOPIC.liquidity.test(text));
  if (followUp && context.token) return [{ tool: "token", token: { kind: "context" }, focus: tokenFocus(text) }];

  if (names.length > 0 && (aboutToken || hasCashtag || TOPIC.liquidity.test(text) || text.split(/\s+/).length <= 3)) {
    return [{ tool: "token", token: { kind: "query", query: names[0]!, network: hint }, focus: tokenFocus(text) }];
  }
  if (TOPIC.brief.test(text)) return [{ tool: "radar", focus: "brief" }];
  if (followUp) return [{ tool: "help", reason: "need_token" }];
  return [{ tool: "help", reason: "unknown" }];
}
