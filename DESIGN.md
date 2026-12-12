# Design System Inspired by NortAI

> **Canonical `DESIGN.md`** for **NortAI** (`https://nortai.vercel.app`) — a non-custodial, session-aware, agent-readable proof and signal platform for Stock Tokens on Robinhood Chain (`chain ID 4663`).
> Drop this file into any coding or design agent session so every new page, dashboard, chart, or marketing section stays 100% faithful to NortAI's visual language.

---

## 1. Visual Theme & Atmosphere

NortAI uses **Swiss Institutional Fintech** visual precision paired with **cryptographic proof transparency**. The interface feels like a financial ledger engineered for quantitative desks, auditors, and autonomous agents — never a speculative crypto landing page.

- **Primary Mode (Default): Clean Architectural Light**
  - Crisp pure-white canvas (`#FFFFFF`) alternating across six subtly tinted structural scroll bands (`Hero Emerald Mist`, `Cool Slate`, `Pure Paper`, `Emerald Wash`, `Warm Parchment`, `Obsidian CTA Band`).
  - Ink-black primary typography (`#0B0F17`) separated by razor-sharp `1px` hairlines (`#E4E7EC`) and whisper-light card elevation.
- **Alternate Mode: Pitch-Black Obsidian Dark**
  - User-toggleable in the navbar (persisted in `localStorage` with a zero-flash `<head>` init script).
  - Matte carbon canvas (`#090B0E`), dark slate surfaces (`#0E1117` / `#11151C`), steel hairlines (`#1E242E`), and crisp off-white ink (`#F4F6F9`).
- **Focal Signal Accent:** Institutional Emerald (`#047857` Light / `#10B981` Dark), reserved strictly for verified proof states, live session pulses, editorial italic emphasis, and the directional apex of the NortAI mark.
- **Density & Cadence:** High-clarity institutional density — generous macro whitespace around sections (`py-16` to `py-24`) combined with tightly structured, tabular-aligned micro-data cards (`tabular-nums` monospace for every price, basis-point spread, multiplier, block height, and EIP-712 hash).
- **Brand Mark (`NortAIMark`):** An architectural angular `N` fused with a 4-point emerald North-Star apex (`#10B981`) inside a crisp rounded square (`bg-foreground text-background`), signifying "true north" and verifiable financial state.

---

## 2. Color Palette & Roles

### Core Surfaces & Ink

| Semantic Role | CSS Token | Light Hex | Obsidian Dark Hex | Functional Role |
|---|---|---|---|---|
| Canvas Background | `--background` | `#FFFFFF` | `#090B0E` | Primary page ground & sticky navbar base (`85%` opacity + `backdrop-blur-md`) |
| Primary Ink | `--foreground` | `#0B0F17` | `#F4F6F9` | Headlines, active nav links, primary prices, dark primary buttons |
| Stepped Surface | `--surface` | `#F7F8FA` | `#0E1117` | Recessed containers, table headers, ET clock pill, code headers |
| Elevated Card | `--card` | `#FFFFFF` | `#11151C` | Proof dossier cards, session clock cards, directory panes |
| Primary Action Fill | `--primary` | `#0B0F17` | `#F4F6F9` | High-contrast solid CTA buttons (`Open Live Explorer`, `Launch Explorer`) |
| Primary Action Ink | `--primary-foreground` | `#FFFFFF` | `#090B0E` | Text and arrows inside primary CTA buttons |
| Secondary / Muted Fill | `--muted` | `#F2F4F7` | `#161B24` | Inactive tabs, neutral pills, hover fills |
| Muted Ink | `--muted-foreground` | `#475467` | `#98A2B3` | Subtitles, metadata labels, helper copy (`≥ 7.4:1` AA/AAA contrast) |
| Hairline Border | `--border` | `#E4E7EC` | `#1E242E` | All `1px` card outlines, dividers, table rows |
| Strong Border | `--border-strong` | `#CBD2DC` | `#2F394A` | Hover borders, active filter outlines, emphasized dividers |
| Input Border | `--input` | `#D0D7E2` | `#27303F` | Search bars, JSON proof textarea, filter inputs |
| Focus Ring | `--ring` | `#059669` | `#10B981` | `2px` `:focus-visible` keyboard focus outline (`offset: 2px`) |

