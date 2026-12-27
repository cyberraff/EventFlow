/**
 * Admin routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 * All routes protected by authenticate + authorizeRoles('admin').
 */

import { Router } from 'express';
import {
  handleListUsers,
  handleUpdateUserStatus,
  handleListPendingOrganizers,
  handleDecideOrganizer,
  handleListAdminEvents,
  handleDecideEvent,
  handleListAdminOrders,
  handleListAuditLogs,
  adminErrorHandler,
} from './controller';
import { validate } from '../../middleware/validate';
import { authenticate } from '../../middleware/auth';
import { authorizeRoles } from '../../middleware/rbac';
import {
  adminUserListQuerySchema,
  adminUpdateUserStatusSchema,
  organizerDecisionSchema,
  adminEventListQuerySchema,
  eventDecisionSchema,
  adminOrderListQuerySchema,
  auditLogListQuerySchema,
} from '@eventflow/shared';

const router = Router();

// All admin routes require authentication + admin role
router.use(authenticate);
router.use(authorizeRoles('admin'));

// --- Users ---

router.get('/users', validate(adminUserListQuerySchema, 'query'), handleListUsers);

router.patch(
  '/users/:id/status',
  validate(adminUpdateUserStatusSchema, 'body'),
  handleUpdateUserStatus,
);

// --- Organizers ---

router.get('/organizers/pending', handleListPendingOrganizers);

router.post(
  '/organizers/:id/decision',
  validate(organizerDecisionSchema, 'body'),
  handleDecideOrganizer,
);

// --- Events ---

router.get('/events', validate(adminEventListQuerySchema, 'query'), handleListAdminEvents);

router.post('/events/:id/decision', validate(eventDecisionSchema, 'body'), handleDecideEvent);

// --- Orders ---

router.get('/orders', validate(adminOrderListQuerySchema, 'query'), handleListAdminOrders);

// --- Audit logs ---

router.get('/audit-logs', validate(auditLogListQuerySchema, 'query'), handleListAuditLogs);

// --- Admin-specific error handler (must be after routes) ---
router.use(adminErrorHandler);

export default router;
