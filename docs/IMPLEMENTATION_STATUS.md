# Implementation Status

## Current Status

**QRISGate adalah satu-satunya provider pembayaran.** Validasi lokal mencakup
checkout, webhook, polling, dan fulfillment; transaksi live masih perlu diuji
dengan kredensial merchant. Lihat [panduan pembayaran](QRISGATE.md).

## Summary of Completed Phases

- [x] **PHASE 0 — Repository Bootstrap** (Passed Gate 0)
  - Next.js 14 App Router (TypeScript) + Tailwind CSS + Vitest + ESLint.
  - Safe `.gitignore`, `.env.example`, and health check `/api/health`.

- [x] **PHASE 1 — Firebase Foundation** (Passed Gate 1)
  - Full TypeScript data model (`src/types/database.ts`).
  - Production database security rules (`database.rules.json`).
  - Client SDK (`src/lib/firebase/client.ts`) & Server Admin SDK Singleton (`src/lib/firebase/admin.ts`).
  - RTDB atomic transactions, multi-path updates, and audit logging (`src/lib/firebase/rtdb.ts`).

- [x] **PHASE 2 — Admin Authentication** (Passed Gate 2)
  - Web login UI (`/admin/login`) with Firebase Authentication.
  - Session cookie exchange (`/api/auth/session`) & logout (`/api/auth/logout`).
  - Server-side authorization verifying `/admins/{uid}` (`src/lib/auth.ts`).
  - Admin dashboard layout & overview metrics (`/admin`).

- [x] **PHASE 3 — Products Management** (Passed Gate 3)
  - Product service layer with slug generation and Zod validation (`src/lib/services/productService.ts`).
  - Admin products API (`/api/admin/products`, `/api/admin/products/[productId]`).
  - Product management UI (`/admin/products`) supporting `LICENSE_KEY`, `TEXT`, and `TELEGRAM_FILE`.

- [x] **PHASE 4 — Inventory Web Admin & Anti-Concurrency** (Passed Gate 4)
  - Inventory service with SHA-256 deduplication (`src/lib/services/inventoryService.ts`).
  - Bulk paste & `.txt`/`.csv` file parsers with duplicate preview.
  - Stock masking & authorized reveal endpoint (`/api/admin/inventory/[stockId]/reveal`).
  - Inventory management UI (`/admin/inventory`).

- [x] **PHASE 5 — Telegram Foundation** (Passed Gate 5)
  - grammY bot framework with interactive inline keyboards (`src/lib/telegram/bot.ts`).
  - Webhook Route with secret token verification (`/api/telegram/webhook`).
  - Buyer metadata tracking in `/users/{telegramUserId}`.

- [x] **PHASE 6 — Orders & Stock Reservation** (Passed Gate 6)
  - Unique Order ID generator (`TG-YYYYMMDD-<128-bit random ID>`).
  - Order state machine with validated transitions (`src/lib/state/orderStateMachine.ts`).
  - Atomic stock reservation via RTDB transactions (`src/lib/services/orderService.ts`).
  - Automatic release of stock reservation upon expiry or cancellation.

- [x] **PHASE 7 — QRISGate Checkout**
  - Server-side QRISGate adapter (`src/lib/payment/qrisgate.ts`).
  - Database pricing, exact integer payable amount, and unique external order ID.
  - Provider PNG requested with `include_qr_image: true` and sent directly to Telegram.
  - Exact amount, expiry, status button, and checkout URL fallback on the same order.

- [x] **PHASE 8 & 9 — Webhook & Automated Fulfillment** (Passed Gate 8 & 9)
  - Raw-body HMAC verification and idempotent durable inbox (`/api/webhooks/qrisgate`).
  - Fulfillment engine with atomic `PROCESSING` claim (`src/lib/services/fulfillmentService.ts`).
  - Instant automated delivery of license keys, text access, and Telegram files.
  - Admin retry capability (`retryFulfillment`).

- [x] **PHASE 10 — Admin Orders, Operations & Audit Trail** (Passed Gate 10)
  - Orders listing & detail modal (`/admin/orders`).
  - QRISGate status synchronization button & manual retry button.
  - Complete audit trail viewer (`/admin/audit-logs`).

- [x] **PHASE 11 — Reconciliation & Hardening** (Passed Gate 11)
  - Internal reconciliation route protected by `CRON_SECRET` (`/api/internal/reconcile`).
  - Payment worker polling every 3 seconds for up to 15 minutes.
  - Inventory released on confirmed expiry; provider outages retain reservations.

- [x] **PHASE 12 — Production Readiness & Runbook** (Passed Gate 12)
  - Comprehensive operations & emergency guide (`docs/RUNBOOK.md`).
  - Production build compiled successfully (`npm run build`).

## Tests Last Run

- lint: PASS (one existing custom-font warning in the app layout)
- typecheck: PASS (0 errors)
- unit: Checkout, raw-body HMAC, replay rejection, idempotency, fallback polling,
  inventory ownership, and fulfillment covered by the test suite.
- build: Production build verification required after code changes.

## Launch Readiness

Deploy the Next.js server, apply Firebase rules, configure gateway/Telegram
webhooks, and run the persistent payment worker before live end-to-end validation.
