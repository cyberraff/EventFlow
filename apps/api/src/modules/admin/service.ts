/**
 * Admin module service — business logic layer.
 * No HTTP (req/res).
 *
 * Core flows (spec section 9):
 * 1. Admin user management: list, suspend/reactivate
 * 2. Organizer approval: list pending, approve/reject + Paystack subaccount + grant role
 * 3. Event decisions: approve/reject/suspend + reviewNote
 * 4. Order oversight: list all orders
 * 5. Audit log: immutable append-only record of admin actions
 */

import mongoose from 'mongoose';
import { AuditLogModel, type AuditLogDocument } from './model';
import { listAuditLogs } from './data';
import { UserModel, type UserDocument } from '../auth/model';
import { EventModel, type EventDocument } from '../events/model';
import { OrderModel, type OrderDocument } from '../orders/model';
import { sendOrganizerApprovalEmail } from '../notifications/service';
import { logger } from '../../config/logger';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class AdminError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'AdminError';
  }
}

// ---------------------------------------------------------------------------
// Audit log helper
// ---------------------------------------------------------------------------

/**
 * Create an audit log entry for an admin action.
 * Intended to be called by other modules (events, refunds, orders, etc.)
 * to maintain an immutable audit trail.
 */
export async function logAuditAction(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ip: string;
}): Promise<void> {
  await AuditLogModel.create({
    actorId: new mongoose.Types.ObjectId(input.actorId),
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    before: input.before,
    after: input.after,
    ip: input.ip,
  });
  logger.debug(
    {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
    },
    'Audit log entry created',
  );
}

// ---------------------------------------------------------------------------
// Admin: list users (list/search)
// ---------------------------------------------------------------------------

export async function listUsers(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ users: UserDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .select('-passwordHash -emailVerificationToken -passwordResetToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    UserModel.countDocuments(filter),
  ]);
  return { users, total };
}

export async function buildUserListFilter(
  search?: string,
  role?: string,
  status?: string,
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};

  if (search) {
    const searchRegex = new RegExp(search, 'i');
    filter.$or = [{ name: searchRegex }, { email: searchRegex }];
  }

  if (role) {
    filter.roles = role;
  }

  if (status) {
    filter.status = status;
  }

  return filter;
}

// ---------------------------------------------------------------------------
// Admin: update user status (suspend/reactivate)
// ---------------------------------------------------------------------------

export async function updateUserStatus(
  userId: string,
  status: 'active' | 'suspended',
  actorId: string,
  ip: string,
): Promise<UserDocument | null> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw new AdminError('user_not_found', 'User not found', 404);
  }

  const before = { status: user.status };
  user.status = status;
  await user.save();

  await logAuditAction({
    actorId,
    action: status === 'suspended' ? 'user.suspended' : 'user.reactivated',
    entityType: 'user',
    entityId: userId,
    before,
    after: { status },
    ip,
  });

  logger.info({ userId, status, actorId }, 'User status updated by admin');

  return user;
}

// ---------------------------------------------------------------------------
// Admin: list pending organizer applications
// ---------------------------------------------------------------------------

export async function listPendingOrganizers(
  page: number,
  limit: number,
): Promise<{ users: UserDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const filter: Record<string, unknown> = {
    'organizerProfile.status': 'pending',
  };

  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .select('-passwordHash -emailVerificationToken -passwordResetToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    UserModel.countDocuments(filter),
  ]);
  return { users, total };
}

// ---------------------------------------------------------------------------
// Admin: organizer decision (approve/reject + Paystack subaccount + grant role)
// ---------------------------------------------------------------------------

