/**
 * Analytics controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { getEventStats, getOrganizerStats, getAdminStats, AnalyticsError } from './service';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// GET /events/:id/stats — Event stats (owner)
// ---------------------------------------------------------------------------

export async function handleGetEventStats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'Authentication required' },
      });
      return;
    }

    const { id: eventId } = req.params;

    const stats = await getEventStats(eventId, req.authUser.userId);

    res.json({ data: stats });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /organizer/stats — Organizer overview across events
// ---------------------------------------------------------------------------

export async function handleGetOrganizerStats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'Authentication required' },
      });
      return;
    }

    const stats = await getOrganizerStats(req.authUser.userId);

    res.json({ data: stats });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /admin/stats — Admin platform overview
// ---------------------------------------------------------------------------

export async function handleGetAdminStats(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser) {
      res.status(401).json({
        error: { code: 'unauthorized', message: 'Authentication required' },
      });
      return;
    }

    // Only admins can access platform stats
    if (!req.authUser.roles.includes('admin')) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'Admin access required' },
      });
      return;
    }

    const stats = await getAdminStats();

    res.json({ data: stats });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for AnalyticsError
// ---------------------------------------------------------------------------

export function analyticsErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof AnalyticsError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }
  next(err);
}
