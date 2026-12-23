# EventFlow

**Event ticketing and management platform — Eventbrite for the Nigerian market with Paystack payments.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Overview

EventFlow is a full-stack event ticketing and management platform where organizers create events and sell tickets, attendees discover events and buy tickets, and staff validate tickets at the door. Admins oversee the platform.

It is a smaller, well-engineered Eventbrite for the Nigerian market, with Paystack payments — built as a modular monolith with transactional integrity at its core.

## 🎯 Key Features

### For Attendees

- Register, verify email, and log in
- Search events by keyword, city, category, and date
- Pick ticket types and quantities, see total before paying
- Pay with Paystack and receive tickets by email immediately
- View orders and download tickets as PDF with QR codes
- Request refunds where the event's refund policy allows

### For Organizers

- Apply for organizer status and get approved by admin
- Create events as drafts, add ticket types with price, quantity, and sale windows
- Publish events (auto-publish for trusted organizers, admin approval for new organizers)
- See live sales, revenue, and attendee lists
- Export attendees to CSV
- Invite staff for door check-in
- Cancel events (triggers refunds for all paid orders)
- Issue refunds for single orders

### For Staff (Check-in Team)

- Scan QR codes and instantly see: valid, already used, wrong event, or invalid
- Search attendees by name or email as fallback
- Scan only for assigned events

### For Admins

- Approve, reject, or suspend organizers and events
- View all orders and payments, investigate disputes
- See platform-wide analytics

## 🏗️ Architecture

EventFlow is a **modular monolith** — one deployable API, one web app, and one worker process using the same codebase.

```
Browser (React SPA) ──▶ Express API ──▶ MongoDB (replica set)
                      ▲         │
                      │         ▼
                  Socket.io   Redis ──▶ BullMQ Worker ──▶ Email provider
                      │                                              ▲
                      └──────────── Paystack ◄───────────────────────┘
                                          (webhooks)
```

### Technology Stack

| Layer         | Choice                                                          |
| ------------- | --------------------------------------------------------------- |
| Frontend      | React, Vite, TypeScript, Tailwind, React Router, TanStack Query |
| Backend       | Node.js, Express, TypeScript, Mongoose                          |
| Validation    | Zod (shared between web and API)                                |
| Database      | MongoDB (replica set required for transactions)                 |
| Auth          | JWT access token + rotating refresh token (httpOnly cookie)     |
| Payments      | Paystack                                                        |
| Queue & Cache | BullMQ + Redis                                                  |
| Real-time     | Socket.IO                                                       |
| Files         | Cloudinary                                                      |
| Email         | Resend / Brevo (behind an interface)                            |
| QR & PDF      | qrcode + pdfkit                                                 |
| Logging       | Pino (structured JSON with request IDs)                         |
| Testing       | Jest, Supertest, mongodb-memory-server, Playwright              |

## 📁 Repository Structure

```
eventflow/
  apps/
    api/        Express API, worker entry, modules/
    web/        React SPA (Vite)
  packages/
    shared/     Zod schemas, TypeScript types, constants
  docs/         Architecture, ADRs, API spec, test plan
  README.md
```

### Backend Modules

Each module owns its routes, controller, service, model, validation, and tests:

- **auth** — Registration, login, refresh rotation, password reset
- **users** — Profile management, organizer application
- **organizers** — Organizer application management
- **events** — Event CRUD, publish flow, ticket types
- **ticket-types** — Ticket type management
- **inventory** — Stock reservation and release
- **orders** — Order creation, expiry, cancellation
- **payments** — Paystack init, webhook, verification
- **tickets** — Ticket issuance, QR codes, PDF generation
- **checkin** — Atomic ticket validation, check-in logs
- **refunds** — Refund requests, decisions, Paystack refunds
- **notifications** — Email queue (optional in v1)
- **analytics** — Sales and check-in dashboards
- **admin** — User management, event approvals, audit logs

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- MongoDB (replica set required for transactions — Atlas free tier works)
- Redis

### Local Development

```bash
# Clone the repository
git clone https://github.com/yourusername/eventflow.git
cd eventflow

# Install dependencies
npm install

# Copy environment variables
cp apps/api/.env.example apps/api/.env
# Edit .env with your values

# Start MongoDB (replica set required for transactions)
# Option A: Local MongoDB
mongod --dbpath /data/db --replSet rs0 --bind_ip 127.0.0.1 --port 27017
mongosh --eval "rs.initiate({_id: 'rs0', members: [{_id: 0, host: '127.0.0.1:27017'}]})"

# Option B: Use Docker Compose
docker-compose up -d mongodb redis

# Seed the database (creates admin, organizer, events, orders)
npm run seed -w apps/api

# Start the API
npm run dev -w apps/api
```

The API will be available at `http://localhost:4000`.

### API Endpoints

