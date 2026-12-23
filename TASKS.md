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

| Area                              | Status                  | Notes                                                                                                                                                                                                             |
| --------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Git history                       | Not initialized         | On `master` with **0 commits** (all files untracked)                                                                                                                                                              |
| TypeScript (`tsc --noEmit`)       | Passing                 | Passes in `packages/shared`, `apps/api`, `apps/web`                                                                                                                                                               |
| Shared unit tests                 | Passing                 | 2 suites, 42 tests pass (`packages/shared`)                                                                                                                                                                       |
| API integration tests             | Not runnable out-of-box | `apps/api/src/test/setup.ts` hardcodes `127.0.0.1:27017` instead of `mongodb-memory-server`                                                                                                                       |
| ESLint                            | Failing                 | **420 problems** (389 errors, 31 warnings; 378 auto-fixable Prettier issues)                                                                                                                                      |
| API modules                       | 9 / 14 scaffolded       | Present: `auth`, `users`, `events`, `orders`, `payments`, `tickets`, `checkin`, `refunds`, `analytics`. Missing: `admin`, `notifications` (`organizers`/`ticket-types`/`inventory` folded into existing modules). |
| Frontend pages                    | 8 scaffolded            | Broken API paths/wiring in most pages; missing checkout/status, auth recovery, profile, event wizard, and admin pages                                                                                             |
| Worker (`apps/api/src/worker.ts`) | Stub only               | BullMQ `emails`, `refunds`, and `expiry` workers log only                                                                                                                                                         |
| Docker / CI / E2E                 | Broken / missing        | Duplicate `environment:` key in `docker-compose.yml`, broken Dockerfile context, no GitHub Actions, no Playwright                                                                                                 |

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

- [ ] **P0-01 · Create initial Git commit**
  - All files are currently untracked on `master`.
  - Confirm `apps/api/.env` stays ignored via `.gitignore`, check staged files, and make an initial baseline commit so all future changes have clean diffs and rollback points.
- [ ] **P0-02 · Fix client-supplied ticket pricing in `POST /orders`**
  - Files: `apps/api/src/modules/orders/routes.ts`, `apps/api/src/modules/orders/service.ts`, `packages/shared/src/schemas/orders.ts`
  - Problem: Request body accepts `unitPriceKobo` and `name` directly from the client (attackers can pass `unitPriceKobo: 0`). Does not verify event status, ticket type ownership, sale window, or `maxPerOrder`.
  - Done when: Client only sends `{ eventId, items: [{ ticketTypeId, quantity }], buyerEmail }`; server loads event + ticket types from DB, verifies event is `published`, ticket types belong to `eventId`, within `saleStartsAt..saleEndsAt`, `quantity <= maxPerOrder`, and computes prices/names server-side.
- [ ] **P0-03 · Fix organizer self-promotion / auto-publish escalation**
  - Files: `apps/api/src/modules/users/data.ts`, `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/routes.ts`
  - Problem: `applyOrganizer` immediately adds `'organizer'` to `user.roles` before admin approval, and `handleSubmitEvent` checks `user.roles.includes('organizer')` for auto-publish. `POST /events` also lacks `authorizeRoles('organizer', 'admin')`.
  - Done when: Applying only sets `organizerProfile.status = 'pending'` without granting `'organizer'` role; role is granted only on admin approval; auto-publish requires `organizerProfile.status === 'approved'` (from DB, not token role alone); `POST /events` enforces RBAC.
- [ ] **P0-04 · Propagate MongoDB `ClientSession` through order & inventory transactions**
  - Files: `apps/api/src/modules/orders/data.ts`, `apps/api/src/modules/orders/service.ts`
  - Problem: `reserveTicketTypeInventory`, `releaseTicketTypeInventory`, `confirmTicketTypeInventory`, and `createOrder` ignore `session`, so aborting a multi-ticket order leaks reserved stock permanently.
  - Done when: All transactional data helpers accept optional `session?: ClientSession` and pass it to Mongoose queries/creates; aborting item #2 cleanly rolls back item #1. Also remove duplicate `confirmOrderPayment`/`cancelPendingOrder` functions from `orders/data.ts`.
