import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/nortai/theme-provider";
import { FluidBackground } from "@/components/nortai/glass";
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
    default: "NortAI — Verifiable Market State for Stock Tokens",
    template: "%s · NortAI",
  },
  description:
    "Session-aware market intelligence, exact 18-decimal corporate-action normalisation, and block-pinned EIP-712 proofs for Stock Tokens on Robinhood Chain (chain ID 4663).",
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

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('nortai-theme');
    if (t === 'dark') document.documentElement.classList.add('dark');
    var p = localStorage.getItem('nortai-palette');
    document.documentElement.setAttribute('data-palette', p || 'prism');
  } catch (e) {}
})();
`;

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
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen text-foreground font-sans relative">
        <FluidBackground />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to main content
        </a>
        <div className="relative z-10 flex min-h-screen flex-col">
          <ThemeProvider>
            <Navbar />
            <div id="main-content" className="flex-1 w-full max-w-full overflow-x-clip">
              {children}
            </div>
            <Footer />
          </ThemeProvider>
        </div>
      </body>
    </html>
  );
}
