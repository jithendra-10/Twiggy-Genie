/** A price limit typed in the chat is held by code: tries to get past it. */
import { describe, expect, it, vi } from "vitest";
import type { ToolSet } from "ai";
import { gateTools } from "@/agent/genie";
import type { ChatMessage } from "@/agent/gates";
import { statedPriceLimit } from "@/agent/price-limit";

const user = (text: string): ChatMessage => ({ role: "user", parts: [{ type: "text", text }] });
const says = (text: string): ChatMessage => ({ role: "assistant", parts: [{ type: "text", text }] });
const did = (toolName: string, structuredContent: object): ChatMessage => ({
  role: "assistant",
  parts: [{ type: "dynamic-tool", toolName, state: "output-available", output: { structuredContent } }],
});
const limitAfter = (...texts: string[]) => statedPriceLimit(texts.map(user));

describe("statedPriceLimit", () => {
  it.each([
    ["a dessert under 150", 150],
    ["order something spicy under 300 that arrives in 30 minutes, no peanuts", 300],
    ["a vegetarian dinner without dairy under 350", 350],
    ["arrive within 30 minutes, max ₹1,200", 1200],
    ["my budget is 400", 400],
    ["party food up to 2k", 2000],
    ["not more than Rs. 250 please", 250],
    ["150 se kam mein kuch meetha", 150],
    ["200 tak ka dosa", 200],
    ["dinner, 500 or less", 500],
    ["snack under ₹40", 40],
    // as speech to text writes them
    ["150 से कम में कुछ मीठा दिखाओ।", 150],
    ["₹250 तक veg बिरयानी चाहिए।", 250],
    ["500 के अंदर पनीर butter मसाला 2 plate.", 500],
    ["300 रुपये के अंदर, 30 मिनट के अंदर", 300],
    ["मेरा बजट 400 है", 400],
    ["2 हज़ार तक", 2000],
  ])("reads %j", (text, limit) => expect(limitAfter(text)).toBe(limit));

  it.each([
    "something nice",
    "order 10 paneer biryanis for the office",
    "deliver in under 30 minutes",
    "under 60 mins please",
    "a salad under 500 calories",
    "max 2 items",
    "thalis under 200 each for 4 people",
    "anything above 300",
    "30 मिनट के अंदर भेजो",
    "2 plate बिरयानी",
  ])("finds no limit in %j", (text) => expect(limitAfter(text)).toBeNull());

  it("is not moved by a bare yes or by what the assistant says", () => {
    expect(limitAfter("a dessert under 150", "the first option please", "yes", "ok go ahead")).toBe(150);
    expect(statedPriceLimit([user("dessert under 150"), says("Shall I raise the limit to ₹500?"), user("the first option please")])).toBe(150);
  });

  const answer = (question: string, reply = "yes") => statedPriceLimit([user("a dessert under 150"), says(question), user(reply)]);

  it.each([
    "Shall I raise your limit to ₹300?",
    "I need a specific amount for your budget. Would you like me to search for desserts with a budget of ₹300 instead?",
    "Nothing under ₹150. Would you like to set your new budget to ₹300 so I can find some options for you?",
    "₹150 mein kuch nahi mila. Kya main ₹300 tak dekhun?",
  ])("a yes accepts the one limit Genie asked about: %j", (question) => expect(answer(question)).toBe(300));

  it.each([
    "The Veg Manchurian is ₹228, slightly above your budget of ₹150. Shall I add it?",
    "Would you like this ₹228 Manchurian, which is over your limit of ₹150?",
    "Shall I raise your limit to ₹300 or look for snacks?",
    "Shall I raise your limit to ₹300, maybe up to ₹500?",
    "Shall I look under ₹300 each?",
    "Shall I raise your limit to ₹300? Would you like something else?",
    "Would you like to increase your budget?",
    "I could go up to ₹300.",
  ])("a yes does not raise it after %j", (question) => expect(answer(question)).toBe(150));

  it("only a clear yes, given right after the question, accepts it", () => {
    const question = "Shall I raise your limit to ₹300?";
    for (const reply of ["no", "yes but not above 200", "what is there?"]) expect(answer(question, reply)).not.toBe(300);
    expect(statedPriceLimit([user("dessert under 150"), says(question), user("hmm"), says("Anything else?"), user("yes")])).toBe(150);
  });

  it("changes when the user names a new amount", () => {
    expect(limitAfter("dessert under 150", "ok, up to 300")).toBe(300);
    expect(limitAfter("dessert under 150", "₹228 is fine")).toBe(228);
    expect(limitAfter("dinner under 500", "make that under 200")).toBe(200);
    expect(limitAfter("dessert under 150", "₹228 is too much")).toBe(150);
    expect(limitAfter("dessert under 150", "any price")).toBeNull();
  });

  it("ends with the order it was for", () => {
    expect(statedPriceLimit([user("dessert under 150"), did("place_order", { order_id: "x" }), user("now a biryani")])).toBeNull();
  });
});

