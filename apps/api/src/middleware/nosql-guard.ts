/**
 * NoSQL injection guard middleware.
 * Rejects request bodies, query parameters, and route params that contain
 * MongoDB operator keys (starting with '$') or dotted keys (containing '.'),
 * which could be exploited for NoSQL injection attacks.
 */

import { Request, Response, NextFunction } from 'express';

const DOTTED_KEY_REGEX = /\./;
const OPERATOR_KEY_REGEX = /^\$/;

/**
 * Recursively scan an object for dangerous keys.
 * Returns true if any dangerous key is found.
 */
function containsUnsafeKeys(obj: unknown): boolean {
  if (obj === null || obj === undefined) return false;
  if (typeof obj !== 'object') return false;

  if (Array.isArray(obj)) {
    return obj.some(containsUnsafeKeys);
  }

  const record = obj as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (OPERATOR_KEY_REGEX.test(key) || DOTTED_KEY_REGEX.test(key)) {
      return true;
    }
    if (containsUnsafeKeys(value)) {
      return true;
    }
  }
  return false;
}

export function nosqlInjectionGuard(req: Request, res: Response, next: NextFunction): void {
  // Check query parameters
  if (containsUnsafeKeys(req.query)) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Invalid query parameters: NoSQL injection attempt detected',
      },
    });
    return;
  }

  // Check route parameters
  if (containsUnsafeKeys(req.params)) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Invalid route parameters: NoSQL injection attempt detected',
      },
    });
    return;
  }

  // Check body (if present)
  if (req.body && containsUnsafeKeys(req.body)) {
    res.status(400).json({
      error: {
        code: 'validation_error',
        message: 'Invalid request body: NoSQL injection attempt detected',
      },
    });
    return;
  }

  next();
}
