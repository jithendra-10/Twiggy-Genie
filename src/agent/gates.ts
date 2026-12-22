/**
 * Code-level gates for Genie's side-effecting tools. Pure functions over the chat history.
 *
 * The model proposes place_order / cancel_order; these functions decide whether it may happen:
 * - place_order only if the user's latest message is an explicit "yes" AND a preview was shown
 *   in an earlier turn (never one created in the same turn the model wants to place).
 * - The confirmation id and the high-value amount come from what the user was shown,
 *   never from the model's arguments.
 * - cancel_order only if the user's latest message asks to cancel.
 */
import { latinWords } from "./hindi";

/** Minimal shape of the UI messages we read (AI SDK UIMessage, structurally). */
export type ChatPart = {
  type: string;
  text?: string;
  toolName?: string;
  state?: string;
  output?: unknown;
};
export type ChatMessage = { role: "user" | "assistant" | "system"; parts: ChatPart[] };

export type ShownPreview = {
  confirmation_id: string;
  total: number;
  requires_high_value_confirmation: boolean;
};

const YES =
  /\b(yes|yeah|yep|yup|sure|ok|okay|confirm|confirmed|go ahead|place it|place the order|place order|order it|do it|proceed|haan|haa|han|ji|theek hai|thik hai|kar do|karo|chalo)\b/i;
const NOT_YES =
  /\b(no|nope|not|don'?t|do not|wait|hold on|stop|cancel|change|instead|remove|add|swap|but|nahi|nahin|mat|ruko|rehne|lekin|aur|badal|hata|hatao|kya)\b|\b\d{1,2}\s*(kar|plate|piece)|\?/i;

/** "yes", "Yes, place it", "haan kar do" -> true. "yes but add a coke", "no", "is it veg?" -> false. */
export function isExplicitYes(text: string): boolean {
  const t = latinWords(text).trim();
  if (!t || t.length > 120) return false;
  return YES.test(t) && !NOT_YES.test(t);
}

/** True when the message contains the exact amount, e.g. "yes, ₹2,401" or "confirm 2401". */
export function mentionsAmount(text: string, amount: number): boolean {
  const numbers = latinWords(text).match(/\d[\d,]*/g) ?? [];
  return numbers.some((n) => Number(n.replace(/,/g, "")) === amount);
}

export function asksToCancel(text: string): boolean {
  const t = latinWords(text);
  if (/\b(don'?t|do not|never) cancel\b|\bcancel (mat|nahi|nahin)\b/i.test(t)) return false;
  return /\b(cancel|band karo|nahi chahiye|don'?t want (it|the order))\b/i.test(t);
}

export function textOf(message: ChatMessage | undefined): string {
  return (message?.parts ?? [])
    .filter((p) => p.type === "text")
    .map((p) => p.text ?? "")
    .join(" ")
    .trim();
}

export function toolNameOf(part: ChatPart): string | undefined {
  if (part.type === "dynamic-tool") return part.toolName;
  if (part.type.startsWith("tool-")) return part.type.slice(5);
  return undefined;
}

/** structuredContent of a successful MCP tool result, or undefined. */
export function toolData(part: ChatPart): Record<string, unknown> | undefined {
  if (part.state !== "output-available") return undefined;
  const out = part.output as { isError?: boolean; structuredContent?: Record<string, unknown> } | undefined;
  if (!out || out.isError) return undefined;
  return out.structuredContent;
}

function lastUserIndex(messages: ChatMessage[]): number {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === "user") return i;
  return -1;
}

/** The latest preview the user has actually seen: one returned before their latest message. */
export function previewShownBeforeLastUserMessage(messages: ChatMessage[]): ShownPreview | undefined {
  const u = lastUserIndex(messages);
  for (let i = u - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "assistant") continue;
    for (let j = m.parts.length - 1; j >= 0; j--) {
      const part = m.parts[j];
      if (toolNameOf(part) !== "preview_order") continue;
      const d = toolData(part);
      if (d && typeof d.confirmation_id === "string" && typeof d.total === "number") {
        return {
          confirmation_id: d.confirmation_id,
          total: d.total,
          requires_high_value_confirmation: d.requires_high_value_confirmation === true,
        };
      }
    }
  }
  return undefined;
}

export type GateResult =
  | { ok: true; args: { confirmation_id: string; confirm_high_value_total?: number } }
  | { ok: false; code: "NEEDS_PREVIEW" | "NEEDS_EXPLICIT_YES" | "NEEDS_AMOUNT_CONFIRMATION"; message: string };

export function gatePlaceOrder(messages: ChatMessage[]): GateResult {
  const preview = previewShownBeforeLastUserMessage(messages);
  if (!preview) {
    return {
      ok: false,
      code: "NEEDS_PREVIEW",
      message: "No order preview has been shown to the user yet. Call preview_order, show it, and wait for the user's yes in their next message.",
    };
  }
  const reply = textOf(messages[lastUserIndex(messages)]);
  if (!isExplicitYes(reply) && !(preview.requires_high_value_confirmation && mentionsAmount(reply, preview.total))) {
    return {
      ok: false,
      code: "NEEDS_EXPLICIT_YES",
      message: "The user has not said an explicit yes to the preview. Ask them to confirm; do not place the order.",
    };
  }
  if (preview.requires_high_value_confirmation) {
    if (!mentionsAmount(reply, preview.total)) {
      return {
        ok: false,
        code: "NEEDS_AMOUNT_CONFIRMATION",
        message: `The total ₹${preview.total} is above ₹2,000. Ask the user to confirm the exact amount (e.g. "yes, ₹${preview.total}").`,
      };
    }
    return { ok: true, args: { confirmation_id: preview.confirmation_id, confirm_high_value_total: preview.total } };
  }
  return { ok: true, args: { confirmation_id: preview.confirmation_id } };
}

export function gateCancelOrder(messages: ChatMessage[]): { ok: true } | { ok: false; code: "NEEDS_CANCEL_REQUEST"; message: string } {
  return asksToCancel(textOf(messages[lastUserIndex(messages)]))
    ? { ok: true }
    : { ok: false, code: "NEEDS_CANCEL_REQUEST", message: "The user did not ask to cancel. Only cancel when they ask." };
}
