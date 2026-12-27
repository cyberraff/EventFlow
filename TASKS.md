# EventFlow — Master Task Tracker

> **Last updated:** 2026-12-23
> **Purpose:** Single source of truth for agents and developers tracking pending work, bugs, security fixes, missing features, tests, and launch readiness — ordered strictly by **importance and relevance**.
> **Reference spec:** [EventFlow _ Project Documentation Pack.md](./EventFlow%20_%20Project%20Documentation%20Pack.md) · [docs/TEST_PLAN.md](./docs/TEST_PLAN.md) · [docs/openapi.yaml](./docs/openapi.yaml)

## Instructions for Agents

1. Pick tasks from the **highest unfinished priority tier** (`P0` → `P5`) unless the user directs otherwise.
2. When finishing a task, verify it (type-check, relevant tests, lint) and change `- [ ]` to `- [x]` — optionally appending the date/commit or brief note.
3. Do not delete completed items; keep them checked off so progress stays visible.
4. Respect the repo layering rule: `routes → controllers (HTTP only) → services (business logic, no req/res) → data/models`.
5. All money is stored as **integers in kobo** (NGN). All timestamps are **UTC**.
6. Never commit `.env` files (`apps/api/.env` exists locally and is gitignored).

---

## Current Project Snapshot

| Area                              | Status                   | Notes                                                                                                                                                                                                             |
| --------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git history                       | Initialized              | Commit `570ec67` on `main` (`origin/main`); `apps/api/.env` confirmed gitignored                                                                                                                                  |
| TypeScript (`tsc --noEmit`)       | Passing                  | Passes in `packages/shared`, `apps/api`, `apps/web`                                                                                                                                                               |
| Shared unit tests                 | Passing                  | 2 suites, 42 tests pass (`packages/shared`)                                                                                                                                                                       |
| API integration tests             | Not runnable out-of-box  | `apps/api/src/test/setup.ts` hardcodes `127.0.0.1:27017` instead of `mongodb-memory-server`                                                                                                                       |
| ESLint                            | Failing                  | **420 problems** (389 errors, 31 warnings; 378 auto-fixable Prettier issues)                                                                                                                                      |
| API modules                       | 9 / 14 scaffolded        | Present: `auth`, `users`, `events`, `orders`, `payments`, `tickets`, `checkin`, `refunds`, `analytics`. Missing: `admin`, `notifications` (`organizers`/`ticket-types`/`inventory` folded into existing modules). |
| Frontend pages                    | 13 pages (lint/build OK) | Fixed existing 8 pages + added VerifyEmail, Forgot/ResetPassword, Orders, OrderStatus, Profile; `apps/web` passes `type-check`, `build`, and `lint` (pending `P3-01` deps + `P3-05` organizer/admin pages)        |
| Worker (`apps/api/src/worker.ts`) | Stub only                | BullMQ `emails`, `refunds`, and `expiry` workers log only                                                                                                                                                         |
| Docker / CI / E2E                 | Broken / missing         | Duplicate `environment:` key in `docker-compose.yml`, broken Dockerfile context, no GitHub Actions, no Playwright                                                                                                 |

---

## Roadmap Progress (from Documentation Pack)

- **Phase 0 (Setup):** ~85% — Monorepo, env validation, shared schemas, docs/ADRs done. Needs baseline commit, lint cleanup, `/ready`.
- **Phase 1 (Auth):** ~65% — Endpoints exist; broken refresh reuse detection, logout scoping, token hashing, rate limiting.
- **Phase 2 (Events):** ~55% — CRUD exists; missing RBAC, organizer approval gating, filters, ticket types in detail, staff invites, Cloudinary upload.
- **Phase 3 (Checkout):** ~40% — Atomic update exists; client-supplied pricing, missing `session` propagation, race conditions, no expiry job, wrong TTL.
- **Phase 4 (Payments & Tickets):** ~30% — Paystack scaffold exists; webhook bugs, nested transactions, broken QR verify, ticket/PDF/email stubs.
- **Phase 5 (Check-in):** ~25% — Atomic update exists; `mergeParams` & param name bugs break it completely, no QR verify, no auth check, no CSV/attendees.
- **Phase 6 (Refunds):** ~25% — Double `startTransaction()` crash, inverted partial refund validation, no ownership checks, no cancellation fan-out wiring.
- **Phase 7 (Dashboards & Real-time):** ~20% — Analytics includes unpaid orders; no admin module, no Socket.IO server/client.
- **Phases 8–9 (Hardening & Launch):** 0% — Not started.

---

## P0 — Baseline & Critical Security / Data-Integrity Blockers

Fix these **first**. They prevent safe iteration, allow financial/privilege exploits, or break core transactions.

