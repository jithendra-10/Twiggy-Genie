"use client";
/** Renders one MCP tool call inside a Genie message: a trace chip, plus rich cards for preview/place. */
import { useState } from "react";
import { rupees } from "@/lib/client";

export type ToolPartData = {
  type: string;
  toolName?: string;
  toolCallId?: string;
  state?: string;
  input?: unknown;
  output?: { isError?: boolean; structuredContent?: Record<string, unknown>; content?: { type: string; text?: string }[] };
  errorText?: string;
};

export function toolNameOf(p: ToolPartData): string | null {
  if (p.type === "dynamic-tool") return p.toolName ?? null;
  return p.type.startsWith("tool-") ? p.type.slice(5) : null;
}

function errorOf(p: ToolPartData): { code: string; message: string } | null {
  if (p.state === "output-error") return { code: "TOOL_ERROR", message: p.errorText ?? "Tool failed" };
  if (!p.output?.isError) return null;
  try {
    return JSON.parse(p.output.content?.[0]?.text ?? "").error;
  } catch {
    return { code: "ERROR", message: p.output.content?.[0]?.text ?? "Tool failed" };
  }
}

function summary(name: string, data: Record<string, unknown> | undefined): string {
  if (!data) return "";
  switch (name) {
    case "search_restaurants": {
      const n = (data.results as unknown[])?.length ?? 0;
      const hidden = data.hidden_unsafe_matches as number;
      return `${n} restaurant${n === 1 ? "" : "s"}${hidden ? ` · ${hidden} unsafe dishes hidden` : ""}`;
    }
    case "get_menu":
      return `${(data.dishes as unknown[])?.length ?? 0} dishes${data.hidden_unsafe_count ? ` · ${data.hidden_unsafe_count} hidden` : ""}`;
    case "add_to_cart":
    case "view_cart":
      return `cart ${rupees(data.total as number)}`;
    case "preview_order":
      return `total ${rupees(data.total as number)}`;
    case "place_order":
      return "order placed";
    case "get_usual": {
      const n = data.orders_count as number;
      return n ? `from ${n} past order${n === 1 ? "" : "s"}` : "no orders yet";
    }
    default:
      return String(data.status ?? "");
  }
}

const LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading the menu",
  add_to_cart: "Updating cart",
  view_cart: "Checking cart",
  preview_order: "Preparing preview",
  place_order: "Placing order",
  track_order: "Tracking order",
  cancel_order: "Cancelling order",
  get_usual: "Remembering past orders",
};

export function ToolChip({ part }: { part: ToolPartData }) {
  const [open, setOpen] = useState(false);
  const name = toolNameOf(part) ?? "tool";
  const err = errorOf(part);
  const done = part.state === "output-available" || part.state === "output-error";
  const data = err ? undefined : part.output?.structuredContent;
  return (
    <div className="text-xs">
      <button
        onClick={() => setOpen(!open)}
        className={`flex max-w-full items-center gap-2 rounded-md border px-2 py-1 text-left font-mono ${
          err ? "border-red-200 bg-red-50 text-red-800" : "border-zinc-200 bg-zinc-50 text-zinc-600"
        }`}
      >
        <span>{!done ? "⏳" : err ? "⛔" : "✓"}</span>
        <span className="font-semibold">{name}</span>
        <span className="truncate text-zinc-500">
          {!done ? LABELS[name] ?? "Working" : err ? `${err.code}` : summary(name, data)}
        </span>
        <span className="text-zinc-400">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="mt-1 space-y-1 rounded-md border border-zinc-200 bg-white p-2 font-mono text-[11px] text-zinc-600">
          <div><span className="text-zinc-400">input </span>{JSON.stringify(part.input)}</div>
          {err && <div className="text-red-700">{err.message}</div>}
          {data && <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{JSON.stringify(data, null, 1).slice(0, 3000)}</pre>}
        </div>
      )}
    </div>
  );
}

type Line = { name: string; quantity: number; line_total: number };

export function PreviewCard({ data, canConfirm, onConfirm, onChange }: {
  data: Record<string, unknown>;
  canConfirm: boolean;
  onConfirm: (text: string) => void;
  onChange: () => void;
}) {
  const total = data.total as number;
  const high = data.requires_high_value_confirmation === true;
  const restaurant = data.restaurant as { name: string };
  return (
    <div className="rounded-xl border-2 border-orange-300 bg-orange-50/60 p-4 text-sm">
      <div className="mb-2 font-semibold text-zinc-900">Order preview · {restaurant?.name}</div>
      <ul className="mb-2 space-y-0.5">
        {(data.items as Line[]).map((l) => (
          <li key={l.name} className="flex justify-between">
            <span>{l.quantity} × {l.name}</span>
            <span>{rupees(l.line_total)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between border-t border-orange-200 pt-2 font-semibold">
        <span>Total</span>
        <span>{rupees(total)}</span>
      </div>
      <div className="mt-1 text-zinc-600">Arrives in about {data.eta_minutes as number} min · {data.delivery_address as string}</div>
      {data.over_budget === true && <div className="mt-1 text-amber-700">Over your budget of {rupees(data.budget as number)}.</div>}
      {high && <div className="mt-1 font-medium text-red-700">Above ₹2,000: confirm the exact amount to place it.</div>}
      {canConfirm && (
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => onConfirm(high ? `Yes, place it for ${rupees(total)}` : "Yes, place the order")}
            className="rounded-lg bg-orange-600 px-3 py-1.5 font-medium text-white hover:bg-orange-700"
          >
            {high ? `Yes, place for ${rupees(total)}` : "Yes, place order"}
          </button>
          <button onClick={onChange} className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 hover:bg-zinc-50">
            Make changes
          </button>
        </div>
      )}
    </div>
  );
}

export function OrderCard({ data }: { data: Record<string, unknown> }) {
  return (
    <div className="rounded-xl border-2 border-green-300 bg-green-50 p-4 text-sm">
      <div className="font-semibold text-green-900">Order placed 🎉</div>
      <div className="text-green-900">
        {rupees(data.total as number)} · arriving in about {data.eta_minutes as number} min
      </div>
      <div className="mt-1 font-mono text-xs text-green-800">#{String(data.order_id).slice(0, 8)}</div>
    </div>
  );
}
