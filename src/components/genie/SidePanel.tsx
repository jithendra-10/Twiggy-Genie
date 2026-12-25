"use client";
/** Cart and order status next to the chat. The cart refreshes when Genie changes it; orders are pushed (useOrderUpdates). */
import { useEffect, useState } from "react";
import { api, rupees, type Profile } from "@/lib/client";
import { isActive, type TrackedOrder } from "@/domain/order-updates";
import { ORDER_STATUSES } from "@/domain/lifecycle";

type Cart = {
  restaurant: { name: string } | null;
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  total: number;
  eta_minutes: number | null;
  budget: number;
  warnings: string[];
};

export function SidePanel({ profile, refreshKey, orders }: { profile: Profile; refreshKey: number; orders: TrackedOrder[] }) {
  const [cart, setCart] = useState<Cart | null>(null);

  useEffect(() => {
    api<Cart>("/api/cart").then(setCart, () => {}); // keep showing the last cart if a refresh fails
  }, [refreshKey]);

  return (
    <aside className="flex flex-col gap-4 self-start lg:sticky lg:top-4">
      <section className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">You</h2>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">{profile.diet}</span>
          {profile.allergens.map((a) => (
            <span key={a} className="rounded-full bg-red-100 px-2 py-0.5 text-red-800">no {a.replace("_", " ")}</span>
          ))}
          <span className="rounded-full bg-zinc-100 px-2 py-0.5">{profile.city}</span>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5">budget {rupees(profile.budget)}</span>
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
        <h2 className="mb-2 font-semibold">Cart {cart?.restaurant && <span className="font-normal text-zinc-500">· {cart.restaurant.name}</span>}</h2>
        {!cart ? (
          <p className="text-zinc-500">Loading…</p>
        ) : cart.items.length === 0 ? (
          <p className="text-zinc-500">Empty. Ask Genie for something.</p>
        ) : (
          <>
            <ul className="space-y-1">
              {cart.items.map((i) => (
                <li key={i.dish_id} className="flex justify-between gap-2">
                  <span>{i.quantity} × {i.name}</span>
                  <span className="shrink-0">{rupees(i.line_total)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t border-zinc-200 pt-2 font-semibold">
              <span>Total</span>
              <span className={cart.total > cart.budget ? "text-amber-700" : ""}>{rupees(cart.total)}</span>
            </div>
            {cart.eta_minutes !== null && <div className="text-zinc-500">about {cart.eta_minutes} min</div>}
            {cart.warnings.map((w) => (
              <div key={w} className="mt-1 text-xs text-amber-700">{w}</div>
            ))}
          </>
        )}
      </section>

      {orders.length > 0 && (
        <section className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
          <h2 className="mb-2 font-semibold">Orders</h2>
          <ul className="space-y-3">
            {orders.map((o) => {
              const step = (ORDER_STATUSES as readonly string[]).indexOf(o.status);
              return (
                <li key={o.order_id}>
                  <div className="flex justify-between">
                    <span>{o.restaurant_name}</span>
                    <span>{rupees(o.total)}</span>
                  </div>
                  <div className="text-xs text-zinc-500">
                    {o.status.replaceAll("_", " ").toLowerCase()}
                    {isActive(o) && ` · ~${o.eta_minutes_remaining} min left`}
                  </div>
                  {o.status !== "CANCELLED" && (
                    <div className="mt-1 flex gap-1">
                      {ORDER_STATUSES.map((s, i) => (
                        <div key={s} className={`h-1.5 flex-1 rounded ${i <= step ? "bg-green-500" : "bg-zinc-200"}`} />
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </aside>
  );
}
