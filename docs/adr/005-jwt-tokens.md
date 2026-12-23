# ADR-005: JWT Access + Rotating Refresh Tokens

## Status

Accepted

## Context

Authentication needs to balance security and usability. Options considered:

- Session cookies: Server-side state, doesn't scale well
- JWT access only: No revocation mechanism
- JWT access + rotating refresh: Short-lived access, refresh with reuse detection

## Decision

Use JWT access token (15 min) + rotating refresh token (7 days) in httpOnly, secure cookie. Refresh token rotation with reuse detection: a reused token revokes the whole token family.

## Token Storage

- Access token: In memory (not in cookies to avoid CSRF)
- Refresh token: httpOnly, secure, SameSite cookie

## Consequences

- **Positive**: CSRF protection for refresh token, short access token window, reuse detection
- **Negative**: Slightly more complex auth flow
