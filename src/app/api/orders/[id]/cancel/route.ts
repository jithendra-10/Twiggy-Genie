import { cancelOrderInput } from "@/contracts/inputs";
import { cancelOrder } from "@/services/orders";
import { handle, requireUser } from "../../../_lib/http";

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/orders/[id]/cancel">) => {
  const user = await requireUser(req);
  const { order_id } = cancelOrderInput.parse({ order_id: (await ctx.params).id });
  return Response.json(await cancelOrder(user, order_id));
});
