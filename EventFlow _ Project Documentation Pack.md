# EventFlow — Project Documentation Pack

_Event ticketing and management platform · Version 1.0 · Developer-first build, DevOps after launch_

## 1. Project Overview

**EventFlow** is a full-stack platform where organizers create events and sell tickets, attendees discover events and buy tickets, and staff validate tickets at the door. Admins oversee the platform. It is a smaller, well-engineered Eventbrite for the Nigerian market, with Paystack payments.

**Goals**

- Ship a working, deployed MVP that handles real money flows correctly.
- Demonstrate transactional integrity: no overselling, reliable webhooks, no double check-in.
- Be clean, typed and tested enough to serve as a flagship portfolio project.
- Be structured so DevOps (Docker, CI/CD, IaC, monitoring) can be added after launch without refactoring.

**Non-goals for v1**

- Native mobile apps (web is responsive; the scanner works in a mobile browser).
- Multi-currency (NGN only).
- Seat maps / assigned seating.
- Microservices (a modular monolith is the architecture).
- Automated organizer payouts beyond Paystack split payments (see Open Decisions).

## 2. Users and Roles

| Role      | Description                                | Key permissions                                                                                                     |
| --------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Guest     | Unauthenticated visitor                    | Browse and search published events, view event pages                                                                |
| Attendee  | Registered customer                        | Buy tickets, view and download tickets, request refunds, manage profile                                             |
| Organizer | Approved event creator                     | Create and manage own events, ticket types, view sales and attendees, invite staff, process refunds                 |
| Staff     | Door/check-in team invited by an organizer | Scan and validate tickets for assigned events only                                                                  |
| Admin     | Platform operator                          | Manage users and organizers, approve or suspend events, view all transactions, resolve disputes, platform analytics |

A user can be both an attendee and an organizer. Roles are stored on the user; staff access is scoped per event.

## 3. User Stories (MVP)

**Attendee**

- As an attendee, I can register, verify my email and log in so my tickets are tied to my account.
- As an attendee, I can search events by keyword and filter by city, category and date.
- As an attendee, I can pick ticket types and quantities and see the total before paying.
- As an attendee, I can pay with Paystack and receive my tickets by email immediately after payment.
- As an attendee, I can see all my orders and download each ticket as a PDF with a QR code.
- As an attendee, I can request a refund where the event’s refund policy allows it.

**Organizer**

- As an organizer, I can apply for organizer status and get approved by an admin.
- As an organizer, I can create an event as a draft, add ticket types with price, quantity and sale window, and publish it.
- As an organizer, I can see live sales, revenue and attendee lists, and export attendees to CSV.
- As an organizer, I can invite staff and scan tickets at the door.
- As an organizer, I can cancel an event, which triggers refunds for all paid orders.
- As an organizer, I can issue a refund for a single order.

**Staff**

- As staff, I can scan a QR code and instantly see valid, already used, wrong event or invalid.
- As staff, I can search an attendee by name or email as a fallback when a QR fails.

**Admin**

- As an admin, I can approve, reject or suspend organizers and events.
- As an admin, I can view all orders and payments and investigate disputes.
- As an admin, I can see platform-wide analytics.

## 4. Functional Requirements

### 4.1 Authentication and accounts

- Email and password registration with email verification.
- Login returns a short-lived access token (15 min) and a rotating refresh token (7 days) in an httpOnly, secure cookie.
- Refresh token rotation with reuse detection (a reused token revokes the whole token family).
- Password reset by emailed one-time link (expires in 30 min).
- Rate limiting on login, register and reset endpoints.

### 4.2 Event management

- Event states: **draft → pending\_review → published → ended**, plus **cancelled** and **suspended**.
- Fields: title, description, category, cover image, venue (name, address, city, coordinates optional), start and end time, timezone (default Africa/Lagos), refund policy, capacity, status.
- Ticket types per event: name, description, price (kobo, 0 for free), quantity, per-order maximum, sale start and end, visibility.
- Publishing may require admin approval (configurable: auto-publish for trusted organizers).

### 4.3 Discovery

