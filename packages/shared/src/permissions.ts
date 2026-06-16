/**
 * Fine-grained permissions. Roles are just named bundles of these, configured
 * per restaurant in the backoffice. The mobile app decides whether to show the
 * POS, the KDS, or both based on which of these the user holds.
 */
export const Permission = {
  POS_USE: 'pos.use',
  POS_SEND_ORDER: 'pos.send_order',
  POS_TAKE_PAYMENT: 'pos.take_payment',
  POS_VOID_ITEM: 'pos.void_item',
  POS_MANAGE_TABLES: 'pos.manage_tables',

  KDS_USE: 'kds.use',
  KDS_MARK_DONE: 'kds.mark_done',
  KDS_CANCEL: 'kds.cancel',

  ADMIN_USERS: 'admin.users',
  ADMIN_PRODUCTS: 'admin.products',
  ADMIN_STOCK: 'admin.stock',
  ADMIN_SETTINGS: 'admin.settings',
  ADMIN_ANALYTICS: 'admin.analytics',
  ADMIN_BILLING: 'admin.billing',
} as const;
export type Permission = (typeof Permission)[keyof typeof Permission];

export const ALL_PERMISSIONS: Permission[] = Object.values(Permission);

/** Sensible default role bundles seeded for a new restaurant. */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, Permission[]> = {
  Owner: ALL_PERMISSIONS,
  Manager: [
    Permission.POS_USE,
    Permission.POS_SEND_ORDER,
    Permission.POS_TAKE_PAYMENT,
    Permission.POS_VOID_ITEM,
    Permission.POS_MANAGE_TABLES,
    Permission.KDS_USE,
    Permission.KDS_MARK_DONE,
    Permission.KDS_CANCEL,
    Permission.ADMIN_PRODUCTS,
    Permission.ADMIN_STOCK,
    Permission.ADMIN_ANALYTICS,
  ],
  Waiter: [
    Permission.POS_USE,
    Permission.POS_SEND_ORDER,
    Permission.POS_TAKE_PAYMENT,
    Permission.POS_MANAGE_TABLES,
  ],
  Cook: [Permission.KDS_USE, Permission.KDS_MARK_DONE, Permission.KDS_CANCEL],
};
