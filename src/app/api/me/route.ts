import { profileUpdateInput } from "@/contracts/inputs";
import { getProfile, updateProfile } from "@/services/auth";
import { handle, readJson, requireUser } from "../_lib/http";

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json({ user: await getProfile(user.userId) });
});

export const PATCH = handle(async (req: Request) => {
  const user = await requireUser(req);
  const patch = await readJson(req, profileUpdateInput);
  return Response.json({ user: await updateProfile(user.userId, patch) });
});