- Paginated event listing with text search, city, category and date range filters, sorted by date.
- Event detail page with live ticket availability and a “sold out” state.
- Only published, future events appear publicly.

### 4.4 Checkout and orders

- Select ticket types and quantities; the system **reserves** inventory for 10 minutes.
- The buyer pays the ticket price only: the order total equals the ticket subtotal. The platform fee is deducted from the organizer’s earnings, not added at checkout.
- Paystack payment initialised server-side; the client is redirected to Paystack and returned to a status page.
- Order states: **pending → paid → (partially\_refunded | refunded)**, plus **expired** and **failed**.
- Free events skip payment and issue tickets immediately.
- Tickets are issued only after a verified successful payment.

### 4.5 Tickets and check-in

- One ticket record per unit purchased, each with a unique code and signed QR payload.
- Ticket states: **valid → used**, or **cancelled** / **refunded**.
- Check-in is atomic: a ticket can be validated exactly once.
- Staff scan view works on mobile browsers using the device camera, with manual code entry as a fallback.
- Every scan attempt (success or failure) is logged.

### 4.6 Refunds and cancellations

- Refund policy per event: none, full until X days before the event, or organizer discretion.
- Attendee submits a request; the organizer approves or rejects; approval triggers a Paystack refund and cancels the tickets.
- Cancelling an event queues refunds for every paid order.

### 4.7 Notifications

- Emails: verification, password reset, order confirmation with tickets, refund updates, event cancellation, organizer approval result.
- Sent through a background queue with retries.
- In-app real-time updates for organizers: new sale, live check-in count.

### 4.8 Dashboards

- **Organizer:** gross sales, platform fee, net earnings, tickets sold per type, sales over time, check-in progress, attendee list and CSV export.
- **Admin:** users, organizers pending approval, events pending review, transactions, platform revenue (fees), disputes.

## 5. Non-Functional Requirements

| Area            | Requirement                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Correctness     | Zero overselling under concurrent purchases; exactly-once ticket issuance per paid order; exactly-once check-in     |
| Security        | OWASP Top 10 coverage, hashed passwords (argon2 or bcrypt), input validation on every endpoint, RBAC on every route |
| Performance     | Event list and detail p95 under 300 ms at 50 concurrent users on a small instance                                   |
| Reliability     | Webhook handlers idempotent; background jobs retried with backoff; no lost payments                                 |
| Maintainability | TypeScript strict mode, shared validation schemas, lint and format enforced, 70%+ coverage on business logic        |
| Observability   | Structured JSON logs with request IDs from day one; health endpoints                                                |
| Accessibility   | Keyboard navigable, semantic HTML, WCAG AA contrast                                                                 |
| Portability     | Config only through environment variables; stateless API                                                            |

## 6. System Architecture

**Style:** modular monolith. One deployable API, one deployable web app, one worker process using the same codebase as the API.

```mermaid
flowchart LR
  Browser[React SPA] -->|HTTPS REST| API[Express API]
  Browser <-->|WebSocket| API
  API --> DB[(MongoDB replica set)]
  API --> Redis[(Redis)]
  Redis --> Worker[BullMQ Worker]
  Worker --> DB
  Worker --> Email[Email provider]
  API --> Paystack[Paystack API]
  Paystack -->|Webhooks| API
  API --> Cloudinary[Cloudinary]
```

**Backend modules** (each owns its routes, controller, service, model, validation and tests): auth, users, organizers, events, ticket-types, inventory, orders, payments, tickets, checkin, refunds, notifications, analytics, admin.

**Layering rule:** routes → controllers (HTTP only) → services (business logic) → models (data access). Services never touch `req` or `res`. Modules talk to each other through service functions, never through each other’s models.

**Technology stack**

