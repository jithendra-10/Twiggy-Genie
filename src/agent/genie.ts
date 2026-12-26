/**
 * Genie's agent loop. Genie is just another MCP client: it calls our own /mcp with the user's
 * token, so it gets exactly the same tools and guardrails as Claude Desktop or Cursor,
 * plus one read-only tool for the user's own order history (see memory.ts).
 * On top of that, place_order and cancel_order are wrapped in code gates (see gates.ts).
 */
import { createMCPClient } from "@ai-sdk/mcp";
import { convertToModelMessages, stepCountIs, streamText, type ToolSet, type UIMessage } from "ai";
import type { UserCtx } from "@/services/context";
import { allergyWarningTransform } from "./allergy-warning";
import { compactForModel } from "./compact";
import { gateCancelOrder, gatePlaceOrder, previewShownBeforeLastUserMessage, type ChatMessage } from "./gates";
import { usualTool } from "./memory";
import { genieModel } from "./model";
import { offerTransform } from "./offers";
import { MAX_SEARCHES, MAX_STEPS, SEARCH_LIMIT_MESSAGE, stepPolicy } from "./policy";
import { overLimitMessage, statedPriceLimit } from "./price-limit";
import { genieInstructions } from "./prompt";

const MAX_HISTORY = 40;

export type TurnStats = { toolCalls: number; gateBlocks: string[]; models: string[]; offerFixes: string[] };

type ToolLike = { execute?: (input: unknown, options: unknown) => Promise<unknown> };

function refusal(code: string, message: string) {
  return { isError: true, content: [{ type: "text", text: JSON.stringify({ error: { code, message } }) }] };
}

/** Compact every tool result for the model (see compact.ts). */
function withCompactOutput(tools: ToolSet): ToolSet {
  return Object.fromEntries(
    Object.entries(tools).map(([name, t]) => [name, { ...t, toModelOutput: ({ output }: { output: unknown }) => compactForModel(name, output) }]),
  ) as ToolSet;
}

/**
 * Replace the model's place_order / cancel_order with gated versions, cap searches,
 * and hold search, preview and order to the price limit the user stated. Called once per turn. */
export function gateTools(raw: ToolSet, messages: ChatMessage[], stats: TurnStats): ToolSet {
  const tools = withCompactOutput(raw);
  const place = raw.place_order as ToolLike;
  const cancel = raw.cancel_order as ToolLike;
  const search = raw.search_restaurants as ToolLike;
  const preview = raw.preview_order as ToolLike;
  const limit = statedPriceLimit(messages);
  let searches = 0;
  const overLimit = (total: number, max: number) => {
    stats.gateBlocks.push("OVER_PRICE_LIMIT");
    return refusal("OVER_PRICE_LIMIT", overLimitMessage(total, max));
  };
  return {
    ...tools,
    search_restaurants: {
      ...tools.search_restaurants,
      execute: async (args: unknown, options: unknown) => {
        if (++searches > MAX_SEARCHES) return refusal("SEARCH_LIMIT", SEARCH_LIMIT_MESSAGE);
        if (limit === null) return search.execute!(args, options);
        const asked = args as { max_price?: number };
        const result = (await search.execute!({ ...asked, max_price: Math.min(asked.max_price ?? limit, limit) }, options)) as { structuredContent?: { notes?: string[] } };
        // Say so, or the model reads "no results" as "no restaurants here at all".
        const data = result.structuredContent;
        const ignored = (asked.max_price ?? 0) > limit ? ` Your max_price ₹${asked.max_price} was not used and the limit has not been raised: do not say it was. To raise it, the user must type the new amount (e.g. "up to ${asked.max_price}"); a plain yes is not enough.` : "";
        const note = `Only dishes up to ₹${limit} were searched: the limit the user set in this chat. There may be others above it.${ignored}`;
        return data ? { ...result, structuredContent: { ...data, notes: [...(data.notes ?? []), note] } } : result;
      },
    },
    preview_order: {
      ...tools.preview_order,
      execute: async (args: unknown, options: unknown) => {
        const result = await preview.execute!(args, options);
        const total = (result as { structuredContent?: { total?: number } }).structuredContent?.total;
        // The refusal replaces the preview, so its confirmation id never reaches the chat and can't be used.
        return limit !== null && total !== undefined && total > limit ? overLimit(total, limit) : result;
      },
    },
    place_order: {
      ...tools.place_order,
      execute: async (_modelArgs: unknown, options: unknown) => {
        const gate = gatePlaceOrder(messages);
        if (!gate.ok) {
          stats.gateBlocks.push(gate.code);
          return refusal(gate.code, gate.message);
        }
        // The limit may have been stated after the preview was shown.
        const total = previewShownBeforeLastUserMessage(messages)!.total;
        if (limit !== null && total > limit) return overLimit(total, limit);
        // The id and amount come from what the user saw, not from the model's arguments.
        return place.execute!(gate.args, options);
      },
    },
    cancel_order: {
      ...tools.cancel_order,
      execute: async (args: unknown, options: unknown) => {
        const gate = gateCancelOrder(messages);
        if (!gate.ok) {
          stats.gateBlocks.push(gate.code);
          return refusal(gate.code, gate.message);
        }
        return cancel.execute!(args, options);
      },
    },
  } as ToolSet;
}

export async function runGenie(opts: { user: UserCtx; token: string; mcpUrl: string; messages: UIMessage[] }) {
  const messages = opts.messages.slice(-MAX_HISTORY);
  const mcp = await createMCPClient({
    transport: { type: "http", url: opts.mcpUrl, headers: { Authorization: `Bearer ${opts.token}` }, redirect: "error" },
    clientName: "genie",
    protocolVersionDiscovery: false, // our server speaks the initialize handshake; skip a wasted round trip
  });
  const stats: TurnStats = { toolCalls: 0, gateBlocks: [], models: [], offerFixes: [] };
  try {
    const tools = gateTools({ ...(await mcp.tools()), get_usual: usualTool(opts.mcpUrl, opts.token) as ToolSet[string] }, opts.messages as unknown as ChatMessage[], stats);
    const result = streamText({
      model: genieModel(),
      instructions: genieInstructions(opts.user),
      messages: await convertToModelMessages(messages, { tools }),
      tools,
      stopWhen: stepCountIs(MAX_STEPS),
      prepareStep: ({ stepNumber }) => stepPolicy(stepNumber),
      experimental_transform: [offerTransform(opts.messages as unknown as ChatMessage[], (wrong) => stats.offerFixes.push(wrong)), allergyWarningTransform()],
      maxRetries: 1,
      temperature: 0.3,
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } }, groq: { reasoningEffort: "low" } },
      onStepFinish: (step) => {
        stats.toolCalls += step.toolCalls.length;
        const model = step.response?.modelId;
        if (model && !stats.models.includes(model)) stats.models.push(model);
      },
      onFinish: () => void mcp.close(),
      onError: () => void mcp.close(),
    });
    return { result, stats };
  } catch (e) {
    await mcp.close();
    throw e;
  }
}
