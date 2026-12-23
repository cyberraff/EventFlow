# EventFlow Test Plan

## Overview

This document describes the test strategy for EventFlow, an event ticketing and management platform.

## Test Levels

| Level       | Tooling                                              | Focus                                                                                                    |
| ----------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Unit        | Jest                                                 | Services, pricing and fee calculation, refund policy rules, QR signing                                   |
| Integration | Jest, Supertest, mongodb-memory-server (replica set) | Every endpoint, auth and RBAC, reservations, webhook handling                                            |
| Concurrency | Jest scripts                                         | 50 parallel purchases against 10 remaining tickets must result in exactly 10 sold                        |
| End-to-end  | Playwright                                           | Register, find event, buy with mocked Paystack, view ticket; organizer creates event; staff scans ticket |
| Manual      | Paystack test mode                                   | Real redirect and webhook round-trip                                                                     |

## Must-Have Test Cases

### 1. Oversell Race (Concurrency)

**Critical.** 50 parallel purchases against 10 remaining tickets must result in exactly 10 sold. No overselling.

### 2. Duplicate Webhook

Paystack webhook arrives twice for the same payment. Order should be fulfilled exactly once.

### 3. Webhook Before Redirect

Paystack webhook arrives before the user is redirected to the status page. Order should still be fulfilled.

### 4. Expired Reservation + Late Payment

User abandons payment, reservation expires (10 min), then Paystack webhook arrives. Stock should be released, not sold.

### 5. Double Scan

Staff scans the same ticket twice. Second scan should return "already_used".

### 6. Forged QR

Scanner receives a QR code with a forged signature. Should reject before touching the database.

### 7. Cross-Organizer Access Attempt

Organizer A tries to access Organizer B's event. Should return 403.

### 8. Refund of a Used Ticket

Attendee requests refund for a used ticket. Should be rejected.

### 9. Event Cancellation Fan-Out

Organizer cancels event. Refund jobs should be created for all paid orders.

### 10. Refund Policy Enforcement

- `none`: No refunds allowed
- `full_until`: Full refund until X days before event
- `organizer_discretion`: Organizer decides

### 11. Token Reuse Detection

Reusing a refresh token should revoke the entire token family.

## Test Data

### Users

| Email                 | Password              | Role      |
| --------------------- | --------------------- | --------- |
| admin@eventflow.local | AdminPassword123!     | admin     |
| organizer@example.com | OrganizerPassword123! | organizer |
| attendee@example.com  | AttendeePassword123!  | attendee  |

### Test Event

- Title: "Concurrency Test Event"
- Ticket Type: "Standard" (₦500,000, capacity: 10)
- Status: Published

## Test Environments

### Local Development

- MongoDB replica set on port 27018
- Redis on port 6379
- API on port 4000

### CI (GitHub Actions)

- MongoDB service container
- Redis service container
- Run `npm test` on every PR

## Coverage Requirements

- 70%+ coverage on business logic
- 100% coverage on critical paths (oversell prevention, check-in, refunds)

## Bug Log

Keep a `BUG_LOG.md` in the repo with test cases mapped to requirements.
