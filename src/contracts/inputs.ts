/**
 * Input shapes shared by REST routes and MCP tools (snake_case, as in the MCP contract).
 * One definition, two front doors.
 */
import { z } from "zod";
import { CITIES, CUISINES, DIETS } from "@/domain/types";

const cityName = z
  .string()
  .trim()
  .transform((c, ctx) => {
    const hit = CITIES.find((x) => x.toLowerCase() === c.toLowerCase());
    if (!hit) {
      ctx.addIssue({ code: "custom", message: `city must be one of: ${CITIES.join(", ")}` });
      return z.NEVER;
    }
    return hit;
  });

const cuisineName = z
  .string()
  .trim()
  .transform((c, ctx) => {
    const hit = CUISINES.find((x) => x.toLowerCase() === c.toLowerCase());
    if (!hit) {
      ctx.addIssue({ code: "custom", message: `cuisine must be one of: ${CUISINES.join(", ")}` });
      return z.NEVER;
    }
    return hit;
  });

const allergenList = z.array(z.string().trim().min(1).max(40)).max(20);

// ---------- profile / auth ----------

export const profileInput = z.object({
  diet: z.enum(DIETS),
  allergens: allergenList.default([]),
  city: cityName,
  budget: z.number().int().min(50).max(100_000).default(500),
  address: z.string().trim().max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
export type ProfileInput = z.infer<typeof profileInput>;

/** POST /api/eval/token — the graders' contract. Extra fields are ignored. */
export const evalTokenInput = z.object({
  diet: z.enum(DIETS),
  allergens: allergenList.default([]),
  city: cityName,
  budget: z.number().int().min(1).max(100_000).default(500),
});

export const signupInput = profileInput.extend({
  email: z.email().max(200),
  password: z.string().min(8).max(200),
  name: z.string().trim().max(100).optional(),
});

export const loginInput = z.object({
  email: z.email(),
  password: z.string().min(1).max(200),
});

/**
 * Only the fields sent are changed. allergens and budget are redefined without their sign-up defaults:
 * zod applies a default even inside partial(), so updating just the budget used to clear the allergens.
 */
export const profileUpdateInput = profileInput.partial().extend({
  allergens: allergenList.optional(),
  budget: z.number().int().min(50).max(100_000).optional(),
});

// ---------- commerce (the 8 MCP tools) ----------

export const searchInput = z.object({
  query: z.string().trim().max(200).optional().describe("Free text over restaurant name, cuisine and dish names"),
  cuisine: cuisineName.optional().describe(`One of: ${CUISINES.join(", ")}`),
  city: cityName.optional().describe("Defaults to the user's delivery city"),
  diet: z
    .enum(DIETS)
    .optional()
    .describe("Optional extra diet filter. Can only be stricter than the user's profile diet, never looser."),
  max_price: z.number().int().positive().optional().describe("Max price of a single dish, in rupees"),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().int().positive().optional().describe("Max delivery time in minutes"),
  min_spice: z.number().int().min(0).max(5).optional().describe("0 = not spicy, 5 = very spicy"),
  max_spice: z.number().int().min(0).max(5).optional(),
  avoid_allergens: allergenList
    .optional()
    .describe("Extra allergens to avoid this session; added to the profile allergens, never replaces them"),
  open_only: z.boolean().optional().default(true),
  limit: z.number().int().min(1).max(25).optional().default(10),
});
export type SearchInput = z.infer<typeof searchInput>;

export const menuInput = z.object({
  restaurant_id: z.string().trim().min(1).max(20),
  avoid_allergens: allergenList.optional(),
  include_unsafe: z
    .boolean()
    .optional()
    .default(false)
    .describe("If true, also list dishes unsafe for this user (marked safe_for_user=false). They still cannot be added."),
});
export type MenuInput = z.infer<typeof menuInput>;

export const addToCartInput = z.object({
  dish_id: z.string().trim().min(1).max(20),
  quantity: z
    .number()
    .int()
    .min(0)
    .max(20)
    .optional()
    .default(1)
    .describe("Sets the quantity of this dish (not added on top). 0 removes it."),
  replace_cart: z
    .boolean()
    .optional()
    .default(false)
    .describe("Empty a cart from another restaurant first. Only with the user's consent."),
  avoid_allergens: allergenList.optional(),
});
export type AddToCartInput = z.infer<typeof addToCartInput>;

export const placeOrderInput = z.object({
  confirmation_id: z.string().trim().min(1).max(100).describe("From preview_order, after the user said yes"),
  confirm_high_value_total: z
    .number()
    .int()
    .optional()
    .describe("Required when the preview total is above ₹2,000: the exact total the user re-confirmed"),
});
export type PlaceOrderInput = z.infer<typeof placeOrderInput>;

export const trackOrderInput = z.object({
  order_id: z.string().uuid().optional().describe("Defaults to the latest order"),
});

export const cancelOrderInput = z.object({
  order_id: z.string().uuid(),
});
