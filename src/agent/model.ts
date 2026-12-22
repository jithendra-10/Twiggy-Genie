/**
 * The LLM behind Genie: an ordered chain of models. If one fails before streaming starts (429/5xx, or
 * its account is out of credit) or ends a step with an empty answer, the next one is tried at once.
 * Configure with LLM_MODEL and LLM_FALLBACK_MODEL (comma-separated). An id picks its provider by prefix:
 *   aicredits:anthropic/claude-haiku-5.5  paid, OpenAI-compatible gateway
 *   groq:openai/gpt-oss-120b              free, but only 8k tokens/min
 *   gemini-3.5-flash-lite                 no prefix = Google Gemini
 */
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModelV4, LanguageModelV4StreamPart } from "@ai-sdk/provider";

export const PRIMARY_MODEL = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
export const FALLBACK_MODELS = (process.env.LLM_FALLBACK_MODEL || "gemini-3.1-flash-lite,aicredits:anthropic/claude-haiku-5.5,groq:openai/gpt-oss-120b").split(",").map((m) => m.trim()).filter(Boolean);

/** Errors another provider can get past: rate limits, outages, and account problems (bad key, no credit, budget spent). */
export function shouldTryNext(e: unknown): boolean {
  const status = (e as { statusCode?: number })?.statusCode;
  return typeof status === "number" && ([401, 402, 403, 429].includes(status) || status >= 500);
}

/**
 * Reads a model stream until it shows real content (text or a tool call) and returns a stream that
 * replays what was read. Returns null if the step finished with nothing in it: Flash-Lite sometimes
 * ends a turn with an empty answer after tool results, which would leave the user with no reply.
 */
export async function peekForContent(stream: ReadableStream<LanguageModelV4StreamPart>): Promise<ReadableStream<LanguageModelV4StreamPart> | null> {
  const reader = stream.getReader();
  const seen: LanguageModelV4StreamPart[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return null;
    seen.push(value);
    const hasContent =
      (value.type === "text-delta" && value.delta.trim() !== "") || value.type === "tool-input-start" || value.type === "tool-call" || value.type === "error";
    if (hasContent) break;
  }
  return new ReadableStream<LanguageModelV4StreamPart>({
    start(controller) {
      for (const part of seen) controller.enqueue(part);
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
}

/**
 * Models that just failed are skipped for a while, so a turn does not pay two
 * slow 429s on every step before reaching a model that works. In memory, per server instance.
 */
const coolingUntil = new Map<string, number>();
export const COOLDOWN_MS = { perDay: 10 * 60_000, other: 60_000 };

export function coolDown(modelId: string, e: unknown, now = Date.now()) {
  const perDay = /per ?day/i.test(String((e as { message?: string })?.message ?? ""));
  coolingUntil.set(modelId, now + (perDay ? COOLDOWN_MS.perDay : COOLDOWN_MS.other));
}
export const isCooling = (modelId: string, now = Date.now()) => (coolingUntil.get(modelId) ?? 0) > now;

/** Tries `primary`; on a transient provider error before streaming starts, uses `fallback`. */
export function withFallback(primary: LanguageModelV4, fallback: LanguageModelV4): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,
    async doGenerate(options) {
      if (isCooling(primary.modelId)) return fallback.doGenerate(options);
      try {
        return await primary.doGenerate(options);
      } catch (e) {
        if (!shouldTryNext(e)) throw e;
        coolDown(primary.modelId, e);
        console.warn(`[genie] ${primary.modelId} unavailable (HTTP ${(e as { statusCode?: number }).statusCode}), using ${fallback.modelId}`);
        return fallback.doGenerate(options);
      }
    },
    async doStream(options) {
      if (isCooling(primary.modelId)) return fallback.doStream(options);
      try {
        const result = await primary.doStream(options);
        const stream = await peekForContent(result.stream);
        if (stream) return { ...result, stream };
        console.warn(`[genie] ${primary.modelId} returned an empty answer, using ${fallback.modelId}`);
      } catch (e) {
        if (!shouldTryNext(e)) throw e;
        coolDown(primary.modelId, e);
        console.warn(`[genie] ${primary.modelId} unavailable (HTTP ${(e as { statusCode?: number }).statusCode}), using ${fallback.modelId}`);
      }
      return fallback.doStream(options);
    },
  };
}

const aicredits = createOpenAICompatible({
  name: "aicredits",
  baseURL: "https://aicredits.in/v1",
  apiKey: process.env.AICREDITS_API_KEY,
  includeUsage: true, // ask for token counts on streamed answers
});

export function modelFor(id: string): LanguageModelV4 {
  if (id.startsWith("aicredits:")) return aicredits(id.slice("aicredits:".length));
  if (id.startsWith("groq:")) return groq(id.slice("groq:".length));
  return google(id);
}

/** A model whose provider has no API key configured is left out of the chain. */
function hasKey(id: string): boolean {
  if (id.startsWith("aicredits:")) return !!process.env.AICREDITS_API_KEY;
  if (id.startsWith("groq:")) return !!process.env.GROQ_API_KEY;
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

export function genieModel(): LanguageModelV4 {
  const ids = [PRIMARY_MODEL, ...FALLBACK_MODELS].filter(hasKey);
  return (ids.length ? ids : [PRIMARY_MODEL])
    .map(modelFor)
    .reduceRight((next, model) => withFallback(model, next));
}

/** USD per million tokens, from env (defaults: Gemini Flash paid-tier list prices; free tier costs 0). */
export function costUsd(inputTokens: number, outputTokens: number): number {
  const inPrice = Number(process.env.LLM_PRICE_INPUT_PER_MTOK ?? 0.3);
  const outPrice = Number(process.env.LLM_PRICE_OUTPUT_PER_MTOK ?? 2.5);
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000;
}
