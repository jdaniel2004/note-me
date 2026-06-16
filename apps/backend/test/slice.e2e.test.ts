import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import { SocketEvent, type KdsOrderView } from '@noteme/shared';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

let app: INestApplication;
let baseUrl: string;
let prisma: PrismaService;

async function api(
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; json: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

function login(email: string) {
  return api('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'password123' },
  });
}

before(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  await app.listen(0);
  const url = await app.getUrl();
  baseUrl = url.replace('[::1]', '127.0.0.1');
  prisma = app.get(PrismaService);
});

after(async () => {
  await app?.close();
});

test('waiter sends an order, KDS receives it over websocket, stock deducts', async () => {
  const waiter = await login('waiter@demo.pt');
  assert.equal(waiter.status, 201);
  const cook = await login('cook@demo.pt');

  // Discover seeded data via the POS read endpoints.
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const spag = products.json.find((p: any) => p.name.startsWith('Esparguete'));
  assert.ok(coca && spag);

  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[0].tables[0];

  // Stock before.
  const espBefore = await prisma.ingredient.findFirstOrThrow({ where: { name: 'Esparguete' } });
  const cocaBefore = await prisma.product.findUniqueOrThrow({ where: { id: coca.id } });

  // KDS connects and listens.
  const socket: Socket = io(baseUrl, { auth: { token: cook.json.token }, transports: ['websocket'] });
  const orderReceived = new Promise<KdsOrderView>((resolve) => {
    socket.on(SocketEvent.ORDER_NEW, (o: KdsOrderView) => resolve(o));
  });
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });

  // Waiter sends the order.
  const created = await api('/api/orders', {
    method: 'POST',
    token: waiter.json.token,
    body: {
      tableId: table.id,
      items: [
        { productId: spag.id, quantity: 1, modifierIds: [] },
        { productId: coca.id, quantity: 2, modifierIds: [] },
      ],
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));

  // KDS got it over the socket, in plain item form.
  const kdsOrder = await orderReceived;
  assert.equal(kdsOrder.tableLabel, table.label);
  assert.equal(kdsOrder.items.length, 2);

  // Stock deducted: spaghetti consumes 120g esparguete; coca x2 deducts 2 units.
  const espAfter = await prisma.ingredient.findFirstOrThrow({ where: { name: 'Esparguete' } });
  const cocaAfter = await prisma.product.findUniqueOrThrow({ where: { id: coca.id } });
  assert.equal(espAfter.stockQty, espBefore.stockQty - 120);
  assert.equal(cocaAfter.stockQty, cocaBefore.stockQty - 2);

  // Table is now ATTENDED.
  const t = await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } });
  assert.equal(t.state, 'ATTENDED');

  socket.close();
});

test('POS cannot order more than is in stock', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[0].tables[1];

  const res = await api('/api/orders', {
    method: 'POST',
    token: waiter.json.token,
    body: { tableId: table.id, items: [{ productId: coca.id, quantity: 99999, modifierIds: [] }] },
  });
  assert.equal(res.status, 400);
});

