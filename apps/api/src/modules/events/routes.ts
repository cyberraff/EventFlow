/**
 * Events routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleCreateEvent,
  handleListEvents,
  handleGetEvent,
  handleUpdateEvent,
  handleSubmitEvent,
  handleCancelEvent,
  handleUploadImage,
  handleAddTicketType,
  handleUpdateTicketType,
  handleDeleteTicketType,
  eventErrorHandler,
} from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authorizeRoles } from '../../middleware/rbac';
import {
  createEventSchema,
  updateEventSchema,
  submitEventSchema,
  createTicketTypeSchema,
  updateTicketTypeSchema,
  eventListQuerySchema,
} from '@eventflow/shared';
import { handleListEventRefunds } from '../refunds/controller';

const router = Router();

// --- Public routes ---
router.get('/', validate(eventListQuerySchema, 'query'), handleListEvents);

router.get('/:slug', handleGetEvent);

// --- Organizer routes (authenticated) ---
router.post(
  '/',
  authenticate,
  authorizeRoles('organizer', 'admin'),
  validate(createEventSchema, 'body'),
  handleCreateEvent,
);

router.patch('/:id', authenticate, validate(updateEventSchema, 'body'), handleUpdateEvent);

router.post('/:id/submit', authenticate, validate(submitEventSchema, 'body'), handleSubmitEvent);

router.post('/:id/cancel', authenticate, handleCancelEvent);

router.post('/:id/image', authenticate, handleUploadImage);

router.post(
  '/:id/ticket-types',
  authenticate,
  validate(createTicketTypeSchema, 'body'),
  handleAddTicketType,
);

router.patch(
  '/:id/ticket-types/:typeId',
  authenticate,
  validate(updateTicketTypeSchema, 'body'),
  handleUpdateTicketType,
);

router.delete('/:id/ticket-types/:typeId', authenticate, handleDeleteTicketType);

// --- Refund requests ---
router.get('/:id/refund-requests', authenticate, handleListEventRefunds);

// --- Events-specific error handler ---
router.use(eventErrorHandler);

export default router;
