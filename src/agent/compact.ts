/**
 * What Genie's model sees of each tool result. The UI still gets the full structuredContent;
 * the model gets only what it needs to choose and explain, which:
 * - cuts tokens (search/menu results were most of every prompt), and
 * - keeps third-party prose (restaurant descriptions) out of the model's context entirely.
 */
import { opensLate } from "@/domain/meals";

type McpResult = { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { type: string; text?: string }[] };
type Obj = Record<string, unknown>;

const pick = (o: Obj, keys: string[]) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/**
 * One dish as the model sees it. Name, restaurant, price and ETA are one ready-made line to copy:
 * as separate fields, the model paired one dish's name with another's price ("(Combo)" at the "(Special)" price).
 */
function dishForModel(d: Obj, restaurant: unknown): Obj {
  const eta = d.eta_minutes === undefined ? "" : `, ${d.eta_minutes} min`;
  return { ...pick(d, ["dish_id", "veg_type", "spice_level"]), offer: `${d.name} from ${restaurant}, ₹${d.price}${eta}` };
}

export function compactForModel(toolName: string, output: unknown): { type: "json"; value: Obj } | { type: "text"; value: string } {
  const r = output as McpResult | undefined;
  if (!r || r.isError || !r.structuredContent) {
    return { type: "text", value: r?.content?.map((c) => c.text ?? "").join("\n") || "No result." };
  }
  const data = r.structuredContent;
  switch (toolName) {
    case "search_restaurants":
      return {
        type: "json",
        value: {
          results: (data.results as Obj[]).map((x) => ({
            ...pick(x, ["restaurant_id", "name", "cuisine", "rating", "eta_minutes_min", "matching_dish_count"]),
            ...(opensLate(String(x.open_hours ?? "")) && { open_late: true }),
            dishes: (x.matching_dishes as Obj[]).map((d) => dishForModel(d, x.name)),
          })),
          hidden_unsafe_matches: data.hidden_unsafe_matches,
          notes: data.notes,
        },
      };
    case "get_menu":
      return {
        type: "json",
        value: {
          restaurant: pick(data.restaurant as Obj, ["restaurant_id", "name", "cuisine", "rating"]),
          can_order: data.can_order,
          cannot_order_reasons: data.cannot_order_reasons,
          dishes: (data.dishes as Obj[]).filter((d) => d.safe_for_user !== false).map((d) => dishForModel(d, (data.restaurant as Obj).name)),
          hidden_unsafe_count: (Number(data.hidden_unsafe_count) || 0) + (Number(data.unsafe_count) || 0),
        },
      };
    case "add_to_cart":
    case "view_cart":
      return {
        type: "json",
        value: {
          restaurant: data.restaurant ? (data.restaurant as Obj).name : null,
          items: (data.items as Obj[]).map((i) => pick(i, ["dish_id", "name", "quantity", "line_total"])),
          total: data.total,
          eta_minutes: data.eta_minutes,
          budget: data.budget,
          warnings: data.warnings,
        },
      };
    case "preview_order": {
      const { restaurant, ...rest } = data;
      return { type: "json", value: { ...rest, restaurant: (restaurant as Obj)?.name } };
    }
    default:
      return { type: "json", value: data };
  }
}
