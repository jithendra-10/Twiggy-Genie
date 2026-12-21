/**
 * Genie chat endpoint (streams AI SDK UI messages). Auth: session cookie or bearer token.
 * The same token is used as Genie's bearer token for our own /mcp.
 */
import { cookies } from "next/headers";
import { createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from "ai";
import { z } from "zod";
import { runGenie } from "@/agent/genie";
import { costUsd } from "@/agent/model";
import { bearerToken, errorResponse, requireUser, SESSION_COOKIE } from "../_lib/http";

export const maxDuration = 60;

const body = z.object({
  messages: z
    .array(z.object({ id: z.string(), role: z.enum(["user", "assistant", "system"]), parts: z.array(z.looseObject({ type: z.string() })) }).loose())
    .min(1)
    .max(200),
});

export type GenieMetadata = {
  model?: string;
  latencyMs?: number;
  toolCalls?: number;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
  gateBlocks?: string[];
};

/** A user-safe description of a model failure (never includes keys or provider response bodies). */
function describeModelError(e: unknown): string {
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

export async function POST(req: Request): Promise<Response> {
  const started = Date.now();
  try {
    const user = await requireUser(req);
    const token = bearerToken(req) ?? (await cookies()).get(SESSION_COOKIE)?.value ?? "";
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return errorResponse(parsed.error);
    const messages = parsed.data.messages as unknown as UIMessage[];

    const { result, stats } = await runGenie({ user, token, mcpUrl: new URL("/mcp", req.url).toString(), messages });

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        originalMessages: messages,
        onError: (e) => {
          console.error("[genie] stream error", e);
          return describeModelError(e);
        },
        messageMetadata: ({ part }): GenieMetadata | undefined => {
          if (part.type !== "finish") return undefined;
          const usage = part.totalUsage;
          return {
            model: stats.models.join(",") || undefined,
            latencyMs: Date.now() - started,
            toolCalls: stats.toolCalls,
            inputTokens: usage.inputTokens ?? 0,
            outputTokens: usage.outputTokens ?? 0,
            costUsd: costUsd(usage.inputTokens ?? 0, usage.outputTokens ?? 0),
            gateBlocks: stats.gateBlocks,
          };
        },
      }),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
