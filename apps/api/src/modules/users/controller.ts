/**
 * Users controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import {
  getCurrentUser,
  updateCurrentUserProfile,
  submitOrganizerApplication,
  UserError,
} from './service';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// GET /me
// ---------------------------------------------------------------------------

export async function handleGetMe(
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

    const user = await getCurrentUser(req.authUser.userId);
    if (!user) {
      res.status(404).json({
        error: { code: 'not_found', message: 'User not found' },
      });
      return;
    }

    res.json({
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        roles: user.roles,
        emailVerified: user.emailVerified,
        organizerProfile: user.organizerProfile,
        status: user.status,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// PATCH /me
// ---------------------------------------------------------------------------

export async function handleUpdateMe(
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

    const updates: { name?: string; email?: string } = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.email !== undefined) updates.email = req.body.email;

    const user = await updateCurrentUserProfile(req.authUser.userId, updates);
    if (!user) {
      res.status(404).json({
        error: { code: 'not_found', message: 'User not found' },
      });
      return;
    }

    res.json({
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        organizerProfile: user.organizerProfile,
        status: user.status,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /organizers/apply
// ---------------------------------------------------------------------------

export async function handleApplyOrganizer(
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

    const { businessName, phone } = req.body;

    const user = await submitOrganizerApplication(req.authUser.userId, {
      businessName,
      phone,
    });

    res.status(201).json({
      data: {
        id: user._id,
        email: user.email,
        organizerProfile: user.organizerProfile,
        message: 'Organizer application submitted. Awaiting admin approval.',
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for UserError
// ---------------------------------------------------------------------------

export function userErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof UserError) {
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
