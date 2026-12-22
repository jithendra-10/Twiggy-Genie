export type ErrorCode =
  | "UNAUTHORIZED"
  | "BAD_REQUEST"
  | "NOT_FOUND"
  | "RESTAURANT_CLOSED"
  | "ALLERGEN_CONFLICT"
  | "DIET_CONFLICT"
  | "CITY_MISMATCH"
  | "CART_RESTAURANT_CONFLICT"
  | "CART_EMPTY"
  | "INVALID_QUANTITY"
  | "CONFIRMATION_INVALID"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_CHANGED_SINCE_PREVIEW"
  | "HIGH_VALUE_CONFIRMATION_REQUIRED"
  | "ORDER_NOT_CANCELLABLE"
  | "VOICE_LIMIT"
  | "VOICE_NOT_HEARD"
  | "VOICE_UNAVAILABLE";

/** A rule was broken. Safe to show to the user and to the model. */
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
