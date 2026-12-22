import type { TrackedOrder } from "@/domain/order-updates";

const TEXT: Record<TrackedOrder["status"], [string, string]> = {
  PLACED: ["🧾", "has your order"],
  ACCEPTED: ["✅", "accepted your order"],
  PREPARING: ["👨‍🍳", "is preparing your order"],
  OUT_FOR_DELIVERY: ["🛵", "has sent your order out for delivery"],
  DELIVERED: ["🎉", "order delivered. Enjoy!"],
  CANCELLED: ["✖️", "order cancelled"],
};

export function OrderNotice({ order }: { order: TrackedOrder }) {
  const [icon, text] = TEXT[order.status];
  return (
    <div role="status" className="mx-auto w-fit rounded-full border border-green-200 bg-green-50 px-3 py-1 text-center text-xs text-green-900">
      <span aria-hidden>{icon}</span> {order.restaurant_name} {text}
      {order.eta_minutes_remaining > 0 && ` · about ${order.eta_minutes_remaining} min left`}
    </div>
  );
}