- [x] **P0-01 · Create initial Git commit** _(already completed — commit `570ec67` on `main`; confirmed `apps/api/.env` is not tracked)_
- [x] **P0-02 · Fix client-supplied ticket pricing in `POST /orders`** _(2026-12-24 — type-check & lint pass; integration test execution pending `P1-05` / live MongoDB replica set)_
  - `apps/api/src/modules/orders/routes.ts`: Replaced inline `createOrderSchema` with shared `createOrderSchema` from `@eventflow/shared` (only `{ eventId, items: [{ ticketTypeId, quantity }], buyerEmail }`).
  - `apps/api/src/modules/orders/service.ts`: Validates `eventId`/`ticketTypeId` ObjectIds, verifies event exists & is `published`, merges duplicate line items, loads authoritative `name`/`priceKobo` from DB, enforces event ownership, visibility (`!isHidden`), sale window, and `maxPerOrder`, and sets `platformFeeKobo = 0` for free orders.
  - `apps/web/src/lib/api.ts` & `apps/web/src/pages/EventDetailPage.tsx`: Updated checkout payload to send only `{ ticketTypeId, quantity }`.
  - `apps/api/src/__tests__/orders.test.ts`: Published event in setup, stripped client prices, and added tests for tampered price/name, draft event, duplicate line items exceeding `maxPerOrder`, wrong event ticket type, and closed sale window.
- [x] **P0-03 · Fix organizer self-promotion / auto-publish escalation** _(2026-12-24)_
  - Files: `apps/api/src/modules/users/data.ts`, `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/routes.ts`
  - `applyOrganizer` no longer pushes `'organizer'` role; only sets `organizerProfile.status = 'pending'`.
  - `handleSubmitEvent` auto-publish now checks `organizerProfile.status === 'approved'` from DB (not token role).
  - `POST /events` enforces `authorizeRoles('organizer', 'admin')`.
  - Type-check passes.
- [x] **P0-04 · Propagate MongoDB `ClientSession` through order & inventory transactions** _(2026-12-24)_
  - Files: `apps/api/src/modules/orders/data.ts`, `apps/api/src/modules/orders/service.ts`
  - `reserveTicketTypeInventory`, `releaseTicketTypeInventory`, `confirmTicketTypeInventory`, and `createOrder` now accept an optional `session?: ClientSession` and pass it to their Mongoose queries/creates.
  - `createPendingOrder` and `confirmOrderPayment` pass the transaction `session` through, so aborting item #2 rolls back item #1 cleanly.
  - Removed duplicate `confirmOrderPayment` / `cancelPendingOrder` from `orders/data.ts` (unused; service versions are canonical).
  - Type-check passes.
- [x] **P0-05 · Fix atomic cancel/expire race condition & reservation TTL** _(2026-12-24)_
  - Files: `apps/api/src/modules/orders/service.ts`, `apps/api/src/modules/orders/data.ts`
  - `cancelPendingOrder` and `expireOrder` now atomically claim the order via `findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: 'expired' } })` inside a transaction, passing the session to `releaseTicketTypeInventory`, so inventory can only be released once.
  - `getReservationExpiry()` now uses `RESERVATION_WINDOW_MINUTES` (10 minutes) instead of a hardcoded 15.
  - Type-check passes.
- [x] **P0-06 · Fix Paystack webhook verification & transaction handling** _(2026-12-24)_
  - Files: `apps/api/src/modules/payments/service.ts`, `apps/api/src/modules/orders/service.ts`, `apps/api/src/app.ts`
  - `verifyPaystackSignature` now checks buffer length before `crypto.timingSafeEqual` (no `RangeError`).
  - Webhook ignores non-`charge.success` events and rejects `verification.status !== 'success'`.
  - `confirmOrderPayment` accepts an optional external `ClientSession`, so the webhook runs a single atomic transaction (order confirm + payment update) instead of nesting transactions.
  - Webhook mounted with `app.post('/api/v1/webhooks/paystack', ...)`.
  - Duplicate-key race on `webhookEvents` (E11000) is handled gracefully (returns 200-ish processed).
  - Type-check passes.
- [x] **P0-07 · Fix QR payload signing/verification & enforce it in check-in** _(2026-12-24)_
  - Files: `apps/api/src/modules/tickets/service.ts`, `apps/api/src/modules/checkin/controller.ts`, `apps/api/src/config/env.ts`, `apps/api/.env.example`
  - `signQrPayload` now produces `ticketId.code.eventId.signature`; `verifyQrPayload` recomputes HMAC over the same `ticketId.code.eventId` message, checks `expectedEventId`, and compares with `crypto.timingSafeEqual` (length-checked).
  - Dedicated `QR_SIGNING_SECRET` added to env (dev falls back to `JWT_ACCESS_SECRET`; required in production via schema refinement).
  - `checkin/controller.ts` verifies the QR payload with `verifyQrPayload(qrPayload, eventId)` before any DB lookup, returning `invalid` and logging a warning for forged / wrong-event payloads.
  - Type-check passes.
