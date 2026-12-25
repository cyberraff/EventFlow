/**
 * Refunds data access layer.
 * Refund CRUD operations.
 */

import { RefundModel, type RefundDocument } from './model';
import { Types } from 'mongoose';

// ---------------------------------------------------------------------------
// Refund CRUD
// ---------------------------------------------------------------------------

export async function createRefund(data: Partial<RefundDocument>): Promise<RefundDocument> {
  const refund = await RefundModel.create(data);
  return refund;
}

export async function getRefundById(id: string): Promise<RefundDocument | null> {
  return RefundModel.findById(new Types.ObjectId(id));
}

export async function updateRefund(
  id: string,
  updates: Partial<RefundDocument>,
): Promise<RefundDocument | null> {
  return RefundModel.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
}

export async function listRefunds(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ refunds: RefundDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [refunds, total] = await Promise.all([
    RefundModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    RefundModel.countDocuments(filter),
  ]);
  return { refunds, total };
}

export async function listRefundsByEvent(
  eventId: string,
  page: number,
  limit: number,
): Promise<{ refunds: RefundDocument[]; total: number }> {
  return listRefunds({ eventId: new Types.ObjectId(eventId) }, page, limit);
}
export async function listRefundsByUser(
  userId: string,
  page: number,
  limit: number,
): Promise<{ refunds: RefundDocument[]; total: number }> {
  return listRefunds({ requestedBy: new Types.ObjectId(userId) }, page, limit);
}

export async function listPendingRefunds(): Promise<RefundDocument[]> {
  return RefundModel.find({ status: 'requested' }).sort({ createdAt: 1 });
}

export async function listRefundsByOrder(orderId: string): Promise<RefundDocument[]> {
  return RefundModel.find({ orderId: new Types.ObjectId(orderId) });
}

export type { RefundDocument };
