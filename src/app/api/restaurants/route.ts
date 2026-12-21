/** GET /api/restaurants?query=&cuisine=&max_price=&min_rating=&max_eta_minutes=&min_spice=&max_spice=&avoid_allergens=a,b */
import { searchInput } from "@/contracts/inputs";
import { searchRestaurants } from "@/services/catalog";
import { handle, requireUser } from "../_lib/http";

const NUMERIC = new Set(["max_price", "min_rating", "max_eta_minutes", "min_spice", "max_spice", "limit"]);

function fromQuery(params: URLSearchParams): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of params) {
    if (NUMERIC.has(k)) out[k] = Number(v);
    else if (k === "open_only") out[k] = v !== "false";
    else if (k === "avoid_allergens") out[k] = v.split(",").filter(Boolean);
    else out[k] = v;
  }
  return out;
}

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  const input = searchInput.parse(fromQuery(new URL(req.url).searchParams));
  return Response.json(await searchRestaurants(user, input));
});
