/**
 * Resource-ownership access helpers.
 * Role middleware handles coarse-grained RBAC; these helpers handle
 * per-resource ownership checks (order owner, event organizer/staff, admin).
 */

import mongoose from 'mongoose';
import type { AuthUser } from '@eventflow/shared';
import { getEventById } from '../modules/events/data';
import { getOrderById } from '../modules/orders/data';
import type { EventDocument } from '../modules/events/model';
import type { OrderDocument } from '../modules/orders/model';

export function isValidObjectId(id: string): boolean {
  return mongoose.Types.ObjectId.isValid(id);
}

export function isAdmin(user: AuthUser): boolean {
  return user.roles.includes('admin');
}

export function isEventOwner(event: EventDocument, userId: string): boolean {
  return event.organizerId.toString() === userId;
}

export function isEventStaff(event: EventDocument, userId: string): boolean {
  return (event.staffIds ?? []).some((id) => id.toString() === userId);
}

export function isEventOwnerOrStaff(event: EventDocument, userId: string): boolean {
  return isEventOwner(event, userId) || isEventStaff(event, userId);
}

/**
 * Admin, event owner, or assigned event staff may manage the event (check-in, stats, refunds).
 */
export async function canManageEvent(
  eventId: string,
  user: AuthUser,
): Promise<{ event: EventDocument | null; allowed: boolean }> {
  const event = await getEventById(eventId);
  if (!event) return { event: null, allowed: false };
  return { event, allowed: isAdmin(user) || isEventOwnerOrStaff(event, user.userId) };
}

/**
 * Admin or the event organizer only (no event staff).
 */
export async function canManageEventAsOwner(
  eventId: string,
  user: AuthUser,
): Promise<{ event: EventDocument | null; allowed: boolean }> {
  const event = await getEventById(eventId);
  if (!event) return { event: null, allowed: false };
  return { event, allowed: isAdmin(user) || isEventOwner(event, user.userId) };
}

/**
 * Order access: the buyer, the event organizer/staff, or an admin.
 */
export async function getOrderAccess(
  orderId: string,
  user: AuthUser,
): Promise<{ order: OrderDocument | null; allowed: boolean }> {
  const order = await getOrderById(orderId);
  if (!order) return { order: null, allowed: false };

  if (order.userId.toString() === user.userId || isAdmin(user)) {
    return { order, allowed: true };
  }

  const event = await getEventById(order.eventId.toString());
  const allowed = !!event && isEventOwnerOrStaff(event, user.userId);

  return { order, allowed };
}