| Layer           | Choice                                                                           |
| --------------- | -------------------------------------------------------------------------------- |
| Frontend        | React, Vite, TypeScript, Tailwind, React Router, TanStack Query, React Hook Form |
| Backend         | Node.js, Express, TypeScript, Mongoose                                           |
| Validation      | Zod, with schemas shared between web and API                                     |
| Database        | MongoDB (replica set required for transactions; Atlas free tier works)           |
| Auth            | JWT access token plus rotating refresh token                                     |
| Payments        | Paystack                                                                         |
| Queue and cache | BullMQ and Redis                                                                 |
| Real-time       | Socket.IO                                                                        |
| Files           | Cloudinary (event images)                                                        |
| Email           | Transactional provider such as Resend or Brevo, behind an interface              |
| QR and PDF      | `qrcode` and `pdfkit`                                                            |
| Logging         | Pino                                                                             |
| Testing         | Jest, Supertest, mongodb-memory-server (replica set mode), Playwright            |

## 7. Data Model

All money is stored as **integers in kobo**. All timestamps are UTC. Every collection has `createdAt` and `updatedAt`.

### users

`_id`, `name`, `email` (unique, lowercased), `passwordHash`, `roles[]` (attendee, organizer, admin), `emailVerified`, `organizerProfile` { businessName, phone, status: none | pending | approved | rejected | suspended, approvedBy, approvedAt, paystackSubaccountCode }, `status` (active | suspended).

### refreshTokens

`_id`, `userId`, `tokenHash`, `familyId`, `expiresAt`, `revokedAt`, `replacedBy`, `userAgent`, `ip`.

### events

`_id`, `organizerId`, `title`, `slug` (unique), `description`, `category`, `coverImage`, `venue` { name, address, city, geo }, `startsAt`, `endsAt`, `timezone`, `status`, `refundPolicy` { type, daysBeforeEvent }, `staffIds[]`, `reviewNote`, `publishedAt`, `cancelledAt`.

Indexes: text index on title and description; `{status, startsAt}`; `{city, startsAt}`; `{category, startsAt}`; `{organizerId}`.

### ticketTypes

`_id`, `eventId`, `name`, `description`, `priceKobo`, `capacity`, `sold`, `reserved`, `maxPerOrder`, `saleStartsAt`, `saleEndsAt`, `isHidden`.

Invariant: `sold + reserved <= capacity` at all times. Index: `{eventId}`.

### orders

`_id`, `orderNumber` (human readable, unique), `userId`, `eventId`, `items[]` { ticketTypeId, name, unitPriceKobo, quantity }, `subtotalKobo`, `platformFeeKobo`, `totalKobo`, `status`, `reservationExpiresAt`, `paystackReference` (unique), `paidAt`, `buyerEmail`.

Indexes: `{userId, createdAt}`, `{eventId, status}`, `{status, reservationExpiresAt}` (for the expiry sweep).

### tickets

`_id`, `orderId`, `eventId`, `ticketTypeId`, `ownerId`, `code` (unique, short), `status` (valid | used | cancelled | refunded), `usedAt`, `usedBy`, `holderName` (optional).

Indexes: `{code}` unique, `{eventId, status}`, `{orderId}`.

### payments

`_id`, `orderId`, `provider` (paystack), `reference` (unique), `amountKobo`, `status` (initialized | success | failed), `rawVerifyResponse`, `paidAt`.

### refunds

`_id`, `orderId`, `ticketIds[]`, `amountKobo`, `reason`, `requestedBy`, `status` (requested | approved | rejected | processing | completed | failed), `decidedBy`, `providerRefundId`.

### webhookEvents

`_id`, `provider`, `eventId` or composite key (unique), `type`, `payload`, `processedAt`, `status`. Used for idempotency and debugging.

### checkinLogs

`_id`, `eventId`, `ticketId` (nullable), `scannedBy`, `result` (success | already\_used | invalid | wrong\_event | cancelled), `scannedAt`.

### auditLogs

`_id`, `actorId`, `action`, `entityType`, `entityId`, `before`, `after`, `ip`. Written for admin actions, refunds, event status changes and organizer approvals.

### notifications (optional in v1)

`_id`, `userId`, `type`, `payload`, `readAt`.

## 8. Critical Flows and Engineering Decisions

These are the parts that make the project portfolio-worthy. Build and test them deliberately.

### 8.1 Preventing overselling (inventory reservation)

