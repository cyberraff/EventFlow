/**
 * Users module data access.
 * Reuses the User model from the auth module (users collection).
 */

import { UserModel, type UserDocument } from '../auth/model';
import type { OrganizerProfileStatus, UserStatus, UserRole } from '@eventflow/shared';

// ---------------------------------------------------------------------------
// Get user by ID (used by /me)
// ---------------------------------------------------------------------------

export async function getUserById(userId: string): Promise<UserDocument | null> {
  return UserModel.findById(userId);
}

// ---------------------------------------------------------------------------
// Get user by email
// ---------------------------------------------------------------------------

export async function getUserByEmail(email: string): Promise<UserDocument | null> {
  return UserModel.findOne({ email: email.toLowerCase() });
}

// ---------------------------------------------------------------------------
// Update user profile (PATCH /me)
// ---------------------------------------------------------------------------

export async function updateUserProfile(
  userId: string,
  updates: { name?: string; email?: string },
): Promise<UserDocument | null> {
  const user = await UserModel.findById(userId);
  if (!user) return null;

  if (updates.name !== undefined) {
    user.name = updates.name;
  }
  if (updates.email !== undefined) {
    user.email = updates.email.toLowerCase();
  }

  await user.save();
  return user;
}

// ---------------------------------------------------------------------------
// Apply for organizer status (POST /organizers/apply)
// ---------------------------------------------------------------------------

export async function applyOrganizer(
  userId: string,
  input: { businessName: string; phone: string },
): Promise<UserDocument> {
  const user = await UserModel.findById(userId);
  if (!user) {
    const err: any = new Error('User not found');
    err.statusCode = 404;
    throw err;
  }

  // Only attendees can apply; check if already has organizer role/profile
  const profileStatus = user.organizerProfile?.status;
  if (profileStatus === 'pending' || profileStatus === 'approved') {
    const err: any = new Error('Organizer application already exists or is approved');
    err.statusCode = 400;
    throw err;
  }

  user.organizerProfile = {
    businessName: input.businessName,
    phone: input.phone,
    status: 'pending',
  };

  user.status = 'active';
  await user.save();

  return user;
}

// ---------------------------------------------------------------------------
// Get user's organizer profile status
// ---------------------------------------------------------------------------

export async function getOrganizerProfileStatus(
  userId: string,
): Promise<OrganizerProfileStatus | null> {
  const user = await UserModel.findById(userId);
  if (!user || !user.organizerProfile) return null;
  return user.organizerProfile.status;
}

export type { UserRole, UserStatus, OrganizerProfileStatus };