### Semantic Status & Signal Tokens

| Status | Light Text / Dot | Light Soft Fill | Light Border | Dark Text / Dot | Dark Soft Fill | Dark Border | Trigger Conditions |
|---|---|---|---|---|---|---|---|
| **Verified / Healthy** (`emerald`) | `#047857` | `#ECFDF5` | `#A7F3D0` | `#10B981` | `rgba(16, 185, 129, 0.12)` | `rgba(16, 185, 129, 0.32)` | `VERIFIED`, `OFFICIAL`, `FRESH`, `ALIGNED`, `REGULAR`, `OPEN`, `EIP-712 SIGNED` |
| **Caution / Transition** (`amber`) | `#B45309` | `#FFFBEB` | `#FDE68A` | `#F59E0B` | `rgba(245, 158, 11, 0.12)` | `rgba(245, 158, 11, 0.34)` | `PRE_MARKET`, `AFTER_HOURS`, `EXTENDED`, `PAUSED_WEEKEND`, `DIVERGENCE`, `UPCOMING` |
| **Critical / Rejected** (`crimson`) | `#DC2626` | `#FEF2F2` | `#FECACA` | `#F87171` | `rgba(248, 113, 113, 0.12)` | `rgba(248, 113, 113, 0.34)` | `TAMPER REJECTED`, `HALT`, `PAUSED`, `MISMATCH`, `CRITICAL`, `ERROR` |
| **Neutral** (`neutral`) | `#475467` | `#F2F4F7` | `#E4E7EC` | `#98A2B3` | `#161B24` | `#1E242E` | Metadata tags, inactive states, unranked labels |

### Fluid Glass Canvas, Rounded Panels & Curated Color Moods

Instead of flat full-bleed horizontal stripes, NortAI renders over one continuous **`FluidBackground`** canvas (four slow-drifting `90px`-blurred colour orbs + subtle analog film grain) behind floating, deeply rounded frosted-glass panels (**`GlassPanel`**, `rounded-[28px]`, specular top rim + hairline ring) and tactile **box-shaped macOS window showcases (`MacWindow`)** with traffic lights (`#ff5f57`, `#febc2e`, `#28c840`), centered lock URL pills, and lowercase monospace captions.

Four curated matching color moods switch live from the floating glass Navbar (`data-palette`, zero-flash load) in both Light and Obsidian Dark modes:
- **`Prism` (Default):** Soft neutral ground (`#EEF1F6` Light / `#07080C` Dark) illuminated by drifting sky (`#8EC5FF`), mint (`#7EE8C4`), peach (`#FFC3A0`), and periwinkle (`#B4BCFF`) orbs.
- **`Coral` (`terracotta`):** Warm cream (`#F5EFE7`) with terracotta, honey, and blush orbs + warm espresso dark mode.
- **`Cobalt` (`cobalt`):** Glacier mist (`#ECF0F9`) with electric sky, aqua, and indigo orbs + deep sapphire-indigo dark mode.
- **`Mint` (`emerald`):** Botanical mist (`#ECF3EF`) with mint, lime, and teal orbs + deep forest-black dark mode.

| Primitive | Component / Class | Visual Role |
|---|---|---|
| Fluid Canvas | `FluidBackground` (`.fluid-canvas`) | Fixed viewport ground with drifting blurred orbs & film grain |
| Section Frame | `GlassPanel` (`.glass-panel`, `rounded-[28px]`) | Floating frosted-glass gallery card with mono index (`00 / 06`–`06 / 06`) |
| Dark Stage | `GlassPanel dark` (`.glass-panel-dark`) | Smoked obsidian glass panel for the 1080p Product Film showcase |
| Product Frame | `MacWindow` (`.mac-window`, `rounded-[16px]`) | Box-shaped macOS browser / dark terminal showcase with traffic lights + URL bar |
| Section Footer | `PillBar` (`.pill-bar`, `rounded-full`) | Tactile pill strip pairing metadata with live endpoint links |

### Diagram & Stock Token Brand Accents

