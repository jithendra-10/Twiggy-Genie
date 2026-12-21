import { loginInput } from "@/contracts/inputs";
import { SESSION_TTL_DAYS, getProfile, login } from "@/services/auth";
import { handle, readJson, setSessionCookie } from "../../_lib/http";

export const POST = handle(async (req: Request) => {
  const { email, password } = await readJson(req, loginInput);
  const { userId, token } = await login(email, password);
  await setSessionCookie(token, SESSION_TTL_DAYS);
  return Response.json({ user: await getProfile(userId) });
});
