# NortAI Design System — Master Specification

Single source of truth synthesized from **`ui-ux-pro-max`** and **`diagram-design`** for **NortAI** (`https://nortai.vercel.app`).

> **Canonical Agent Reference:** See [`DESIGN.md`](../../DESIGN.md) at the repository root for the full 9-section `awesome-design-md` specification, plus [`preview.html`](./preview.html) (Architectural Light) and [`preview-dark.html`](./preview-dark.html) (Obsidian Dark) visual specimen catalogs.

---

## 1. Visual Direction & Color Grade

- **Default Theme:** **Clean Architectural Light** (Swiss institutional fintech — crisp pure white `#FFFFFF` canvas, cool alabaster stepped surfaces `#F7F8FA`, razor-sharp `1px` hairlines `#E4E7EC`).
- **Alternate Theme:** **Pitch-Black Obsidian Dark** (toggleable in navbar, persisted in `localStorage`, zero-flash `<head>` init script — matte `#090B0E` carbon canvas, `#11151C` elevated surfaces, `#1E242E` steel hairlines).
- **Focal Signal Accent:** Institutional Emerald (`#047857` Light / `#10B981` Dark) strictly reserved for verified proof status, primary headline flows, and live session indicators (max 1–2 focal elements per diagram).
- **Semantic Status Tokens:**
  - Verified / Healthy: `--emerald-accent` (`#047857` / `#10B981`)
  - Clock Divergence / Unverified Basis / In-Progress Action: `--amber-accent` (`#B45309` / `#F59E0B`)
  - Tamper Rejection / Halt / Error: `--crimson-accent` (`#DC2626` / `#F87171`)
- **Strict Anti-Patterns Forbidden:**
  - Zero purple/violet accents on dark backgrounds.
  - Zero glowing neon borders, gradient keyword text fills, or particle/grid wallpaper backgrounds.
  - Zero emojis used as UI icons (Lucide SVG icons only).
  - Zero shadows on schematic SVG elements.

---

## 2. Typography (`next/font/google`)

| Role | Family | Usage |
|---|---|---|
| UI & Headings | **Geist** (variable) | Page headings (`-0.035em` display tracking), navigation, body copy, SVG node names (`600`) |
| Editorial Accent | **Instrument Serif** (`italic 400`) | Restrained display contrast on hero / closing callouts |
| Technical & Tabular | **Geist Mono** (variable) | Prices (`tabular-nums`), basis-point diffs, block numbers, hashes, timestamps, SVG type tags & arrow labels |

---

## 3. Diagram Architecture Standard (`diagram-design`)

All inline SVG diagrams in [`src/components/nortai/diagrams.tsx`](../../src/components/nortai/diagrams.tsx) are mechanically verified against `verify-geometry.py`:

- **4px Coordinate Grid:** All origins, widths, heights, and gaps divide by 4.
- **Paint Order:** Background → Zones (`ink @ 0.02`, `rx=8`) → Orthogonal Connectors → Masked Arrow Labels (`6–10px` gap, ≤14 chars ALL CAPS) → Node Opaque Paper Masks & Styled Boxes (`rx=6`, `rx=2` rectangular type tags) → Bottom Horizontal Legend Strip.
- **6 Non-Negotiable Connector Rules:** Orthogonal only (`r=8` rounded elbows or straight `<line>`), 6–10px label margin, no overlapping trunks, evenly fanned attach points (`≥12px`), no transit behind non-endpoint boxes, and no label masks clipped by later-painted nodes.
- **Accessible SVG Contract:** `role="img"`, `aria-labelledby`, `<title>` as first child before `<defs>`, unique prefixed IDs, single-sentence `<desc>`.

---

## 4. Accessibility & UX Checklist (`ui-ux-pro-max`)

- [x] WCAG AA contrast (`≥7.4:1` body/muted text in Light and Obsidian Dark)
- [x] Keyboard Skip-to-Content link + visible `:focus-visible` ring on every control
- [x] `@media (prefers-reduced-motion: reduce)` honored globally
- [x] Next.js App Router `loading.tsx` skeleton screens preventing CLS (`< 0.1`)
- [x] `aria-live="polite"` clipboard copy feedback
- [x] Zero horizontal overflow from `375px` mobile through `1440px+` desktop
