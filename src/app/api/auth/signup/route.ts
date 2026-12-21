import { signupInput } from "@/contracts/inputs";
import { SESSION_TTL_DAYS, getProfile, signup } from "@/services/auth";
import { handle, readJson, setSessionCookie } from "../../_lib/http";

export const POST = handle(async (req: Request) => {
  const input = await readJson(req, signupInput);
  const { userId, token } = await signup(input);
  await setSessionCookie(token, SESSION_TTL_DAYS);
  return Response.json({ user: await getProfile(userId) }, { status: 201 });
});