| Method  | Path                           | Access    | Description               |
| ------- | ------------------------------ | --------- | ------------------------- |
| `POST`  | `/api/v1/auth/register`        | Public    | Create account            |
| `POST`  | `/api/v1/auth/login`           | Public    | Login                     |
| `POST`  | `/api/v1/auth/verify-email`    | Public    | Verify email              |
| `POST`  | `/api/v1/auth/refresh`         | Cookie    | Rotate refresh token      |
| `POST`  | `/api/v1/auth/logout`          | Auth      | Revoke token family       |
| `POST`  | `/api/v1/auth/forgot-password` | Public    | Reset email               |
| `POST`  | `/api/v1/auth/reset-password`  | Public    | Reset password            |
| `GET`   | `/api/v1/me`                   | Auth      | Current user              |
| `PATCH` | `/api/v1/me`                   | Auth      | Update profile            |
| `POST`  | `/api/v1/organizers/apply`     | Attendee  | Apply to become organizer |
| `GET`   | `/api/v1/events`               | Public    | Search events             |
| `GET`   | `/api/v1/events/:slug`         | Public    | Event detail              |
| `POST`  | `/api/v1/events`               | Organizer | Create event              |
| `POST`  | `/api/v1/events/:id/submit`    | Organizer | Submit/publish            |
| `POST`  | `/api/v1/events/:id/cancel`    | Organizer | Cancel event              |
| `POST`  | `/api/v1/orders`               | Attendee  | Reserve tickets           |
| `POST`  | `/api/v1/orders/:id/pay`       | Attendee  | Initialize Paystack       |
| `POST`  | `/webhooks/paystack`           | Paystack  | Payment webhook           |
| `POST`  | `/api/v1/events/:id/checkin`   | Staff     | Validate ticket           |
| `GET`   | `/api/v1/events/:id/stats`     | Organizer | Event stats               |
| `GET`   | `/api/v1/organizer/stats`      | Organizer | Overview stats            |
| `GET`   | `/api/v1/admin/stats`          | Admin     | Platform stats            |
| `GET`   | `/api/v1/health`               | Public    | Health check              |
| `GET`   | `/api/v1/ready`                | Public    | Readiness check           |

## 📊 Architecture Decision Records (ADRs)

| ADR                                                  | Title                                |
| ---------------------------------------------------- | ------------------------------------ |
| [ADR-001](docs/adr/001-modular-monolith.md)          | Modular Monolith Architecture        |
| [ADR-002](docs/adr/002-mongodb-replica-set.md)       | MongoDB Replica Set for Transactions |
| [ADR-003](docs/adr/003-paystack-payment-provider.md) | Paystack Payment Provider            |
| [ADR-004](docs/adr/004-inventory-reservation.md)     | Inventory Reservation Strategy       |
| [ADR-005](docs/adr/005-jwt-tokens.md)                | JWT Access + Rotating Refresh Tokens |

## 🧪 Testing

| Level       | Tooling                                | Focus                                                 |
| ----------- | -------------------------------------- | ----------------------------------------------------- |
| Unit        | Jest                                   | Services, pricing, refund policy, QR signing          |
| Integration | Jest, Supertest, mongodb-memory-server | Every endpoint, auth, RBAC, reservations, webhooks    |
| Concurrency | Jest scripts                           | 50 parallel purchases vs 10 tickets → exactly 10 sold |
| E2E         | Playwright                             | Register → buy → ticket → organizer → check-in        |
| Manual      | Paystack test mode                     | Real redirect + webhook round-trip                    |

### Run Tests

```bash
# All tests
npm test

# Shared package tests
npm run test -w packages/shared

# API tests
npm run test -w apps/api
```

### Must-Have Test Cases

1. **Oversell race**: 50 parallel purchases vs 10 tickets → exactly 10 sold
2. **Duplicate webhook**: Paystack webhook arrives twice → fulfilled once
3. **Webhook before redirect**: Webhook arrives before client redirect → order fulfilled
4. **Expired reservation + late payment**: Reservation expired, late payment arrives → refund issued
5. **Double scan**: Same ticket scanned twice → second returns "already_used"
6. **Forged QR**: Forged QR payload → rejected before DB lookup
7. **Cross-organizer access**: Organizer A accesses Organizer B's event → 403
8. **Refund of used ticket**: Refund for used ticket → rejected
9. **Event cancellation fan-out**: Cancel event → refund jobs for all paid orders
10. **Refund policies**: none/full_until/organizer_discretion enforced

## 📖 API Documentation

OpenAPI 3 specification: [docs/openapi.yaml](docs/openapi.yaml)

## 📋 Test Plan

See [docs/TEST_PLAN.md](docs/TEST_PLAN.md) for the complete test strategy and must-have test cases.

## 🚀 Deployment

### Docker Compose (Recommended)

```bash
# Copy environment file
cp apps/api/.env.example apps/api/.env
# Edit .env with your values

# Start all services
docker-compose up -d
```

The API will be available at `http://localhost:4000`.

### Manual Deployment

1. Provision a server with MongoDB (replica set) and Redis
2. Copy the repository to the server
3. Install dependencies: `npm ci --omit=dev`
4. Build: `npm run build -w apps/api`
5. Set environment variables
6. Start: `npm run start -w apps/api`
7. Set up Nginx with HTTPS

## 📈 Portfolio Deliverables

- [x] Professional README with live demo link, feature list, and tech stack
- [x] Architecture diagram (from docs/ sections 6 and 7)
- [x] ER diagram (from docs/ section 7)
- [x] API documentation (OpenAPI 3: docs/openapi.yaml)
- [ ] Screenshots and 2-3 minute demo video (buy, check-in, refund)
- [x] Test plan and coverage report (docs/TEST_PLAN.md)
- [x] ADRs explaining key decisions (docs/adr/)
- [ ] Docker, CI/CD workflow, and infrastructure documentation

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'feat: amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

All PRs require passing tests and lint checks.

---

**EventFlow** — Built for the Nigerian market, engineered for transactional integrity.