test('cancelling an item restocks and requires a reason when configured', async () => {
  const waiter = await login('waiter@demo.pt');
  const cook = await login('cook@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const spag = products.json.find((p: any) => p.name.startsWith('Esparguete'));
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[0].tables[2];

  const created = await api('/api/orders', {
    method: 'POST',
    token: waiter.json.token,
    body: { tableId: table.id, items: [{ productId: spag.id, quantity: 1, modifierIds: [] }] },
  });
  const itemId = (await prisma.orderItem.findFirstOrThrow({
    where: { orderId: created.json.id },
  })).id;

  const espMid = await prisma.ingredient.findFirstOrThrow({ where: { name: 'Esparguete' } });

  // No reason -> rejected (cancelReasonRequired = true in seed).
  const noReason = await api(`/api/orders/items/${itemId}/cancel`, {
    method: 'POST',
    token: cook.json.token,
    body: {},
  });
  assert.equal(noReason.status, 400);

  // With reason -> ok, and stock is returned.
  const withReason = await api(`/api/orders/items/${itemId}/cancel`, {
    method: 'POST',
    token: cook.json.token,
    body: { reason: 'Cliente desistiu' },
  });
  assert.equal(withReason.status, 201, JSON.stringify(withReason.json));

  const espAfter = await prisma.ingredient.findFirstOrThrow({ where: { name: 'Esparguete' } });
  assert.equal(espAfter.stockQty, espMid.stockQty + 120);
});

test('multiple rounds accumulate on ONE open check; closing frees the table', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const spag = products.json.find((p: any) => p.name.startsWith('Esparguete'));
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[1].tables[0]; // a fresh table (Esplanada)

  // Round 1.
  await api('/api/orders', {
    method: 'POST',
    token: waiter.json.token,
    body: { tableId: table.id, items: [{ productId: coca.id, quantity: 1, modifierIds: [] }] },
  });
  // Round 2 (same table, later).
  await api('/api/orders', {
    method: 'POST',
    token: waiter.json.token,
    body: { tableId: table.id, items: [{ productId: spag.id, quantity: 1, modifierIds: [] }] },
  });

  // Exactly one OPEN session for this table.
  const openSessions = await prisma.tableSession.count({
    where: { tableId: table.id, state: 'OPEN' },
  });
  assert.equal(openSessions, 1);

  // The check aggregates both rounds.
  const check = await api(`/api/orders/check/${table.id}`, { token: waiter.json.token });
  assert.equal(check.json.lines.length, 2);
  assert.equal(check.json.totalGrossCents, coca.priceCents + spag.priceCents);
  assert.equal(check.json.totalNetCents + check.json.totalTaxCents, check.json.totalGrossCents);

  // Close the check -> table freed, session closed, check gone.
  const closed = await api(`/api/orders/sessions/${check.json.sessionId}/close`, {
    method: 'POST',
    token: waiter.json.token,
  });
  assert.equal(closed.status, 201, JSON.stringify(closed.json));

  const tbl = await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } });
  assert.equal(tbl.state, 'FREE');
  const after = await api(`/api/orders/check/${table.id}`, { token: waiter.json.token });
  assert.equal(after.json, null);
});

test('stock adjust converts named units (1 pacote = 500 g)', async () => {
  const owner = await login('owner@demo.pt'); // has ADMIN_STOCK
  const ingredients = await api('/api/ingredients', { token: owner.json.token });
  const esp = ingredients.json.find((i: any) => i.name === 'Esparguete');
  assert.ok(esp);
  const before = (
    await prisma.ingredient.findUniqueOrThrow({ where: { id: esp.id } })
  ).stockQty;

  const res = await api(`/api/ingredients/${esp.id}/stock`, {
    method: 'POST',
    token: owner.json.token,
    body: { quantity: 1, unitName: 'pacote', reason: 'entrega' },
  });
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.appliedBaseDelta, 500);
  assert.equal(res.json.stockQty, before + 500);

  // Unknown unit is rejected.
  const bad = await api(`/api/ingredients/${esp.id}/stock`, {
    method: 'POST',
    token: owner.json.token,
    body: { quantity: 1, unitName: 'loaf' },
  });
  assert.equal(bad.status, 400);
});

async function openCheckOn(token: string, tableId: string, items: any[]) {
  await api('/api/orders', { method: 'POST', token, body: { tableId, items } });
  return api(`/api/orders/check/${tableId}`, { token });
}

