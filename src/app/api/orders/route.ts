import { placeOrderInput } from "@/contracts/inputs";
import { placeOrder } from "@/services/checkout";
import { listOrders } from "@/services/orders";
import { handle, readJson, requireUser } from "../_lib/http";

/** Place an order. Requires a confirmation_id from POST /api/orders/preview. */
export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json(await placeOrder(user, await readJson(req, placeOrderInput)), { status: 201 });
});

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json(await listOrders(user));
});
