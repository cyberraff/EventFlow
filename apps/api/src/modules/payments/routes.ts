/**
 * Payments routes — route definitions only.
 * Maps HTTP methods/paths to controllers. Validation applied via middleware.
 */

import { Router } from 'express';
import { handleInitializePayment, handleGetPaymentStatus, paymentErrorHandler } from './controller';
import { authenticate } from '../../middleware/auth';

const router = Router();

// --- Attendee routes (authenticated) ---
// Mounted at /api/v1/orders in app.ts

router.post('/:id/pay', authenticate, handleInitializePayment);

router.get('/:id/payment-status', authenticate, handleGetPaymentStatus);

// --- Payments-specific error handler ---
router.use(paymentErrorHandler);

export default router;
