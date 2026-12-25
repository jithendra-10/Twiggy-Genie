/**
 * The LLM behind Genie: an ordered chain of models. If one fails before streaming starts (429/5xx, or
 * a request too large for it), stays silent for 15 s, or ends a step with an empty answer, the next one is tried at once.
 * If every model fails, the first one gets a second chance before the user sees an error.
 * Configure with LLM_MODEL and LLM_FALLBACK_MODEL (comma-separated). An id picks its provider by prefix:
 *   groq:openai/gpt-oss-120b   free, but only 8k tokens/min
 *   gemini-3.5-flash-lite      no prefix = Google Gemini
 * Ids with any other prefix are ignored.
 */
import { google } from "@ai-sdk/google";
import { groq } from "@ai-sdk/groq";
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart, LanguageModelV4StreamResult } from "@ai-sdk/provider";

export const PRIMARY_MODEL = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
export const FALLBACK_MODELS = (process.env.LLM_FALLBACK_MODEL || "gemini-3.1-flash-lite,groq:openai/gpt-oss-120b").split(",").map((m) => m.trim()).filter(Boolean);

/** Errors another provider can get past: rate limits, outages, account problems (bad key, no credit), and a request over this provider's size limit (413). */
export function shouldTryNext(e: unknown): boolean {
  const status = (e as { statusCode?: number })?.statusCode;
  return typeof status === "number" && ([401, 402, 403, 413, 429].includes(status) || status >= 500);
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

/** How long a model may stay silent before we give up on it. The whole request has 60 s (maxDuration in the chat route). */
export const FIRST_CONTENT_TIMEOUT_MS = 15_000;

/**
 * Starts one model step. Returns null if the answer is empty (see peekForContent). If nothing arrives
 * within `timeoutMs` the call is aborted and fails with status 504, so the chain treats it like an outage.
 * Without this, a Gemini call that never answered left the user waiting until the request was cut off.
 */
export async function startStep(model: LanguageModelV4, options: LanguageModelV4CallOptions, timeoutMs = FIRST_CONTENT_TIMEOUT_MS): Promise<LanguageModelV4StreamResult | null> {
  const abort = new AbortController();
  const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, abort.signal]) : abort.signal;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(Object.assign(new Error(`${model.modelId} sent nothing for ${timeoutMs} ms`), { statusCode: 504 }));
      abort.abort();
    }, timeoutMs);
  });
  const firstContent = (async () => {
    const result = await model.doStream({ ...options, abortSignal });
    const stream = await peekForContent(result.stream);
    return stream && { ...result, stream };
  })();
  try {
    return await Promise.race([firstContent, timedOut]);
  } finally {
    clearTimeout(timer);
  }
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
        const result = await startStep(primary, options);
        if (result) return result;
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

/** End of the chain: nothing left to fall back to, so silence or an empty answer becomes an error the user sees. */
export function lastResort(model: LanguageModelV4): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: model.provider,
    modelId: model.modelId,
    supportedUrls: model.supportedUrls,
    doGenerate: (options) => model.doGenerate(options),
    async doStream(options) {
      const result = await startStep(model, options);
      if (!result) throw Object.assign(new Error(`${model.modelId} returned an empty answer`), { statusCode: 502 });
      return result;
    },
  };
}

export function modelFor(id: string): LanguageModelV4 {
  if (id.startsWith("groq:")) return groq(id.slice("groq:".length));
  return google(id);
}

/** A model whose provider is unknown or has no API key configured is left out of the chain. */
function hasKey(id: string): boolean {
  if (id.startsWith("groq:")) return !!process.env.GROQ_API_KEY;
  if (id.includes(":")) return false;
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

/**
 * The order models are tried in. The first model comes again at the end, where cooldowns do not apply:
 * most Gemini overloads last seconds, so by then it often answers, and the alternative is an error.
 */
export function modelOrder(configured: string[]): string[] {
  const ids = configured.filter(hasKey);
  return ids.length > 1 ? [...ids, ids[0]] : ids;
}

export function genieModel(): LanguageModelV4 {
  const ids = modelOrder([PRIMARY_MODEL, ...FALLBACK_MODELS]);
  const models = (ids.length ? ids : [PRIMARY_MODEL]).map(modelFor);
  const last = lastResort(models.pop()!);
  return models.reduceRight((next, model) => withFallback(model, next), last);
}

/** USD per million tokens, from env (defaults: Gemini Flash paid-tier list prices; free tier costs 0). */
export function costUsd(inputTokens: number, outputTokens: number): number {
  const inPrice = Number(process.env.LLM_PRICE_INPUT_PER_MTOK ?? 0.3);
  const outPrice = Number(process.env.LLM_PRICE_OUTPUT_PER_MTOK ?? 2.5);
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000;
}
