# ADR-002: MongoDB Replica Set for Transactions

## Status

Accepted

## Context

EventFlow requires transactional integrity for:

- Inventory reservation (prevent overselling)
- Order fulfilment (move reserved → sold, mark order paid)
- Refund processing (cancel tickets only when refund accepted)

MongoDB transactions require a replica set. The free Atlas tier supports replica sets.

## Decision

Use MongoDB with a replica set (even a single-node replica set for development) to enable multi-document transactions.

## Alternatives Considered

- PostgreSQL: Would work but adds another technology to the stack
- Single MongoDB instance: No transactions, risk of overselling

## Consequences

- **Positive**: ACID transactions for inventory and payments, prevents overselling
- **Negative**: Slightly more complex deployment (replica set setup required)
