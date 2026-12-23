# ADR-003: Paystack Payment Provider

## Status

Accepted

## Context

EventFlow needs a payment processor for the Nigerian market. Options considered:

- Paystack: Nigeria-focused, well-documented API, good test mode
- Flutterwave: Similar to Paystack, but more complex API
- Stripe: Limited Nigeria support at the time

## Decision

Use Paystack as the payment provider with NGN currency.

## Key Design Decisions

- All money stored as integers in kobo
- Buyer pays ticket price only; platform fee deducted from organizer earnings
- Paystack subaccount per organizer for split payments at payment time
- Webhook signature verification (HMAC SHA512) on raw body
- Server-side payment verification (never trust client-reported success)

## Consequences

- **Positive**: Nigerian market focus, good test mode, split payments built-in
- **Negative**: Single provider dependency, NGN only