test('split BY_PEOPLE rounds so the restaurant never loses a cent', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola'); // 200 cents
  const methods = await api('/api/payment-methods', { token: waiter.json.token });
  const methodId = methods.json[0].id;
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[0].tables[1];

  const check = await openCheckOn(waiter.json.token, table.id, [
    { productId: coca.id, quantity: 1, modifierIds: [] },
  ]);
  assert.equal(check.json.totalGrossCents, 200);
  const sessionId = check.json.sessionId;

  const pay = (payerIndex: number) =>
    api(`/api/payments/sessions/${sessionId}`, {
      method: 'POST',
      token: waiter.json.token,
      body: { mode: 'BY_PEOPLE', paymentMethodId: methodId, people: 3, payerIndex },
    });

  const p0 = await pay(0);
  const p1 = await pay(1);
  assert.equal(p0.json.amountCents, 67);
  assert.equal(p1.json.amountCents, 67);

  // Paying the same person twice is rejected.
  const dupe = await pay(1);
  assert.equal(dupe.status, 400);

  const p2 = await pay(2);
  assert.equal(p2.json.amountCents, 66);
  assert.equal(p2.json.freed, true);

  // 67 + 67 + 66 === 200 exactly.
  assert.equal(
    p0.json.amountCents + p1.json.amountCents + p2.json.amountCents,
    200,
  );

  const tbl = await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } });
  assert.equal(tbl.state, 'FREE');

  // Already fully paid -> further payment rejected.
  const extra = await pay(0);
  assert.equal(extra.status, 400);
});

test('split BY_ITEMS settles each item once and frees on completion', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const spag = products.json.find((p: any) => p.name.startsWith('Esparguete'));
  const methods = await api('/api/payment-methods', { token: waiter.json.token });
  const methodId = methods.json[0].id;
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[1].tables[1];

  const check = await openCheckOn(waiter.json.token, table.id, [
    { productId: coca.id, quantity: 1, modifierIds: [] },
    { productId: spag.id, quantity: 1, modifierIds: [] },
  ]);
  const sessionId = check.json.sessionId;
  const cocaLine = check.json.lines.find((l: any) => l.name === 'Coca-Cola');
  const spagLine = check.json.lines.find((l: any) => l.name.startsWith('Esparguete'));

  const payItems = (items: { orderItemId: string; quantity: number }[]) =>
    api(`/api/payments/sessions/${sessionId}`, {
      method: 'POST',
      token: waiter.json.token,
      body: { mode: 'BY_ITEMS', paymentMethodId: methodId, items },
    });

  const first = await payItems([{ orderItemId: cocaLine.orderItemId, quantity: 1 }]);
  assert.equal(first.json.amountCents, 200);
  assert.equal(first.json.freed, false);

  // Can't pay the same (now fully paid) item again.
  const again = await payItems([{ orderItemId: cocaLine.orderItemId, quantity: 1 }]);
  assert.equal(again.status, 400);

  const second = await payItems([{ orderItemId: spagLine.orderItemId, quantity: 1 }]);
  assert.equal(second.json.amountCents, 950);
  assert.equal(second.json.freed, true);

  const tbl = await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } });
  assert.equal(tbl.state, 'FREE');
});

test('BY_ITEMS supports paying a partial quantity of a line (1 of 4)', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola'); // 200 cents
  const methods = await api('/api/payment-methods', { token: waiter.json.token });
  const methodId = methods.json[0].id;
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[0].tables[1];

  const check = await openCheckOn(waiter.json.token, table.id, [
    { productId: coca.id, quantity: 4, modifierIds: [] },
  ]);
  const sessionId = check.json.sessionId;
  const line = check.json.lines.find((l: any) => l.name === 'Coca-Cola');
  assert.equal(line.quantity, 4);
  assert.equal(line.remainingQuantity, 4);

  const pay = (quantity: number) =>
    api(`/api/payments/sessions/${sessionId}`, {
      method: 'POST',
      token: waiter.json.token,
      body: { mode: 'BY_ITEMS', paymentMethodId: methodId, items: [{ orderItemId: line.orderItemId, quantity }] },
    });

  const p1 = await pay(1); // 1/4
  assert.equal(p1.json.amountCents, 200);
  assert.equal(p1.json.remainingCents, 600);

  const p2 = await pay(2); // 2/4
  assert.equal(p2.json.amountCents, 400);

  // Only 1 left — paying 2 is rejected.
  const tooMany = await pay(2);
  assert.equal(tooMany.status, 400);

  const p4 = await pay(1); // last one
  assert.equal(p4.json.freed, true);

  const tbl = await prisma.diningTable.findUniqueOrThrow({ where: { id: table.id } });
  assert.equal(tbl.state, 'FREE');
});

