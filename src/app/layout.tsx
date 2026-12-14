import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/nortai/navbar";
import { Footer } from "@/components/nortai/footer";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://nortai.vercel.app"),
  title: {
    default: "NortAI — An Agent Council for Stock Tokens",
    template: "%s · NortAI",
  },
  description:
    "Four agents and a super agent check stock tokens on Solana with CoinGecko data, and sign every step into a verifiable record. Plus session-aware, signed market state for Stock Tokens on Robinhood Chain (4663).",
  openGraph: {
    title: "NortAI — Verifiable Market State for Stock Tokens",
    description:
      "Three independent market clocks, exact multiplier normalisation, and verifiable EIP-712 proofs for Stock Tokens on Robinhood Chain (4663).",
    type: "website",
    siteName: "NortAI",
  },
  twitter: {
    card: "summary_large_image",
    title: "NortAI — Verifiable Market State for Stock Tokens",
    description:
      "Session-aware market clocks, exact 18-decimal normalisation, and block-pinned EIP-712 proofs on Robinhood Chain (4663).",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen text-foreground font-sans relative">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <div className="relative z-10 flex min-h-screen flex-col">
          <Navbar />
          <div id="main-content" className="flex-1 w-full max-w-full overflow-x-clip">
            {children}
          </div>
          <Footer />
        </div>
      </body>
    </html>
  );
}
