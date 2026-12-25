/**
 * Genie chat endpoint (streams AI SDK UI messages). Auth: session cookie or bearer token.
 * The same token is used as Genie's bearer token for our own /mcp.
 */
import { cookies } from "next/headers";
import { createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from "ai";
import { z } from "zod";
import { runGenie } from "@/agent/genie";
import { costUsd } from "@/agent/model";
import { describeModelError } from "@/agent/model-error";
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
  /** Offer lines as the model wrote them, where code corrected them (see agent/offers.ts). */
  offerFixes?: string[];
};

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
            offerFixes: stats.offerFixes,
          };
        },
      }),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
