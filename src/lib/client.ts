/** Browser-side helpers for our own JSON API. */
export type ApiError = { code: string; message: string };

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw (data as { error?: ApiError }).error ?? { code: String(res.status), message: res.statusText };
  return data as T;
}

/**
 * Go to a page after the signed-in user changed (log in, sign up, demo, log out), with a full page load.
 * router.push would keep earlier pages alive in memory (cacheComponents), with the last user's state:
 * disabled buttons on the home page, and their diet and allergens in the settings form.
 */
export const openAsNewUser = (path: string) => window.location.assign(path);

export type Profile = {
  email: string;
  name: string | null;
  is_eval: boolean;
  city: string;
  address: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  budget: number;
};

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"] as const;
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