- **SVG Schematic Tokens:** `--diag-zone-fill` (`rgba(11,15,23,0.02)` / `rgba(244,246,249,0.025)`), `--diag-node-fill` (`#FFFFFF` / `#141923`), `--diag-rule` (`#D0D7E2` / `#263040`), `--diag-link` (`#1D4ED8` / `#60A5FA`).
- **Stock Token Brand Accents (`src/lib/token-branding.ts`):** Each Stock Token renders its own official brand hex for its `StockTokenAvatar` tile and a `3px` top card accent bar — e.g., `GOOGL` `#4285F4`, `NVDA` `#76B900`, `TSLA` `#E31937`, `AAPL` `#111827`, `MSFT` `#00A4EF`, `AMZN` `#FF9900`, `META` `#0866FF`, `ANT` `#D97757`, `COIN` `#0052FF`, `AMD` `#ED1C24`, `SPCX` `#0F4C81`, `SPY` `#047857`. Unmapped symbols deterministically hash into an 8-color institutional fallback palette.

---

## 3. Typography Rules

All fonts are self-hosted via `next/font/google` in `src/app/layout.tsx` and mapped via CSS variables in `src/app/globals.css`.

- **Primary Sans (`--font-geist`):** `Geist` (variable) — Display headlines, navigation, body prose, UI controls, SVG node titles.
- **Editorial Serif (`--font-instrument-serif`):** `Instrument Serif` (`400`, italic only via `.font-editorial`) — Restrained single-word or short-phrase contrast inside hero/CTA display headlines (e.g., *Verifiable* in institutional emerald).
- **Technical Monospace (`--font-geist-mono`):** `Geist Mono` (variable) — Prices, basis points, multipliers, anchor block numbers, contract addresses, EIP-712 hashes, timestamps, section eyebrows, and status badges. Always pair financial figures with `.tabular-nums` (`font-variant-numeric: tabular-nums`).

### Type Hierarchy Table

| Role | Font Family | Desktop Size | Mobile Size | Weight | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|---|---|---|
| Hero Display (`H1`) | `Geist` + `Instrument Serif` italic accent | `56px` (`3.5rem`) | `36px` (`2.25rem`) | `600` (`400` italic accent) | `1.04` | `-0.035em` | Primary landing headline |
| Section Headline (`H2`) | `Geist` | `32px–36px` | `24px–28px` | `600` | `1.12` | `-0.03em` | Numbered band titles (`01`–`06`), page headers |
| Card / Dossier Title (`H3`) | `Geist` | `18px–22px` | `17px–20px` | `600` | `1.25` | `-0.02em` | Dossier masthead, sub-panels, feature headings |
| Numeric Price Display | `Geist Mono` (`tabular-nums`) | `34px–40px` | `28px–32px` | `600` | `1.05` | `-0.03em` | Normalised USD mid-price on Hero & Explorer Dossier |
| Lead Body Copy | `Geist` | `16px–17px` | `15px` | `400` | `1.6` | `-0.005em` | Hero subtitle, section introductions |
| Standard UI / Body | `Geist` | `14px` | `14px` | `400–500` | `1.55` | `0` | Paragraphs, nav links (`13.5px`), table cells |
| Section Eyebrow | `Geist Mono` | `11px` | `11px` | `500` | `1.3` | `+0.08em` | Uppercase numbered chapter labels (`01 · SESSION-AWARE MARKET CLOCKS`) |
| Status Pill / Micro Data | `Geist Mono` (`tabular-nums`) | `10.5px–11.5px` | `10.5px–11px` | `500` | `1.2` | `-0.01em` | `StatusBadge`, ET clock, hashes, contract snippets |

---

## 4. Component Stylings

### Brand Lockup (`NortAIMark`)
- **Geometry:** `32×32` viewBox SVG (`size-7 rounded-md` sm, `size-8 rounded-lg` md, `size-10 rounded-xl` lg). Square-capped angular `N` spine (`strokeWidth="3.1"`) in `currentColor`, crowned on the upper-right vertex by an emerald 4-point North-Star (`#10B981`).
- **Lockup:** `NortAIMark` + `NortAI` (`16.5px`, `font-semibold`, `tracking-[-0.025em]`) + optional `ROBINHOOD CHAIN` micro-badge (`font-mono text-[10px] border border-border bg-surface rounded px-1.5 py-0.5`).

