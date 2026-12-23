# ADR-004: Inventory Reservation Strategy

## Status

Accepted

## Context

Preventing overselling under concurrent purchases is critical. Options considered:

- Pessimistic locking: Lock rows during purchase, simple but can cause deadlocks
- Optimistic locking: Check capacity at purchase time, race conditions possible
- Atomic conditional update: Database enforces the limit atomically

## Decision

Use MongoDB atomic conditional update with `$expr` to enforce `sold + reserved + qty <= capacity`. Multi-ticket-type orders use MongoDB transactions.

## Inventory Lifecycle

1. **Reserve**: Create pending order, increment `reserved`, 10-minute expiry
2. **Pay success**: Move `reserved → sold` in transaction, mark order paid, issue tickets
3. **Expire/fail**: Release `reserved` back (idempotent: only if still pending)

## Consequences

- **Positive**: Database enforces the limit, no overselling under concurrency
- **Negative**: Reserved tickets are "locked" for 10 minutes even if user abandons payment
