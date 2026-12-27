/**
 * Notifications module public API.
 * Exports email sending functions and queue helpers.
 */

export {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendOrderConfirmationEmail,
  sendRefundUpdateEmail,
  sendEventCancellationEmail,
  sendOrganizerApprovalEmail,
  sendEmailDirectly,
  scheduleOrderExpiry,
  scheduleRefundJob,
} from './service';
export { closeQueues } from './queue';
export type { EmailJobData, EmailJobType, EmailProvider } from './emailTypes';
export { createEmailProvider, MockEmailProvider, ResendEmailProvider } from './provider';
export { enqueueEmail, enqueueOrderExpiry, enqueueRefund, addExpirySweepJob } from './queue';
