# NoteMe

Multi-tenant restaurant platform:

- **`apps/app`** — Expo (React Native) mobile app. Renders the **POS** or **KDS** experience based on the logged-in user's role/permissions. Android + iOS. Light/dark themes, offline-first.
- **`apps/backend`** — NestJS API + Socket.IO realtime + Prisma. Multi-tenant (one DB, every row scoped by `restaurantId`).
- **`apps/web`** — Next.js admin/backoffice + Stripe billing website (restaurants sign up & pay here; admins manage users, products, stock, analytics, legal info).
- **`packages/shared`** — Types, typed enums, money/rounding utilities, and Zod DTO schemas shared across all apps.

## Tech

| Concern        | Choice                                              |
| -------------- | --------------------------------------------------- |
| Mobile         | React Native + Expo (TypeScript)                    |
| Backend        | NestJS + Prisma + Socket.IO + (Redis for prod)      |
| Website        | Next.js (App Router) + Stripe subscriptions         |
| DB (local/test)| SQLite — zero setup                                 |
| DB (prod)      | PostgreSQL                                          |
| Auth           | JWT + configurable roles/permissions                |
| Payments (POS) | Record-only (cash/Visa/Mastercard/… set in backoffice) |
| Printing       | ESC/POS thermal (network + Bluetooth)               |

## Database: local/test vs production

The Prisma schema is database-agnostic (enums modeled as typed strings) so the
**same schema** runs on SQLite locally and PostgreSQL in production. Switch via
the `DATABASE_PROVIDER` / `DATABASE_URL` env vars — see `apps/backend/.env.example`.

## Getting started

```bash
npm install                 # install all workspaces
npm run build:shared        # build the shared package first
npm run db:migrate          # create the local SQLite dev db
npm run db:seed             # seed a demo restaurant + users + menu
npm run dev:backend         # start the API + websocket gateway
```

## Test build (isolated local database)

A dedicated test configuration points at a **separate** SQLite database
(`prisma/test.db`) with its own seed, so tests never touch dev data:

```bash
npm run test --workspace @noteme/backend     # runs against prisma/test.db
```

See `apps/backend/package.json` for the `db:*:test` and `test` scripts.
