/** A user-safe description of a model failure (never includes keys or provider response bodies). */
export function describeModelError(e: unknown): string {
  // The SDK wraps retried calls in a RetryError; the provider's status is on lastError.
  const outer = e as { lastError?: unknown };
  const err = (outer?.lastError ?? e) as { name?: string; statusCode?: number; url?: string; message?: string };
  if (err?.name === "AI_LoadAPIKeyError") return "Genie is not configured: the server has no LLM API key.";
  if (err?.statusCode === 400 || err?.statusCode === 401 || err?.statusCode === 403) {
    // Host + the provider's own message (it never echoes the key) make config problems diagnosable.
    const host = err.url ? new URL(err.url).host : "unknown host";
    const reason = (err.message ?? "").replace(/AIza[\w-]+/g, "[key]").slice(0, 160);
    return `The model provider rejected the request (HTTP ${err.statusCode} from ${host}): ${reason}`;
  }
  if (err?.statusCode === 429) return "The model is rate-limited right now. Please try again in a minute.";
  if (typeof err?.statusCode === "number") return `The model provider is unavailable (HTTP ${err.statusCode}). Please try again.`;
  return "Genie hit a problem talking to the model. Please try again.";
}

/** True for the messages above that mean "busy, the same request may work in a moment", not for a bad key or a bug. */
export const isModelBusy = (message: string) => /^The model is rate-limited|^The model provider is unavailable/.test(message);