test('FULL payment issues a receipt with the full legal layout', async () => {
  const waiter = await login('waiter@demo.pt');
  const products = await api('/api/products', { token: waiter.json.token });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const methods = await api('/api/payment-methods', { token: waiter.json.token });
  const method = methods.json.find((m: any) => m.name === 'Visa') ?? methods.json[0];
  const rooms = await api('/api/rooms', { token: waiter.json.token });
  const table = rooms.json[1].tables[0];

  const check = await openCheckOn(waiter.json.token, table.id, [
    { productId: coca.id, quantity: 2, modifierIds: [] },
  ]);
  const sessionId = check.json.sessionId;

  const paid = await api(`/api/payments/sessions/${sessionId}`, {
    method: 'POST',
    token: waiter.json.token,
    body: { mode: 'FULL', paymentMethodId: method.id },
  });
  assert.equal(paid.json.freed, true);
  assert.match(paid.json.receiptNumber, /^\d{4}\/\d{6}$/);

  const receipt = await api(`/api/receipts/${paid.json.receiptId}`, {
    token: waiter.json.token,
  });
  const { data, text } = receipt.json;
  assert.equal(data.totalGrossCents, 400);
  assert.equal(data.totalNetCents + data.totalTaxCents, data.totalGrossCents);
  assert.equal(data.nif, '500000000');
  assert.equal(data.lines.length, 1);
  assert.equal(data.lines[0].quantity, 2);
  // Printable text carries the legal header + totals.
  assert.match(text, /TASCA DO DANIEL/);
  assert.match(text, /NIF: 500000000/);
  assert.match(text, /TOTAL/);
});

