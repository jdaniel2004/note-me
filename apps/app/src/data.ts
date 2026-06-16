import { apiFetch } from './api';
import type { CreateOrderDto, KdsOrderView } from '@noteme/shared';

export interface Table {
  id: string;
  roomId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  seats: number;
  state: string;
  mergeGroupId?: string | null;
}

export interface Room {
  id: string;
  name: string;
  sortOrder: number;
  tables: Table[];
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ProductModifier {
  id: string;
  name: string;
  priceDeltaCents: number;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string | null;
  type: 'STOCKED' | 'COMPOSED';
  priceCents: number;
  ivaRate: number;
  imageUrl: string | null;
  stockTracked: boolean;
  stockQty: number | null;
  /** Units we can still sell; null = effectively unlimited (untracked). */
  makeable: number | null;
  modifiers: ProductModifier[];
}

export const getRooms = (token: string) => apiFetch<Room[]>('/rooms', { token });

/** The counter/takeaway table for fast orders (created on demand). */
export const getCounterTable = (token: string) =>
  apiFetch<Table>('/tables/counter', { token });

// ---- Floor plan / tables ----
export const createRoom = (token: string, name: string) =>
  apiFetch<Room>('/rooms', { method: 'POST', token, body: { name } });
export const createTable = (
  token: string,
  body: { roomId: string; label: string; x?: number; y?: number },
) => apiFetch<Table>('/tables', { method: 'POST', token, body });
export const updateTable = (
  token: string,
  id: string,
  body: { label?: string; x?: number; y?: number; width?: number; height?: number },
) => apiFetch<Table>(`/tables/${id}`, { method: 'PATCH', token, body });
export const deleteTable = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/tables/${id}`, { method: 'DELETE', token });
export const mergeTables = (token: string, tableIds: string[]) =>
  apiFetch<{ groupId: string }>('/tables/merge', { method: 'POST', token, body: { tableIds } });
export const unmergeTable = (token: string, tableId: string) =>
  apiFetch<{ ok: boolean }>('/tables/unmerge', { method: 'POST', token, body: { tableId } });
export const getCategories = (token: string) => apiFetch<Category[]>('/categories', { token });
export const getProducts = (token: string) => apiFetch<Product[]>('/products', { token });

export const sendOrder = (token: string, dto: CreateOrderDto) =>
  apiFetch<KdsOrderView>('/orders', { method: 'POST', token, body: dto });

export const getKdsBoard = (token: string) =>
  apiFetch<KdsOrderView[]>('/orders/kds', { token });

export const serveOrder = (token: string, orderId: string) =>
  apiFetch<KdsOrderView>(`/orders/${orderId}/serve`, { method: 'POST', token });

export const cancelOrderItem = (token: string, itemId: string, reason?: string) =>
  apiFetch<KdsOrderView>(`/orders/items/${itemId}/cancel`, {
    method: 'POST',
    token,
    body: { reason },
  });

// ---- Checks, payments & receipts ----

export interface CheckLine {
  orderItemId: string;
  name: string;
  quantity: number;
  paidQuantity?: number;
  remainingQuantity?: number;
  unitPriceCents: number;
  lineGrossCents: number;
  ivaRate: number;
  paid?: boolean;
  modifiers: string[];
}

export interface OpenCheck {
  sessionId: string;
  tableId: string;
  openedAt: string;
  lines: CheckLine[];
  taxByRate: { rate: number; net: number; tax: number; gross: number }[];
  totalNetCents: number;
  totalTaxCents: number;
  totalGrossCents: number;
}

export interface PaymentMethod {
  id: string;
  name: string;
  kind: string;
}

export interface SessionPayment {
  id: string;
  amountCents: number;
  mode: string;
  peopleCount: number | null;
  payerIndex: number | null;
  method: string;
  receiptId: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export interface PayResult {
  paymentId: string;
  amountCents: number;
  receiptId: string;
  receiptNumber: string;
  remainingCents: number;
  freed: boolean;
  tableId: string;
}

export const getCheck = (token: string, tableId: string) =>
  apiFetch<OpenCheck | null>(`/orders/check/${tableId}`, { token });

export const getPaymentMethods = (token: string) =>
  apiFetch<PaymentMethod[]>('/payment-methods', { token });

export const getSessionPayments = (token: string, sessionId: string) =>
  apiFetch<SessionPayment[]>(`/payments/sessions/${sessionId}`, { token });

export interface PayBody {
  mode: 'FULL' | 'BY_PEOPLE' | 'BY_ITEMS';
  paymentMethodId: string;
  people?: number;
  payerIndex?: number;
  items?: { orderItemId: string; quantity: number }[];
}

export const takePayment = (token: string, sessionId: string, body: PayBody) =>
  apiFetch<PayResult>(`/payments/sessions/${sessionId}`, {
    method: 'POST',
    token,
    body,
  });

export interface ReceiptResponse {
  data: {
    number: string;
    issuedAt: string;
    restaurantName: string;
    location: string;
    nif: string;
    lines: CheckLine[];
    totalNetCents: number;
    totalTaxCents: number;
    totalGrossCents: number;
    paymentMethod?: string;
    currency?: string;
    locale?: string;
  };
  text: string;
}

export const getReceipt = (token: string, receiptId: string) =>
  apiFetch<ReceiptResponse>(`/receipts/${receiptId}`, { token });

// ---- Operational settings (any authed user) ----
export interface OpSettings {
  currency: string;
  locale: string;
  ivaDefault: number;
  cancelEnabledPos: boolean;
  cancelEnabledKds: boolean;
  cancelReasonRequired: boolean;
  kdsWarnSeconds: number;
  kdsDangerSeconds: number;
}
export const getOpSettings = (token: string) => apiFetch<OpSettings>('/settings', { token });

export const registerPushToken = (token: string, expoToken: string, platform: string) =>
  apiFetch<{ ok: boolean }>('/push/register', {
    method: 'POST',
    token,
    body: { token: expoToken, platform },
  });

// ---- Order history / refunds / adjustments ----
export interface HistorySession {
  id: string;
  tableLabel: string;
  state: string;
  openedAt: string;
  closedAt: string | null;
  orders: number;
  paidCents: number;
  refundedCents: number;
}
export interface HistoryDetail {
  id: string;
  tableLabel: string;
  state: string;
  openedAt: string;
  closedAt: string | null;
  lines: { name: string; quantity: number; lineGrossCents: number }[];
  payments: {
    id: string;
    amountCents: number;
    mode: string;
    method: string;
    receiptId: string | null;
    receiptNumber: string | null;
    refundedAt: string | null;
    refundReason: string | null;
  }[];
  adjustments: { id: string; amountCents: number; reason: string; createdAt: string }[];
  paidCents: number;
  refundedCents: number;
  adjustmentsCents: number;
  netCents: number;
}

export const getHistory = (token: string) =>
  apiFetch<HistorySession[]>('/history/sessions', { token });
export const getHistoryDetail = (token: string, id: string) =>
  apiFetch<HistoryDetail>(`/history/sessions/${id}`, { token });
export const refundPayment = (token: string, paymentId: string, reason: string) =>
  apiFetch<{ ok: boolean }>(`/payments/${paymentId}/refund`, { method: 'POST', token, body: { reason } });
export const addAdjustment = (
  token: string,
  sessionId: string,
  amountCents: number,
  reason: string,
) =>
  apiFetch<{ id: string }>(`/history/sessions/${sessionId}/adjustment`, {
    method: 'POST',
    token,
    body: { amountCents, reason },
  });

// ---- Backoffice (admin) ----

export interface Analytics {
  from: string;
  to: string;
  revenueCents: number;
  ordersCount: number;
  itemsSold: number;
  paymentsByMethod: { method: string; amountCents: number }[];
  topProducts: { name: string; quantity: number }[];
}

export interface AdminSettings {
  name: string;
  location: string;
  nif: string;
  ivaDefault: number;
  currency: string;
  locale: string;
  cancelEnabledPos: boolean;
  cancelEnabledKds: boolean;
  cancelReasonRequired: boolean;
  kdsWarnSeconds: number;
  kdsDangerSeconds: number;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roleId: string | null;
  role: string | null;
  legalName: string | null;
  dateOfBirth: string | null;
  nif: string | null;
  phone: string | null;
  address: string | null;
  hiringNotes: string | null;
}

export interface UserInput {
  email?: string;
  name?: string;
  password?: string;
  active?: boolean;
  roleId?: string | null;
  legalName?: string;
  dateOfBirth?: string;
  nif?: string;
  phone?: string;
  address?: string;
  hiringNotes?: string;
}

export interface Role {
  id: string;
  name: string;
  permissions: { key: string }[];
}

export const getAnalytics = (token: string, from?: string, to?: string) => {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  return apiFetch<Analytics>(`/admin/analytics${qs.toString() ? `?${qs}` : ''}`, { token });
};

export const getAdminSettings = (token: string) =>
  apiFetch<AdminSettings>('/admin/settings', { token });

export const updateAdminSettings = (token: string, body: Partial<AdminSettings>) =>
  apiFetch<AdminSettings>('/admin/settings', { method: 'PUT', token, body });

export const getAdminUsers = (token: string) =>
  apiFetch<AdminUser[]>('/admin/users', { token });

export const getRoles = (token: string) => apiFetch<Role[]>('/admin/roles', { token });

export const createAdminUser = (
  token: string,
  body: UserInput & { email: string; name: string; password: string },
) => apiFetch<{ id: string }>('/admin/users', { method: 'POST', token, body });

export const updateAdminUser = (token: string, id: string, body: UserInput) =>
  apiFetch<{ ok: boolean }>(`/admin/users/${id}`, { method: 'PATCH', token, body });

// ---- Catalog management ----

export interface AdminCategory {
  id: string;
  name: string;
  sortOrder: number;
}

export interface AdminRecipeItem {
  id: string;
  ingredientId: string;
  quantity: number;
  ingredient: { id: string; name: string; baseUnit: string };
}

export interface AdminProduct {
  id: string;
  name: string;
  categoryId: string | null;
  category: { id: string; name: string } | null;
  type: 'STOCKED' | 'COMPOSED';
  priceCents: number;
  ivaRate: number;
  imageUrl: string | null;
  active: boolean;
  stockTracked: boolean;
  stockQty: number;
  recipeItems: AdminRecipeItem[];
  productModifiers: { id: string; modifierId: string }[];
}

export interface AdminModifier {
  id: string;
  name: string;
  priceDeltaCents: number;
  active: boolean;
}

export interface AdminPaymentMethod {
  id: string;
  name: string;
  kind: 'CASH' | 'CARD' | 'OTHER';
  active: boolean;
}

export interface AdminIngredient {
  id: string;
  name: string;
  baseUnit: string;
  stockQty: number;
  conversions: { id: string; unitName: string; factor: number }[];
}

export interface ProductInput {
  name: string;
  categoryId?: string | null;
  type: 'STOCKED' | 'COMPOSED';
  priceCents: number;
  ivaRate: number;
  active?: boolean;
  stockTracked?: boolean;
  stockQty?: number;
  recipe?: { ingredientId: string; quantity: number }[];
  modifierIds?: string[];
}

// categories
export const getCategoriesAdmin = (token: string) =>
  apiFetch<AdminCategory[]>('/admin/categories', { token });
export const createCategory = (token: string, name: string) =>
  apiFetch<AdminCategory>('/admin/categories', { method: 'POST', token, body: { name } });
export const updateCategory = (token: string, id: string, name: string) =>
  apiFetch<AdminCategory>(`/admin/categories/${id}`, { method: 'PATCH', token, body: { name } });
export const deleteCategory = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/admin/categories/${id}`, { method: 'DELETE', token });

