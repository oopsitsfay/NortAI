# Design System Inspired by NortAI

> **Canonical `DESIGN.md`** for **NortAI** (`https://nortai.vercel.app`) — a non-custodial, session-aware, agent-readable proof and signal platform for Stock Tokens on Robinhood Chain (`chain ID 4663`).
> Drop this file into any coding or design agent session so every new page, dashboard, chart, or marketing section stays 100% faithful to NortAI's visual language.

---

## 1. Visual Theme & Atmosphere

NortAI uses **Swiss Institutional Fintech** visual precision paired with **cryptographic proof transparency**. The interface feels like a financial ledger engineered for quantitative desks, auditors, and autonomous agents — never a speculative crypto landing page.

- **One Theme: Mint & Prism Light**
  - The site ships a single light theme. There is no dark mode, theme toggle or palette switcher (see "Refined Glass Canvas & Panels" below).
  - Ink-black primary typography (`#0B0F17`) separated by razor-sharp `1px` hairlines (`#E4E7EC`) and whisper-light card elevation, on the mint canvas in calm frosted panels.
- **Focal Signal Accent:** Institutional Emerald (`#047857` for text, `#10B981` for the mark and live dots), reserved strictly for verified proof states, live session pulses, editorial italic emphasis, and the directional apex of the NortAI mark.
- **Density & Cadence:** High-clarity institutional density — generous macro whitespace around sections (`py-16` to `py-24`) combined with tightly structured, tabular-aligned micro-data cards (`tabular-nums` monospace for every price, basis-point spread, multiplier, block height, and EIP-712 hash).
- **Brand Mark (`NortAIMark`):** An architectural angular `N` fused with a 4-point emerald North-Star apex (`#10B981`) inside a crisp rounded square (`bg-foreground text-background`), signifying "true north" and verifiable financial state.

---

## 2. Color Palette & Roles

### Core Surfaces & Ink

| Semantic Role | CSS Token | Hex | Functional Role |
|---|---|---|---|
| Canvas Background | `--background` | `#FFFFFF` | Primary page ground & sticky navbar base (`85%` opacity + `backdrop-blur-md`) |
| Primary Ink | `--foreground` | `#0B0F17` | Headlines, active nav links, primary prices, dark primary buttons |
| Stepped Surface | `--surface` | `#F7F8FA` | Recessed containers, table headers, ET clock pill, code headers |
| Elevated Card | `--card` | `#FFFFFF` | Proof dossier cards, session clock cards, directory panes |
| Primary Action Fill | `--primary` | `#0B0F17` | High-contrast solid CTA buttons (`Open Live Explorer`, `Launch Explorer`) |
| Primary Action Ink | `--primary-foreground` | `#FFFFFF` | Text and arrows inside primary CTA buttons |
| Secondary / Muted Fill | `--muted` | `#F2F4F7` | Inactive tabs, neutral pills, hover fills |
| Muted Ink | `--muted-foreground` | `#475467` | Subtitles, metadata labels, helper copy (`≥ 7.4:1` AA/AAA contrast) |
| Hairline Border | `--border` | `#E4E7EC` | All `1px` card outlines, dividers, table rows |
| Strong Border | `--border-strong` | `#CBD2DC` | Hover borders, active filter outlines, emphasized dividers |
| Input Border | `--input` | `#D0D7E2` | Search bars, JSON proof textarea, filter inputs |
| Focus Ring | `--ring` | `#059669` | `2px` `:focus-visible` keyboard focus outline (`offset: 2px`) |

### Semantic Status & Signal Tokens

| Status | Text / Dot | Soft Fill | Border | Trigger Conditions |
|---|---|---|---|---|
| **Verified / Healthy** (`emerald`) | `#047857` | `#ECFDF5` | `#A7F3D0` | `VERIFIED`, `OFFICIAL`, `FRESH`, `ALIGNED`, `REGULAR`, `OPEN`, `EIP-712 SIGNED` |
| **Caution / Transition** (`amber`) | `#B45309` | `#FFFBEB` | `#FDE68A` | `PRE_MARKET`, `AFTER_HOURS`, `EXTENDED`, `PAUSED_WEEKEND`, `DIVERGENCE`, `UPCOMING` |
| **Critical / Rejected** (`crimson`) | `#DC2626` | `#FEF2F2` | `#FECACA` | `TAMPER REJECTED`, `HALT`, `PAUSED`, `MISMATCH`, `CRITICAL`, `ERROR` |
| **Neutral** (`neutral`) | `#475467` | `#F2F4F7` | `#E4E7EC` | Metadata tags, inactive states, unranked labels |

