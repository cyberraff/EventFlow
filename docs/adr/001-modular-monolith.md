# ADR-001: Modular Monolith Architecture

## Status

Accepted

## Context

EventFlow needs to be a deployable application that can start as a simple MVP and evolve into a more complex system. The team considered:

- Microservices: High operational complexity, requires DevOps expertise we don't have yet
- Monolith: Simple to deploy, but can become a "big ball of mud" without discipline
- Modular Monolith: Single deployable unit with clear module boundaries

## Decision

Use a modular monolith architecture with clear module boundaries:

- Each module owns its routes, controller, service, model, validation, and tests
- Modules communicate through service functions, never through each other's models
- Layering: routes → controllers → services → models

## Consequences

- **Positive**: Simple deployment (one container), easy to refactor modules into services later, no network overhead
- **Negative**: Requires discipline to maintain module boundaries, all modules share the same database

## Related Decisions

- ADR-002: MongoDB replica set for transactions
- ADR-004: Inventory reservation strategy
