/**
 * REQUIRED CONTRACT (automated tests use it):
 * POST /api/eval/token {"diet","allergens","city","budget"} -> fresh user -> {"token"}
 * The token works as the MCP bearer token.
 */
import { evalTokenInput } from "@/contracts/inputs";
import { createEvalUser } from "@/services/auth";
import { handle, readJson } from "../../_lib/http";

export const POST = handle(async (req: Request) => {
  const profile = await readJson(req, evalTokenInput);
  const { token } = await createEvalUser(profile);
  return Response.json({ token });
});
