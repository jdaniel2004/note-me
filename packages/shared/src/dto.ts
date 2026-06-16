/**
 * Zod schemas used for request validation on the backend and for typed client
 * calls. One source of truth for the wire shapes.
 */
import { z } from 'zod';

export const LoginDto = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginDto = z.infer<typeof LoginDto>;

export const OrderItemInput = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
  modifierIds: z.array(z.string()).default([]),
  notes: z.string().max(500).optional(),
});
export type OrderItemInput = z.infer<typeof OrderItemInput>;

export const CreateOrderDto = z.object({
  tableId: z.string().min(1),
  items: z.array(OrderItemInput).min(1),
});
export type CreateOrderDto = z.infer<typeof CreateOrderDto>;

export const CancelOrderItemDto = z.object({
  /** Required only when the restaurant has cancel-reason logging enabled. */
  reason: z.string().max(500).optional(),
});
export type CancelOrderItemDto = z.infer<typeof CancelOrderItemDto>;

export const UpdateSettingsDto = z.object({
  name: z.string().min(1).optional(),
  location: z.string().optional(),
  nif: z.string().optional(),
  ivaDefault: z.number().min(0).max(1).optional(),
  currency: z.string().optional(),
  locale: z.string().optional(),
  cancelEnabledPos: z.boolean().optional(),
  cancelEnabledKds: z.boolean().optional(),
  cancelReasonRequired: z.boolean().optional(),
  kdsWarnSeconds: z.number().int().positive().optional(),
  kdsDangerSeconds: z.number().int().positive().optional(),
});
export type UpdateSettingsDto = z.infer<typeof UpdateSettingsDto>;

/** Employment/hiring details shared by create + update. */
const HiringFields = {
  legalName: z.string().optional(),
  dateOfBirth: z.string().optional(), // ISO date
  nif: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  hiringNotes: z.string().optional(),
};

export const CreateUserDto = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(6),
  roleId: z.string().optional(),
  ...HiringFields,
});
export type CreateUserDto = z.infer<typeof CreateUserDto>;

export const UpdateUserDto = z.object({
  email: z.string().email().optional(),
  name: z.string().min(1).optional(),
  active: z.boolean().optional(),
  roleId: z.string().nullable().optional(),
  password: z.string().min(6).optional(),
  ...HiringFields,
});
export type UpdateUserDto = z.infer<typeof UpdateUserDto>;

// ---- Refunds & adjustments (documented) ----

export const RefundDto = z.object({
  reason: z.string().min(1).max(500),
});
export type RefundDto = z.infer<typeof RefundDto>;

export const AdjustmentDto = z.object({
  amountCents: z.number().int(), // signed
  reason: z.string().min(1).max(500),
});
export type AdjustmentDto = z.infer<typeof AdjustmentDto>;

// ---- Floor plan / tables ----

export const CreateRoomDto = z.object({
  name: z.string().min(1),
});
export type CreateRoomDto = z.infer<typeof CreateRoomDto>;

export const CreateTableDto = z.object({
  roomId: z.string().min(1),
  label: z.string().min(1),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  seats: z.number().int().positive().optional(),
});
export type CreateTableDto = z.infer<typeof CreateTableDto>;

export const UpdateTableDto = z.object({
  label: z.string().min(1).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  seats: z.number().int().positive().optional(),
});
export type UpdateTableDto = z.infer<typeof UpdateTableDto>;

export const MergeTablesDto = z.object({
  tableIds: z.array(z.string().min(1)).min(2),
});
export type MergeTablesDto = z.infer<typeof MergeTablesDto>;

export const UnmergeTableDto = z.object({
  tableId: z.string().min(1),
});
export type UnmergeTableDto = z.infer<typeof UnmergeTableDto>;

// ---- Catalog management ----

export const CategoryDto = z.object({
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
});
export type CategoryDto = z.infer<typeof CategoryDto>;

export const RecipeItemDto = z.object({
  ingredientId: z.string().min(1),
  quantity: z.number().positive(),
});
export type RecipeItemDto = z.infer<typeof RecipeItemDto>;

export const ProductDto = z.object({
  name: z.string().min(1),
  categoryId: z.string().nullable().optional(),
  type: z.enum(['STOCKED', 'COMPOSED']),
  priceCents: z.number().int().nonnegative(),
  ivaRate: z.number().min(0).max(1),
  imageUrl: z.string().nullable().optional(),
  active: z.boolean().optional(),
  stockTracked: z.boolean().optional(),
  stockQty: z.number().optional(),
  recipe: z.array(RecipeItemDto).optional(),
  modifierIds: z.array(z.string()).optional(),
});
export type ProductDto = z.infer<typeof ProductDto>;

export const UpdateProductDto = ProductDto.partial();
export type UpdateProductDto = z.infer<typeof UpdateProductDto>;

export const IngredientDto = z.object({
  name: z.string().min(1),
  baseUnit: z.string().min(1),
  stockQty: z.number().optional(),
});
export type IngredientDto = z.infer<typeof IngredientDto>;

export const UpdateIngredientDto = IngredientDto.partial();
export type UpdateIngredientDto = z.infer<typeof UpdateIngredientDto>;

export const ConversionDto = z.object({
  unitName: z.string().min(1),
  factor: z.number().positive(),
});
export type ConversionDto = z.infer<typeof ConversionDto>;

export const PushTokenDto = z.object({
  token: z.string().min(1),
  platform: z.string().optional(),
});
export type PushTokenDto = z.infer<typeof PushTokenDto>;

export const ModifierDto = z.object({
  name: z.string().min(1),
  priceDeltaCents: z.number().int(),
  active: z.boolean().optional(),
});
export type ModifierDto = z.infer<typeof ModifierDto>;

export const PaymentMethodDto = z.object({
  name: z.string().min(1),
  kind: z.enum(['CASH', 'CARD', 'OTHER']),
  active: z.boolean().optional(),
});
export type PaymentMethodDto = z.infer<typeof PaymentMethodDto>;

export const AdjustStockDto = z.object({
  quantity: z.number(), // may be negative to remove stock
  /** Optional named unit; converted to the ingredient's base unit on the server. */
  unitName: z.string().optional(),
  reason: z.string().max(200).optional(),
});
export type AdjustStockDto = z.infer<typeof AdjustStockDto>;

export const PayItemQty = z.object({
  orderItemId: z.string().min(1),
  quantity: z.number().int().positive(),
});
export type PayItemQty = z.infer<typeof PayItemQty>;

export const SplitPaymentDto = z
  .object({
    mode: z.enum(['FULL', 'BY_PEOPLE', 'BY_ITEMS']),
    paymentMethodId: z.string().min(1),
    /** for BY_PEOPLE */
    people: z.number().int().positive().optional(),
    payerIndex: z.number().int().nonnegative().optional(),
    /** for BY_ITEMS — pay a quantity of each line (e.g. 1 of 4). */
    items: z.array(PayItemQty).optional(),
  })
  .refine((v) => v.mode !== 'BY_PEOPLE' || (v.people && v.payerIndex !== undefined), {
    message: 'BY_PEOPLE requires people and payerIndex',
  })
  .refine((v) => v.mode !== 'BY_ITEMS' || (v.items?.length ?? 0) > 0, {
    message: 'BY_ITEMS requires items',
  });
export type SplitPaymentDto = z.infer<typeof SplitPaymentDto>;
