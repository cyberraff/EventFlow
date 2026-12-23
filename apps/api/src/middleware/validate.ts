/**
 * Zod request validation middleware.
 * Validates body, query, or params against a Zod schema before reaching the controller.
 * Returns a consistent 400 validation error envelope on failure.
 */

import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { ERROR_CODE } from '@eventflow/shared';
import { logger } from '../config/logger';

export type ValidationTarget = 'body' | 'query' | 'params';

export function validate(schema: ZodSchema, target: ValidationTarget = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      logger.debug({ target, errors: result.error.flatten().fieldErrors }, 'Validation failed');
      res.status(400).json({
        error: {
          code: ERROR_CODE.VALIDATION_ERROR,
          message: 'Validation failed',
          details: result.error.errors.map((err) => ({
            path: err.path,
            message: err.message,
          })),
        },
      });
      return;
    }

    // Replace the target with the parsed (sanitized) data
    req[target] = result.data as any;
    next();
  };
}
