/**
 * Users routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleGetMe, handleUpdateMe, handleApplyOrganizer, userErrorHandler } from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { updateProfileSchema } from '@eventflow/shared';
import { z } from 'zod';

// Organizer application schema
const organizerApplySchema = z.object({
  businessName: z
    .string({ required_error: 'Business name is required' })
    .min(2, 'Business name must be at least 2 characters')
    .max(200, 'Business name must not exceed 200 characters'),
  phone: z
    .string({ required_error: 'Phone is required' })
    .min(5, 'Phone must be at least 5 characters')
    .max(30, 'Phone must not exceed 30 characters'),
});

const router = Router();

// --- Authenticated routes ---

router.get('/me', authenticate, handleGetMe);

router.patch('/me', authenticate, validate(updateProfileSchema, 'body'), handleUpdateMe);

router.post(
  '/organizers/apply',
  authenticate,
  validate(organizerApplySchema, 'body'),
  handleApplyOrganizer,
);

// --- Users-specific error handler ---
router.use(userErrorHandler);

export default router;
