import { clearCart, viewCart } from "@/services/cart";
import { handle, requireUser } from "../_lib/http";

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json(await viewCart(user));
});

export const DELETE = handle(async (req: Request) => {
  const user = await requireUser(req);
  await clearCart(user.userId);
  return Response.json(await viewCart(user));
});