- [ ] **P0-05 · Fix atomic cancel/expire race condition & reservation TTL**
  - Files: `apps/api/src/modules/orders/service.ts`, `apps/api/src/modules/orders/data.ts`
  - Problem: `cancelPendingOrder` and `expireOrder` read-check-save instead of atomically transitioning `pending → expired`, allowing double inventory release. `getReservationExpiry()` uses **15 minutes** instead of `RESERVATION_WINDOW_MINUTES` (**10 minutes**).
  - Done when: Both operations atomically claim the order via `findOneAndUpdate({ _id, status: 'pending' }, { $set: { status: 'expired' } })` inside a transaction before releasing stock, and expiry uses `RESERVATION_WINDOW_MINUTES`.
- [ ] **P0-06 · Fix Paystack webhook verification & transaction handling**
  - Files: `apps/api/src/modules/payments/service.ts`, `apps/api/src/app.ts`
  - Problems:
    - `verifyPaystackSignature` calls `crypto.timingSafeEqual` without length check (throws `RangeError`).
    - Webhook never checks `eventType === 'charge.success'` or `verification.status === 'success'`.
    - Starts a transaction and calls `confirmOrderPayment()`, which starts a second separate transaction.
    - Mounted with `app.use('/api/v1/webhooks/paystack', ...)` instead of `app.post(...)`.
    - Unique duplicate webhook race / replay error handling should be graceful.
  - Done when: Length-checked `timingSafeEqual`, filters for `charge.success` and `verification.status === 'success'`, single atomic transaction passes `session` through order confirmation + payment update, mounted with `app.post`, and `webhookEvents` unique conflict returns 200 idempotently.
- [ ] **P0-07 · Fix QR payload signing/verification & enforce it in check-in**
  - Files: `apps/api/src/modules/tickets/service.ts`, `apps/api/src/modules/checkin/controller.ts`, `apps/api/src/config/env.ts`
  - Problems:
    - `signQrPayload` hashes `${ticketId}.${code}.${eventId}`, while `verifyQrPayload` hashes `${ticketId}.${code}` (missing `eventId`) and uses `!==` instead of `crypto.timingSafeEqual`.
    - `checkin/controller.ts` skips `verifyQrPayload` entirely and just runs `qrPayload.split('.')[1]`.
    - Reuses `JWT_ACCESS_SECRET` instead of a dedicated `QR_SIGNING_SECRET` (optional fallback in dev, separate in prod).
  - Done when: Sign and verify match (including `eventId` binding), use `timingSafeEqual`, reject forged/wrong-event QR payloads _before_ touching the DB, and log invalid scan attempts.
- [ ] **P0-08 · Fix missing resource ownership & RBAC checks across modules**
  - Files:
    - `apps/api/src/modules/orders/controller.ts` (`GET /orders/:id` currently calls `listUserOrders(userId, 1, 1)`!)
    - `apps/api/src/modules/payments/controller.ts` (`POST /orders/:id/pay`, `GET /orders/:id/payment-status`)
    - `apps/api/src/modules/tickets/controller.ts` (`GET /tickets/:id/pdf`)
    - `apps/api/src/modules/checkin/controller.ts` (must be event owner or in `event.staffIds` or admin)
    - `apps/api/src/modules/refunds/controller.ts` (list/decide must verify owner/admin; pending list restricted to admin)
    - `apps/api/src/modules/events/service.ts` (`removeTicketType` check `ticketType.eventId === eventId` before checking `sold > 0 || reserved > 0`)
    - `apps/api/src/app.ts` (add `authorizeRoles('organizer', 'admin')` on `/organizer/stats` and `authorizeRoles('admin')` on `/admin/stats`)
  - Done when: Every protected endpoint enforces role middleware + service-level ownership verification, and cross-user / cross-organizer attempts return `403`.