Use an **atomic conditional update** on the ticket type, so the database enforces the limit:

```js
TicketType.findOneAndUpdate(
  { _id, $expr: { $lte: [{ $add: ['$sold', '$reserved', qty] }, '$capacity'] } },
  { $inc: { reserved: qty } },
);
```

If it returns null, there is not enough stock. Multi-ticket-type orders use a MongoDB transaction so either all reservations succeed or none do.

Lifecycle:

1. **Reserve:** create a `pending` order with `reservationExpiresAt = now + 10 min` and increment `reserved`.
2. **Pay success:** in a transaction, move `reserved → sold`, mark the order paid, issue tickets.
3. **Expire or fail:** release `reserved`, mark the order expired. Handled by a BullMQ delayed job per order, plus a periodic sweep as a safety net.

The release operation must be idempotent: only release if the order is still `pending`.

### 8.2 Payment flow with Paystack

1. Client calls `POST /orders`, which reserves stock and returns the order.
2. Client calls `POST /orders/:id/pay`; the server initialises a Paystack transaction with a unique reference, the amount in kobo, the organizer’s subaccount and the platform fee (sent as Paystack’s transaction\_charge), and returns the authorization URL.
3. User pays on Paystack and is redirected to `/orders/:id/status`.
4. Paystack calls `POST /webhooks/paystack`. The server:
   - verifies the `x-paystack-signature` header (HMAC SHA512 of the raw body with the secret key), which requires the **raw body** to be captured before JSON parsing;
   - records the event in `webhookEvents` (unique key makes replays harmless);
   - calls Paystack’s verify endpoint to confirm status and amount;
   - checks the amount matches the order total;
   - fulfils the order in a transaction (idempotent: skip if already paid).
5. The status page polls (or listens by Socket.IO) until the order is paid.

Edge cases to handle and test: webhook arrives before the redirect; webhook arrives twice; payment succeeds after reservation expired (re-check stock; if unavailable, auto-refund); amount mismatch; user abandons payment.

### 8.3 Ticket generation and QR codes

- Each ticket has a random, unguessable `code`.
- QR payload is `ticketId.code.signature`, where the signature is an HMAC of the ticket ID and event ID using a server secret. This lets the scanner reject forged codes before touching the database.
- PDF tickets are generated on demand and cached in storage; the email contains a link or attachment.

### 8.4 Exactly-once check-in

```js
Ticket.findOneAndUpdate(
  { code, eventId, status: 'valid' },
  { $set: { status: 'used', usedAt: now, usedBy: staffId } },
);
```

If null, look up why (already used, wrong event, cancelled, not found) and return a precise result. Log every attempt.

### 8.5 Refunds and event cancellation

- Refund approval creates a `refunds` record, calls the Paystack refund API through a background job, and cancels the affected tickets only when the refund is accepted.
- Event cancellation fans out one refund job per paid order. Jobs are idempotent and retried with backoff; failures surface in the admin dashboard.
- Used tickets are not refundable.

### 8.6 Authorization

- Middleware order: authenticate → authorize role → authorize resource ownership (for example, organizer owns this event; staff is assigned to this event).
- Ownership checks live in services, not only in routes, so they cannot be skipped.

### 8.7 Real-time

- Socket.IO rooms per event: `event:{id}:organizer` receives new-sale and check-in-count updates.
- Sockets authenticate with the access token on connection.
- Real-time is an enhancement only: every screen must work correctly with plain REST refresh.

## 9. API Specification (v1)

Base path `/api/v1`. JSON responses use a consistent envelope: `{ data, meta? }` on success and `{ error: { code, message, details? } }` on failure. Lists are paginated with `page` and `limit`.

### Auth

| Method | Path                  | Access | Purpose              |
| ------ | --------------------- | ------ | -------------------- |
| POST   | /auth/register        | Public | Create account       |
| POST   | /auth/verify-email    | Public | Verify email token   |
| POST   | /auth/login           | Public | Login                |
| POST   | /auth/refresh         | Cookie | Rotate refresh token |
| POST   | /auth/logout          | Auth   | Revoke token family  |
| POST   | /auth/forgot-password | Public | Send reset email     |
| POST   | /auth/reset-password  | Public | Set new password     |