// products
export const getProductsAdmin = (token: string) =>
  apiFetch<AdminProduct[]>('/admin/products', { token });
export const createProduct = (token: string, body: ProductInput) =>
  apiFetch<AdminProduct>('/admin/products', { method: 'POST', token, body });
export const updateProduct = (token: string, id: string, body: Partial<ProductInput>) =>
  apiFetch<AdminProduct>(`/admin/products/${id}`, { method: 'PATCH', token, body });
export const archiveProduct = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/admin/products/${id}`, { method: 'DELETE', token });

// ingredients
export const getIngredientsAdmin = (token: string) =>
  apiFetch<AdminIngredient[]>('/ingredients', { token });
export const createIngredient = (
  token: string,
  body: { name: string; baseUnit: string; stockQty?: number },
) => apiFetch<AdminIngredient>('/admin/ingredients', { method: 'POST', token, body });
export const updateIngredient = (
  token: string,
  id: string,
  body: { name?: string; baseUnit?: string; stockQty?: number },
) => apiFetch<AdminIngredient>(`/admin/ingredients/${id}`, { method: 'PATCH', token, body });
export const deleteIngredient = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/admin/ingredients/${id}`, { method: 'DELETE', token });
export const addConversion = (
  token: string,
  ingredientId: string,
  body: { unitName: string; factor: number },
) => apiFetch<unknown>(`/admin/ingredients/${ingredientId}/conversions`, { method: 'POST', token, body });
export const removeConversion = (token: string, ingredientId: string, convId: string) =>
  apiFetch<{ ok: boolean }>(`/admin/ingredients/${ingredientId}/conversions/${convId}`, {
    method: 'DELETE',
    token,
  });
