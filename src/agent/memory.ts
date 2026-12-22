/**
 * Genie's one tool that is not on /mcp: what this user usually orders. The MCP tool list is a fixed
 * contract, so this reads our REST API instead, with the same user token as every other call.
 */
import { tool } from "ai";
import { z } from "zod";

export function usualTool(origin: string, token: string) {
  return tool({
    description:
      "The user's usual orders and last order, from their own order history, with today's prices. Use it when they mention their usual, a past order, 'same as last time' or 'reorder', or when the request is vague. Read-only: it does not change the cart.",
    inputSchema: z.object({}),
    execute: async () => {
      const res = await fetch(new URL("/api/me/usual", origin), {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null);
      if (!res?.ok) {
        return { isError: true, content: [{ type: "text", text: JSON.stringify({ error: { code: "HISTORY_UNAVAILABLE", message: "Could not read the order history. Say so and ask what they would like." } }) }] };
      }
      return { structuredContent: (await res.json()) as Record<string, unknown> };
    },
  });
}