### Refined Glass Canvas & Panels

NortAI ships one light theme, "Refined Glass": the mint-mist ground (`#EEF4F3`) with one static mint and sky wash at the top of the page (`PageBackdrop`, `.page-backdrop`). There are no drifting orbs, no film grain and no fake browser windows. Each page section is one calm frosted panel; panels are never nested inside other panels or cards, and inside a panel, content is separated by hairlines (`border-border`) rather than more boxes.

| Primitive | Component / Class | Visual Role |
|---|---|---|
| Backdrop | `PageBackdrop` (`.page-backdrop`) | One static mint and sky wash behind the top of the page |
| Section | `GlassPanel` (`.glass-panel`, `rounded-3xl`) | One frosted panel per page section; never nested |
| Section heading | `SectionHeader` | Eyebrow, title, one line of copy and an optional action |
| Card | `.card-elevated` (`rounded-3xl` or `rounded-2xl`) | Proof receipts and standalone cards on the canvas |
| Footer strip | `.pill-bar` | Footer metadata strip only |

**Home page:** four sections, in order: hero with a live proof receipt, live token ledger (table plus session clocks), how it works, and what's next (roadmap, $NORT access, film and the closing call to action).

**Proof receipt:** every token's evidence lives in one card, read top to bottom: token and identity, verdict stamp, normalised price, key facts in a hairline grid, verification, then evidence tabs (Summary, Signals, Raw proof) in the explorer.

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

The scale lives in `src/app/globals.css` as `.type-*` classes. Use these instead of one-off pixel sizes.

| Role | Class | Desktop | Mobile | Weight | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|---|---|---|
| Display (`H1` on home) | `.type-display` | `60px` (`52px` from 640px) | `40px` | `600` | `1.04` | `-0.035em` | Landing headline, with one `Instrument Serif` italic accent |
| Title (`H1`/`H2`) | `.type-title` | `34px` | `28px` | `600` | `1.12` | `-0.028em` | Section titles and page headers |
| Heading (`H3`) | `.type-heading` | `17px` | `17px` | `600` | `1.3` | `-0.01em` | Sub-headings inside a section |
| Lede | `.type-lede` | `17px` | `17px` | `400` | `1.6` | `0` | Hero subtitle |
| Body | `.type-body` | `15px` | `15px` | `400` | `1.65` | `0` | Section copy |
| Eyebrow | `.type-eyebrow` | `12px` mono | `12px` | `500` | `1.3` | `+0.14em` | Uppercase labels above titles and facts |
| Price | `Geist Mono` `tabular-nums` | `42px` | `36px` | `600` | `1.05` | `-0.03em` | Normalised price on proof receipts |
| Micro data | `Geist Mono` `tabular-nums` | `11px–12px` | `11px–12px` | `500` | `1.2` | `0` | `StatusBadge`, hashes, table meta; never below `11px` |

---

## 4. Component Stylings

### Brand Lockup (`NortAIMark`)
- **Geometry:** `32×32` viewBox SVG (`size-7 rounded-md` sm, `size-8 rounded-lg` md, `size-10 rounded-xl` lg). Square-capped angular `N` spine (`strokeWidth="3.1"`) in `currentColor`, crowned on the upper-right vertex by an emerald 4-point North-Star (`#10B981`).
- **Lockup:** `NortAIMark` + `NortAI` (`16.5px`, `font-semibold`, `tracking-[-0.025em]`) + optional `ROBINHOOD CHAIN` micro-badge (`font-mono text-[10px] border border-border bg-surface rounded px-1.5 py-0.5`).

