import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";
import { KEEP_MESSAGES, KEEP_MS, forgetChats, loadChat, saveChat } from "@/lib/chat-store";

/** A minimal localStorage: keys are own properties, as in the browser. */
function fakeStorage(): Storage {
  const s = Object.create({
    getItem(this: Record<string, string>, k: string) { return this[k] ?? null; },
    setItem(this: Record<string, string>, k: string, v: string) { this[k] = v; },
    removeItem(this: Record<string, string>, k: string) { delete this[k]; },
  });
  return s as Storage;
}
const msg = (id: number): UIMessage => ({ id: `m${id}`, role: id % 2 ? "assistant" : "user", parts: [{ type: "text", text: `t${id}` }] });

describe("chat store", () => {
  it("gives a chat back after a refresh, only to the same account", () => {
    const s = fakeStorage();
    saveChat(s, "a@x.in", [msg(0), msg(1)]);
    expect(loadChat(s, "a@x.in")).toEqual([msg(0), msg(1)]);
    expect(loadChat(s, "b@x.in")).toEqual([]);
  });

  it("starts fresh after a day", () => {
    const s = fakeStorage();
    saveChat(s, "a", [msg(0)], 1000);
    expect(loadChat(s, "a", 1000 + KEEP_MS)).toHaveLength(1);
    expect(loadChat(s, "a", 1001 + KEEP_MS)).toEqual([]);
  });

  it("keeps only recent messages and starts with the user's", () => {
    const s = fakeStorage();
    saveChat(s, "a", Array.from({ length: 101 }, (_, i) => msg(i + 1)));
    const kept = loadChat(s, "a");
    expect(kept.length).toBeLessThanOrEqual(KEEP_MESSAGES);
    expect(kept[0].role).toBe("user");
    expect(kept.at(-1)!.id).toBe("m101");
  });

  it("forgets on New chat and on log out", () => {
    const s = fakeStorage();
    saveChat(s, "a", [msg(0)]);
    saveChat(s, "a", []);
    expect(loadChat(s, "a")).toEqual([]);
    saveChat(s, "a", [msg(0)]);
    s.setItem("other", "kept");
    forgetChats(s);
    expect(loadChat(s, "a")).toEqual([]);
    expect(s.getItem("other")).toBe("kept");
  });

  it("survives damaged data and a full or blocked storage", () => {
    const s = fakeStorage();
    s.setItem("twiggy-chat:a", "{oops");
    expect(loadChat(s, "a")).toEqual([]);
    s.setItem("twiggy-chat:a", JSON.stringify({ savedAt: Date.now(), messages: [{}] }));
    expect(loadChat(s, "a")).toEqual([]);
    const full = { ...fakeStorage(), getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error("QuotaExceeded"); } };
    expect(() => saveChat(full, "a", [msg(0)])).not.toThrow();
  });
});
