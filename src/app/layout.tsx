import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { PageBackdrop } from "@/components/nortai/glass";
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
    default: "NortAI — Stock tokens, checked against the real stock",
    template: "%s · NortAI",
  },
  description:
    "Five agents check tokenized stocks against the real stock, aware of the market session, and sign every answer into a record anyone can re-check. Built on CoinGecko market and on-chain data, with a market radar, a rug check, a chat and watch agents.",
  openGraph: {
    title: "NortAI — Stock tokens, checked against the real stock",
    description:
      "Five agents check tokenized stocks against the real stock, aware of the market session, and sign every answer into a record anyone can re-check. Built on CoinGecko market and on-chain data, with a market radar, a rug check, a chat and watch agents.",
    type: "website",
    siteName: "NortAI",
  },
  twitter: {
    card: "summary_large_image",
    title: "NortAI — Stock tokens, checked against the real stock",
    description:
      "Five agents check tokenized stocks against the real stock, aware of the market session, and sign every answer into a record anyone can re-check. Built on CoinGecko market and on-chain data, with a market radar, a rug check, a chat and watch agents.",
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
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%230B0F17'/%3E%3Cpath d='M7.5 24.5V8.25L21.5 23.75V14.25' stroke='%23FFFFFF' stroke-width='3.1' fill='none' stroke-linecap='square'/%3E%3Cpath d='M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z' fill='%2310B981'/%3E%3C/svg%3E"
        />
      </head>
      <body className="min-h-screen text-foreground font-sans relative">
        <PageBackdrop />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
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
