import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

function createApi(baseURL: string): AxiosInstance {
  const instance = axios.create({
    baseURL,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  instance.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = localStorage.getItem('access_token');
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  return instance;
}

export const authApi = createApi('/api/v1/auth');
export const eventsApi = createApi('/api/v1/events');
export const ordersApi = createApi('/api/v1/orders');
export const paymentsApi = createApi('/api/v1/payments');
export const checkinApi = createApi('/api/v1/checkin');
export const ticketsApi = createApi('/api/v1/tickets');
export const refundsApi = createApi('/api/v1/refunds');
export const analyticsApi = createApi('/api/v1/analytics');
export const adminApi = createApi('/api/v1/admin');

const api = createApi('/api/v1');
export default api;
