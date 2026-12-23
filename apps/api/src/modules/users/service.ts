/**
 * Users service — business logic layer.
 * Handles /me (get/update profile) and organizer application.
 * No HTTP (req/res) — pure functions + data access calls.
 */

import { getUserById, updateUserProfile, applyOrganizer, getOrganizerProfileStatus } from './data';
import type { UserDocument } from '../auth/model';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class UserError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    this.name = 'UserError';
  }
}

// ---------------------------------------------------------------------------
// Get current user profile (GET /me)
// ---------------------------------------------------------------------------

export async function getCurrentUser(userId: string): Promise<UserDocument | null> {
  return getUserById(userId);
}

// ---------------------------------------------------------------------------
// Update current user profile (PATCH /me)
// ---------------------------------------------------------------------------

export async function updateCurrentUserProfile(
  userId: string,
  updates: { name?: string; email?: string },
): Promise<UserDocument | null> {
  return updateUserProfile(userId, updates);
}

// ---------------------------------------------------------------------------
// Apply for organizer status (POST /organizers/apply)
// ---------------------------------------------------------------------------

export async function submitOrganizerApplication(
  userId: string,
  input: { businessName: string; phone: string },
): Promise<UserDocument> {
  const profileStatus = await getOrganizerProfileStatus(userId);

  if (profileStatus === 'pending') {
    throw new UserError(
      'application_already_pending',
      'You already have a pending organizer application',
      400,
    );
  }

  if (profileStatus === 'approved') {
    throw new UserError('already_organizer', 'You are already an approved organizer', 400);
  }

  if (profileStatus === 'suspended') {
    throw new UserError('organizer_suspended', 'Your organizer account is suspended', 403);
  }

  return applyOrganizer(userId, input);
}
