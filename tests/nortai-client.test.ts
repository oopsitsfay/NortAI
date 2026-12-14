import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NortaiApiError,
  describeError,
  identityNotice,
  nortaiApi,
} from "../src/lib/nortai-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(impl: () => Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(impl));
}

describe("nortai web client errors", () => {
  it("reads the API's { error: { code, message } } shape", async () => {
    stubFetch(async () =>
      new Response(
        JSON.stringify({ error: { code: "upstream_unavailable", message: "network error: fetch failed" } }),
        { status: 502, headers: { "content-type": "application/json" } },
      ),
    );
    const err = await nortaiApi.getAssets().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NortaiApiError);
    expect((err as NortaiApiError).code).toBe("upstream_unavailable");
    expect((err as NortaiApiError).status).toBe(502);
    expect(describeError(err)).toBe(
      "Live Robinhood Chain data is unavailable right now. Try again in a moment.",
    );
  });

  it("turns a failed connection into a plain sentence", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const err = await nortaiApi.getAssetState("NVDA").catch((e: unknown) => e);
    expect((err as NortaiApiError).code).toBe("network_error");
    expect(describeError(err)).toMatch(/^Couldn't reach NortAI/);
  });

  it("never shows a raw parser error for a non-JSON reply", async () => {
    stubFetch(async () => new Response("<html>Bad gateway</html>", { status: 504 }));
    const err = await nortaiApi.getAlerts().catch((e: unknown) => e);
    expect(describeError(err)).toBe("NortAI is having trouble right now. Try again in a moment.");
  });

  it("keeps the API's own message for request problems", async () => {
    stubFetch(async () =>
      new Response(JSON.stringify({ error: { code: "invalid_evidence", message: "Evidence package failed schema validation." } }), {
        status: 400,
      }),
    );
    const err = await nortaiApi.getHealth().catch((e: unknown) => e);
    expect(describeError(err)).toBe("Evidence package failed schema validation.");
  });

  it("gives a generic sentence for unknown errors", () => {
    expect(describeError(new Error("boom"))).toBe("Something went wrong. Try again in a moment.");
  });
});

describe("identityNotice", () => {
  it("warns when identity can't be confirmed", () => {
    expect(identityNotice("registry_unavailable")?.tone).toBe("amber");
    expect(identityNotice("unofficial")?.tone).toBe("crimson");
    expect(identityNotice("onchain_mismatch")?.tone).toBe("crimson");
    expect(identityNotice("ambiguous")?.title).toBe("More than one match");
  });

  it("says nothing for a matched token", () => {
    expect(identityNotice("official")).toBeNull();
    expect(identityNotice("unknown")).toBeNull();
  });
});
