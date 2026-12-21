/** A signed-in user creates a bearer token to connect Claude Desktop, Cursor or MCP Inspector. */
import { z } from "zod";
import { API_TOKEN_TTL_DAYS, createToken } from "@/services/auth";
import { handle, readJson, requireUser } from "../_lib/http";

const body = z.object({ label: z.string().trim().min(1).max(50).default("mcp-client") });

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  const { label } = await readJson(req, body);
  const token = await createToken(user.userId, label, API_TOKEN_TTL_DAYS);
  return Response.json({ token, expires_in_days: API_TOKEN_TTL_DAYS }, { status: 201 });
});