### Navigation Bar (`Navbar`)
- Sticky `h-16` (`64px`) full-width header with `border-b border-border bg-background/85 backdrop-blur-md`.
- **Left:** `NortAIMark` + wordmark + chain badge.
- **Center (`md+`):** 5 flat links (`Overview`, `Explorer`, `Alerts`, `Verify`, `Developers`). Active state: `bg-muted/80 text-foreground rounded-md px-3 py-1.5`.
- **Right:** Live `ET` session clock pill (`lg+`, emerald dot + `tabular-nums`), `size-9` Light/Dark toggle (`rounded-lg border border-border bg-card`), and solid `Launch Explorer ↗` primary button.

### Buttons & Interactive Controls
- **Primary Button:** `h-10` or `h-9`, `rounded-lg`, `bg-primary text-primary-foreground`, `px-4` (`px-3.5` compact), `text-[13px]–[14px] font-medium`, hover `bg-primary/90`. Zero gradients, zero drop-shadow glow.
- **Secondary / Outline Button:** `h-10` or `h-9`, `rounded-lg`, `border border-border bg-card text-foreground`, hover `bg-muted/70 border-border-strong`.
- **Segmented Pill / Directory Tab:** Recessed container (`bg-surface border border-border rounded-lg p-1`) with active pill (`bg-primary text-primary-foreground` or `bg-card text-foreground shadow-xs`) — used for Hero ticker switcher (`GOOGL`, `NVDA`, `TSLA`, `ANT`) and Explorer 3-way filter (`Feeds (36)` / `All (212)` / `★ Watchlist`).
- **Icon Action Button:** `size-8` or `size-9`, `rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/70`. All buttons show `cursor-pointer` and `2px` `--ring` focus outline.

### Cards & Data Panels
- **Standard Elevated Card (`.card-elevated`):** `rounded-xl`, `1px solid var(--border)`, `bg-card`, `p-5` to `p-6`.
- **Featured Asset Proof Card:** `.card-elevated overflow-hidden` with a `3px` top brand accent bar (`backgroundColor: activeBrand.color`), header with `StockTokenAvatar` + ticker + basis readout, large `Geist Mono` price, hairline key-value rows (`Contract`, `uiMultiplier()`, `Anchor Block`, `Content Hash`), and an emerald-tinted verification footer bar (`EIP-712 SIGNED · RFC 8785` + `Verify On-Chain` button).
- **Status Badges (`StatusBadge`):** `inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap` with optional `size-1.5` leading dot.

### Stock Token Avatars (`StockTokenAvatar`)
- Zero-network inline SVG company emblems rendered in white over each ticker's official brand hex square (`rounded-lg`, crisp contrast), avoiding external CDN placeholders and broken image states.

### Code & Cryptographic Verification Blocks
- Dark/surface framed container (`rounded-xl border border-border bg-surface overflow-hidden`) with tab strip (`cURL`, `Offline Verify`, `MCP`), one-click `Copy` button with `aria-live="polite"` feedback, and `<pre className="overflow-x-auto max-w-full font-mono text-xs leading-relaxed p-4">`.

### Inline SVG Technical Schematics (`src/components/nortai/diagrams.tsx`)
- Mechanically verified on a strict **4px coordinate grid** (every origin, width, height, and gap divides by 4).
- **Paint Order:** Background → Subtle Zones (`--diag-zone-fill`, `rx=8`) → Orthogonal Connectors (`r=8` elbows or straight lines, zero transit behind boxes) → Masked Arrow Labels (`6–10px` gap, `≤14` chars ALL CAPS) → Opaque Node Masks & Boxes (`rx=6`, `rx=2` rectangular type tags) → Bottom Legend Strip.
- **Zero shadows** on any SVG schematic element. Always include `role="img"`, `<title>` as first child before `<defs>`, and a one-sentence `<desc>`.

---

## 5. Layout Principles

- **Max Container Width:** `max-w-[1280px] mx-auto px-5 sm:px-8` across every page, header, and footer.
- **Spacing Scale:** Strict `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 48, 64, 80, 96px`).
  - Section vertical padding: `py-14 sm:py-20` (Hero `pt-12 pb-16 sm:pt-16 sm:pb-24`).
  - Card internal padding: `p-5 sm:p-6`.
  - Grid gutters: `gap-4` (compact metrics), `gap-6` (cards), `gap-8 lg:gap-12` (split hero & two-column layouts).
