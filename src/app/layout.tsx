import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/nortai/theme-provider";
import { Navbar } from "@/components/nortai/navbar";
import { Footer } from "@/components/nortai/footer";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "NortAI — Verifiable Market State for Stock Tokens",
    template: "%s · NortAI",
  },
  description:
    "Read-only, session-aware proof and signal infrastructure for Stock Tokens on Robinhood Chain (chain ID 4663). Exact 18-decimal corporate-action normalisation, three independent market clocks, and block-pinned EIP-712 proofs.",
  openGraph: {
    title: "NortAI — Verifiable Market State for Stock Tokens",
    description:
      "Session-aware market clocks, exact multiplier normalisation, and verifiable EIP-712 proofs for Stock Tokens on Robinhood Chain (4663).",
    type: "website",
  },
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var t = localStorage.getItem('nortai-theme');
    if (t === 'dark') document.documentElement.classList.add('dark');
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
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%230B0F17'/%3E%3Cpath d='M9 16.5l4.8 4.8L23 11' stroke='%2310B981' stroke-width='3.2' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col bg-background text-foreground">
        <ThemeProvider>
          <Navbar />
          <div className="flex-1">{children}</div>
          <Footer />
        </ThemeProvider>
      </body>
    </html>
  );
}
