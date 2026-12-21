import { trackOrderInput } from "@/contracts/inputs";
import { trackOrder } from "@/services/orders";
import { handle, requireUser } from "../../_lib/http";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/orders/[id]">) => {
  const user = await requireUser(req);
  const { order_id } = trackOrderInput.parse({ order_id: (await ctx.params).id });
  return Response.json(await trackOrder(user, order_id));
});
