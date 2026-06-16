import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  DEFAULT_ROLE_PERMISSIONS,
  PaymentMethodKind,
  ProductType,
} from '@noteme/shared';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  // Idempotent-ish: wipe the demo restaurant if it exists.
  const existing = await prisma.restaurant.findFirst({ where: { nif: '500000000' } });
  if (existing) {
    await prisma.restaurant.delete({ where: { id: existing.id } });
  }

  const restaurant = await prisma.restaurant.create({
    data: {
      name: 'Tasca do Daniel',
      location: 'Rua das Flores 12, Porto',
      nif: '500000000',
      settings: {
        create: {
          currency: 'EUR',
          locale: 'pt-PT',
          ivaDefault: 0.23,
          cancelEnabledPos: true,
          cancelEnabledKds: true,
          cancelReasonRequired: true,
          kdsWarnSeconds: 300,
          kdsDangerSeconds: 600,
        },
      },
      receiptCounter: { create: { next: 1 } },
      subscription: { create: { status: 'ACTIVE' } },
    },
  });

  // Roles + permissions.
  const roleIds: Record<string, string> = {};
  for (const [roleName, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    const role = await prisma.role.create({
      data: {
        restaurantId: restaurant.id,
        name: roleName,
        permissions: { create: perms.map((key) => ({ key })) },
      },
    });
    roleIds[roleName] = role.id;
  }

  // Users (password: "password123").
  const passwordHash = await bcrypt.hash('password123', 10);
  await prisma.user.createMany({
    data: [
      { restaurantId: restaurant.id, email: 'owner@demo.pt', name: 'Daniel (Owner)', passwordHash, roleId: roleIds.Owner },
      { restaurantId: restaurant.id, email: 'waiter@demo.pt', name: 'Ana (Waiter)', passwordHash, roleId: roleIds.Waiter },
      { restaurantId: restaurant.id, email: 'cook@demo.pt', name: 'Rui (Cook)', passwordHash, roleId: roleIds.Cook },
    ],
  });

  // Rooms + tables (canvases).
  const sala = await prisma.room.create({
    data: { restaurantId: restaurant.id, name: 'Sala', sortOrder: 0 },
  });
  const esplanada = await prisma.room.create({
    data: { restaurantId: restaurant.id, name: 'Esplanada', sortOrder: 1 },
  });
  await prisma.diningTable.createMany({
    data: [
      { restaurantId: restaurant.id, roomId: sala.id, label: 'Mesa 1', x: 40, y: 40 },
      { restaurantId: restaurant.id, roomId: sala.id, label: 'Mesa 2', x: 160, y: 40 },
      { restaurantId: restaurant.id, roomId: sala.id, label: 'Mesa 3', x: 40, y: 160 },
      { restaurantId: restaurant.id, roomId: esplanada.id, label: 'E1', x: 40, y: 40 },
      { restaurantId: restaurant.id, roomId: esplanada.id, label: 'E2', x: 160, y: 40 },
    ],
  });

  // Categories.
  const bebidas = await prisma.category.create({
    data: { restaurantId: restaurant.id, name: 'Bebidas', sortOrder: 0 },
  });
  const massas = await prisma.category.create({
    data: { restaurantId: restaurant.id, name: 'Massas', sortOrder: 1 },
  });

  // Ingredients with a personalized conversion (1 pacote = 500 g).
  const esparguete = await prisma.ingredient.create({
    data: {
      restaurantId: restaurant.id,
      name: 'Esparguete',
      baseUnit: 'g',
      stockQty: 5000, // 5 kg
      conversions: {
        create: [
          { unitName: 'kg', factor: 1000 },
          { unitName: 'pacote', factor: 500 },
        ],
      },
    },
  });
  const molho = await prisma.ingredient.create({
    data: { restaurantId: restaurant.id, name: 'Molho de tomate', baseUnit: 'ml', stockQty: 3000 },
  });

  // STOCKED product: Coca-Cola has its own quantity.
  await prisma.product.create({
    data: {
      restaurantId: restaurant.id,
      categoryId: bebidas.id,
      name: 'Coca-Cola',
      type: ProductType.STOCKED,
      priceCents: 200,
      ivaRate: 0.23,
      stockTracked: true,
      stockQty: 48,
    },
  });

  // COMPOSED product: spaghetti has no own quantity; it consumes ingredients.
  await prisma.product.create({
    data: {
      restaurantId: restaurant.id,
      categoryId: massas.id,
      name: 'Esparguete à Bolonhesa',
      type: ProductType.COMPOSED,
      priceCents: 950,
      ivaRate: 0.13,
      stockTracked: false,
      recipeItems: {
        create: [
          { ingredientId: esparguete.id, quantity: 120 }, // 120 g per dish
          { ingredientId: molho.id, quantity: 100 }, // 100 ml per dish
        ],
      },
    },
  });

  // Modifiers.
  await prisma.modifier.createMany({
    data: [
      { restaurantId: restaurant.id, name: 'Sem gelo', priceDeltaCents: 0 },
      { restaurantId: restaurant.id, name: 'Extra queijo', priceDeltaCents: 150 },
    ],
  });

  // Payment methods (configured in backoffice).
  await prisma.paymentMethod.createMany({
    data: [
      { restaurantId: restaurant.id, name: 'Dinheiro', kind: PaymentMethodKind.CASH },
      { restaurantId: restaurant.id, name: 'Visa', kind: PaymentMethodKind.CARD },
      { restaurantId: restaurant.id, name: 'Mastercard', kind: PaymentMethodKind.CARD },
    ],
  });

  console.log(`Seeded restaurant "${restaurant.name}" (${restaurant.id}).`);
  console.log('Logins (password "password123"): owner@demo.pt, waiter@demo.pt, cook@demo.pt');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