- [ ] **P0-09 · Fix refresh token reuse detection, performance & logout scoping**
  - Files: `apps/api/src/modules/auth/service.ts`, `apps/api/src/modules/auth/controller.ts`, `apps/api/src/modules/auth/model.ts`
  - Problems:
    - `refreshTokens` queries `{ revokedAt: { $exists: false } }`, making reuse detection dead code.
    - Iterates through _every_ active token across _all_ users running `argon2.verify()` (O(N) CPU DoS).
    - `replacedBy` is set to a random string instead of the new token's ID/hash.
    - `handleLogout` revokes all user sessions instead of the current cookie's token family.
    - Verification and password reset tokens are stored plaintext in DB.
  - Done when: Refresh tokens are indexed/looked up by SHA-256 hash (or JWT `familyId` + `jti` lookup), reusing a revoked token revokes the entire `familyId`, `replacedBy` points to the replacement record, logout revokes only that `familyId`, and email/reset tokens are stored hashed.
- [ ] **P0-10 · Fix refunds double `startTransaction()` crash & partial refund bugs**
  - Files: `apps/api/src/modules/refunds/service.ts`, `apps/api/src/modules/tickets/data.ts`
  - Problems:
    - `decideRefund` calls `session.startTransaction()` twice (lines ~206 and ~209) — crashes every refund approval.
    - `requestRefund` validation loop is inverted (rejects valid partial refunds with `ticket_not_in_order` and fails to catch foreign ticket IDs).
    - `cancelTicketsByOrder` cancels _all_ order tickets instead of only `refund.ticketIds`, ignores `session`, and marks order `refunded` even for partial refunds.
    - Calls external Paystack HTTP refund API _inside_ the MongoDB transaction.
  - Done when: `requestRefund` validates every requested `ticketId` belongs to the order and is `valid` (not used/refunded/already requested), external Paystack call runs outside DB transaction (with `processing` status), only `refund.ticketIds` are cancelled/refunded with `session`, and order status becomes `partially_refunded` or `refunded` accurately.

---

## P1 — Broken Routes, Core Bugs & Test Harness

Make every existing endpoint structurally correct and testable with `mongodb-memory-server`.

- [ ] **P1-01 · Fix `checkin` router params & `usedBy` persistence**
  - Files: `apps/api/src/modules/checkin/routes.ts`, `apps/api/src/modules/checkin/controller.ts`, `apps/api/src/modules/tickets/data.ts`
  - Problem: `Router()` lacks `{ mergeParams: true }` and controller reads `req.params.eventId` instead of `req.params.id`; `validateTicket` never saves `usedBy`.
  - Done when: `Router({ mergeParams: true })`, controller uses `req.params.id`, `validateTicket(code, eventId, scannedBy)` sets `usedBy`.
- [ ] **P1-02 · Fix route mounting & collisions in `app.ts`**
  - Files: `apps/api/src/app.ts`, `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/refunds/routes.ts`, `apps/api/src/modules/analytics/routes.ts`
  - Problems:
    - `usersRoutes` mounted at `/api/v1/users` → `/api/v1/users/me` instead of `/api/v1/me` and `/api/v1/organizers/apply` (match spec & `openapi.yaml`).
    - `refundsRoutes` mounted on both `/api/v1/orders` and `/api/v1/refund-requests`, creating unintended overlapping routes.
    - `analyticsRoutes` mounted at `/api/v1/events`, exposing `/events/organizer/stats` and `/events/admin/stats`.
  - Done when: Clean, non-overlapping mount paths matching [docs/openapi.yaml](./docs/openapi.yaml) and the spec.
