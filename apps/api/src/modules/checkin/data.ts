/**
 * Check-in data access layer.
 * Check-in log operations.
 */

import { CheckinLogModel, type CheckinLogDocument } from './model';
import { TicketModel } from '../tickets/model';
import { Types, type PipelineStage } from 'mongoose';

// ---------------------------------------------------------------------------
// Checkin log CRUD
// ---------------------------------------------------------------------------

export async function createCheckinLog(
  data: Partial<CheckinLogDocument>,
): Promise<CheckinLogDocument> {
  const log = await CheckinLogModel.create(data);
  return log;
}

export async function listCheckinLogs(
  eventId: string,
  page: number,
  limit: number,
): Promise<{ logs: CheckinLogDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    CheckinLogModel.find({ eventId }).sort({ scannedAt: -1 }).skip(skip).limit(limit),
    CheckinLogModel.countDocuments({ eventId }),
  ]);
  return { logs, total };
}

export async function getCheckinStats(eventId: string): Promise<{
  total: number;
  success: number;
  alreadyUsed: number;
  invalid: number;
  wrongEvent: number;
  cancelled: number;
}> {
  const [total, success, alreadyUsed, invalid, wrongEvent, cancelled] = await Promise.all([
    CheckinLogModel.countDocuments({ eventId }),
    CheckinLogModel.countDocuments({ eventId, result: 'success' }),
    CheckinLogModel.countDocuments({ eventId, result: 'already_used' }),
    CheckinLogModel.countDocuments({ eventId, result: 'invalid' }),
    CheckinLogModel.countDocuments({ eventId, result: 'wrong_event' }),
    CheckinLogModel.countDocuments({ eventId, result: 'cancelled' }),
  ]);

  return { total, success, alreadyUsed, invalid, wrongEvent, cancelled };
}

// ---------------------------------------------------------------------------
// Attendee list
// ---------------------------------------------------------------------------

export interface Attendee {
  ticketId: string;
  ticketCode: string;
  ticketStatus: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  userId: string;
  userName: string;
  userEmail: string;
  ticketTypeName: string;
  priceKobo: number;
  checkedInAt?: Date;
}

export async function listAttendees(
  eventId: string,
  page: number,
  limit: number,
  search?: string,
): Promise<{ attendees: Attendee[]; total: number }> {
  const skip = (page - 1) * limit;

  // Build match stage for tickets in this event
  const matchStage: Record<string, unknown> = {
    eventId: new Types.ObjectId(eventId),
  };

  // Build lookup pipeline to join with users and orders
  const pipeline: PipelineStage[] = [
    { $match: matchStage },
    {
      $lookup: {
        from: 'users',
        localField: 'ownerId',
        foreignField: '_id',
        as: 'owner',
      },
    },
    {
      $lookup: {
        from: 'orders',
        localField: 'orderId',
        foreignField: '_id',
        as: 'order',
      },
    },
    {
      $lookup: {
        from: 'tickettypes',
        localField: 'ticketTypeId',
        foreignField: '_id',
        as: 'ticketType',
      },
    },
    {
      $unwind: { path: '$owner', preserveNullAndEmptyArrays: true },
    },
    {
      $unwind: { path: '$order', preserveNullAndEmptyArrays: true },
    },
    {
      $unwind: { path: '$ticketType', preserveNullAndEmptyArrays: true },
    },
  ];

  // Add search filter if provided
  if (search) {
    const searchRegex = new RegExp(search, 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'owner.name': searchRegex },
          { 'owner.email': searchRegex },
          { 'order.buyerEmail': searchRegex },
        ],
      },
    });
  }

  // Count total before pagination
  const countPipeline: PipelineStage[] = [...pipeline, { $count: 'total' }];
  const countResult = await TicketModel.aggregate(countPipeline);
  const total = countResult.length > 0 ? (countResult[0] as { total: number }).total : 0;

  // Add pagination and projection
  pipeline.push(
    {
      $sort: { createdAt: -1 },
    },
    { $skip: skip },
    { $limit: limit },
    {
      $project: {
        _id: 1,
        ticketId: '$_id',
        ticketCode: '$code',
        ticketStatus: '$status',
        orderId: '$order._id',
        orderNumber: '$order.orderNumber',
        orderStatus: '$order.status',
        userId: '$owner._id',
        userName: '$owner.name',
        userEmail: { $ifNull: ['$owner.email', '$order.buyerEmail'] },
        ticketTypeName: '$ticketType.name',
        priceKobo: '$ticketType.priceKobo',
        checkedInAt: '$usedAt',
      },
    },
  );

  const attendees = (await TicketModel.aggregate(pipeline)) as unknown as Attendee[];

  return {
    attendees,
    total,
  };
}

export async function getAttendeesForExport(eventId: string): Promise<Attendee[]> {
  const pipeline: PipelineStage[] = [
    { $match: { eventId: new Types.ObjectId(eventId) } },
    {
      $lookup: {
        from: 'users',
        localField: 'ownerId',
        foreignField: '_id',
        as: 'owner',
      },
    },
    {
      $lookup: {
        from: 'orders',
        localField: 'orderId',
        foreignField: '_id',
        as: 'order',
      },
    },
    {
      $lookup: {
        from: 'tickettypes',
        localField: 'ticketTypeId',
        foreignField: '_id',
        as: 'ticketType',
      },
    },
    {
      $unwind: { path: '$owner', preserveNullAndEmptyArrays: true },
    },
    {
      $unwind: { path: '$order', preserveNullAndEmptyArrays: true },
    },
    {
      $unwind: { path: '$ticketType', preserveNullAndEmptyArrays: true },
    },
    {
      $sort: { createdAt: 1 },
    },
    {
      $project: {
        _id: 1,
        ticketCode: '$code',
        ticketStatus: '$status',
        orderNumber: '$order.orderNumber',
        orderStatus: '$order.status',
        userName: '$owner.name',
        userEmail: { $ifNull: ['$owner.email', '$order.buyerEmail'] },
        ticketTypeName: '$ticketType.name',
        priceKobo: '$ticketType.priceKobo',
        checkedInAt: '$usedAt',
      },
    },
  ];

  return TicketModel.aggregate(pipeline) as unknown as Attendee[];
}
