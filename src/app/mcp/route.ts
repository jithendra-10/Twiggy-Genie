/**
 * REQUIRED CONTRACT: MCP endpoint at /mcp, Streamable HTTP, Authorization: Bearer <token>.
 *
 * Stateless: every POST builds a fresh server + transport bound to the token's user,
 * so it runs on serverless without sticky sessions. Responses are plain JSON.
 */
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createTwiggyMcpServer } from "@/mcp/server";
import { resolveToken } from "@/services/auth";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

function withCors(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function jsonRpcError(status: number, message: string, extra: Record<string, string> = {}): Response {
  return withCors(
    new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }), {
      status,
      headers: { "Content-Type": "application/json", ...extra },
    }),
  );
}

export async function POST(req: Request): Promise<Response> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.match(/^Bearer\s+(\S+)$/i)?.[1];
  const userId = await resolveToken(token);
  if (!userId) {
    return jsonRpcError(401, "Missing or invalid bearer token. Get one from POST /api/eval/token or /settings.", {
      "WWW-Authenticate": 'Bearer realm="twiggy", error="invalid_token"',
    });
  }

  const server = createTwiggyMcpServer(userId);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return withCors(await transport.handleRequest(req));
  } catch (e) {
    console.error("[mcp] request failed", e);
    return jsonRpcError(500, "Internal server error");
  } finally {
    // The JSON response is fully built by now; release per-request resources.
    void transport.close();
    void server.close();
  }
}

// Stateless server: no standalone SSE stream and no sessions to delete.
export function GET(): Response {
  return jsonRpcError(405, "Method not allowed. Use POST.", { Allow: "POST, OPTIONS" });
}

export function DELETE(): Response {
  return jsonRpcError(405, "Method not allowed. This server is stateless.", { Allow: "POST, OPTIONS" });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}