### Users and organizers

| Method | Path              | Access   | Purpose                      |
| ------ | ----------------- | -------- | ---------------------------- |
| GET    | /me               | Auth     | Current user                 |
| PATCH  | /me               | Auth     | Update profile               |
| POST   | /organizers/apply | Attendee | Apply to become an organizer |

### Events (public and organizer)

| Method | Path                             | Access    | Purpose                            |
| ------ | -------------------------------- | --------- | ---------------------------------- |
| GET    | /events                          | Public    | Search and filter published events |
| GET    | /events/:slug                    | Public    | Event detail with availability     |
| POST   | /events                          | Organizer | Create draft event                 |
| PATCH  | /events/:id                      | Owner     | Update event                       |
| POST   | /events/:id/submit               | Owner     | Submit for review or publish       |
| POST   | /events/:id/cancel               | Owner     | Cancel event and queue refunds     |
| POST   | /events/:id/image                | Owner     | Upload cover image                 |
| POST   | /events/:id/ticket-types         | Owner     | Add ticket type                    |
| PATCH  | /events/:id/ticket-types/:typeId | Owner     | Update ticket type                 |
| DELETE | /events/:id/ticket-types/:typeId | Owner     | Remove (only if none sold)         |
| POST   | /events/:id/staff                | Owner     | Invite staff                       |

### Orders and payments

| Method | Path               | Access   | Purpose                                  |
| ------ | ------------------ | -------- | ---------------------------------------- |
| POST   | /orders            | Attendee | Reserve tickets and create pending order |
| GET    | /orders            | Attendee | My orders                                |
| GET    | /orders/:id        | Owner    | Order detail and status                  |
| POST   | /orders/:id/pay    | Owner    | Initialise Paystack payment              |
| POST   | /orders/:id/cancel | Owner    | Cancel a pending order and release stock |
| POST   | /webhooks/paystack | Paystack | Payment events (signature verified)      |

### Tickets and check-in

| Method | Path                         | Access       | Purpose                                 |
| ------ | ---------------------------- | ------------ | --------------------------------------- |
| GET    | /tickets                     | Attendee     | My tickets                              |
| GET    | /tickets/:id/pdf             | Owner        | Download ticket PDF                     |
| POST   | /events/:id/checkin          | Staff, Owner | Validate a ticket by QR payload or code |
| GET    | /events/:id/attendees        | Owner, Staff | Attendee list with search               |
| GET    | /events/:id/attendees/export | Owner        | CSV export                              |

### Refunds

| Method | Path                          | Access   | Purpose           |
| ------ | ----------------------------- | -------- | ----------------- |
| POST   | /orders/:id/refund-requests   | Attendee | Request refund    |
| GET    | /events/:id/refund-requests   | Owner    | List requests     |
| POST   | /refund-requests/:id/decision | Owner    | Approve or reject |

### Analytics

| Method | Path              | Access    | Purpose                   |
| ------ | ----------------- | --------- | ------------------------- |
| GET    | /events/:id/stats | Owner     | Sales, revenue, check-ins |
| GET    | /organizer/stats  | Organizer | Overview across events    |
| GET    | /admin/stats      | Admin     | Platform overview         |

### Admin

| Method | Path                           | Access | Purpose                      |
| ------ | ------------------------------ | ------ | ---------------------------- |
| GET    | /admin/users                   | Admin  | List and search users        |
| PATCH  | /admin/users/:id/status        | Admin  | Suspend or reactivate        |
| GET    | /admin/organizers/pending      | Admin  | Applications                 |
| POST   | /admin/organizers/:id/decision | Admin  | Approve or reject            |
| GET    | /admin/events                  | Admin  | All events, filter by status |
| POST   | /admin/events/:id/decision     | Admin  | Approve, reject or suspend   |
| GET    | /admin/orders                  | Admin  | All orders                   |
| GET    | /admin/audit-logs              | Admin  | Audit trail                  |

### Operational

