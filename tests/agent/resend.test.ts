import { describe, expect, it } from "vitest";
import { describeModelError } from "@/agent/model-error";
import { RESEND_WAITS_S, resendWait } from "@/lib/resend";

const busy = describeModelError({ statusCode: 429 });
const done = (toolName: string) => ({ type: "dynamic-tool", toolName, state: "output-available", output: { structuredContent: { order_id: "x" } } });
const refused = { type: "dynamic-tool", toolName: "place_order", state: "output-available", output: { isError: true, content: [] } };

describe("resendWait", () => {
  it("waits longer each time, past the per-minute limit, then stops", () => {
    expect([0, 1, 2, 3].map((n) => resendWait(busy, [], n))).toEqual([...RESEND_WAITS_S, null]);
    expect(RESEND_WAITS_S.reduce((a, b) => a + b)).toBeGreaterThan(60);
  });

  it("resends for outages, not for a bad key or an unknown error", () => {
    for (const statusCode of [413, 429, 500, 503, 504]) expect(resendWait(describeModelError({ statusCode }), [], 0)).toBe(10);
    for (const statusCode of [400, 401, 403]) expect(resendWait(describeModelError({ statusCode }), [], 0)).toBeNull();
    expect(resendWait(describeModelError(new Error("boom")), [], 0)).toBeNull();
    expect(resendWait("Failed to fetch", [], 0)).toBeNull();
  });

  it("never resends a yes that already placed or cancelled an order", () => {
    expect(resendWait(busy, [done("place_order")], 0)).toBeNull();
    expect(resendWait(busy, [done("cancel_order")], 0)).toBeNull();
  });

  it("does resend when only the cart changed or the order was refused", () => {
    expect(resendWait(busy, [done("add_to_cart"), done("preview_order")], 0)).toBe(10);
    expect(resendWait(busy, [refused], 0)).toBe(10);
  });
});
