/**
 * Role-based access control (RBAC) middleware.
 * Checks that the authenticated user has one of the required roles.
 * Must be used AFTER authenticate middleware.
 */

import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './auth';
import { logger } from '../config/logger';
import type { UserRole } from '@eventflow/shared';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({
        error: {
          code: 'unauthorized',
          message: 'Authentication required',
        },
      });
      return;
    }

    const hasRole = req.authUser.roles.some((role: string) =>
      allowedRoles.includes(role as UserRole),
    );

    if (!hasRole) {
      logger.warn(
        { userId: req.authUser.userId, roles: req.authUser.roles, required: allowedRoles },
        'Forbidden: insufficient role',
      );
      res.status(403).json({
        error: {
          code: 'forbidden',
          message: 'Insufficient permissions',
        },
      });
      return;
    }

    next();
  };
}

export function authorizeAny(...roles: UserRole[]) {
  return authorizeRoles(...roles);
}
