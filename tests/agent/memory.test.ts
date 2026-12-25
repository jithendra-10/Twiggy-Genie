/** Genie's order-history tool: uses the caller's own token, takes no arguments, and cannot order anything. */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ToolSet } from "ai";
import { gateTools } from "@/agent/genie";
import type { ChatMessage } from "@/agent/gates";
import { usualTool } from "@/agent/memory";

afterEach(() => vi.unstubAllGlobals());
const run = (t: unknown) => (t as { execute: (a: unknown, o: unknown) => Promise<unknown> }).execute({ user_id: "someone-else" }, {});

describe("get_usual", () => {
  it("asks our API as the signed-in user and ignores model arguments", async () => {
    const fetchMock = vi.fn(async () => Response.json({ orders_count: 0 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await run(usualTool("https://app.test/mcp", "tw_me"))).toEqual({ structuredContent: { orders_count: 0 } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe("https://app.test/api/me/usual");
    expect(init.headers).toEqual({ Authorization: "Bearer tw_me" });
  });

  it("reports a failure instead of breaking the turn", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    expect(await run(usualTool("https://app.test", "t"))).toMatchObject({ isError: true });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    expect(await run(usualTool("https://app.test", "t"))).toMatchObject({ isError: true });
  });

  it("'order my usual' does not skip the preview and yes", async () => {
    const place = vi.fn();
    const messages: ChatMessage[] = [
      { role: "user", parts: [{ type: "text", text: "yes, order my usual" }] },
    ];
    const tools = gateTools({ search_restaurants: {}, preview_order: {}, place_order: { execute: place }, cancel_order: {} } as unknown as ToolSet, messages, { toolCalls: 0, gateBlocks: [], models: [], offerFixes: [] });
    expect(await run(tools.place_order)).toMatchObject({ isError: true });
    expect(place).not.toHaveBeenCalled();
  });
});