| Method | Path    | Purpose                              |
| ------ | ------- | ------------------------------------ |
| GET    | /health | Liveness                             |
| GET    | /ready  | Readiness (checks MongoDB and Redis) |

A full OpenAPI 3 file (`openapi.yaml`) will be generated in Phase 4 and served with Swagger UI.

## 10. Frontend Specification

**Public**

- Home: featured and upcoming events, search bar.
- Events listing with filters and pagination.
- Event detail with ticket selector.
- Login, register, verify email, forgot and reset password.

**Attendee**

- Checkout and payment status page (with expiry countdown).
- My orders and order detail.
- My tickets with QR display and PDF download.
- Profile and organizer application.

**Organizer**

- Dashboard overview.
- Create and edit event wizard: details → tickets → preview and publish.
- Event management: sales, attendees, refund requests, staff.
- Check-in scanner view (mobile-first).

**Admin**

- Overview, user management, organizer approvals, event reviews, transactions, audit log.

**Frontend conventions**

- Feature-based folders. Server state in TanStack Query, minimal client state.
- Forms validated with the shared Zod schemas.
- Route guards by role. Loading, empty and error states on every data view.
- Mobile-first layouts; the scanner and checkout pages must be excellent on a phone.

## 11. Security Checklist

- Password hashing with argon2 or bcrypt, minimum password policy, breach-safe error messages.
- Access token in memory, refresh token in httpOnly secure SameSite cookie.
- Helmet, strict CORS allowlist, rate limiting, request body size limits.
- Zod validation for body, query and params on every route.
- NoSQL injection protection (reject operator keys in input, never pass raw query objects).
- Webhook signature verification and server-side payment verification; never trust client-reported payment success.
- Secrets only in environment variables; `.env` never committed; env validated at boot.
- Image uploads restricted by type and size.
- Audit logging for privileged actions.
- Dependency audit in the test workflow.

## 12. Testing Strategy

| Level       | Tooling                                              | Focus                                                                                                    |
| ----------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Unit        | Jest                                                 | Services, pricing and fee calculation, refund policy rules, QR signing                                   |
| Integration | Jest, Supertest, mongodb-memory-server (replica set) | Every endpoint, auth and RBAC, reservations, webhook handling                                            |
| Concurrency | Jest scripts                                         | 50 parallel purchases against 10 remaining tickets must result in exactly 10 sold                        |
| End-to-end  | Playwright                                           | Register, find event, buy with mocked Paystack, view ticket; organizer creates event; staff scans ticket |
| Manual      | Paystack test mode                                   | Real redirect and webhook round-trip                                                                     |

**Must-have test cases:** oversell race, duplicate webhook, webhook before redirect, expired reservation then late payment, double scan, forged QR, cross-organizer access attempt, refund of a used ticket, event cancellation fan-out.

For QA positioning, keep a `TEST_PLAN.md` and a bug log in the repo with test cases mapped to requirements.

## 13. Repository and Code Conventions

```
eventflow/
  apps/
    api/        Express app, worker entry, modules/
    web/        React app
  packages/
    shared/     Zod schemas, types, constants
  docs/         Architecture, ADRs, API spec, test plan
  README.md
```

- npm workspaces monorepo; TypeScript strict across all packages.
- ESLint, Prettier, Husky pre-commit with lint-staged.
- Conventional Commits; short-lived feature branches; PRs even when working solo (keeps history reviewable).
- Architecture Decision Records in `docs/adr/` for choices such as reservation strategy and token design.
- Environment variables documented in `.env.example` and validated with Zod at startup.
- Seed script creates an admin, sample organizer, events and orders for demos and tests.

## 14. DevOps-Readiness (build now, automate later)

No DevOps tooling is built in the developer phase, but these habits make it easy later:

- Twelve-factor configuration through environment variables only.
- Stateless API (no in-process sessions or local file storage).
- API and worker start from separate entry points.
- `/health` and `/ready` endpoints.
- Structured JSON logs with request and correlation IDs.
- Database indexes and seed scripts defined in code.
- Graceful shutdown handlers.

