/**
 * Orders controller — HTTP layer only.
 * Parses request, calls service, sends response. No business logic here.
 */

import { Request, Response, NextFunction } from 'express';
import { createPendingOrder, cancelPendingOrder, listUserOrders, OrderError } from './service';
import { getOrderAccess, isValidObjectId } from '../../utils/access';
import type { AuthenticatedRequest } from '../../middleware/auth';

// ---------------------------------------------------------------------------
// POST /orders — Reserve tickets and create pending order
// ---------------------------------------------------------------------------

export async function handleCreateOrder(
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

    const { eventId, items, buyerEmail } = req.body;

    const order = await createPendingOrder({
      userId: req.authUser.userId,
      eventId,
      items,
      buyerEmail,
    });

    res.status(201).json({
      data: {
        id: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
        totalKobo: order.totalKobo,
        reservationExpiresAt: order.reservationExpiresAt,
        items: order.items,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /orders — My orders (attendee)
// ---------------------------------------------------------------------------

export async function handleListMyOrders(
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

    const page = req.query.page ? parseInt(String(req.query.page), 10) : 1;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 20;

    const { orders, total } = await listUserOrders(req.authUser.userId, page, limit);

    res.json({
      data: orders.map((o) => ({
        id: o._id,
        orderNumber: o.orderNumber,
        status: o.status,
        totalKobo: o.totalKobo,
        createdAt: o.createdAt,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// GET /orders/:id — Order detail (owner)
// ---------------------------------------------------------------------------

export async function handleGetOrder(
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

    const orderId = req.params.id;

    if (!isValidObjectId(orderId)) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Order not found' },
      });
      return;
    }

    const { order: found, allowed } = await getOrderAccess(orderId, req.authUser);

    if (!found) {
      res.status(404).json({
        error: { code: 'not_found', message: 'Order not found' },
      });
      return;
    }

    if (!allowed) {
      res.status(403).json({
        error: { code: 'forbidden', message: 'You do not have access to this order' },
      });
      return;
    }

    res.json({
      data: {
        id: found._id,
        orderNumber: found.orderNumber,
        status: found.status,
        totalKobo: found.totalKobo,
        items: found.items,
        reservationExpiresAt: found.reservationExpiresAt,
        paidAt: found.paidAt,
        buyerEmail: found.buyerEmail,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// POST /orders/:id/cancel — Cancel a pending order and release stock
// ---------------------------------------------------------------------------

export async function handleCancelOrder(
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

    const order = await cancelPendingOrder(req.params.id, req.authUser.userId);

    res.json({
      data: {
        id: order._id,
        orderNumber: order.orderNumber,
        status: order.status,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ---------------------------------------------------------------------------
// Error handler for OrderError
// ---------------------------------------------------------------------------

export function orderErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (err instanceof OrderError) {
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
