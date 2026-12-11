// Exact fixed-point decimal arithmetic using BigInt scaled to 1e18.
// Prevents IEEE-754 rounding errors when combining 18-decimal ERC-8056 multipliers
// with 8-decimal Chainlink answers and decimal REST quotes.

export const SCALE = 18;
export const ONE = 10n ** 18n;

/** Parses a decimal string (e.g. "340.85", "1.001148322800714293") into a 1e18-scaled BigInt. */
export function parseDecimalToScaled(input: string): bigint | null {
  const s = input.trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith("-");
  const unsigned = s.replace(/^[+-]/, "");
  const [intPart = "0", fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.length >= SCALE ? fracPart.slice(0, SCALE) : fracPart.padEnd(SCALE, "0");
  const val = BigInt(intPart) * ONE + BigInt(paddedFrac);
  return neg ? -val : val;
}

/** Converts an integer value with `decimals` decimal places (e.g. Chainlink 8-dp answer) to 1e18-scaled BigInt. */
export function intWithDecimalsToScaled(rawInt: string | bigint, decimals: number): bigint | null {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;
  let bi: bigint;
  try {
    bi = typeof rawInt === "bigint" ? rawInt : BigInt(rawInt.trim());
  } catch {
    return null;
  }
  if (decimals === SCALE) return bi;
  if (decimals < SCALE) return bi * 10n ** BigInt(SCALE - decimals);
  return bi / 10n ** BigInt(decimals - SCALE);
}

/** Formats a 1e18-scaled BigInt as a fixed-precision decimal string (default 6 dp, trimming unnecessary trailing zeros if requested). */
export function formatScaled(value: bigint, precision = 8, trimTrailing = true): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const factor = 10n ** BigInt(SCALE - precision);
  // Half-away-from-zero rounding
  const rounded = precision < SCALE ? (abs + factor / 2n) / factor : abs * 10n ** BigInt(precision - SCALE);
  const div = 10n ** BigInt(precision);
  const intPart = rounded / div;
  const fracPart = (rounded % div).toString().padStart(precision, "0");
  const cleanFrac = trimTrailing ? fracPart.replace(/0+$/, "") : fracPart;
  const body = cleanFrac.length > 0 ? `${intPart.toString()}.${cleanFrac}` : intPart.toString();
  return neg && body !== "0" ? `-${body}` : body;
}

/** Multiplies two 1e18-scaled numbers -> 1e18-scaled. */
export function mulScaled(a: bigint, b: bigint): bigint {
  return (a * b) / ONE;
}

/** Divides two 1e18-scaled numbers -> 1e18-scaled. Returns null on zero divisor. */
export function divScaled(a: bigint, b: bigint): bigint | null {
  if (b === 0n) return null;
  return (a * ONE) / b;
}

/** Arithmetic mean of two 1e18-scaled numbers. */
export function midScaled(a: bigint, b: bigint): bigint {
  return (a + b) / 2n;
}

/** Signed difference `(a - b) / b` in basis points (1 bp = 0.01%), half-away-from-zero rounded to 2 dp. */
export function diffBps(a: bigint, b: bigint): number | null {
  if (b === 0n) return null;
  const num = (a - b) * 1_000_000n;
  const absNum = num < 0n ? -num : num;
  const absDen = b < 0n ? -b : b;
  const rounded = (absNum + absDen / 2n) / absDen;
  const signed = (num < 0n) !== (b < 0n) ? -rounded : rounded;
  return Number(signed) / 100;
}
