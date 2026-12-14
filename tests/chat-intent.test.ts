import { describe, expect, it } from "vitest";
import { findAddresses, findTokenNames, planMessage } from "../src/chat/intent.js";

const SOL = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const EVM = "0x532f27101965dd16442e59d40670faf5ebb142e4";
const ctx = { token: { network: "solana" as const, address: SOL, symbol: "Bonk" } };

describe("chat intent", () => {
  it.each([
    [`${SOL}`, { tool: "token", focus: "full", token: { kind: "address", address: SOL, network: "solana" } }],
    [`is ${SOL} a rug?`, { tool: "token", focus: "full" }],
    [`who holds ${SOL}`, { tool: "token", focus: "holders" }],
    [`did the dev sell ${SOL}?`, { tool: "token", focus: "creator" }],
    [`${EVM} on eth`, { tool: "token", token: { kind: "address", network: "eth" } }],
    [`${EVM}`, { tool: "token", token: { kind: "address", network: "base" } }],
    ["is bonk safe?", { tool: "token", focus: "full", token: { kind: "query", query: "bonk" } }],
    ["$WIF", { tool: "token", token: { kind: "query", query: "WIF" } }],
    ["check pepe on base", { tool: "token", token: { kind: "query", query: "pepe", network: "base" } }],
    ["show me the bonk chart", { tool: "token", focus: "chart", token: { kind: "query", query: "bonk" } }],
    ["brett liquidity", { tool: "token", focus: "liquidity", token: { kind: "query", query: "brett" } }],
    ["top gainers today", { tool: "radar", focus: "gainers" }],
    ["what's dumping?", { tool: "radar", focus: "losers" }],
    ["hot pools", { tool: "radar", focus: "pools" }],
    ["best meme coins", { tool: "radar", focus: "memes" }],
    ["how's the market?", { tool: "radar", focus: "brief" }],
    ["stock tokens", { tool: "stocks" }],
    ["gm", { tool: "help", reason: "greeting" }],
  ])("%s", (msg, expected) => {
    expect(planMessage(msg)[0]).toMatchObject(expected);
  });

  it("compares two tokens", () => {
    expect(planMessage("bonk vs wif")[0]).toMatchObject({ tool: "compare", a: { query: "bonk" }, b: { query: "wif" } });
    expect(planMessage(`${SOL} or ${EVM}`)[0]).toMatchObject({ tool: "compare", a: { address: SOL }, b: { address: EVM } });
  });

  it("follows up on the token already being discussed", () => {
    expect(planMessage("who holds it?", ctx)[0]).toEqual({ tool: "token", token: { kind: "context" }, focus: "holders" });
    expect(planMessage("did the dev sell?", ctx)[0]).toMatchObject({ token: { kind: "context" }, focus: "creator" });
    expect(planMessage("show the chart", ctx)[0]).toMatchObject({ token: { kind: "context" }, focus: "chart" });
    expect(planMessage("is it safe?", ctx)[0]).toMatchObject({ token: { kind: "context" }, focus: "full" });
    expect(planMessage("who holds it?")[0]).toEqual({ tool: "help", reason: "need_token" });
  });

  it("finds addresses and names, and ignores plain words", () => {
    expect(findAddresses(`look: ${SOL}, and (${EVM}).`)).toEqual([SOL, EVM]);
    expect(findAddresses("Bonkbonkbonkbonkbonkbonkbonkbonkbonk")).toEqual([]);
    expect(findTokenNames("is it safe to buy now?")).toEqual([]);
    expect(findTokenNames("compare $bonk and $wif")).toEqual(["BONK", "WIF"]);
  });

  it("asks what you mean when it can't tell", () => {
    expect(planMessage("tell me a joke about the weather in paris please")[0]).toMatchObject({ tool: "help" });
  });
});