- [ ] **P1-03 · Fix `GET /events`, `GET /events/:slug`, and ticket type updates**
  - Files: `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/service.ts`
  - Problems:
    - `handleListEvents` filters by `city` instead of `'venue.city'`; ignores `search` (`searchPublicEvents`), `dateFrom`/`dateTo`, and `sortBy`.
    - `handleGetEvent` returns draft/cancelled/suspended events publicly and omits `ticketTypes` / availability.
    - `updateEventTicketType` doesn't convert `saleStartsAt`/`saleEndsAt` strings to `Date` and doesn't reject `capacity < sold + reserved`.
  - Done when: Search, `'venue.city'`, category, date range, and pagination all work; public event detail only exposes `published` events (unless owner/admin) and includes non-hidden `ticketTypes` with computed availability.
- [ ] **P1-04 · Fix analytics revenue aggregation**
  - Files: `apps/api/src/modules/analytics/data.ts`
  - Problem: Sums `subtotalKobo`, `platformFeeKobo`, and `totalKobo` across _all_ orders (including `pending`, `expired`, `failed`) and loads entire collections into memory.
  - Done when: Uses MongoDB aggregation pipelines counting revenue only from paid / partially_refunded / refunded orders accurately (net = gross paid − platform fees − completed refunds).
- [ ] **P1-05 · Switch API tests to `mongodb-memory-server` (replica set mode)**
  - Files: `apps/api/src/test/setup.ts`, `apps/api/src/__tests__/auth.test.ts`, `apps/api/src/__tests__/orders.test.ts`, `apps/api/jest.config.js`
  - Problem: Hardcodes local `mongodb://127.0.0.1:27017/eventflow_test` (no replica set / fails if local Mongo isn't running). Also fix test isolation in `auth.test.ts` (`forgot-password` relies on `logintest@example.com` deleted by `beforeEach`; `short@example.com` not cleaned up).
  - Done when: `npm run test -w apps/api` spins up `MongoMemoryReplSet`, runs all tests including multi-doc transactions cleanly with zero external DB dependency, and shuts down cleanly.
- [ ] **P1-06 · Fix ESLint errors & align Prettier formatting**
  - Files: repo-wide (`.eslintrc.js` currently targets React `18.2` while `apps/web` installs React `19.3.1`).
  - Done when: `npm run lint` passes with **0 errors** (fix the 378 auto-fixable formatting errors plus the 11 non-fixable errors, and reduce/clean the 31 warnings).
- [ ] **P1-07 · Consolidate inline Zod schemas into `@eventflow/shared`**
  - Files: `apps/api/src/modules/orders/routes.ts`, `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/checkin/routes.ts`, `apps/api/src/modules/refunds/routes.ts`
  - Done when: Route validation reuses schemas exported from `@eventflow/shared` so web forms and API routes share a single contract.

---

## P2 — Complete Core MVP Backend Flows

Wire up the stubbed/missing pieces so the entire **register → browse → reserve → pay → issue ticket → PDF/email → check-in → refund** flow actually works end-to-end.

- [ ] **P2-01 · Implement ticket issuance, listing & PDF/QR generation**
  - Files: `apps/api/src/modules/tickets/service.ts`, `apps/api/src/modules/tickets/controller.ts`, `apps/api/src/modules/tickets/data.ts`, `apps/api/package.json`
  - Install `qrcode` and `pdfkit` (plus `@types/qrcode`, `@types/pdfkit`).
  - Implement:
    - `issueTicketsForOrder(orderId, session?)` — idempotent (skip if tickets already exist for order), creates one ticket per unit with unique `code`.
    - `GET /api/v1/tickets` — returns authenticated user's tickets (with event & ticket type info + signed QR payload).
    - `GET /api/v1/tickets/:id/pdf` — ownership-checked, generates PDF containing event details, ticket code, and embedded QR image.
- [ ] **P2-02 · Complete Paystack payment lifecycle & free orders**
  - Files: `apps/api/src/modules/payments/controller.ts`, `apps/api/src/modules/payments/service.ts`, `apps/api/src/modules/orders/service.ts`
  - Wire `organizerSubaccountCode` (from organizer user profile) and `platformFeeKobo` into `initializePayment`.
  - Fix `callbackUrl` to redirect to `${WEB_BASE_URL}/orders/${orderId}/status`.
  - Handle re-initialization of an existing `initialized` payment (return stored `authorizationUrl` or initialize fresh reference cleanly).
  - Handle **expired reservation + late payment**: re-check stock; if available, fulfill; if unavailable, auto-refund via Paystack.
  - Handle **free orders (`totalKobo === 0`)**: skip Paystack, confirm inventory + mark `paid` + issue tickets immediately.
  - Trigger `issueTicketsForOrder`, email confirmation job, and Socket.IO event after successful payment.
- [ ] **P2-03 · Implement BullMQ queues, worker processors & periodic expiry sweep**
  - Files: `apps/api/src/worker.ts`, new queue/notifications module under `apps/api/src/modules/notifications/`
  - Add email provider interface (`mock` + `resend` / `brevo`).
  - Enqueue delayed `expiry` job when a pending order is created (10 min delay) + add repeatable sweep job as safety net for missed jobs.
  - Implement `emails` worker (verification, password reset, order confirmation with tickets/QR link, refund updates, event cancellation, organizer approval result) with retry + backoff.
  - Implement `refunds` worker (calls Paystack refund API idempotently, updates refund & ticket statuses).
  - Wire `handleRegister` and `handleForgotPassword` to enqueue emails (stop relying on `TODO`s).
- [ ] **P2-04 · Wire event cancellation fan-out, staff invites & cover image upload**
  - Files: `apps/api/src/modules/events/routes.ts`, `apps/api/src/modules/events/controller.ts`, `apps/api/src/modules/events/service.ts`, `apps/api/package.json`
  - Wire `handleCancelEvent` to call `cancelEventFanOut` and enqueue refund jobs for all paid orders.
  - Implement `POST /api/v1/events/:id/staff` (invite/assign staff by email or userId, plus remove staff).
  - Implement real image upload on `POST /api/v1/events/:id/image` using `multer` (file type + size validation) and Cloudinary.
- [ ] **P2-05 · Add attendee list & CSV export endpoints**
  - Files: `apps/api/src/modules/checkin/` (or `events/`)
  - Implement `GET /api/v1/events/:id/attendees` (owner or staff, searchable by name/email, paginated).
  - Implement `GET /api/v1/events/:id/attendees/export` (owner only, CSV export with formula-injection protection).
- [ ] **P2-06 · Build the `admin` module & `AuditLog` collection**
  - Files: new `apps/api/src/modules/admin/` (`model.ts`, `data.ts`, `service.ts`, `controller.ts`, `routes.ts`, `index.ts`)
  - Implement `AuditLog` model and helper invoked on admin actions, organizer approvals, event decisions, and refunds.
  - Endpoints (all protected by `authenticate` + `authorizeRoles('admin')`):
    - `GET /api/v1/admin/users` (list/search)
    - `PATCH /api/v1/admin/users/:id/status` (suspend/reactivate)
    - `GET /api/v1/admin/organizers/pending`
    - `POST /api/v1/admin/organizers/:id/decision` (approve/reject + optional Paystack subaccount creation + grant `'organizer'` role)
    - `GET /api/v1/admin/events` (filter by status)
    - `POST /api/v1/admin/events/:id/decision` (approve/reject/suspend + `reviewNote`)
    - `GET /api/v1/admin/orders`
    - `GET /api/v1/admin/audit-logs`
- [ ] **P2-07 · Add real-time Socket.IO, `/ready`, request IDs & rate limiting**
  - Files: `apps/api/src/index.ts`, `apps/api/src/app.ts`, `apps/api/package.json`
  - Install `express-rate-limit` and add rate limiting on `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`.
  - Add request ID middleware (`crypto.randomUUID()` / `x-request-id`) so `req.requestId` is populated on every log line.
  - Add `GET /ready` endpoint checking MongoDB + Redis connectivity (503 when unavailable).
  - Attach Socket.IO server to HTTP server with JWT auth on connection and rooms `event:{id}:organizer` for live sales & check-in counts.
  - Add basic NoSQL injection guard (reject keys starting with `$` or containing `.` in request body/query).
  - Serve `docs/openapi.yaml` via Swagger UI (e.g. `/api/docs`).
- [ ] **P2-08 · Fix `apps/api/src/seed.ts`**
  - Fix sample order `reservationExpiresAt` (10 min, not 10 hours), actually increment `sold` on the seeded ticket type, create matching `Ticket` documents so check-in/tickets pages work with seed data, and add a `seed:reset` script in `apps/api/package.json` if referenced in comments.

---

## P3 — Frontend Fixes & Complete UI Flows (`apps/web`)

Fix broken existing pages first, then build missing views from spec section 10.

- [ ] **P3-01 · Align React versions & install missing web dependencies**
  - Files: `apps/web/package.json`, `.eslintrc.js`, remove stray `apps/web/src/tsconfig.json`.
  - Align `react` / `react-dom` major version with `@types/react` / `@types/react-dom` (currently React 19.3.1 vs types 18.2.0).
  - Install `@eventflow/shared`, `zod`, `react-hook-form`, `@hookform/resolvers`, `socket.io-client`, and a mobile QR scanner lib (e.g. `html5-qrcode`).
- [ ] **P3-02 · Refactor API client & auth state management**
  - Files: `apps/web/src/lib/api.ts`, new auth context/store
  - Fix broken base URLs (`/api/v1/payments`, `/api/v1/checkin`, `/api/v1/refunds`, `/api/v1/analytics` do not exist).
  - Enable `withCredentials: true` for httpOnly refresh cookie.
  - Add 401 refresh-token interceptor with single-flight locking.
  - Store access token in memory instead of `localStorage` (per spec security checklist).
- [ ] **P3-03 · Fix existing broken pages & Navbar**
  - `Navbar.tsx`: Wire "Log in" and "Sign up" to `<Link>`, use `NavLink` for active styling, implement mobile drawer toggle, hide Dashboard/Check-in links when unauthorized.
  - `RegisterPage.tsx`: Stop saving `undefined` token/user; show email-verification confirmation screen.
  - `EventDetailPage.tsx`: Remove duplicate `<EventCard>`, add quantity state across ticket types, show live total (buyer pays subtotal only), wire checkout mutation to `POST /orders`, redirect to `/orders/:id/status` (or `/orders/:id/checkout`).
  - `TicketsPage.tsx`: Match actual API response shape, render proper attendee ticket card (with event info, code, status, QR code display, and PDF download button) instead of `<TicketCard ticketType={...} />`.
  - `CheckinPage.tsx`: Add event selector for assigned/owned events, call `POST /api/v1/events/:id/checkin`, add camera QR scanner, display detailed results (`success`, `already_used`, `invalid`, `wrong_event`, `cancelled`), and live scan stats.
  - `OrganizerDashboard.tsx`: Call `/api/v1/organizer/stats` (not `/analytics/organizer/stats`), fix relative bar heights (avoid hardcoded `/ 100000`), display gross / platform fee / refunds / net earnings, handle empty states.
  - `EventsPage.tsx`: Add date range filters, pagination controls, and debounced search.
- [ ] **P3-04 · Build missing public & attendee pages**
  - Verify Email (`/verify-email`)
  - Forgot Password (`/forgot-password`) & Reset Password (`/reset-password`)
  - Checkout & Payment Status page (`/orders/:id/status`) with reservation countdown timer, Paystack redirect button, polling / Socket.IO completion state
  - My Orders (`/orders` & `/orders/:id`) with refund request modal
  - Profile & Organizer Application (`/profile`)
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
