/**
 * Users routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleGetMe, handleUpdateMe, handleApplyOrganizer, userErrorHandler } from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { updateProfileSchema, organizerApplySchema } from '@eventflow/shared';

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
