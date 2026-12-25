/** When may the chat send a failed message again by itself? Pure, so the rules can be tested. */
import { toolData, toolNameOf, type ChatPart } from "@/agent/gates";
import { isModelBusy } from "@/agent/model-error";

export type ResendPart = ChatPart;

/** Together longer than a minute, because the free Gemini limit is per minute. */
export const RESEND_WAITS_S = [10, 20, 40];

/** Placed or cancelled an order before the reply broke off: that is done, and must not be asked for again. */
export const changedAnOrder = (reply: ChatPart[]) => reply.some((p) => ["place_order", "cancel_order"].includes(toolNameOf(p) ?? "") && toolData(p) !== undefined);

/**
 * Seconds to wait before resend number `attempt` (0 = first), or null to leave it to the user.
 * Resending the rest is safe: add_to_cart sets a quantity, and a confirmation id works only once.
 */
export function resendWait(error: string, reply: ChatPart[], attempt: number): number | null {
  if (!isModelBusy(error) || changedAnOrder(reply)) return null;
  return RESEND_WAITS_S[attempt] ?? null;
}
