import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import axios from 'axios';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNaira(kobo: number): string {
  const naira = (kobo || 0) / 100;
  return `₦${naira.toLocaleString('en-NG', {
    minimumFractionDigits: naira % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Date(date).toLocaleDateString(
    'en-NG',
    options ?? {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    },
  );
}

export function formatDateTime(date: string | Date): string {
  return new Date(date).toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toIsoDateTime(value: string): string {
  // HTML datetime-local inputs return values like "2027-01-15T09:00"
  // Zod's z.string().datetime() expects ISO 8601 with seconds: "2027-01-15T09:00:00"
  if (!value) return value;
  const trimmed = value.trim();
  // If it already has seconds (e.g., "2027-01-15T09:00:00"), return as-is
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return trimmed;
  }
  // If it's datetime-local format without seconds, add ":00"
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00`;
  }
  return trimmed;
}

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      { error?: { message?: string; details?: Array<{ message?: string }> } } | undefined;
    if (
      data?.error?.details &&
      Array.isArray(data.error.details) &&
      data.error.details[0]?.message
    ) {
      return data.error.details[0].message;
    }
    if (data?.error?.message) {
      return data.error.message;
    }
    if (err.message) {
      return err.message;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