export const adjustStock = (
  token: string,
  ingredientId: string,
  body: { quantity: number; unitName?: string; reason?: string },
) => apiFetch<unknown>(`/ingredients/${ingredientId}/stock`, { method: 'POST', token, body });

// modifiers
export const getModifiers = (token: string) =>
  apiFetch<AdminModifier[]>('/admin/modifiers', { token });
export const createModifier = (
  token: string,
  body: { name: string; priceDeltaCents: number; active?: boolean },
) => apiFetch<AdminModifier>('/admin/modifiers', { method: 'POST', token, body });
export const updateModifier = (
  token: string,
  id: string,
  body: { name: string; priceDeltaCents: number; active?: boolean },
) => apiFetch<AdminModifier>(`/admin/modifiers/${id}`, { method: 'PATCH', token, body });
export const deleteModifier = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/admin/modifiers/${id}`, { method: 'DELETE', token });

// payment methods (admin)
export const getPaymentMethodsAdmin = (token: string) =>
  apiFetch<AdminPaymentMethod[]>('/admin/payment-methods', { token });
export const createPaymentMethod = (
  token: string,
  body: { name: string; kind: 'CASH' | 'CARD' | 'OTHER'; active?: boolean },
) => apiFetch<AdminPaymentMethod>('/admin/payment-methods', { method: 'POST', token, body });
export const updatePaymentMethod = (
  token: string,
  id: string,
  body: { name: string; kind: 'CASH' | 'CARD' | 'OTHER'; active?: boolean },
) => apiFetch<AdminPaymentMethod>(`/admin/payment-methods/${id}`, { method: 'PATCH', token, body });
export const deletePaymentMethod = (token: string, id: string) =>
  apiFetch<{ ok: boolean }>(`/admin/payment-methods/${id}`, { method: 'DELETE', token });
