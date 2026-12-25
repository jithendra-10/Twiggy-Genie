import { describe, expect, it, vi } from "vitest";
import type { ToolSet } from "ai";
import { gateTools } from "@/agent/genie";
import { MAX_SEARCHES, MAX_STEPS, stepPolicy } from "@/agent/policy";

describe("stepPolicy", () => {
  it("leaves early steps alone", () => expect(stepPolicy(0)).toBeUndefined());
  it("forces a text reply on the last step", () => expect(stepPolicy(MAX_STEPS - 1)).toEqual({ toolChoice: "none" }));
});

describe("search cap", () => {
  it("stops calling the server after the budget, and tells the model to answer", async () => {
    const execute = vi.fn(async () => ({ structuredContent: { results: [] } }));
    const raw = { search_restaurants: { execute }, preview_order: {}, place_order: {}, cancel_order: {} } as unknown as ToolSet;
    const newTurn = () => gateTools(raw, [], { toolCalls: 0, gateBlocks: [], models: [], offerFixes: [] }).search_restaurants as unknown as { execute: (a: unknown, o: unknown) => Promise<{ isError?: boolean; content?: { text: string }[] }> };
    const search = newTurn();
    for (let i = 0; i < MAX_SEARCHES; i++) expect((await search.execute({}, {})).isError).toBeUndefined();
    const refused = await search.execute({}, {});
    expect(refused.isError).toBe(true);
    expect(refused.content![0].text).toContain("SEARCH_LIMIT");
    expect(execute).toHaveBeenCalledTimes(MAX_SEARCHES);
    // The next user message gets a fresh budget.
    expect((await newTurn().execute({}, {})).isError).toBeUndefined();
  });
});