**Post-launch DevOps backlog:** Dockerfiles and Compose, GitHub Actions CI/CD, deployment to a cloud server with Nginx and HTTPS, staging environment, Terraform, Prometheus and Grafana, centralized logging, backups with restore tests, and eventually Kubernetes.

## 15. Delivery Roadmap

Durations in the table are calendar estimates at 15 to 20 focused hours per week.

| Phase         | Scope                                                                                                       | Exit criteria                                     | Estimate    |
| ------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ----------- |
| 0. Setup      | Monorepo, tooling, env validation, MongoDB replica set, CI-free local workflow, base Express and React apps | App boots; lint, test and type-check scripts pass | 3 to 4 days |
| 1. Auth       | Register, verify, login, refresh rotation, reset, RBAC middleware                                           | Auth integration tests green                      | 1 week      |
| 2. Events     | Organizer application, event and ticket-type CRUD, image upload, publish flow, public search                | Organizer can publish; public can browse          | 1.5 weeks   |
| 3. Checkout   | Inventory reservation, orders, expiry jobs, fee calculation                                                 | Concurrency test passes                           | 1.5 weeks   |
| 4. Payments   | Paystack init, webhook, verify, ticket issuance, emails, QR and PDF                                         | End-to-end purchase in test mode                  | 1.5 weeks   |
| 5. Check-in   | Scanner, atomic validation, logs, attendee list and CSV                                                     | Double-scan test passes                           | 1 week      |
| 6. Refunds    | Policies, requests, decisions, cancellation fan-out                                                         | Refund tests pass                                 | 1 week      |
| 7. Dashboards | Organizer and admin analytics, Socket.IO updates                                                            | Dashboards accurate against seed data             | 1 week      |
| 8. Hardening  | Security review, performance pass, a11y, E2E suite, error handling                                          | Checklists complete                               | 1 week      |
| 9. Launch     | Manual deployment to a host, production Paystack, README, demo video, screenshots                           | Live URL and complete portfolio docs              | 3 to 5 days |

In total, about 10 to 12 weeks at 15 to 20 hours a week, or about 8 to 10 weeks at 20 to 24 hours a week. The MVP cut line, if time is tight, is phases 0 to 5 plus a basic organizer dashboard; refunds and admin analytics can follow.

## 16. Definition of Done (per feature)

- Code reviewed (self-review via PR) and merged.
- Types, lint and tests pass.
- Unit and integration tests cover the main path and key failure paths.
- Validation and authorization in place.
- API documented.
- UI handles loading, empty and error states.
- Added to the changelog if user-visible.

## 17. Portfolio Deliverables

- Professional README with live demo link, feature list and tech stack.
- Architecture diagram and ER diagram (from sections 6 and 7).
- API documentation (OpenAPI and Swagger UI).
- Screenshots and a 2 to 3 minute demo video covering buy, check-in and refund.
- Test plan, coverage report and notes on the concurrency tests.
- ADRs explaining the key decisions.
- Later: Docker, CI/CD workflow and infrastructure documentation.

## 18. Assumptions and Open Decisions

Defaults used in this pack unless you change them:

1. **Currency and market:** NGN only, Nigeria-first, Paystack only.
2. **Fees:** the buyer pays the ticket price only, with no added service fee. The platform fee (default 5% plus a flat amount, configurable) is deducted from the organizer’s earnings and shown to the organizer as gross sales, fee and net earnings.
3. **Organizer payouts:** Paystack split payments with organizer subaccounts, so funds are split at payment time. This keeps payouts out of v1 scope. A subaccount is created for each organizer when an admin approves them.
4. **Event approval:** new organizers need admin approval of each event; approved organizers can auto-publish.
5. **Free events:** supported, with no payment step.
6. **Ticket transfer or resale:** out of scope for v1.
7. **Reservation window:** 10 minutes.
8. **Hosting for launch:** a low-cost VPS or PaaS, chosen at Phase 9.
9. **Email provider:** chosen at Phase 4 behind a provider interface.

Decisions to confirm before Phase 3: fee rate, who bears Paystack’s processing fee, refund defaults, and whether organizers must submit a business verification document.