test('admin API: settings, analytics, users (and permission gating)', async () => {
  const owner = await login('owner@demo.pt');
  const waiter = await login('waiter@demo.pt');

  // Settings round-trip.
  const settings = await api('/api/admin/settings', { token: owner.json.token });
  assert.equal(settings.json.nif, '500000000');
  const updated = await api('/api/admin/settings', {
    method: 'PUT',
    token: owner.json.token,
    body: { kdsWarnSeconds: 120 },
  });
  assert.equal(updated.json.kdsWarnSeconds, 120);

  // Analytics reflect the payments made earlier in this suite.
  const analytics = await api('/api/admin/analytics', { token: owner.json.token });
  assert.ok(analytics.json.revenueCents > 0);
  assert.ok(analytics.json.ordersCount > 0);
  assert.ok(Array.isArray(analytics.json.paymentsByMethod));

  // Create a user against a real role.
  const roles = await api('/api/admin/roles', { token: owner.json.token });
  const waiterRole = roles.json.find((r: any) => r.name === 'Waiter');
  const created = await api('/api/admin/users', {
    method: 'POST',
    token: owner.json.token,
    body: { email: 'novo@demo.pt', name: 'Novo', password: 'password123', roleId: waiterRole.id },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const users = await api('/api/admin/users', { token: owner.json.token });
  assert.ok(users.json.some((u: any) => u.email === 'novo@demo.pt'));

  // The new user can log in.
  const novo = await login('novo@demo.pt');
  assert.equal(novo.status, 201);

  // A waiter lacks ADMIN_USERS -> 403.
  const forbidden = await api('/api/admin/users', { token: waiter.json.token });
  assert.equal(forbidden.status, 403);
});

test('catalog CRUD: categories, products (recipe), ingredients, conversions', async () => {
  const owner = await login('owner@demo.pt');
  const tok = owner.json.token;

  const cat = await api('/api/admin/categories', {
    method: 'POST',
    token: tok,
    body: { name: 'Sobremesas' },
  });
  assert.equal(cat.status, 201);

  const ing = await api('/api/admin/ingredients', {
    method: 'POST',
    token: tok,
    body: { name: 'Açúcar', baseUnit: 'g', stockQty: 1000 },
  });
  assert.equal(ing.status, 201);

  const conv = await api(`/api/admin/ingredients/${ing.json.id}/conversions`, {
    method: 'POST',
    token: tok,
    body: { unitName: 'kg', factor: 1000 },
  });
  assert.equal(conv.status, 201);

  const prod = await api('/api/admin/products', {
    method: 'POST',
    token: tok,
    body: {
      name: 'Pudim',
      categoryId: cat.json.id,
      type: 'COMPOSED',
      priceCents: 300,
      ivaRate: 0.13,
      recipe: [{ ingredientId: ing.json.id, quantity: 50 }],
    },
  });
  assert.equal(prod.status, 201, JSON.stringify(prod.json));

  let products = await api('/api/admin/products', { token: tok });
  const pudim = products.json.find((p: any) => p.name === 'Pudim');
  assert.ok(pudim);
  assert.equal(pudim.recipeItems.length, 1);

  // Update price.
  await api(`/api/admin/products/${pudim.id}`, {
    method: 'PATCH',
    token: tok,
    body: { priceCents: 350 },
  });

  // Deleting the category detaches it from products.
  const del = await api(`/api/admin/categories/${cat.json.id}`, { method: 'DELETE', token: tok });
  assert.equal(del.status, 200);
  products = await api('/api/admin/products', { token: tok });
  assert.equal(products.json.find((p: any) => p.name === 'Pudim').categoryId, null);

  // Ingredient used in a recipe cannot be deleted.
  const delIng = await api(`/api/admin/ingredients/${ing.json.id}`, { method: 'DELETE', token: tok });
  assert.equal(delIng.status, 400);
});

test('table canvas: move, merge (shared check), unmerge', async () => {
  const waiter = await login('waiter@demo.pt');
  const tok = waiter.json.token;
  const products = await api('/api/products', { token: tok });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const rooms = await api('/api/rooms', { token: tok });
  const roomId = rooms.json[0].id;

  // Create two fresh tables in the same room.
  const a = await api('/api/tables', { method: 'POST', token: tok, body: { roomId, label: 'M-A' } });
  const b = await api('/api/tables', { method: 'POST', token: tok, body: { roomId, label: 'M-B' } });
  assert.equal(a.status, 201);

  // Move B and confirm it persisted.
  await api(`/api/tables/${b.json.id}`, { method: 'PATCH', token: tok, body: { x: 123, y: 45 } });
  const movedB = await prisma.diningTable.findUniqueOrThrow({ where: { id: b.json.id } });
  assert.equal(movedB.x, 123);

  // Merge A + B; the group id is A's id.
  const merged = await api('/api/tables/merge', {
    method: 'POST',
    token: tok,
    body: { tableIds: [a.json.id, b.json.id] },
  });
  assert.equal(merged.json.groupId, a.json.id);

  // Order placed on B lands on the merged group's (A's) check.
  await api('/api/orders', {
    method: 'POST',
    token: tok,
    body: { tableId: b.json.id, items: [{ productId: coca.id, quantity: 1, modifierIds: [] }] },
  });

  const checkB = await api(`/api/orders/check/${b.json.id}`, { token: tok });
  const checkA = await api(`/api/orders/check/${a.json.id}`, { token: tok });
  assert.ok(checkB.json);
  assert.equal(checkB.json.sessionId, checkA.json.sessionId); // same shared check
  const sessionTable = await prisma.tableSession.findUniqueOrThrow({
    where: { id: checkA.json.sessionId },
  });
  assert.equal(sessionTable.tableId, a.json.id); // session is on the primary

  // Unmerge: B no longer resolves to A's check.
  await api('/api/tables/unmerge', { method: 'POST', token: tok, body: { tableId: b.json.id } });
  const afterB = await api(`/api/orders/check/${b.json.id}`, { token: tok });
  assert.equal(afterB.json, null);
  const stillA = await api(`/api/orders/check/${a.json.id}`, { token: tok });
  assert.ok(stillA.json);
});

test('fast order: counter table is reusable and hidden from the map', async () => {
  const waiter = await login('waiter@demo.pt');
  const tok = waiter.json.token;
  const products = await api('/api/products', { token: tok });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');

  const c1 = await api('/api/tables/counter', { token: tok });
  assert.equal(c1.json.isCounter, true);
  const c2 = await api('/api/tables/counter', { token: tok });
  assert.equal(c2.json.id, c1.json.id); // reused, not duplicated

  // It is not part of the visible floor plan.
  const rooms = await api('/api/rooms', { token: tok });
  const allTables = rooms.json.flatMap((r: any) => r.tables);
  assert.ok(!allTables.some((t: any) => t.id === c1.json.id));

  // A fast order can be placed against it.
  const order = await api('/api/orders', {
    method: 'POST',
    token: tok,
    body: { tableId: c1.json.id, items: [{ productId: coca.id, quantity: 1, modifierIds: [] }] },
  });
  assert.equal(order.status, 201, JSON.stringify(order.json));
});

test('order history: refund and adjustment are documented', async () => {
  const waiter = await login('waiter@demo.pt');
  const tok = waiter.json.token;
  const products = await api('/api/products', { token: tok });
  const coca = products.json.find((p: any) => p.name === 'Coca-Cola');
  const methods = await api('/api/payment-methods', { token: tok });
  const rooms = await api('/api/rooms', { token: tok });
  const tbl = await api('/api/tables', { method: 'POST', token: tok, body: { roomId: rooms.json[0].id, label: 'H1' } });

  await api('/api/orders', {
    method: 'POST',
    token: tok,
    body: { tableId: tbl.json.id, items: [{ productId: coca.id, quantity: 1, modifierIds: [] }] },
  });
  const check = await api(`/api/orders/check/${tbl.json.id}`, { token: tok });
  const paid = await api(`/api/payments/sessions/${check.json.sessionId}`, {
    method: 'POST',
    token: tok,
    body: { mode: 'FULL', paymentMethodId: methods.json[0].id },
  });
  const sessionId = check.json.sessionId;
  const paymentId = paid.json.paymentId;

  // History lists the session.
  const list = await api('/api/history/sessions', { token: tok });
  assert.ok(list.json.some((s: any) => s.id === sessionId));

  // Refund requires a reason.
  const noReason = await api(`/api/payments/${paymentId}/refund`, { method: 'POST', token: tok, body: {} });
  assert.equal(noReason.status, 400);
  const refunded = await api(`/api/payments/${paymentId}/refund`, {
    method: 'POST',
    token: tok,
    body: { reason: 'Cliente devolveu' },
  });
  assert.equal(refunded.status, 201, JSON.stringify(refunded.json));

  // Adjustment requires a reason; records a signed amount.
  const badAdj = await api(`/api/history/sessions/${sessionId}/adjustment`, {
    method: 'POST',
    token: tok,
    body: { amountCents: -50, reason: '' },
  });
  assert.equal(badAdj.status, 400);
  const adj = await api(`/api/history/sessions/${sessionId}/adjustment`, {
    method: 'POST',
    token: tok,
    body: { amountCents: -50, reason: 'Desconto fidelidade' },
  });
  assert.equal(adj.status, 201);

  const detail = await api(`/api/history/sessions/${sessionId}`, { token: tok });
  assert.equal(detail.json.payments[0].refundedAt !== null, true);
  assert.equal(detail.json.refundedCents, 200);
  assert.equal(detail.json.paidCents, 0); // refunded payment no longer counts
  assert.equal(detail.json.adjustmentsCents, -50);

  // Operational settings are readable by any authed user.
  const settings = await api('/api/settings', { token: tok });
  assert.ok(typeof settings.json.kdsWarnSeconds === 'number');
});

test('users: hiring fields persist and email is editable (with uniqueness)', async () => {
  const owner = await login('owner@demo.pt');
  const tok = owner.json.token;

  const created = await api('/api/admin/users', {
    method: 'POST',
    token: tok,
    body: {
      email: 'rh@demo.pt',
      name: 'RH Teste',
      password: 'password123',
      legalName: 'Maria Antónia Silva',
      dateOfBirth: '1990-05-10',
      nif: '123456789',
      phone: '910000000',
      address: 'Rua X',
    },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));

  let users = await api('/api/admin/users', { token: tok });
  const u = users.json.find((x: any) => x.email === 'rh@demo.pt');
  assert.equal(u.legalName, 'Maria Antónia Silva');
  assert.equal(u.dateOfBirth, '1990-05-10');
  assert.equal(u.nif, '123456789');

  // Edit the email.
  const upd = await api(`/api/admin/users/${created.json.id}`, {
    method: 'PATCH',
    token: tok,
    body: { email: 'rh2@demo.pt', phone: '911111111' },
  });
  assert.equal(upd.status, 200, JSON.stringify(upd.json));
  users = await api('/api/admin/users', { token: tok });
  assert.ok(users.json.some((x: any) => x.email === 'rh2@demo.pt'));

  // Email collision is rejected.
  const clash = await api(`/api/admin/users/${created.json.id}`, {
    method: 'PATCH',
    token: tok,
    body: { email: 'owner@demo.pt' },
  });
  assert.equal(clash.status, 400);
});

test('modifier & payment-method management', async () => {
  const owner = await login('owner@demo.pt');
  const tok = owner.json.token;

  // Modifier CRUD.
  const mod = await api('/api/admin/modifiers', {
    method: 'POST',
    token: tok,
    body: { name: 'Extra bacon', priceDeltaCents: 150 },
  });
  assert.equal(mod.status, 201, JSON.stringify(mod.json));
  const mods = await api('/api/admin/modifiers', { token: tok });
  assert.ok(mods.json.some((m: any) => m.id === mod.json.id));
  const updMod = await api(`/api/admin/modifiers/${mod.json.id}`, {
    method: 'PATCH',
    token: tok,
    body: { name: 'Extra bacon', priceDeltaCents: 200, active: false },
  });
  assert.equal(updMod.json.priceDeltaCents, 200);

  // Assign the modifier to a new product, verify it surfaces to the POS.
  const cats = await api('/api/admin/categories', { token: tok });
  const prod = await api('/api/admin/products', {
    method: 'POST',
    token: tok,
    body: {
      name: 'Hambúrguer',
      categoryId: cats.json[0]?.id ?? null,
      type: 'STOCKED',
      priceCents: 800,
      ivaRate: 0.13,
      stockQty: 10,
      modifierIds: [mod.json.id],
    },
  });
  assert.equal(prod.status, 201, JSON.stringify(prod.json));
  const adminProducts = await api('/api/admin/products', { token: tok });
  const burger = adminProducts.json.find((p: any) => p.name === 'Hambúrguer');
  assert.equal(burger.productModifiers.length, 1);

  // Payment-method CRUD.
  const pm = await api('/api/admin/payment-methods', {
    method: 'POST',
    token: tok,
    body: { name: 'MB Way', kind: 'OTHER' },
  });
  assert.equal(pm.status, 201);
  const delUnused = await api(`/api/admin/payment-methods/${pm.json.id}`, { method: 'DELETE', token: tok });
  assert.equal(delUnused.status, 200);

  // A method already used in a payment can't be deleted (only deactivated).
  const allPm = await api('/api/admin/payment-methods', { token: tok });
  const dinheiro = allPm.json.find((m: any) => m.name === 'Dinheiro');
  const delUsed = await api(`/api/admin/payment-methods/${dinheiro.id}`, { method: 'DELETE', token: tok });
  assert.equal(delUsed.status, 400);
});

test('push token registration is idempotent', async () => {
  const waiter = await login('waiter@demo.pt');
  const token = 'ExponentPushToken[abcDEF123]';
  const r1 = await api('/api/push/register', {
    method: 'POST',
    token: waiter.json.token,
    body: { token, platform: 'android' },
  });
  assert.equal(r1.status, 201, JSON.stringify(r1.json));
  await api('/api/push/register', {
    method: 'POST',
    token: waiter.json.token,
    body: { token, platform: 'android' },
  });
  const count = await prisma.pushToken.count({ where: { token } });
  assert.equal(count, 1); // upserted, not duplicated
});