export async function decideOrganizer(
  organizerId: string,
  decision: 'approve' | 'reject',
  actorId: string,
  ip: string,
  reviewNote?: string,
  subaccountCode?: string,
): Promise<UserDocument | null> {
  const organizer = await UserModel.findById(organizerId);
  if (!organizer) {
    throw new AdminError('organizer_not_found', 'Organizer not found', 404);
  }

  if (organizer.organizerProfile?.status !== 'pending') {
    throw new AdminError('invalid_organizer_status', 'Organizer is not pending review', 400);
  }

  const before = {
    roles: [...organizer.roles],
    organizerProfile: { ...organizer.organizerProfile },
  };

  if (decision === 'approve') {
    // Grant 'organizer' role if not already present
    if (!organizer.roles.includes('organizer')) {
      organizer.roles.push('organizer');
    }

    // Set organizer profile as approved
    organizer.organizerProfile = {
      ...organizer.organizerProfile,
      status: 'approved',
      approvedBy: new mongoose.Types.ObjectId(actorId),
      approvedAt: new Date(),
    };

    // Optional: create Paystack subaccount and store code
    if (subaccountCode) {
      organizer.organizerProfile.paystackSubaccountCode = subaccountCode;
    }

    await organizer.save();

    await logAuditAction({
      actorId,
      action: 'organizer.approved',
      entityType: 'organizer',
      entityId: organizerId,
      before,
      after: {
        roles: organizer.roles,
        organizerProfile: {
          status: 'approved',
          paystackSubaccountCode: organizer.organizerProfile.paystackSubaccountCode,
        },
      },
      ip,
    });

    logger.info(
      { organizerId, actorId, decision: 'approve', subaccountCode: !!subaccountCode },
      'Organizer approved by admin',
    );
  } else {
    // Reject
    organizer.organizerProfile = {
      ...organizer.organizerProfile,
      status: 'rejected',
      approvedBy: new mongoose.Types.ObjectId(actorId),
      approvedAt: new Date(),
    };

    await organizer.save();

    await logAuditAction({
      actorId,
      action: 'organizer.rejected',
      entityType: 'organizer',
      entityId: organizerId,
      before,
      after: {
        roles: organizer.roles,
        organizerProfile: { status: 'rejected' },
      },
      ip,
    });

    logger.info(
      { organizerId, actorId, decision: 'reject', reviewNote },
      'Organizer rejected by admin',
    );
  }

  try {
    await sendOrganizerApprovalEmail({
      to: organizer.email,
      organizerId,
      organizerName: organizer.name,
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewNote,
    });
  } catch (emailErr) {
    logger.error({ err: emailErr, organizerId }, 'Failed to enqueue organizer decision email');
  }

  return organizer;
}

// ---------------------------------------------------------------------------
// Admin: list events (filter by status)
// ---------------------------------------------------------------------------

export async function listEvents(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ events: EventDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [events, total] = await Promise.all([
    EventModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    EventModel.countDocuments(filter),
  ]);
  return { events, total };
}

export async function buildEventListFilter(status?: string): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};

  if (status) {
    filter.status = status;
  }

  return filter;
}

// ---------------------------------------------------------------------------
// Admin: event decision (approve/reject/suspend + reviewNote)
// ---------------------------------------------------------------------------

export async function decideEvent(
  eventId: string,
  decision: 'approve' | 'reject' | 'suspend',
  actorId: string,
  ip: string,
  reviewNote?: string,
): Promise<EventDocument | null> {
  const event = await EventModel.findById(eventId);
  if (!event) {
    throw new AdminError('event_not_found', 'Event not found', 404);
  }

  const before = {
    status: event.status,
    reviewNote: event.reviewNote,
  };

  if (decision === 'approve') {
    if (event.status !== 'pending_review') {
      throw new AdminError('invalid_event_status', 'Event is not pending review', 400);
    }
    event.status = 'published';
    event.publishedAt = new Date();
  } else if (decision === 'reject') {
    if (event.status !== 'pending_review') {
      throw new AdminError('invalid_event_status', 'Event is not pending review', 400);
    }
    // Rejected events stay in pending_review with review note
  } else if (decision === 'suspend') {
    if (event.status === 'cancelled') {
      throw new AdminError('invalid_event_status', 'Cannot suspend a cancelled event', 400);
    }
    event.status = 'suspended';
  }

  event.reviewNote = reviewNote ?? event.reviewNote;
  await event.save();

  await logAuditAction({
    actorId,
    action: `event.${decision}`,
    entityType: 'event',
    entityId: eventId,
    before,
    after: { status: event.status, reviewNote: event.reviewNote },
    ip,
  });

  logger.info({ eventId, actorId, decision, reviewNote }, 'Event decision made by admin');

  return event;
}

// ---------------------------------------------------------------------------
// Admin: list orders
// ---------------------------------------------------------------------------

export async function listOrders(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ orders: OrderDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    OrderModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    OrderModel.countDocuments(filter),
  ]);
  return { orders, total };
}

export async function buildOrderListFilter(
  status?: string,
  eventId?: string,
): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = {};

  if (status) {
    filter.status = status;
  }

  if (eventId) {
    filter.eventId = new mongoose.Types.ObjectId(eventId);
  }

  return filter;
}

// ---------------------------------------------------------------------------
// Admin: list audit logs
// ---------------------------------------------------------------------------

export async function getAuditLogs(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ logs: AuditLogDocument[]; total: number }> {
  return listAuditLogs(filter, page, limit);
}
