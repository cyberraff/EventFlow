/**
 * Cryptographic utilities for Auth.
 * Password hashing with argon2id + server-side pepper.
 * JWT signing and verification for access and refresh tokens.
 */

import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { getEnv } from '../../config/env';
import { logger } from '../../config/logger';
import type { AuthUser, TokenPair } from '@eventflow/shared';

/**
 * Hash a plaintext password using argon2id with a server-side pepper.
 */
export async function hashPassword(password: string): Promise<string> {
  const { ARGON2_SECRET } = getEnv();
  return argon2.hash(password, {
    secret: Buffer.from(ARGON2_SECRET),
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

/**
 * Verify a plaintext password against an argon2 hash.
 * Returns true if the password matches, false otherwise.
 */
export async function verifyPassword(
  storedHash: string,
  suppliedPassword: string,
): Promise<boolean> {
  const { ARGON2_SECRET } = getEnv();
  try {
    return await argon2.verify(storedHash, suppliedPassword, {
      secret: Buffer.from(ARGON2_SECRET),
    });
  } catch (err) {
    logger.warn({ err }, 'Password verification failed (malformed hash)');
    return false;
  }
}

/**
 * Generate a cryptographically random token string.
 */
export function generateRandomToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Sign a JWT access token (short-lived, 15 min).
 */
export function signAccessToken(user: AuthUser): string {
  const { JWT_ACCESS_SECRET, ACCESS_TOKEN_TTL_SECONDS } = getEnv();
  return jwt.sign(
    { userId: user.userId, email: user.email, roles: user.roles },
    JWT_ACCESS_SECRET,
    { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
  );
}

/**
 * Sign a JWT refresh token (7 days).
 * Includes familyId for rotation/reuse detection.
 */
export function signRefreshToken(payload: { userId: string; familyId: string }): string {
  const { JWT_REFRESH_SECRET, REFRESH_TOKEN_TTL_SECONDS } = getEnv();
  return jwt.sign(payload, JWT_REFRESH_SECRET, {
    expiresIn: REFRESH_TOKEN_TTL_SECONDS,
  });
}

/**
 * Verify a JWT token and return the decoded payload.
 */
export function verifyToken(token: string, secret: string): any {
  return jwt.verify(token, secret);
}

/**
 * Hash a token (e.g. refresh token) before storing in DB.
 * We never store raw tokens — only hashes.
 *
 * Uses SHA-256 so tokens can be looked up directly by hash (no O(N) scan).
 * Safe for high-entropy random tokens (refresh tokens, verification/reset tokens).
 */
export function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Verify a plain token against a stored hash.
 */
export async function verifyTokenHash(storedHash: string, suppliedToken: string): Promise<boolean> {
  try {
    return await argon2.verify(storedHash, suppliedToken);
  } catch {
    return false;
  }
}

/**
 * Build an AuthUser object from a user document.
 */
export function buildAuthUser(user: { _id: string; email: string; roles: string[] }): AuthUser {
  return {
    userId: user._id.toString(),
    email: user.email,
    roles: user.roles as AuthUser['roles'],
  };
}

/**
 * Generate a new family ID for refresh token rotation.
 */
export function generateFamilyId(): string {
  return crypto.randomBytes(16).toString('hex');
}

export type { TokenPair, AuthUser };
