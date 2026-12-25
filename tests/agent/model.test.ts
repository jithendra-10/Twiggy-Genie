import { afterEach, describe, expect, it, vi } from "vitest";
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { isCooling, lastResort, modelOrder, peekForContent, shouldTryNext, startStep, withFallback } from "@/agent/model";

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

const model = (modelId: string, doStream: (o: LanguageModelV4CallOptions) => Promise<unknown>) =>
  ({ specificationVersion: "v4", provider: "test", modelId, supportedUrls: {}, doStream }) as unknown as LanguageModelV4;
const hello: LanguageModelV4StreamPart[] = [{ type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: "Hello" }, finish];
const options = { prompt: [] } as LanguageModelV4CallOptions;

describe("a model that never answers", () => {
  it("is aborted and reported as a 504, whether the call or its stream hangs", async () => {
    let signal: AbortSignal | undefined;
    const hangingCall = model("h1", (o) => ((signal = o.abortSignal), new Promise(() => {})));
    const hangingStream = model("h2", async () => ({ stream: new ReadableStream({}) }));
    await expect(startStep(hangingCall, options, 20)).rejects.toMatchObject({ statusCode: 504 });
    expect(signal?.aborted).toBe(true);
    await expect(startStep(hangingStream, options, 20)).rejects.toMatchObject({ statusCode: 504 });
  });

  it("is replaced by the next model, then skipped for a while", async () => {
    vi.useFakeTimers();
    try {
      const chain = withFallback(model("hangs", () => new Promise(() => {})), model("works", async () => ({ stream: streamOf(hello) })));
      const pending = chain.doStream(options);
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await drain((await pending).stream)).toEqual(hello);
      expect(isCooling("hangs")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not cut off a slow reply that has already started", async () => {
    const slow = model("slow", async (o) => ({
      stream: new ReadableStream({
        async start(c) {
          c.enqueue(hello[0]);
          c.enqueue(hello[1]);
          await new Promise((r) => setTimeout(r, 60));
          if (o.abortSignal?.aborted) return c.error(new Error("aborted"));
          c.enqueue(finish);
          c.close();
        },
      }),
    }));
    const result = await startStep(slow, options, 20);
    expect(await drain(result!.stream)).toEqual(hello);
  });
});

describe("lastResort", () => {
  it("turns an empty answer into an error instead of a blank reply", async () => {
    await expect(lastResort(model("empty", async () => ({ stream: streamOf([finish]) }))).doStream(options)).rejects.toMatchObject({ statusCode: 502 });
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
  it("moves on when a provider is rate-limited, down, out of credit, or gets too large a request", () => {
    for (const statusCode of [401, 402, 403, 413, 429, 500, 503]) expect(shouldTryNext({ statusCode })).toBe(true);
  });
  it("does not hide bugs in our own request", () => {
    expect(shouldTryNext({ statusCode: 400 })).toBe(false);
    expect(shouldTryNext(new Error("boom"))).toBe(false);
  });
});

describe("modelOrder", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("tries the first model again at the end and ignores unknown providers", () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "x");
    expect(modelOrder(["gemini-a", "gemini-b", "aicredits:anthropic/claude", "groq:c"])).toEqual(["gemini-a", "gemini-b", "groq:c", "gemini-a"]);
  });

  it("skips a provider without a key", () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "x");
    vi.stubEnv("GROQ_API_KEY", "");
    expect(modelOrder(["gemini-a", "groq:c"])).toEqual(["gemini-a"]);
  });

  it("recovers when the first model is overloaded for a moment and the last one refuses the size", async () => {
    let calls = 0;
    const first = model("busy-once", async () => {
      if (++calls === 1) throw Object.assign(new Error("overloaded"), { statusCode: 503 });
      return { stream: streamOf(hello) };
    });
    const tooSmall = model("too-small", async () => {
      throw Object.assign(new Error("too large"), { statusCode: 413 });
    });
    const chain = withFallback(first, withFallback(tooSmall, lastResort(first)));
    expect(await drain((await chain.doStream(options)).stream)).toEqual(hello);
  });
});
