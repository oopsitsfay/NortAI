import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif, Inter_Tight } from "next/font/google";
import "./globals.css";
import { PageBackdrop } from "@/components/nortai/glass";
import { Navbar } from "@/components/nortai/navbar";
import { Footer } from "@/components/nortai/footer";
import { ContentShell } from "@/components/nortai/content-shell";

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

const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-display",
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
    default: "nort · your agent's second opinion",
    template: "%s · nort",
  },
  description:
    "A council of agents checks a trade before your agent makes it, then gives one plain answer: allow, caution or block. Every answer is signed and anchored on Solana. Stock tokens, any token by contract, a market radar, a chat and watch agents, over the web, REST and MCP. Built on CoinGecko data.",
  openGraph: {
    title: "nort · your agent's second opinion",
    description:
      "A council of agents checks a trade before your agent makes it, then gives one plain answer: allow, caution or block. Every answer is signed and anchored on Solana. Stock tokens, any token by contract, a market radar, a chat and watch agents, over the web, REST and MCP. Built on CoinGecko data.",
    type: "website",
    siteName: "nort",
  },
  twitter: {
    card: "summary_large_image",
    title: "nort · your agent's second opinion",
    description:
      "A council of agents checks a trade before your agent makes it, then gives one plain answer: allow, caution or block. Every answer is signed and anchored on Solana. Stock tokens, any token by contract, a market radar, a chat and watch agents, over the web, REST and MCP. Built on CoinGecko data.",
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
      className={`${geist.variable} ${geistMono.variable} ${instrumentSerif.variable} ${interTight.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23050D0A'/%3E%3Cpath d='M7.5 24.5V8.25L21.5 23.75V14.25' stroke='%23FFFFFF' stroke-width='3.1' fill='none' stroke-linecap='square'/%3E%3Cpath d='M21.5 5.5L23.15 9.35L27 11L23.15 12.65L21.5 16.5L19.85 12.65L16 11L19.85 9.35L21.5 5.5Z' fill='%2319D38F'/%3E%3C/svg%3E"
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
          <ContentShell>{children}</ContentShell>
          <Footer />
        </div>
      </body>
    </html>
  );
}
