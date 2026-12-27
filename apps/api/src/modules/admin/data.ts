/**
 * Admin module data access layer.
 * AuditLog CRUD operations.
 */

import { AuditLogModel, type AuditLogDocument } from './model';

// ---------------------------------------------------------------------------
// AuditLog CRUD
// ---------------------------------------------------------------------------

export async function createAuditLog(data: Partial<AuditLogDocument>): Promise<AuditLogDocument> {
  const log = await AuditLogModel.create(data);
  return log;
}

export async function listAuditLogs(
  filter: Record<string, unknown>,
  page: number,
  limit: number,
): Promise<{ logs: AuditLogDocument[]; total: number }> {
  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    AuditLogModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    AuditLogModel.countDocuments(filter),
  ]);
  return { logs, total };
}
