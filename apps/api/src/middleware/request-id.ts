/**
 * Request ID middleware.
 * Generates a unique request ID for every incoming request using crypto.randomUUID(),
 * attaches it to req.requestId, and echoes it in the response header X-Request-ID.
 * This enables end-to-end request tracing across logs.
 */

import { Request, Response, NextFunction } from 'express';
import { createHash, randomUUID } from 'crypto';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Use existing X-Request-ID if provided, otherwise generate a new one
  const incomingId = (req.headers['x-request-id'] as string) || '';
  const requestId = incomingId || randomUUID();

  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  next();
}

/**
 * Derive a stable request ID from request details for logging when no header is present.
 * This is a fallback and not used when requestIdMiddleware runs first.
 */
export function deriveRequestId(req: Request): string {
  const hash = createHash('sha256');
  hash.update(`${req.method}:${req.originalUrl}:${req.ip}:${Date.now()}`);
  return hash.digest('hex').slice(0, 16);
}
