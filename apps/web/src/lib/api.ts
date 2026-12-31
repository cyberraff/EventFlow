import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';

// In-memory access token storage (refresh token lives in httpOnly cookie)
let accessToken: string | null = null;
let onAuthExpired: (() => void) | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setOnAuthExpired(handler: (() => void) | null): void {
  onAuthExpired = handler;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

function shouldSkipRefresh(url?: string): boolean {
  if (!url) return false;
  return SKIP_REFRESH_PATHS.some((path) => url.includes(path));
}

// Single-flight refresh promise shared by AuthContext mount and 401 interceptor
// so concurrent calls (including React StrictMode double-mount) only rotate the cookie once.
export interface RefreshResult {
  accessToken: string;
  user?: unknown;
}

let refreshPromise: Promise<RefreshResult | null> | null = null;

export const api: AxiosInstance = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function performTokenRefresh(): Promise<RefreshResult | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post('/api/v1/auth/refresh', {}, { withCredentials: true })
      .then((res) => {
        const newToken: string | undefined = res.data?.data?.accessToken;
        if (newToken) {
          setAccessToken(newToken);
          return { accessToken: newToken, user: res.data?.data?.user };
        }
        setAccessToken(null);
        return null;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken && config.headers) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh(originalRequest.url)
    ) {
      originalRequest._retry = true;
      const result = await performTokenRefresh();

      if (result?.accessToken) {
        originalRequest.headers.Authorization = `Bearer ${result.accessToken}`;
        return api(originalRequest);
      }

      onAuthExpired?.();
    }

    return Promise.reject(error);
  },
);

// Helper sub-clients mapped to the API's actual mounted paths
export const authApi = {
  register: (payload: { name: string; email: string; password: string }) =>
    api.post('/auth/register', payload),
  verifyEmail: (token: string) => api.post('/auth/verify-email', { token }),
  login: (payload: { email: string; password: string }) => api.post('/auth/login', payload),
  refresh: () => api.post('/auth/refresh', {}),
  logout: () => api.post('/auth/logout', {}),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  resetPassword: (payload: { token: string; password: string }) =>
    api.post('/auth/reset-password', payload),
};

export const usersApi = {
  getMe: () => api.get('/me'),
  updateMe: (payload: { name?: string; email?: string }) => api.patch('/me', payload),
  applyOrganizer: (payload: { businessName: string; phone: string }) =>
    api.post('/organizers/apply', payload),
};

export const eventsApi = {
  list: (params?: {
    search?: string;
    city?: string;
    category?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
    sortBy?: 'startsAt' | 'title';
  }) => api.get('/events', { params }),
  listMine: (params?: { page?: number; limit?: number }) => api.get('/events/mine', { params }),
  getBySlug: (slug: string) => api.get(`/events/${encodeURIComponent(slug)}`),
  getById: (id: string) => api.get(`/events/manage/${encodeURIComponent(id)}`),
  update: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      category?: string;
      venue?: { name: string; address: string; city: string };
      startsAt?: string;
      endsAt?: string;
      timezone?: string;
      refundPolicy?: { type: string; daysBeforeEvent?: number };
    },
  ) => api.patch(`/events/${encodeURIComponent(id)}`, payload),
  cancel: (id: string) => api.post(`/events/${encodeURIComponent(id)}/cancel`),
  addStaff: (
    eventId: string,
    payload: {
      action: 'add' | 'remove';
      userId?: string;
      email?: string;
    },
  ) => api.post(`/events/${encodeURIComponent(eventId)}/staff`, payload),
  getStats: (eventId: string) => api.get(`/events/${encodeURIComponent(eventId)}/stats`),
  checkin: (eventId: string, payload: { qrPayload?: string; code?: string }) =>
    api.post(`/events/${encodeURIComponent(eventId)}/checkin`, payload),
  getCheckinStats: (eventId: string) =>
    api.get(`/events/${encodeURIComponent(eventId)}/checkin/stats`),
  getCheckinAttendees: (
    eventId: string,
    params?: {
      page?: number;
      limit?: number;
      search?: string;
    },
  ) => api.get(`/events/${encodeURIComponent(eventId)}/checkin/attendees`, { params }),
  getEventRefundRequests: (eventId: string) =>
    api.get(`/events/${encodeURIComponent(eventId)}/refund-requests`),
  create: (payload: {
    title: string;
    description: string;
    category: string;
    venue: { name: string; address: string; city: string };
    startsAt: string;
    endsAt: string;
    timezone?: string;
    refundPolicy: { type: string; daysBeforeEvent?: number };
  }) => api.post('/events', payload),
  submit: (eventId: string, payload: { action: 'submit' | 'publish' }) =>
    api.post(`/events/${encodeURIComponent(eventId)}/submit`, payload),
  addTicketType: (
    eventId: string,
    payload: {
      name: string;
      description: string;
      priceKobo: number;
      capacity: number;
      maxPerOrder: number;
      saleStartsAt: string;
      saleEndsAt: string;
      isHidden: boolean;
    },
  ) => api.post(`/events/${encodeURIComponent(eventId)}/ticket-types`, payload),
  updateTicketType: (
    eventId: string,
    typeId: string,
    payload: {
      name?: string;
      description?: string;
      priceKobo?: number;
      capacity?: number;
      maxPerOrder?: number;
      saleStartsAt?: string;
      saleEndsAt?: string;
      isHidden?: boolean;
    },
  ) =>
    api.patch(
      `/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(typeId)}`,
      payload,
    ),
  deleteTicketType: (eventId: string, typeId: string) =>
    api.delete(`/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(typeId)}`),
};