- **Grid Archetypes:**
  - **Hero:** 12-column asymmetric split (`lg:grid-cols-12`, left `lg:col-span-7` editorial copy + right `lg:col-span-5` live interactive proof card).
  - **Three-Clock Strip:** Equal 3-column grid (`grid-cols-1 md:grid-cols-3 gap-5`).
  - **Explorer Workspace:** Fixed/scrollable left directory rail (`lg:w-[320px] xl:w-[340px]`) + fluid right Asset Dossier pane (`min-w-0 flex-1`).
- **Grid Overflow Rule:** Every CSS Grid child (`col-span-*`, `flex-1`) containing `<pre>`, hashes, tables, or wide SVGs **must** carry `min-w-0 max-w-full` so intrinsic content never pushes the viewport wider on mobile Safari.

---

## 6. Depth & Elevation

NortAI relies on **tonal surface separation + `1px` crisp hairlines** rather than heavy drop shadows or glassmorphism blur stacks.

| Elevation Level | Light Mode Treatment | Obsidian Dark Treatment | Usage |
|---|---|---|---|
| **Level 0 — Ground** | `#FFFFFF` / alternating `.band-*` tints | `#090B0E` / alternating `.band-*` tints | Page sections |
| **Level 1 — Surface** | `#F7F8FA` + `1px solid #E4E7EC` | `#0E1117` + `1px solid #1E242E` | Recessed bars, code blocks, table headers, directory search |
| **Level 2 — Elevated Card** | `#FFFFFF` + `1px solid #E4E7EC` + `0 1px 2px rgba(11,15,23,0.04)` | `#11151C` + `1px solid #1E242E` + `0 1px 2px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.03)` | Proof cards, session cards, explorer panels, alert rows |
| **Level 3 — Sticky Chrome** | `bg-background/85 backdrop-blur-md border-b border-border` | `bg-background/85 backdrop-blur-md border-b border-border` | Sticky top navigation bar (`z-40`) |
| **SVG Diagrams** | Flat `1px` stroke, **zero shadows** | Flat `1px` stroke, **zero shadows** | `NortAIProofPipelineDiagram`, `NortAIFeeLoopDiagram` |

---

## 7. Do's and Don'ts

### Do
- **Do** keep Clean Architectural Light as the default first-paint theme and maintain full token parity in Obsidian Dark.
- **Do** use `Geist Mono` + `.tabular-nums` for every price, basis point, multiplier, block height, contract address, timestamp, and hash.
- **Do** reserve Institutional Emerald (`#047857` / `#10B981`) for verified state, live session indicators, and restrained editorial emphasis.
- **Do** use Lucide SVG icons (`size-3.5` to `size-4`, `strokeWidth={1.75–2}`) and inline SVG `StockTokenAvatar` emblems — zero raster placeholder logos.
- **Do** keep copy authoritative and non-custodial: frame features as **`EIP-712 Signed`**, **`OPEN ACCESS · $NORT READY`**, **`API & Agent Docs`**, and **`Agent & Protocol Endpoints`** — placing legal/read-only disclosures cleanly in the footer.
- **Do** ship Next.js `loading.tsx` skeletons matching final card geometry (preventing CLS `< 0.1`), honor `@media (prefers-reduced-motion: reduce)`, and maintain `≥ 7.4:1` contrast for primary/muted text.

### Don't
- **Don't** introduce purple, violet, neon cyan, or cyberpunk gradients anywhere — especially on dark backgrounds.
- **Don't** apply gradient text fills to headlines, glowing box-shadows to cards, or floating particle/grid wallpapers behind content.
- **Don't** use emojis as UI icons or status indicators (use `StatusBadge` dots or Lucide icons; `★` is permitted only for the Watchlist pin glyph alongside Lucide `Star`).
- **Don't** label user-facing navigation or documentation sections with robotic jargon like `"Machine Discovery"` or `"PRE-LAUNCH MODE"`.
- **Don't** add shadows, diagonal arrows, or overlapping connector lines to technical SVG diagrams.
- **Don't** make claims of custody, order execution, guaranteed yield, or financial advice.

---

## 8. Responsive Behavior

