import { describe, expect, it } from "vitest";
import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { peekForContent, shouldTryNext } from "@/agent/model";

const streamOf = (parts: LanguageModelV4StreamPart[]) =>
  new ReadableStream<LanguageModelV4StreamPart>({
    start(c) {
      parts.forEach((p) => c.enqueue(p));
      c.close();
    },
  });

async function drain(s: ReadableStream<LanguageModelV4StreamPart>) {
  const out: LanguageModelV4StreamPart[] = [];
  const reader = s.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) out.push(r.value);
  return out;
}

const finish = { type: "finish", finishReason: { unified: "stop", raw: "STOP" }, usage: {} } as unknown as LanguageModelV4StreamPart;

describe("peekForContent", () => {
  it("returns null for a step that finished with no text and no tool call", async () => {
    const empty = streamOf([{ type: "stream-start", warnings: [] }, { type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: " " }, finish]);
    expect(await peekForContent(empty)).toBeNull();
  });

  it("replays every part, in order, when there is text", async () => {
    const parts: LanguageModelV4StreamPart[] = [
      { type: "stream-start", warnings: [] },
      { type: "text-start", id: "1" },
      { type: "text-delta", id: "1", delta: "Hello" },
      { type: "text-delta", id: "1", delta: " there" },
      finish,
    ];
    const s = await peekForContent(streamOf(parts));
    expect(await drain(s!)).toEqual(parts);
  });

  it("counts a tool call as content", async () => {
    const s = await peekForContent(streamOf([{ type: "tool-input-start", id: "t", toolName: "view_cart" }, finish]));
    expect(s).not.toBeNull();
  });
});

describe("cooldown", () => {
  it("skips a model for 10 minutes after a per-day quota error, 1 minute otherwise", async () => {
    const { coolDown, isCooling } = await import("@/agent/model");
    const t = 1_000_000;
    coolDown("m-day", { message: "Generate content requests per day limit exceeded" }, t);
    coolDown("m-min", { message: "rate limited" }, t);
    expect(isCooling("m-day", t + 5 * 60_000)).toBe(true);
    expect(isCooling("m-min", t + 2 * 60_000)).toBe(false);
    expect(isCooling("m-day", t + 11 * 60_000)).toBe(false);
  });
});

describe("shouldTryNext", () => {
  it("moves on when a provider is rate-limited, down, or out of credit", () => {
    for (const statusCode of [401, 402, 403, 429, 500, 503]) expect(shouldTryNext({ statusCode })).toBe(true);
  });
  it("does not hide bugs in our own request", () => {
    expect(shouldTryNext({ statusCode: 400 })).toBe(false);
    expect(shouldTryNext(new Error("boom"))).toBe(false);
  });
});
