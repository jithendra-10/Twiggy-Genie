"use client";
/** Live cart and order status next to the chat. Refreshes when Genie changes something. */
import { useCallback, useEffect, useState } from "react";
import { api, rupees, type Profile } from "@/lib/client";

type Cart = {
  restaurant: { name: string } | null;
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  total: number;
  eta_minutes: number | null;
  budget: number;
  warnings: string[];
};
type Order = { order_id: string; restaurant_name: string; status: string; total: number; eta_minutes_remaining: number; placed_at: string };

const STATUS_STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];

export function SidePanel({ profile, refreshKey }: { profile: Profile; refreshKey: number }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);

  const load = useCallback(
    () =>
      Promise.all([
        api<Cart>("/api/cart").catch(() => null),
        api<{ orders: Order[] }>("/api/orders").catch(() => ({ orders: [] as Order[] })),
      ]).then(([c, o]) => {
        setCart(c);
        setOrders(o.orders.slice(0, 3));
      }),
    [],
  );

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // Poll while an order is on its way (status is computed by the server's lifecycle simulator).
  const active = orders.some((o) => o.status !== "DELIVERED" && o.status !== "CANCELLED");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [active, load]);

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
        {!cart || cart.items.length === 0 ? (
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
              const step = STATUS_STEPS.indexOf(o.status);
              return (
                <li key={o.order_id}>
                  <div className="flex justify-between">
                    <span>{o.restaurant_name}</span>
                    <span>{rupees(o.total)}</span>
                  </div>
                  <div className="text-xs text-zinc-500">
                    {o.status.replaceAll("_", " ").toLowerCase()}
                    {o.status !== "DELIVERED" && o.status !== "CANCELLED" && ` · ~${o.eta_minutes_remaining} min left`}
                  </div>
                  {o.status !== "CANCELLED" && (
                    <div className="mt-1 flex gap-1">
                      {STATUS_STEPS.map((s, i) => (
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