| Breakpoint | Width | Layout & Navigation Behavior |
|---|---|---|
| **Mobile** (default) | `375px–639px` | Single-column flow; navbar shows `NortAIMark` + wordmark, Theme toggle, and Hamburger menu drawer (live ET clock moves into drawer footer); hero stacks copy above proof card; tables scroll horizontally inside `overflow-x-auto` wrappers; `px-5` side gutters. |
| **Small (`sm`)** | `≥ 640px` | `ROBINHOOD CHAIN` navbar pill and `Launch Explorer` CTA appear; horizontal padding expands to `px-8`; action toolbars arrange inline. |
| **Medium (`md`)** | `≥ 768px` | Horizontal center nav bar replaces mobile drawer; 3-clock cards expand to 3 columns; footer expands to multi-column grid. |
| **Large (`lg`)** | `≥ 1024px` | Live `ET` clock pill appears in navbar; Hero activates 12-column (`7 / 5`) split; Explorer activates dual-pane directory + dossier layout. |
| **Extra Large (`xl`)** | `≥ 1280px` | Container caps cleanly at `1280px` with balanced outer breathing room. |

### Non-Negotiable Mobile Safeguards
- Root `html` and `body` enforce `overflow-x: clip; max-width: 100%;` (preserving `position: sticky` on the navbar while blocking horizontal zoom/scroll bleed on iOS Safari).
- Every grid column and flex child uses `min-w-0 max-w-full`.
- Interactive targets maintain at least `36px × 36px` (`size-9` / `h-9`) on desktop and `40px` height (`h-10`) on primary touch CTAs.

---

## 9. Agent Prompt Guide

### Quick Token Cheat Sheet
```text
Theme:        Clean Architectural Light (default) + Pitch-Black Obsidian Dark (.dark)
Light Base:   #FFFFFF canvas | #F7F8FA surface | #0B0F17 ink | #475467 muted | #E4E7EC border
Dark Base:    #090B0E canvas | #11151C card    | #F4F6F9 ink | #98A2B3 muted | #1E242E border
Accents:      Emerald #047857 / #10B981 | Amber #B45309 / #F59E0B | Crimson #DC2626 / #F87171
Scroll Bands: .band-hero | .band-cool | .band-pure | .band-emerald | .band-warm | .band-cta
Typography:   Geist (UI/Display) | Instrument Serif italic (accent) | Geist Mono tabular-nums (data)
Radii:        rounded-md (6px badges) | rounded-lg (8px buttons) | rounded-xl (12px cards)
Max Width:    1280px (px-5 sm:px-8), 4px spacing grid, min-w-0 on all grid children
```

### Ready-to-Use Prompts

**1. Build a New NortAI Dashboard Page**
> Read `DESIGN.md` at the repo root and build a new `/<route>` page for NortAI. Use Clean Architectural Light as default with full `.dark` Obsidian Dark token parity from `src/app/globals.css`. Use `Geist` for headings (`-0.03em`), `Geist Mono` with `tabular-nums` for every numeric/on-chain field, `.card-elevated` (`rounded-xl`, `1px` border), `StatusBadge` for live states, and `StockTokenAvatar` for Stock Token tickers. Enforce `min-w-0 max-w-full` on every grid child and ship a matching `loading.tsx` skeleton.

**2. Add a New Marketing Section to the Landing Page**
> Follow `DESIGN.md` to add a new numbered section to `src/components/nortai/landing-client.tsx`. Choose the next alternating scroll surface (`.band-cool`, `.band-pure`, `.band-emerald`, or `.band-warm`) so two adjacent sections never share a background. Use a `Geist Mono` uppercase numbered eyebrow (`07 · ...`), crisp `Geist` H2, restrained `Instrument Serif` italic emphasis only where needed, zero neon/purple/glows, and institutional non-custodial copy.

**3. Design a New Architecture Schematic**
> Using `DESIGN.md` Section 4 and `design-system/nortai/MASTER.md`, create a new inline SVG diagram in `src/components/nortai/diagrams.tsx` on a strict `4px` coordinate grid with orthogonal `r=8` connectors, zero shadows, light/dark CSS custom properties (`--diag-*`), `role="img"`, `<title>`, and `<desc>`. Verify zero geometry overlaps before finishing.