export const ordersApi = {
  create: (payload: {
    eventId: string;
    items: Array<{ ticketTypeId: string; quantity: number }>;
    buyerEmail: string;
  }) => api.post('/orders', payload),
  listMine: (params?: { page?: number; limit?: number }) => api.get('/orders', { params }),
  getById: (orderId: string) => api.get(`/orders/${encodeURIComponent(orderId)}`),
  cancel: (orderId: string) => api.post(`/orders/${encodeURIComponent(orderId)}/cancel`),
  pay: (orderId: string) => api.post(`/orders/${encodeURIComponent(orderId)}/pay`),
  getPaymentStatus: (orderId: string) =>
    api.get(`/orders/${encodeURIComponent(orderId)}/payment-status`),
  requestRefund: (orderId: string, payload: { ticketIds: string[]; reason: string }) =>
    api.post(`/orders/${encodeURIComponent(orderId)}/refund-requests`, payload),
  decideRefund: (refundId: string, payload: { decision: 'approve' | 'reject'; reason?: string }) =>
    api.post(`/refund-requests/${encodeURIComponent(refundId)}/decision`, payload),
};

export const ticketsApi = {
  listMine: () => api.get('/tickets'),
  getPdfInfo: (ticketId: string) => api.get(`/tickets/${encodeURIComponent(ticketId)}/pdf`),
};

export const analyticsApi = {
  getOrganizerStats: () => api.get('/organizer/stats'),
  getAdminStats: () => api.get('/admin/stats'),
  getEventStats: (eventId: string) => api.get(`/events/${encodeURIComponent(eventId)}/stats`),
};

export const adminApi = {
  getUsers: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
  }) => api.get('/admin/users', { params }),
  updateUserStatus: (userId: string, status: 'active' | 'suspended') =>
    api.patch(`/admin/users/${encodeURIComponent(userId)}/status`, { status }),
  listPendingOrganizers: (params?: { page?: number; limit?: number }) =>
    api.get('/admin/organizers/pending', { params }),
  decideOrganizer: (
    organizerId: string,
    payload: {
      decision: 'approve' | 'reject';
      reviewNote?: string;
      subaccountCode?: string;
    },
  ) => api.post(`/admin/organizers/${encodeURIComponent(organizerId)}/decision`, payload),
  listEvents: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get('/admin/events', { params }),
  decideEvent: (
    eventId: string,
    payload: {
      decision: 'approve' | 'reject' | 'suspend';
      reviewNote?: string;
    },
  ) => api.post(`/admin/events/${encodeURIComponent(eventId)}/decision`, payload),
  listOrders: (params?: { page?: number; limit?: number; status?: string; eventId?: string }) =>
    api.get('/admin/orders', { params }),
  getAuditLogs: (params?: { page?: number; limit?: number; actorId?: string; action?: string }) =>
    api.get('/admin/audit-logs', { params }),
};

export default api;
