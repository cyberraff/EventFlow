/**
 * Check-in routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleValidateCheckin, handleGetCheckinStats, checkinErrorHandler } from './controller';
import { authenticate } from '../../middleware/auth';
import { z } from 'zod';

const checkinSchema = z
  .object({
    qrPayload: z.string().optional(),
    code: z.string().optional(),
  })
  .refine((data) => data.qrPayload || data.code, {
    message: 'Either qrPayload or code is required',
    path: ['qrPayload'],
  });

// mergeParams so the parent router's `:id` (event ID) is visible via req.params
const router = Router({ mergeParams: true });

// --- Staff/Organizer routes (authenticated) ---
// Mounted at /api/v1/events/:id/checkin in app.ts

router.post(
  '/',
  authenticate,
  (req, res, next) => {
    // Validate using shared checkin schema
    const result = checkinSchema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: {
          code: 'validation_error',
          message: 'Validation failed',
          details: result.error.errors.map((err) => ({
            path: err.path,
            message: err.message,
          })),
        },
      });
      return;
    }
    req.body = result.data;
    next();
  },
  handleValidateCheckin,
);

router.get('/stats', authenticate, handleGetCheckinStats);

// --- Check-in-specific error handler ---
router.use(checkinErrorHandler);

export default router;