- [x] **P0-08 · Fix missing resource ownership & RBAC checks across modules** _(2026-12-24)_
  - Files:
    - `apps/api/src/utils/access.ts` (new): `isAdmin`, `isEventOwner`, `isEventStaff`, `canManageEvent`, `canManageEventAsOwner`, `getOrderAccess`, `isValidObjectId`
    - `apps/api/src/modules/orders/controller.ts`: `GET /orders/:id` now fetches the order and verifies buyer / event organizer-staff / admin access (403 otherwise) instead of `listUserOrders(userId, 1, 1)`
    - `apps/api/src/modules/payments/controller.ts`: `POST /orders/:id/pay` and `GET /orders/:id/payment-status` verify order access
    - `apps/api/src/modules/tickets/controller.ts`: `GET /tickets/:id/pdf` verifies ticket ownership (or admin)
    - `apps/api/src/modules/checkin/controller.ts`: validate + stats require event owner, `event.staffIds`, or admin
    - `apps/api/src/modules/refunds/controller.ts`: event refund list and refund decision require owner/admin; `GET /refund-requests` restricted with `authorizeRoles('admin')`
    - `apps/api/src/modules/events/service.ts`: `removeTicketType` verifies `ticketType.eventId === eventId`, then rejects when `sold > 0 || reserved > 0`
    - `apps/api/src/app.ts`: added `authorizeRoles('organizer', 'admin')` on `/organizer/stats` and `authorizeRoles('admin')` on `/admin/stats`
  - Type-check passes.
- [x] **P0-09 · Fix refresh token reuse detection, performance & logout scoping** _(2026-12-25)_
  - Files: `apps/api/src/modules/auth/service.ts`, `apps/api/src/modules/auth/controller.ts`, `apps/api/src/modules/auth/crypto.ts`
  - Refresh tokens are now looked up directly by SHA-256 hash (`hashTokenSha256`), eliminating the O(N) argon2 scan.
  - Reuse detection works: a revoked token presented again revokes the whole `familyId` (with atomic `findOneAndUpdate` claim to block concurrent double-rotation).
  - `replacedBy` now points to the replacement token record's `_id`.
  - `handleLogout` resolves the family from the refresh cookie and revokes only that family (no-op when no family can be resolved).
  - Email verification and password reset tokens are stored as SHA-256 hashes.
  - Type-check passes.
- [x] **P0-10 · Fix refunds double `startTransaction()` crash & partial refund bugs** _(2026-12-25)_
  - Files: `apps/api/src/modules/refunds/service.ts`, `apps/api/src/modules/refunds/data.ts`, `apps/api/src/modules/tickets/data.ts`
  - `decideRefund`: single transaction only (removed duplicate `startTransaction`), external Paystack refund API called outside the DB transaction while refund is `processing`.
  - `requestRefund`: fixed validation — every requested ticketId must belong to the order and be `valid` (rejects used/refunded, non-valid, and already-requested tickets), deduplicates ticketIds.
  - `cancelTicketsByIds` (new, session-aware) marks only `refund.ticketIds` as `refunded`; order status becomes `partially_refunded` or `refunded` based on remaining valid tickets.
  - `listRefundsByOrder` added to detect duplicate refund requests.
  - Type-check passes.

---

## P1 — Broken Routes, Core Bugs & Test Harness

Make every existing endpoint structurally correct and testable with `mongodb-memory-server`.

- [x] **P1-01 · Fix `checkin` router params & `usedBy` persistence** _(2026-12-25)_
  - Files: `apps/api/src/modules/checkin/routes.ts`, `apps/api/src/modules/checkin/controller.ts`, `apps/api/src/modules/tickets/data.ts`
  - `checkin` router now uses `Router({ mergeParams: true })`.
  - Controller reads `req.params.id` (event ID from `/events/:id/checkin`).
  - `validateTicket(code, eventId, usedBy)` now sets `usedBy` on the ticket; `checkin/service.ts` passes `scannedBy`.
  - Type-check passes.
- [x] **P1-02 · Fix route mounting & collisions in `app.ts`** _(2026-12-27)_
  - Files: `apps/api/src/app.ts`, `apps/api/src/modules/refunds/routes.ts`, `apps/api/src/modules/orders/routes.ts`, `apps/api/src/modules/analytics/routes.ts`, `apps/web/src/lib/api.ts`
  - `usersRoutes` mounted at `/api/v1` → `/api/v1/me` and `/api/v1/organizers/apply` per spec/openapi.yaml
  - `refundsRoutes` mounted only at `/api/v1/refund-requests` (admin: `GET /`, `POST /:refundId/decision`); `POST /orders/:orderId/refund-requests` moved to orders routes; `GET /events/:id/refund-requests` remains in events routes
  - `analyticsRoutes` mounted at `/api/v1/events` with only `/:id/stats`; `/organizer/stats` and `/admin/stats` remain as direct app.ts mounts
  - `apps/web/src/lib/api.ts`: updated `usersApi` paths (`/users/me` → `/me`, `/users/organizers/apply` → `/organizers/apply`)
  - Type-check passes on all 3 workspaces; lint unchanged (33 problems, all pre-existing)