### Navigation Bar (`Navbar`)
- Sticky `h-16` (`64px`) full-width header with `border-b border-border bg-background/85 backdrop-blur-md`.
- **Left:** `NortAIMark` + wordmark + chain badge.
- **Center (`md+`):** 5 flat links (`Overview`, `Explorer`, `Alerts`, `Verify`, `Developers`). Active state: `bg-muted/80 text-foreground rounded-md px-3 py-1.5`.
- **Right:** Live `ET` session clock pill (`lg+`, emerald dot + `tabular-nums`), and solid `Launch Explorer ↗` primary button.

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

| Elevation Level | Treatment | Usage |
|---|---|---|
| **Level 0 — Ground** | `#FFFFFF` / alternating `.band-*` tints | Page sections |
| **Level 1 — Surface** | `#F7F8FA` + `1px solid #E4E7EC` | Recessed bars, code blocks, table headers, directory search |
| **Level 2 — Elevated Card** | `#FFFFFF` + `1px solid #E4E7EC` + `0 1px 2px rgba(11,15,23,0.04)` | Proof cards, session cards, explorer panels, alert rows |
| **Level 3 — Sticky Chrome** | `bg-background/85 backdrop-blur-md border-b border-border` | Sticky top navigation bar (`z-40`) |
| **SVG Diagrams** | Flat `1px` stroke, **zero shadows** | `NortAIProofPipelineDiagram`, `NortAIFeeLoopDiagram` |

---

## 7. Do's and Don'ts

### Do
- **Do** keep Mint & Prism Light as the only theme. Don't add `.dark` styles or a theme toggle.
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
| **Mobile** (default) | `375px–639px` | Single-column flow; navbar shows `NortAIMark` + wordmark and a Hamburger menu drawer (live ET clock moves into drawer footer); hero stacks copy above proof card; tables scroll horizontally inside `overflow-x-auto` wrappers; `px-5` side gutters. |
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
Theme:        Mint & Prism Light only (no dark mode)
Light Base:   #FFFFFF canvas | #F7F8FA surface | #0B0F17 ink | #475467 muted | #E4E7EC border
Accents:      Emerald #047857 | Amber #B45309 | Crimson #DC2626
Scroll Bands: .band-hero | .band-cool | .band-pure | .band-emerald | .band-warm | .band-cta
Typography:   Geist (UI/Display) | Instrument Serif italic (accent) | Geist Mono tabular-nums (data)
Radii:        rounded-md (6px badges) | rounded-lg (8px buttons) | rounded-xl (12px cards)
Max Width:    1280px (px-5 sm:px-8), 4px spacing grid, min-w-0 on all grid children
```

### Ready-to-Use Prompts

**1. Build a New NortAI Dashboard Page**
> Read `DESIGN.md` at the repo root and build a new `/<route>` page for NortAI. Use the Mint & Prism Light tokens from `src/app/globals.css` (there is no dark mode). Use `Geist` for headings (`-0.03em`), `Geist Mono` with `tabular-nums` for every numeric/on-chain field, `.card-elevated` (`rounded-xl`, `1px` border), `StatusBadge` for live states, and `StockTokenAvatar` for Stock Token tickers. Enforce `min-w-0 max-w-full` on every grid child and ship a matching `loading.tsx` skeleton.

**2. Add a New Marketing Section to the Landing Page**
> Follow `DESIGN.md` to add a new numbered section to `src/components/nortai/landing-client.tsx`. Choose the next alternating scroll surface (`.band-cool`, `.band-pure`, `.band-emerald`, or `.band-warm`) so two adjacent sections never share a background. Use a `Geist Mono` uppercase numbered eyebrow (`07 · ...`), crisp `Geist` H2, restrained `Instrument Serif` italic emphasis only where needed, zero neon/purple/glows, and institutional non-custodial copy.

**3. Design a New Architecture Schematic**
> Using `DESIGN.md` Section 4 and `design-system/nortai/MASTER.md`, create a new inline SVG diagram in `src/components/nortai/diagrams.tsx` on a strict `4px` coordinate grid with orthogonal `r=8` connectors, zero shadows, the diagram CSS custom properties (`--diag-*`), `role="img"`, `<title>`, and `<desc>`. Verify zero geometry overlaps before finishing.
