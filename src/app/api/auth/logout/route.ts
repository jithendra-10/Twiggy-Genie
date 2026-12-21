import { cookies } from "next/headers";
import { revokeToken } from "@/services/auth";
import { SESSION_COOKIE, handle } from "../../_lib/http";

export const POST = handle(async () => {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) await revokeToken(raw);
  jar.delete(SESSION_COOKIE);
  return Response.json({ ok: true });
});
