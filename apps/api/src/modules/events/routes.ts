/**
 * Events routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import {
  handleCreateEvent,
  handleListEvents,
  handleListMyEvents,
  handleGetManagedEvent,
  handleGetEvent,
  handleUpdateEvent,
  handleSubmitEvent,
  handleCancelEvent,
  handleUploadImage,
  handleAddStaff,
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
  staffInviteSchema,
} from '@eventflow/shared';
import { handleListEventRefunds } from '../refunds/controller';
import multer from 'multer';

// ---------------------------------------------------------------------------
// Multer config — memory storage for Cloudinary upload
// ---------------------------------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Invalid file type. Only JPEG, PNG, WebP, GIF allowed.'));
    }
    cb(null, true);
  },
});

const router = Router();

// --- Public routes ---
router.get('/', validate(eventListQuerySchema, 'query'), handleListEvents);

// Organizer event listing & management (must be defined BEFORE /:slug)
router.get('/mine', authenticate, authorizeRoles('organizer', 'admin'), handleListMyEvents);
router.get(
  '/manage/:id',
  authenticate,
  authorizeRoles('organizer', 'admin'),
  handleGetManagedEvent,
);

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

// Staff management
router.post('/:id/staff', authenticate, validate(staffInviteSchema, 'body'), handleAddStaff);

// Image upload (multipart)
router.post('/:id/image', authenticate, upload.single('image'), handleUploadImage);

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