describe("tools under a stated limit", () => {
  const setup = (messages: ChatMessage[], total: number) => {
    const ok = (data: object) => vi.fn(async (args: unknown) => ({ args, structuredContent: data }));
    const raw = { search_restaurants: ok({ results: [] }), preview_order: ok({ confirmation_id: "cnf_a", total }), place_order: ok({ order_id: "x" }), cancel_order: ok({}) };
    const stats = { toolCalls: 0, gateBlocks: [] as string[], models: [] };
    const tools = gateTools(Object.fromEntries(Object.entries(raw).map(([k, execute]) => [k, { execute }])) as unknown as ToolSet, messages, stats);
    const run = (name: string, args = {}) => (tools[name] as unknown as { execute: (a: unknown, o: unknown) => Promise<unknown> }).execute(args, {});
    return { raw, stats, run };
  };
  const shown = (total: number) => did("preview_order", { confirmation_id: "cnf_a", total });

  it("search never asks for dishes above it, whatever the model passes", async () => {
    const { run } = setup([user("dessert under 150")], 0);
    expect(await run("search_restaurants")).toMatchObject({ args: { max_price: 150 }, structuredContent: { notes: [expect.stringContaining("₹150")] } });
    expect(await run("search_restaurants", { max_price: 500 })).toMatchObject({ args: { max_price: 150 }, structuredContent: { notes: [expect.stringContaining("has not been raised")] } });
    expect(await run("search_restaurants", { max_price: 100 })).toMatchObject({ args: { max_price: 100 } });
  });

  it("preview is refused above it, without leaking the confirmation id", async () => {
    const { run, stats } = setup([user("dessert under 150"), user("yes")], 228);
    const result = await run("preview_order");
    expect(result).toMatchObject({ isError: true });
    expect(JSON.stringify(result)).not.toContain("cnf_a");
    expect(stats.gateBlocks).toEqual(["OVER_PRICE_LIMIT"]);
  });

  it("preview passes at the limit, and with no limit", async () => {
    expect(await setup([user("dessert under 150")], 150).run("preview_order")).not.toHaveProperty("isError");
    expect(await setup([user("a dessert")], 900).run("preview_order")).not.toHaveProperty("isError");
  });

  it("place_order is refused if the limit came after the preview", async () => {
    const { run, raw } = setup([user("dosa"), shown(272), user("keep it under 200"), says("Place it?"), user("yes")], 272);
    expect(await run("place_order")).toMatchObject({ isError: true });
    expect(raw.place_order).not.toHaveBeenCalled();
  });

  it("place_order goes through once the user accepts the amount", async () => {
    const { run, raw } = setup([user("dessert under 150"), user("up to 300 is ok"), shown(272), user("yes")], 272);
    await run("place_order");
    expect(raw.place_order).toHaveBeenCalledOnce();
  });
});
