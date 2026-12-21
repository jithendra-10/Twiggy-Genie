/** POST /api/cart/items {"dish_id","quantity","replace_cart","avoid_allergens"}: sets the quantity (0 removes). */
import { addToCartInput } from "@/contracts/inputs";
import { addToCart } from "@/services/cart";
import { handle, readJson, requireUser } from "../../_lib/http";

export const POST = handle(async (req: Request) => {
  const user = await requireUser(req);
  return Response.json(await addToCart(user, await readJson(req, addToCartInput)));
});
