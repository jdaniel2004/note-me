/**
 * Enums are modeled as `const` string-union types (not TS `enum`) so the same
 * Prisma schema runs on SQLite (local/test) and PostgreSQL (prod) — SQLite does
 * not support native enums, so we store these as plain strings and validate in
 * the application layer.
 */

export const OrderState = {
  /** Order created on the POS but not yet sent to the kitchen. */
  DRAFT: 'DRAFT',
  /** Sent to the KDS — kitchen is/was notified. */
  SENT: 'SENT',
  /** KDS marked the order ready/served. */
  SERVED: 'SERVED',
  /** Fully paid. */
  PAID: 'PAID',
  /** Cancelled (voided). */
  CANCELLED: 'CANCELLED',
} as const;
export type OrderState = (typeof OrderState)[keyof typeof OrderState];

export const OrderItemState = {
  PENDING: 'PENDING',
  DONE: 'DONE',
  CANCELLED: 'CANCELLED',
} as const;
export type OrderItemState = (typeof OrderItemState)[keyof typeof OrderItemState];

/**
 * Lifecycle of a table, driven by POS/KDS/payment events.
 * FREE → ATTENDED (a request was made) → SERVED (food ready) → FREE (paid/freed).
 */
export const TableState = {
  FREE: 'FREE',
  ATTENDED: 'ATTENDED',
  SERVED: 'SERVED',
} as const;
export type TableState = (typeof TableState)[keyof typeof TableState];

/** A product is either stock-tracked itself (Coca-Cola) or made from ingredients (spaghetti). */
export const ProductType = {
  /** Has its own quantity/stock; selling decrements the product. */
  STOCKED: 'STOCKED',
  /** No own quantity; selling decrements its recipe ingredients. */
  COMPOSED: 'COMPOSED',
} as const;
export type ProductType = (typeof ProductType)[keyof typeof ProductType];

export const PaymentMethodKind = {
  CASH: 'CASH',
  CARD: 'CARD',
  OTHER: 'OTHER',
} as const;
export type PaymentMethodKind = (typeof PaymentMethodKind)[keyof typeof PaymentMethodKind];

export const SplitMode = {
  /** Whole order paid at once. */
  FULL: 'FULL',
  /** Split evenly across N people (remainder cents handled, never lost). */
  BY_PEOPLE: 'BY_PEOPLE',
  /** Each payment covers specific order items. */
  BY_ITEMS: 'BY_ITEMS',
} as const;
export type SplitMode = (typeof SplitMode)[keyof typeof SplitMode];

/** An open check for a table — groups multiple order rounds until paid. */
export const SessionState = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
} as const;
export type SessionState = (typeof SessionState)[keyof typeof SessionState];

export const SubscriptionStatus = {
  TRIALING: 'TRIALING',
  ACTIVE: 'ACTIVE',
  PAST_DUE: 'PAST_DUE',
  CANCELED: 'CANCELED',
} as const;
export type SubscriptionStatus =
  (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

/** Helper to validate an unknown value against a const-enum object. */
export function isEnumValue<T extends Record<string, string>>(
  e: T,
  value: unknown,
): value is T[keyof T] {
  return typeof value === 'string' && Object.values(e).includes(value);
}
