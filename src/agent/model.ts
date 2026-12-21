/**
 * The LLM behind Genie: an ordered chain of Gemini models. If one returns 429/5xx before streaming
 * starts, the next one is tried at once (on the free tier Flash models are often "experiencing high
 * demand"; a 503 is not worth a 2-minute retry loop). Configure with LLM_MODEL and LLM_FALLBACK_MODEL.
 */
import { google } from "@ai-sdk/google";
import type { LanguageModelV4 } from "@ai-sdk/provider";

export const PRIMARY_MODEL = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
export const FALLBACK_MODELS = (process.env.LLM_FALLBACK_MODEL || "gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);

function isTransient(e: unknown): boolean {
  const status = (e as { statusCode?: number })?.statusCode;
  return status === 429 || (typeof status === "number" && status >= 500);
}

/** Tries `primary`; on a transient provider error before streaming starts, uses `fallback`. */
export function withFallback(primary: LanguageModelV4, fallback: LanguageModelV4): LanguageModelV4 {
  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,
    async doGenerate(options) {
      try {
        return await primary.doGenerate(options);
      } catch (e) {
        if (!isTransient(e)) throw e;
        console.warn(`[genie] ${primary.modelId} unavailable, using ${fallback.modelId}`);
        return fallback.doGenerate(options);
      }
    },
    async doStream(options) {
      try {
        return await primary.doStream(options);
      } catch (e) {
        if (!isTransient(e)) throw e;
        console.warn(`[genie] ${primary.modelId} unavailable, using ${fallback.modelId}`);
        return fallback.doStream(options);
      }
    },
  };
}

export function genieModel(): LanguageModelV4 {
  return [PRIMARY_MODEL, ...FALLBACK_MODELS]
    .map((id) => google(id))
    .reduceRight((next, model) => withFallback(model, next));
}

/** USD per million tokens, from env (defaults: Gemini Flash paid-tier list prices; free tier costs 0). */
export function costUsd(inputTokens: number, outputTokens: number): number {
  const inPrice = Number(process.env.LLM_PRICE_INPUT_PER_MTOK ?? 0.3);
  const outPrice = Number(process.env.LLM_PRICE_OUTPUT_PER_MTOK ?? 2.5);
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000;
}
