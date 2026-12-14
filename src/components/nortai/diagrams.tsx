import React from "react";

/**
 * Publication-grade SVG architecture diagrams crafted strictly under
 * cathrynlavery/diagram-design §4-§7 rules:
 * - 4px structural grid, zero shadows, rx=6 nodes, rx=2 rectangular type tags
 * - Paint order: background -> zones -> arrows -> masked arrow labels (8-10px gap) -> node masks & boxes -> legend
 * - 100% orthogonal connectors (straight lines or r=8 rounded elbows), evenly fanned attach points (>=12px)
 * - Focal emerald accent restricted to 1 element per diagram; CSS variables auto-adapt Light & Obsidian Dark
 */

export function NortAIProofPipelineDiagram() {
  return (
    <figure className="w-full overflow-x-auto rounded-xl border border-border bg-card p-3 sm:p-5">
      <svg
        role="img"
        aria-labelledby="nortai-arch-title nortai-arch-desc"
        viewBox="0 0 1040 400"
        className="w-full min-w-[740px] h-auto block select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <title id="nortai-arch-title">
          NortAI Verifiable Proof &amp; Signal Architecture on Robinhood Chain
        </title>
        <desc id="nortai-arch-desc">
          Architecture showing live Robinhood REST, Robinhood Chain Multicall3 RPC, and Chainlink oracle feeds flowing through deterministic 18-decimal normalisation, signal rules, and an EIP-712 proof seal to agents, zero-trust verifiers, and an optional isolated confidential AI enclave.
        </desc>

        <defs>
          <marker
            id="nortai-arrow"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="var(--diag-muted)" />
          </marker>
          <marker
            id="nortai-arrow-accent"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="var(--emerald-accent)" />
          </marker>
          <marker
            id="nortai-arrow-link"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="var(--diag-link)" />
          </marker>
        </defs>

        {/* 1. Background */}
        <rect x="0" y="0" width="1040" height="400" fill="var(--card)" />

        {/* 2. Zones (drawn first) */}
        <rect
          x="24"
          y="24"
          width="264"
          height="308"
          rx="8"
          fill="var(--diag-zone-fill)"
          stroke="var(--diag-rule)"
          strokeWidth="1"
        />
        <rect x="36" y="18" width="164" height="12" rx="2" fill="var(--card)" />
        <text
          x="118"
          y="27"
          fill="var(--diag-soft)"
          fontSize="8"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.14em"
        >
          LIVE SOURCES · CHAIN 4663
        </text>

        <rect
          x="384"
          y="24"
          width="272"
          height="308"
          rx="8"
          fill="var(--diag-zone-fill)"
          stroke="var(--diag-rule)"
          strokeWidth="1"
        />
        <rect x="396" y="18" width="176" height="12" rx="2" fill="var(--card)" />
        <text
          x="484"
          y="27"
          fill="var(--diag-soft)"
          fontSize="8"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.14em"
        >
          DETERMINISTIC PROOF ENGINE
        </text>

        <rect
          x="752"
          y="24"
          width="264"
          height="308"
          rx="8"
          fill="var(--diag-zone-fill)"
          stroke="var(--diag-rule)"
          strokeWidth="1"
        />
        <rect x="764" y="18" width="168" height="12" rx="2" fill="var(--card)" />
        <text
          x="848"
          y="27"
          fill="var(--diag-soft)"
          fontSize="8"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.14em"
        >
          CONSUMERS &amp; OPTIONAL AI
        </text>

        {/* 3. Orthogonal Connectors (drawn before nodes) */}
        {/* S1 -> E1: Quotes + Corporate Actions */}
        <line
          x1="264"
          y1="94"
          x2="412"
          y2="94"
          stroke="var(--diag-link)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow-link)"
        />
        {/* S2 (port y=172) -> E1 (port y=112): uiMultiplier() */}
        <path
          d="M 264,172 H 320 Q 328,172 328,164 V 120 Q 328,112 336,112 H 412"
          fill="none"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow)"
        />
        {/* S2 (port y=198) -> E2 (port y=198): Block State */}
        <line
          x1="264"
          y1="198"
          x2="412"
          y2="198"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow)"
        />
        {/* S3 (port y=278) -> E2 (port y=210): Oracle TRV */}
        <path
          d="M 264,278 H 352 Q 360,278 360,270 V 218 Q 360,210 368,210 H 412"
          fill="none"
          stroke="var(--diag-link)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow-link)"
        />
        {/* Internal Engine Spine: E1 -> E2 -> E3 */}
        <line
          x1="520"
          y1="128"
          x2="520"
          y2="152"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow)"
        />
        <line
          x1="520"
          y1="220"
          x2="520"
          y2="244"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
          markerEnd="url(#nortai-arrow-accent)"
        />
        {/* E3 Output Fan (ports y=260, 278, 296 — 18px apart) */}
        <path
          d="M 628,260 H 676 Q 684,260 684,252 V 102 Q 684,94 692,94 H 776"
          fill="none"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
          markerEnd="url(#nortai-arrow-accent)"
        />
        <path
          d="M 628,278 H 696 Q 704,278 704,270 V 194 Q 704,186 712,186 H 776"
          fill="none"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-arrow)"
        />
        <line
          x1="628"
          y1="296"
          x2="776"
          y2="296"
          stroke="var(--diag-muted)"
          strokeWidth="1.15"
          strokeDasharray="5,4"
          markerEnd="url(#nortai-arrow)"
        />

        {/* 4. Arrow Labels (opaque masks with 8-10px gap, clear of all nodes) */}
        <rect x="298" y="72" width="80" height="12" rx="2" fill="var(--card)" />
        <text
          x="338"
          y="81"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          QUOTES + CA
        </text>

        <rect x="298" y="206" width="80" height="12" rx="2" fill="var(--card)" />
        <text
          x="338"
          y="215"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          BLOCK STATE
        </text>

        <rect x="276" y="256" width="72" height="12" rx="2" fill="var(--card)" />
        <text
          x="312"
          y="265"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          ORACLE TRV
        </text>

        <rect x="690" y="72" width="80" height="12" rx="2" fill="var(--card)" />
        <text
          x="730"
          y="81"
          fill="var(--emerald-accent)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          SIGNED JSON
        </text>

        <rect x="706" y="164" width="66" height="12" rx="2" fill="var(--card)" />
        <text
          x="739"
          y="173"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          VERIFY 6/6
        </text>

        <rect x="662" y="306" width="80" height="12" rx="2" fill="var(--card)" />
        <text
          x="702"
          y="315"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          OPTIONAL AI
        </text>

        {/* 5. Nodes (opaque paper mask -> styled box -> rx=2 type tag -> Geist name -> Geist Mono sublabel) */}
        {/* S1: Robinhood /rhj */}
        <rect x="48" y="60" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="48"
          y="60"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="58"
          y="68"
          width="32"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="74"
          y="77"
          fill="var(--diag-link)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          API
        </text>
        <text
          x="156"
          y="98"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Robinhood /rhj
        </text>
        <text
          x="156"
          y="115"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          assets · prices · actions
        </text>

        {/* S2: Robinhood Chain RPC */}
        <rect x="48" y="152" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="48"
          y="152"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="58"
          y="160"
          width="32"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="74"
          y="169"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          RPC
        </text>
        <text
          x="156"
          y="190"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Robinhood Chain RPC
        </text>
        <text
          x="156"
          y="207"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          Multicall3 · uiMultiplier()
        </text>

        {/* S3: Chainlink Feeds */}
        <rect x="48" y="244" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="48"
          y="244"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="58"
          y="252"
          width="48"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="82"
          y="261"
          fill="var(--diag-link)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          ORACLE
        </text>
        <text
          x="156"
          y="282"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Chainlink Feeds
        </text>
        <text
          x="156"
          y="299"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          36 matched · 24/5 &amp; 24/7
        </text>

        {/* E1: Basis Normalisation */}
        <rect x="412" y="60" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="412"
          y="60"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="422"
          y="68"
          width="36"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="440"
          y="77"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          MATH
        </text>
        <text
          x="520"
          y="98"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Basis Normalisation
        </text>
        <text
          x="520"
          y="115"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          18-dec BigInt · exact bps
        </text>

        {/* E2: Deterministic Signals */}
        <rect x="412" y="152" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="412"
          y="152"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="422"
          y="160"
          width="40"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="442"
          y="169"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          RULES
        </text>
        <text
          x="520"
          y="190"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Deterministic Signals
        </text>
        <text
          x="520"
          y="207"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          3 clocks · 11 rule checks
        </text>

        {/* E3: FOCAL EMERALD NODE — EIP-712 Proof Seal */}
        <rect x="412" y="244" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="412"
          y="244"
          width="216"
          height="68"
          rx="6"
          fill="var(--emerald-soft)"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
        />
        <rect
          x="422"
          y="252"
          width="42"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--emerald-border)"
          strokeWidth="0.9"
        />
        <text
          x="443"
          y="261"
          fill="var(--emerald-accent)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          PROOF
        </text>
        <text
          x="520"
          y="282"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          EIP-712 Proof Seal
        </text>
        <text
          x="520"
          y="299"
          fill="var(--emerald-accent)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          RFC 8785 · domain: NortAI
        </text>

        {/* C1: Agents & MCP */}
        <rect x="776" y="60" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="776"
          y="60"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="786"
          y="68"
          width="46"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="809"
          y="77"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          CLIENT
        </text>
        <text
          x="884"
          y="98"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Agents &amp; MCP
        </text>
        <text
          x="884"
          y="115"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          REST · stdio · /llms.txt
        </text>

        {/* C2: Zero-Trust Verifier */}
        <rect x="776" y="152" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="776"
          y="152"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="786"
          y="160"
          width="40"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="806"
          y="169"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          AUDIT
        </text>
        <text
          x="884"
          y="190"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Zero-Trust Verifier
        </text>
        <text
          x="884"
          y="207"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          offline + block re-read
        </text>

        {/* C3: Optional confidential AI enclave (dashed boundary) */}
        <rect x="776" y="244" width="216" height="68" rx="6" fill="var(--card)" />
        <rect
          x="776"
          y="244"
          width="216"
          height="68"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
          strokeDasharray="4,3"
        />
        <rect
          x="786"
          y="252"
          width="54"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="813"
          y="261"
          fill="var(--amber-accent)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          OPTIONAL
        </text>
        <text
          x="884"
          y="282"
          fill="var(--foreground)"
          fontSize="12.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Confidential AI Enclave
        </text>
        <text
          x="884"
          y="299"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          AI summary · isolated
        </text>

        {/* 6. Bottom Horizontal Legend Strip */}
        <line
          x1="24"
          y1="356"
          x2="1016"
          y2="356"
          stroke="var(--diag-rule)"
          strokeWidth="1"
        />
        <text
          x="24"
          y="376"
          fill="var(--diag-soft)"
          fontSize="8"
          fontFamily="var(--font-mono)"
          letterSpacing="0.14em"
        >
          LEGEND
        </text>

        <line
          x1="108"
          y1="373"
          x2="132"
          y2="373"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
        />
        <text
          x="140"
          y="376"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          Primary signed proof flow
        </text>

        <line
          x1="340"
          y1="373"
          x2="364"
          y2="373"
          stroke="var(--diag-link)"
          strokeWidth="1.25"
        />
        <text
          x="372"
          y="376"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          External market / oracle feed
        </text>

        <line
          x1="596"
          y1="373"
          x2="620"
          y2="373"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
        />
        <text
          x="628"
          y="376"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          Deterministic internal state
        </text>

        <line
          x1="836"
          y1="373"
          x2="860"
          y2="373"
          stroke="var(--diag-muted)"
          strokeWidth="1.15"
          strokeDasharray="5,4"
        />
        <text
          x="868"
          y="376"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          Optional isolated AI
        </text>
      </svg>
    </figure>
  );
}

