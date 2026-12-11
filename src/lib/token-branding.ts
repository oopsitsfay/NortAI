// Official brand colors and Robinhood Chain Stock Token logo URLs.
// Every active Stock Token on Robinhood Chain (4663) has an official PNG logo served
// at https://cdn.robinhood.com/ncw_assets/logos/<lowercase_contract>.png.

export interface TokenBrandStyle {
  symbol: string;
  color: string; // Primary official brand hex
  softBg: string; // Subtle tinted fill for light/dark badges
  border: string; // Subtle tinted border
}

const KNOWN_BRAND_COLORS: Record<string, string> = {
  // All 36 Chainlink-fed Stock Tokens on Robinhood Chain
  AAPL: "#111827",
  AMD: "#ED1C24",
  AMZN: "#FF9900",
  ANT: "#D97757", // Anthropic terracotta
  ASML: "#0F238C",
  BABA: "#FF6A00",
  CLSK: "#F59E0B",
  COIN: "#0052FF",
  CRCL: "#00C389", // Circle
  CRWV: "#2563EB", // CoreWeave
  DELL: "#007DB8",
  EWY: "#1D4ED8",
  GME: "#E21D24",
  GOOGL: "#4285F4", // Alphabet / Google Blue
  INTC: "#0071C5",
  IONQ: "#0D9488",
  META: "#0866FF",
  MSFT: "#00A4EF",
  MSTR: "#D9232E",
  MU: "#0077C8",
  NBIS: "#4F46E5",
  NVDA: "#76B900", // NVIDIA Green
  ORCL: "#F80000",
  PLTR: "#1F2937",
  QQQ: "#0033A0",
  RGTI: "#0891B2",
  RKLB: "#0284C7",
  SGOV: "#0F766E",
  SLV: "#64748B",
  SNDK: "#E11D48",
  SPCX: "#0F4C81", // SpaceX deep aerospace blue
  SPY: "#047857",
  TSLA: "#E31937", // Tesla Red
  TSM: "#B91C1C",
  USAR: "#15803D",
  USO: "#B45309",
  // Additional high-profile Robinhood Stock Tokens
  NFLX: "#E50914",
  CRM: "#00A1E0",
  HOOD: "#00C805",
  JPM: "#117ACA",
  V: "#1A1F71",
  MA: "#EB001B",
  DIS: "#113CCF",
  UBER: "#111827",
  SHOP: "#95BF47",
  ARM: "#0091BD",
  AVGO: "#CC092F",
  SNOW: "#29B5E8",
  NET: "#F38020",
  PYPL: "#003087",
  SPOT: "#1DB954",
  ABNB: "#FF5A5F",
  VOO: "#96151D",
  GLD: "#CA8A04",
  XOM: "#EE1C25",
  WMT: "#0071CE",
  COST: "#E31837",
  KO: "#F40009",
  PEP: "#004B93",
  NKE: "#111111",
  BA: "#0039A6",
  GS: "#7399C6",
};

const FALLBACK_PALETTE = [
  "#047857",
  "#1D4ED8",
  "#0284C7",
  "#B45309",
  "#BE123C",
  "#0F766E",
  "#4338CA",
  "#334155",
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(4, 120, 87, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getTokenBrand(symbol: string | null | undefined): TokenBrandStyle {
  const sym = (symbol ?? "").trim().toUpperCase();
  let color = KNOWN_BRAND_COLORS[sym];
  if (!color) {
    let hash = 0;
    for (let i = 0; i < sym.length; i++) {
      hash = (hash * 31 + sym.charCodeAt(i)) >>> 0;
    }
    color = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length] ?? "#047857";
  }
  return {
    symbol: sym || "TKN",
    color,
    softBg: hexToRgba(color, 0.11),
    border: hexToRgba(color, 0.32),
  };
}

export function getTokenLogoUrl(
  contract: string | null | undefined,
  explicitLogoUrl?: string | null,
  symbol?: string | null,
): string | null {
  if (contract && /^0x[0-9a-fA-F]{40}$/.test(contract)) {
    const sym = symbol ? `?s=${encodeURIComponent(symbol.trim().toUpperCase())}` : "";
    return `/api/logo/${contract.toLowerCase()}${sym}`;
  }
  if (explicitLogoUrl && explicitLogoUrl.startsWith("http")) {
    return explicitLogoUrl;
  }
  return null;
}