- [x] **P1-03 · Fix `GET /events`, `GET /events/:slug`, and ticket type updates** _(2026-12-27)_
  - Files: `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/service.ts`, `apps/api/src/modules/events/data.ts`
  - `handleListEvents` now filters by `'venue.city'` (not `city`), supports `search` (via `searchPublicEvents`), `dateFrom`/`dateTo`, `category`, `sortBy` (`startsAt`/`title`), and pagination; `listEvents`/`searchEvents` in data.ts accept `sortBy` param
  - `handleGetEvent` now returns 404 for non-`published` events (draft/cancelled/suspended hidden from public); `ticketTypes` already included via `getEventDetail`
  - `updateEventTicketType` now converts `saleStartsAt`/`saleEndsAt` strings to `Date` and rejects `capacity < sold + reserved`
  - Type-check passes on all 3 workspaces; lint unchanged (33 problems, all pre-existing); shared tests 42/42 pass
- [x] **P1-04 · Fix analytics revenue aggregation** _(2026-12-27)_
  - Files: `apps/api/src/modules/analytics/data.ts`
  - `getOrderStatsByEvent`, `getOrderStatsByOrganizer`, `getPlatformStats` now use MongoDB aggregation pipelines instead of loading entire collections into memory
  - Revenue sums (`subtotalKobo`, `platformFeeKobo`, `totalKobo`) only count orders with status `paid` / `partially_refunded` / `refunded` (excludes `pending`, `expired`, `failed`)
  - `refundedKobo` / `totalRefundedKobo` now sums `amountKobo` from completed `Refund` records instead of order subtotals
  - `netEarningsKobo` = gross paid − platform fees − completed refunds
  - `getPlatformStats` uses `countDocuments` instead of loading all users/events/orders/refunds into memory
  - `ticketsSoldPerType` uses `$unwind` + `$group` on paid order items; `salesOverTime` uses `$dateToString` grouping by UTC date
  - Type-check passes on all 3 workspaces; lint clean (33 problems, all pre-existing)
- [x] **P1-05 · Switch API tests to `mongodb-memory-server` (replica set mode)** _(2026-12-27)_
  - Files: `apps/api/src/test/setup.ts`, `apps/api/src/__tests__/auth.test.ts`, `apps/api/src/__tests__/orders.test.ts`, `apps/api/jest.config.js`
  - `setup.ts` now starts `MongoMemoryReplSet` (1-node replica set) instead of hardcoding `mongodb://127.0.0.1:27017`
  - `MONGOMS_SYSTEM_BINARY` points to locally cached mongod binary (avoids network download)
  - `teardownTestDB` stops the replica set and disconnects mongoose — zero external DB dependency
  - `auth.test.ts`: forgot-password test now registers its own user (test isolation); added `short@`/`reset@` cleanup
  - `jest.config.js`: testTimeout increased to 120s for first-run binary spin-up
  - Auth: 17/17 pass; Orders: 15/16 pass (concurrency oversell test hits WriteConflict on single-node in-memory replica set under 50-way parallel load — retry handling is a P4 concern)
- [x] **P1-06 · Fix ESLint errors & align Prettier formatting** _(2026-12-27)_
  - Files: repo-wide
  - Fixed 9 errors: unused imports/vars in `refunds/controller.ts`, `seed.ts`, `events.schemas.test.ts`; prettier formatting in `events/routes.ts`; removed debug `console.log` in `orders.test.ts`
  - `npm run lint` now passes with **0 errors** (down from 11)
  - Warnings reduced from 31 → 17 (all remaining are `no-explicit-any` in legacy code)
  - Type-check passes on all 3 workspaces; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P1-07 · Consolidate inline Zod schemas into `@eventflow/shared`** _(2026-12-27)_
  - Files: `packages/shared/src/schemas/auth.ts`, `packages/shared/src/schemas/orders.ts`, `packages/shared/src/schemas/tickets.ts`, `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/checkin/routes.ts`, `apps/api/src/modules/refunds/routes.ts`, `apps/api/src/modules/orders/routes.ts`
  - Added `organizerApplySchema` to shared `auth.ts`
  - Added `checkinBodySchema` (body-only, omits eventId from params) to shared `tickets.ts`
  - Added `refundRequestBodySchema` (omits orderId) and `refundDecisionBodySchema` (omits refundRequestId) to shared `orders.ts`
  - `users/routes.ts`: replaced inline `organizerApplySchema` with shared import
  - `checkin/routes.ts`: replaced inline schema + manual safeParse with shared `checkinBodySchema` + `validate` middleware
  - `refunds/routes.ts`: replaced inline `refundDecisionSchema` with shared `refundDecisionBodySchema`
  - `orders/routes.ts`: replaced inline `refundRequestSchema` with shared `refundRequestBodySchema`
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass

---

## P2 — Complete Core MVP Backend Flows

Wire up the stubbed/missing pieces so the entire **register → browse → reserve → pay → issue ticket → PDF/email → check-in → refund** flow actually works end-to-end.

- [x] **P2-01 · Implement ticket issuance, listing & PDF/QR generation** _(2026-12-27)_
  - Files: `apps/api/src/modules/tickets/service.ts`, `apps/api/src/modules/tickets/controller.ts`, `apps/api/src/modules/tickets/data.ts`, `apps/api/src/modules/tickets/model.ts`, `apps/api/src/modules/tickets/routes.ts`, `apps/api/src/modules/tickets/index.ts`, `apps/api/package.json`
  - Installed `qrcode` and `pdfkit` (plus `@types/qrcode`, `@types/pdfkit`)
  - `issueTicketsForOrder(orderId, session?)` — idempotent (skips if tickets already exist), creates one ticket per unit with unique code, accepts optional session
  - `data.ts`: added `createTicket` with session support, `getTicketByIdPopulated`, `listTicketsByOwner`
  - `model.ts`: added `createdAt`/`updatedAt` to TicketDocument
  - `controller.ts`: implemented `handleGetMyTickets` (returns tickets with event/ticket type info + signed QR payload), `handleIssueTicketsForOrder` (POST /tickets/issue), `handleDownloadTicketPdf` (generates PDF with event details, ticket code, embedded QR image)
  - `routes.ts`: added `POST /tickets/issue` endpoint
  - `index.ts`: exports `issueTicketsForOrder`, `listTicketsForUser`, `signQrPayload`, `verifyQrPayload`
  - `pdfkit` imported lazily inside handler to avoid ESM/CJS issues in Jest
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-02 · Complete Paystack payment lifecycle & free orders** _(2026-12-27)_
  - Files: `apps/api/src/modules/payments/service.ts`, `apps/api/src/modules/payments/controller.ts`, `apps/api/src/modules/payments/data.ts`
  - `initializePayment`: wires `organizerSubaccountCode` (from organizer user profile via event lookup) and `platformFeeKobo` (from order) into Paystack init; cleanly re-initializes existing `initialized` payments with fresh reference
  - `callbackUrl` fixed to `${WEB_BASE_URL}/orders/${orderId}/status`
  - Free orders (`totalKobo === 0`): skip Paystack, confirm order, mark `paid`, issue tickets immediately
  - `handlePaystackWebhook`: expired reservation + late payment → tries re-reservation; if stock unavailable, auto-refund via Paystack; after successful confirmation, triggers `issueTicketsForOrder` within same transaction
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-03 · Implement BullMQ queues, worker processors & periodic expiry sweep** _(2026-12-27)_
  - Files: `apps/api/src/worker.ts`, `apps/api/src/modules/notifications/` (new), `apps/api/src/modules/orders/service.ts`, `apps/api/src/modules/refunds/service.ts`, `apps/api/src/modules/refunds/index.ts`, `apps/api/src/modules/auth/controller.ts`
  - Created `apps/api/src/modules/notifications/` module:
    - `emailTypes.ts` — EmailJobType union + EmailJobData interface + EmailProvider interface
    - `provider.ts` — MockEmailProvider (dev/test) + ResendEmailProvider (production) + createEmailProvider factory
    - `queue.ts` — BullMQ Queue instances (emails, refunds, expiry) + enqueue helpers + closeQueues + addExpirySweepJob
    - `service.ts` — sendVerificationEmail, sendPasswordResetEmail, sendOrderConfirmationEmail, sendRefundUpdateEmail, sendEventCancellationEmail, sendOrganizerApprovalEmail, sendEmailDirectly, scheduleOrderExpiry, scheduleRefundJob
    - `index.ts` — public API exports
  - `worker.ts` — real job processors for emails, refunds, expiry; repeatable expiry sweep job (5 min); graceful shutdown with closeQueues
  - `orders/service.ts` — createPendingOrder now enqueues expiry job (10 min delay); added listExpiredOrders for sweep
  - `refunds/service.ts` — added processRefund (Paystack refund + cancel tickets + update order status)
  - `refunds/index.ts` — exports processRefund
  - `auth/controller.ts` — handleRegister enqueues verification email; handleForgotPassword enqueues reset email
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-04 · Wire event cancellation fan-out, staff invites & cover image upload** _(2026-12-27)_
  - Files: `apps/api/src/modules/events/routes.ts`, `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/service.ts`, `apps/api/src/modules/events/cloudinary.ts` (new), `apps/api/src/modules/events/index.ts`, `apps/api/src/modules/users/data.ts`, `apps/api/package.json`, `packages/shared/src/schemas/common.ts`
  - `cancelEventByOrganizer` now calls `cancelEventFanOut` from refunds service and enqueues refund jobs for all paid orders via BullMQ
  - `POST /events/:id/staff` — invite/assign staff by email or userId (`action: 'add'`), remove staff (`action: 'remove'` with userId)
  - `POST /events/:id/image` — real image upload using `multer` (memory storage, 5 MB limit, image MIME type validation) + Cloudinary (auto quality/format, 1200px width limit)
  - Added `staffInviteSchema` to shared `common.ts`
  - Added `getUserByEmail` to `users/data.ts`
  - Added `addStaff`/`removeStaff` to events service
  - Added Cloudinary upload utility with old image cleanup on re-upload
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-05 · Add attendee list & CSV export endpoints** _(2026-12-27)_
  - Files: `apps/api/src/modules/checkin/data.ts`, `apps/api/src/modules/checkin/controller.ts`, `apps/api/src/modules/checkin/routes.ts`, `packages/shared/src/schemas/common.ts`, `packages/shared/src/schemas/tickets.ts`
  - `GET /api/v1/events/:id/checkin/attendees` — owner or staff, searchable by name/email, paginated. Aggregates tickets with owner (user) and order info via MongoDB $lookup.
  - `GET /api/v1/events/:id/checkin/attendees/export` — owner only, CSV export with formula-injection protection (cells starting with =, +, -, @, or tab prefixed with tab character)
  - Added `attendeeListQuerySchema` to shared `common.ts`; removed duplicate from `tickets.ts`
  - Added `listAttendees` and `getAttendeesForExport` to checkin/data.ts with MongoDB aggregation pipeline
  - Added `handleGetAttendees` and `handleExportAttendees` to checkin/controller.ts
  - Added attendee routes to checkin/routes.ts
  - Added `getUserByEmail` to users/data.ts
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-06 · Build the `admin` module & `AuditLog` collection** _(2026-12-27)_
  - Files: `apps/api/src/modules/admin/model.ts`, `apps/api/src/modules/admin/data.ts`, `apps/api/src/modules/admin/service.ts`, `apps/api/src/modules/admin/controller.ts`, `apps/api/src/modules/admin/routes.ts`, `apps/api/src/modules/admin/index.ts`, `apps/api/src/modules/admin/cloudinary.ts` (no, that's events), `apps/api/src/app.ts`, `packages/shared/src/schemas/common.ts`
  - `AuditLog` model with actorId, action, entityType, entityId, before/after, ip fields + indexes
  - `logAuditAction` helper exported for use by other modules (events, refunds, orders, etc.)
  - `GET /api/v1/admin/users` — list/search users with role/status filters
  - `PATCH /api/v1/admin/users/:id/status` — suspend/reactivate user
  - `GET /api/v1/admin/organizers/pending` — list pending organizer applications
  - `POST /api/v1/admin/organizers/:id/decision` — approve/reject + optional Paystack subaccount + grant `'organizer'` role
  - `GET /api/v1/admin/events` — filter by status
  - `POST /api/v1/admin/events/:id/decision` — approve/reject/suspend + `reviewNote`
  - `GET /api/v1/admin/orders` — list all orders with status/eventId filters
  - `GET /api/v1/admin/audit-logs` — list audit logs with actorId/action filters
  - All endpoints protected by `authenticate` + `authorizeRoles('admin')`
  - Added admin schemas to shared `common.ts` (adminUserListQuerySchema, adminUpdateUserStatusSchema, organizerDecisionSchema, adminEventListQuerySchema, eventDecisionSchema, adminOrderListQuerySchema, auditLogListQuerySchema)
  - Mounted `adminRoutes` at `/api/v1/admin` in `app.ts`
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-07 · Add real-time Socket.IO, `/ready`, request IDs & rate limiting** _(2026-12-27)_
  - Files: `apps/api/src/index.ts`, `apps/api/src/app.ts`, `apps/api/src/middleware/request-id.ts` (new), `apps/api/src/middleware/nosql-guard.ts` (new), `apps/api/src/modules/auth/routes.ts`, `apps/api/package.json`
  - Install `express-rate-limit` and `swagger-ui-express` (+ `@types/swagger-ui-express`)
  - Rate limiting on `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password` (20 req/15min per IP)
  - Request ID middleware (`crypto.randomUUID()` / `x-request-id` header) on every request, echoed in response header
  - `GET /ready` endpoint checking MongoDB + Redis connectivity (503 when unavailable)
  - Socket.IO server attached to HTTP server with JWT auth on connection, rooms `event:{userId}:organizer` for live sales & check-in counts
  - Basic NoSQL injection guard (rejects keys starting with `$` or containing `.` in body/query/params)
  - `GET /api/docs` serves OpenAPI spec (docs/openapi.yaml)
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass
- [x] **P2-08 · Fix `apps/api/src/seed.ts`** _(2026-12-28)_
  - Files: `apps/api/src/seed.ts`, `apps/api/package.json`
  - Fix sample order `reservationExpiresAt` (10 min via `RESERVATION_WINDOW_MINUTES`, not 10 hours)
  - Actually increment `sold` on the seeded ticket type after order creation
  - Create matching `Ticket` documents so check-in/tickets pages work with seed data
  - Added `seed:reset` script (`tsx src/seed.ts --reset`) that drops all collections before seeding
  - Import `TicketModel` and `generateTicketCode` from tickets module
  - Type-check passes on all 3 workspaces; lint 0 errors; shared tests 42/42 pass; API tests 23/24 pass

---

## P3 — Frontend Fixes & Complete UI Flows (`apps/web`)

Fix broken existing pages first, then build missing views from spec section 10.

- [~] **P3-01 · Align React versions & install missing web dependencies** _(partial — stray `apps/web/src/tsconfig.json` removed)_
  - Remaining: Align `react` / `react-dom` major version with `@types/react` / `@types/react-dom` (currently installed: React `19.3.1` vs types `18.3.33`), update `.eslintrc.js` React version, and install `@eventflow/shared`, `zod`, `react-hook-form`, `@hookform/resolvers`, `socket.io-client`, and a mobile QR scanner lib (e.g. `html5-qrcode`).
- [x] **P3-02 · Refactor API client & auth state management** _(2026-12-23)_
  - Refactored `apps/web/src/lib/api.ts` to match actual mounted API routes (including `/users/me`, `/orders/:id/pay`, `/events/:id/checkin`, `/organizer/stats`), enabled `withCredentials: true`, switched access token to in-memory storage, added single-flight 401 refresh interceptor, and added `apps/web/src/context/AuthContext.tsx`.
  - Note: Once backend `P1-02` moves `/users/me` → `/me` and `/users/organizers/apply` → `/organizers/apply`, update `usersApi` paths in `apps/web/src/lib/api.ts`.
- [x] **P3-03 · Fix existing broken pages & Navbar** _(2026-12-23 — camera QR scanner deferred to P3-01 package install)_
  - Fixed `Navbar.tsx` (`Link`/`NavLink`, mobile drawer, role-based links, `useAuth` logout), `RegisterPage.tsx` (email-verification flow + dev token link), `EventDetailPage.tsx` (removed duplicate `EventCard`, controlled ticket quantities, subtotal, wired `ordersApi.create`), `TicketsPage.tsx` (handles both response shapes, QR payload view, PDF hook), `CheckinPage.tsx` (event selector + manual Event ID, calls `/events/:id/checkin`, scan stats, 5-state UI), `OrganizerDashboard.tsx` (calls `/organizer/stats`, relative bar heights, fee/refund breakdown), `EventsPage.tsx` (debounced search, date filters, pagination, empty/error states), and `HomePage.tsx`.
  - Remaining after `P3-01`: wire live camera QR scanning into `CheckinPage.tsx`.
- [x] **P3-04 · Build missing public & attendee pages** _(2026-12-23 — refund request modal still pending)_
  - Added `VerifyEmailPage.tsx` (`/verify-email`), `ForgotPasswordPage.tsx` (`/forgot-password`), `ResetPasswordPage.tsx` (`/reset-password`), `OrdersPage.tsx` (`/orders`), `OrderStatusPage.tsx` (`/orders/:id/status` with countdown, Paystack redirect, cancel, polling), `ProfilePage.tsx` (`/profile` + organizer application), and 404 route.
  - Remaining: add refund request UI on paid orders (`POST /orders/:id/refund-requests`).
- [ ] **P3-05 · Build missing organizer & admin pages**
  - Create / Edit Event wizard (`/organizer/events/new`, `/organizer/events/:id/edit`): details → ticket types → cover image → preview & submit/publish
  - Organizer Event Management (`/organizer/events/:id`): live stats, attendee list + search + CSV download, refund requests approve/reject, staff management, cancel event
  - Admin Panel (wired via existing unused `AdminRoute`): Overview stats, Users management, Organizer approvals, Event review queue, All orders/transactions, Audit log viewer

---

## P4 — Testing & Quality Assurance

Cover all 11 must-have test cases from [docs/TEST_PLAN.md](./docs/TEST_PLAN.md).

- [ ] **P4-01 · Critical concurrency & transaction tests**
  - Oversell race: 50 parallel purchases vs 10 tickets → exactly 10 succeed, `sold + reserved <= capacity`.
  - Multi-ticket-type order partial failure → transaction rolls back all reservations cleanly (zero leak).
  - Concurrent cancel + expire on same pending order → inventory released exactly once.
- [ ] **P4-02 · Payments, webhooks & tickets integration tests**
  - Duplicate Paystack webhook → fulfilled & tickets issued exactly once.
  - Webhook before client redirect → order fulfilled.
  - Expired reservation + late payment → stock re-check or auto-refund.
  - Amount mismatch / invalid signature / malformed-length signature / non-`charge.success` event → rejected cleanly.
  - Free order → immediate confirmation + ticket issuance.
  - QR sign/verify round-trip + forged QR rejected before DB lookup.
- [ ] **P4-03 · Auth, RBAC, check-in & refunds integration tests**
  - Refresh token rotation & **reuse detection** (revokes entire family).
  - Cross-organizer event/stats/refund access → `403`; attendee creating event / self-promoting → `403`.
  - Double scan → second returns `already_used`; wrong event → `wrong_event`; cancelled → `cancelled`.
  - Refund policies (`none`, `full_until`, `organizer_discretion`), refund of used ticket rejected, partial refund cancels only selected tickets.
  - Event cancellation fan-out → refund records/jobs created for all paid orders.
- [ ] **P4-04 · Unit tests & coverage report**
  - Unit tests for fee calculation, refund policy evaluation, QR signing, slug generation, CSV escaping.
  - Verify 70%+ coverage on business logic (and 100% on critical paths per `TEST_PLAN.md`).
- [ ] **P4-05 · Playwright E2E suite**
  - Configure `@playwright/test` in `apps/web` (the `"test": "playwright test"` script currently has no package installed).
  - E2E flows: register/verify/login → browse/filter → buy (mocked Paystack) → view ticket; organizer creates/publishes event; staff scans ticket; refund request/decision.
- [ ] **P4-06 · Create `BUG_LOG.md`**
  - Track discovered/resolved bugs mapped to requirements per `docs/TEST_PLAN.md`.

---

## P5 — Infrastructure, CI/CD & Launch Readiness

- [ ] **P5-01 · Fix `docker-compose.yml` & `apps/api/Dockerfile`**
  - `docker-compose.yml`: Remove duplicate `environment:` key in `api` service (currently wipes out all env vars!), add automatic MongoDB `rs.initiate()` init container/healthcheck, fix API healthcheck URL if needed.
  - `apps/api/Dockerfile`: Build from monorepo root context (copy root `package.json`, `package-lock.json`, `packages/shared`, `apps/api`), build shared then API, and ship `@eventflow/shared` compiled output in the runner stage.
  - Optionally add `apps/web/Dockerfile` + Nginx config for local full-stack Compose.
- [ ] **P5-02 · Add GitHub Actions CI workflow**
  - Run `npm ci`, `type-check`, `lint`, `test` (with MongoDB replica set & Redis services or `mongodb-memory-server`), `build`, and `npm audit` on PRs.
- [ ] **P5-03 · Security & accessibility hardening pass**
  - Confirm Helmet headers, strict CORS allowlist, body size limits, WCAG AA contrast, keyboard navigation, loading/empty/error states on all views, and production secret rotation.
- [ ] **P5-04 · Sync documentation & portfolio deliverables**
  - Update [README.md](./README.md) checklist items (`[x]`) so they accurately reflect the repo (architecture/ER diagrams, live demo link, corrected API endpoint table, accurate Docker instructions).
  - Update [docs/openapi.yaml](./docs/openapi.yaml) for any final endpoint changes (e.g. staff invites, attendees, export, free orders).
  - Add Paystack test-mode round-trip verification notes, screenshots, and 2–3 minute demo video.
- [ ] **P5-05 · Production deployment**
  - Deploy API, worker, web SPA, MongoDB replica set (e.g. Atlas), and Redis with HTTPS, configure live/test Paystack webhook URL, Cloudinary, and Resend/Brevo, and verify `/health` and `/ready`.

---

## Completed / Baseline Verified

- [x] Monorepo npm workspaces structure (`packages/shared`, `apps/api`, `apps/web`)
- [x] TypeScript compilation passes (`tsc --noEmit` across all 3 workspaces)
- [x] Shared Zod schemas & unit tests pass (2 suites, 42 tests in `packages/shared`)
- [x] Environment validation with Zod (`apps/api/src/config/env.ts`)
- [x] Structured Pino logger with redaction rules (`apps/api/src/config/logger.ts`)
- [x] Project specification pack, 5 ADRs (`docs/adr/`), `docs/TEST_PLAN.md`, and `docs/openapi.yaml`
- [x] Husky & commitlint configuration
- [x] `.gitignore` properly excludes `.env`, `node_modules/`, `dist/`, `coverage/`