export function NortAIFeeLoopDiagram() {
  return (
    <figure className="w-full overflow-x-auto rounded-xl border border-border bg-card p-3 sm:p-5">
      <svg
        role="img"
        aria-labelledby="nortai-loop-title nortai-loop-desc"
        viewBox="0 0 920 320"
        className="w-full min-w-[660px] h-auto block select-none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <title id="nortai-loop-title">
          NortAI Non-Custodial $NORT Fee-to-Infrastructure Loop
        </title>
        <desc id="nortai-loop-desc">
          Reinforcing operational loop showing how public Stock Token proofs drive $NORT hold-to-access tier adoption, funding a transparent treasury that pays for dedicated archive RPCs, confidential AI enclaves, and deeper market coverage.
        </desc>

        <defs>
          <marker
            id="nortai-loop-arrow"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="var(--diag-muted)" />
          </marker>
          <marker
            id="nortai-loop-arrow-accent"
            markerWidth="8"
            markerHeight="6"
            refX="7"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill="var(--emerald-accent)" />
          </marker>
        </defs>

        {/* 1. Background */}
        <rect x="0" y="0" width="920" height="320" fill="var(--card)" />

        {/* 2. Straight Orthogonal Connectors (drawn before nodes) */}
        <line
          x1="388"
          y1="72"
          x2="532"
          y2="72"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-loop-arrow)"
        />
        <line
          x1="700"
          y1="112"
          x2="700"
          y2="168"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
          markerEnd="url(#nortai-loop-arrow)"
        />
        <line
          x1="532"
          y1="208"
          x2="388"
          y2="208"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
          markerEnd="url(#nortai-loop-arrow-accent)"
        />
        <line
          x1="220"
          y1="168"
          x2="220"
          y2="112"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
          markerEnd="url(#nortai-loop-arrow-accent)"
        />

        {/* 3. Masked Arrow Labels (8-10px clear of stroke, clear of all nodes) */}
        <rect x="424" y="50" width="72" height="12" rx="2" fill="var(--card)" />
        <text
          x="460"
          y="59"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          ADOPTION
        </text>

        <rect x="712" y="134" width="80" height="12" rx="2" fill="var(--card)" />
        <text
          x="752"
          y="143"
          fill="var(--diag-soft)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          TIER USAGE
        </text>

        <rect x="412" y="186" width="96" height="12" rx="2" fill="var(--card)" />
        <text
          x="460"
          y="195"
          fill="var(--emerald-accent)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          FUNDS COMPUTE
        </text>

        <rect x="232" y="134" width="108" height="12" rx="2" fill="var(--card)" />
        <text
          x="286"
          y="143"
          fill="var(--emerald-accent)"
          fontSize="7.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.06em"
        >
          MORE COVERAGE
        </text>

        {/* 4. Nodes */}
        {/* 01 Public Layer */}
        <rect x="48" y="32" width="340" height="80" rx="6" fill="var(--card)" />
        <rect
          x="48"
          y="32"
          width="340"
          height="80"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="60"
          y="42"
          width="68"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="94"
          y="51"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          01 · PUBLIC
        </text>
        <text
          x="218"
          y="74"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Live Proofs &amp; Alert Feeds
        </text>
        <text
          x="218"
          y="93"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          free explorer · REST · X &amp; Telegram bots
        </text>

        {/* 02 Utility */}
        <rect x="532" y="32" width="340" height="80" rx="6" fill="var(--card)" />
        <rect
          x="532"
          y="32"
          width="340"
          height="80"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="544"
          y="42"
          width="72"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="580"
          y="51"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          02 · UTILITY
        </text>
        <text
          x="702"
          y="74"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          $NORT Hold-to-Access Tiers
        </text>
        <text
          x="702"
          y="93"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          EIP-191 + balanceOf() · zero staking or custody
        </text>

        {/* 03 Treasury */}
        <rect x="532" y="168" width="340" height="80" rx="6" fill="var(--card)" />
        <rect
          x="532"
          y="168"
          width="340"
          height="80"
          rx="6"
          fill="var(--diag-node-fill)"
          stroke="var(--border-strong)"
          strokeWidth="1"
        />
        <rect
          x="544"
          y="178"
          width="78"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--diag-rule)"
          strokeWidth="0.9"
        />
        <text
          x="583"
          y="187"
          fill="var(--muted-foreground)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          03 · TREASURY
        </text>
        <text
          x="702"
          y="210"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Infrastructure Treasury
        </text>
        <text
          x="702"
          y="229"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          x402 USDG billing + transparent on-chain spend
        </text>

        {/* 04 FOCAL EMERALD — Funded Infrastructure */}
        <rect x="48" y="168" width="340" height="80" rx="6" fill="var(--card)" />
        <rect
          x="48"
          y="168"
          width="340"
          height="80"
          rx="6"
          fill="var(--emerald-soft)"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
        />
        <rect
          x="60"
          y="178"
          width="76"
          height="12"
          rx="2"
          fill="transparent"
          stroke="var(--emerald-border)"
          strokeWidth="0.9"
        />
        <text
          x="98"
          y="187"
          fill="var(--emerald-accent)"
          fontSize="7"
          fontFamily="var(--font-mono)"
          fontWeight="600"
          textAnchor="middle"
          letterSpacing="0.08em"
        >
          04 · COMPUTE
        </text>
        <text
          x="218"
          y="210"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans)"
          textAnchor="middle"
        >
          Funded Proof Infrastructure
        </text>
        <text
          x="218"
          y="229"
          fill="var(--emerald-accent)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
          textAnchor="middle"
        >
          Archive RPC · Confidential AI · New RWA Adapters
        </text>

        {/* 5. Legend Strip */}
        <line
          x1="48"
          y1="276"
          x2="872"
          y2="276"
          stroke="var(--diag-rule)"
          strokeWidth="1"
        />
        <text
          x="48"
          y="296"
          fill="var(--diag-soft)"
          fontSize="8"
          fontFamily="var(--font-mono)"
          letterSpacing="0.14em"
        >
          LEGEND
        </text>

        <line
          x1="132"
          y1="293"
          x2="156"
          y2="293"
          stroke="var(--diag-muted)"
          strokeWidth="1.25"
        />
        <text
          x="164"
          y="296"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          Organic user &amp; agent adoption
        </text>

        <line
          x1="436"
          y1="293"
          x2="460"
          y2="293"
          stroke="var(--emerald-accent)"
          strokeWidth="1.5"
        />
        <text
          x="468"
          y="296"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono)"
        >
          Reinvested into verifiable compute (no yield promises)
        </text>
      </svg>
    </figure>
  );
}
