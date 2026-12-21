import { menuInput } from "@/contracts/inputs";
import { getMenu } from "@/services/catalog";
import { handle, requireUser } from "../../../_lib/http";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/restaurants/[id]/menu">) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const includeUnsafe = new URL(req.url).searchParams.get("include_unsafe") === "true";
  return Response.json(await getMenu(user, menuInput.parse({ restaurant_id: id, include_unsafe: includeUnsafe })));
});
