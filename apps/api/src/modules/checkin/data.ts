/**
 * Check-in data access layer.
 * Check-in log operations.
 */

import { CheckinLogModel, type CheckinLogDocument } from './model';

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
