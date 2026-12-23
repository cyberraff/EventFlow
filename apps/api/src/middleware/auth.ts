/**
 * Authentication middleware.
 * Verifies the JWT access token from the Authorization header (Bearer).
 * Attaches the authenticated user to req.authUser for use by controllers/services.
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env';
import { logger } from '../config/logger';
import type { AuthUser } from '@eventflow/shared';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: {
        code: 'unauthorized',
        message: 'Missing or invalid Authorization header',
      },
    });
    return;
  }

  const token = authHeader.slice(7); // Remove "Bearer " prefix
  const { JWT_ACCESS_SECRET } = getEnv();

  try {
    const decoded = jwt.verify(token, JWT_ACCESS_SECRET) as {
      userId: string;
      email: string;
      roles: string[];
    };

    req.authUser = {
      userId: decoded.userId,
      email: decoded.email,
      roles: decoded.roles as AuthUser['roles'],
    };

    logger.debug({ userId: decoded.userId }, 'Authenticated request');
    next();
  } catch (err) {
    logger.debug({ err: (err as Error).message }, 'Token verification failed');

    const code = err instanceof jwt.TokenExpiredError ? 'unauthorized' : 'unauthorized';

    res.status(401).json({
      error: {
        code,
        message:
          err instanceof jwt.TokenExpiredError ? 'Access token expired' : 'Invalid access token',
      },
    });
  }
}

export function optionalAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  const token = authHeader.slice(7);
  const { JWT_ACCESS_SECRET } = getEnv();

  try {
    const decoded = jwt.verify(token, JWT_ACCESS_SECRET) as {
      userId: string;
      email: string;
      roles: string[];
    };
    req.authUser = {
      userId: decoded.userId,
      email: decoded.email,
      roles: decoded.roles as AuthUser['roles'],
    };
  } catch {
    // Ignore invalid tokens for optional auth
  }

  next();
}
