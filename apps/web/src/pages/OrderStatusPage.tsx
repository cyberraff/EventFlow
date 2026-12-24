import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, CreditCard, XCircle } from 'lucide-react';
import { ordersApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatDateTime, formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { OrderDetail } from '@/types';

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function OrderStatusPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');
  const [now, setNow] = useState(Date.now());

  const {
    data: order,
    isLoading,
    error,
  } = useQuery<OrderDetail>({
    queryKey: ['order', id],
    queryFn: async () => {
      const res = await ordersApi.getById(id!);
      return res.data.data;
    },
    enabled: !!id,
    refetchInterval: (query) => (query.state.data?.status === 'pending' ? 5000 : false),
  });

  useEffect(() => {
    if (order?.status !== 'pending') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order?.status]);

  const payMutation = useMutation({
    mutationFn: async () => {
      const res = await ordersApi.pay(id!);
      return res.data.data as { authorizationUrl?: string; reference: string };
    },
    onSuccess: (data) => {
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      } else {
        setActionError('Payment link could not be generated. Please refresh or try again.');
      }
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to initialize payment.'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      await ordersApi.cancel(id!);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', id] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to cancel order.'));
    },
  });

  if (isLoading) return <Loader />;
  if (error || !order) {
    return (
      <div className="space-y-4 py-10 text-center">
        <ErrorMessage message={getApiErrorMessage(error, 'Order not found.')} />
        <Link to="/orders" className="btn btn-secondary">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const remainingMs = new Date(order.reservationExpiresAt).getTime() - now;
  const reservationExpired = order.status === 'pending' && remainingMs <= 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="card space-y-6">
        {/* Status header */}
        <div className="flex flex-col items-center gap-2 border-b border-gray-100 pb-6 text-center">
          {order.status === 'paid' ? (
            <>
              <CheckCircle2 className="h-12 w-12 text-green-600" />
              <h1 className="text-2xl font-bold text-gray-900">Payment confirmed</h1>
              <p className="text-sm text-gray-600">
                Your order <span className="font-mono font-medium">{order.orderNumber}</span> is
                complete.
              </p>
            </>
          ) : order.status === 'pending' && !reservationExpired ? (
            <>
              <Clock className="h-12 w-12 text-amber-500" />
              <h1 className="text-2xl font-bold text-gray-900">Tickets reserved</h1>
              <p className="text-sm text-gray-600">
                Complete payment before your reservation expires in{' '}
                <span className="font-mono font-semibold text-amber-700">
                  {formatCountdown(remainingMs)}
                </span>
              </p>
            </>
          ) : (
            <>
              <XCircle className="h-12 w-12 text-red-500" />
              <h1 className="text-2xl font-bold text-gray-900 capitalize">
                Order {order.status.replace('_', ' ')}
              </h1>
              <p className="text-sm text-gray-600">
                {reservationExpired
                  ? 'Your ticket reservation expired before payment completed.'
                  : `Order ${order.orderNumber} is currently ${order.status.replace('_', ' ')}.`}
              </p>
            </>
          )}
        </div>

        {/* Order items */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Order Summary
          </h2>
          <div className="divide-y rounded-lg border border-gray-200">
            {order.items.map((item, idx) => (
              <div
                key={`${item.ticketTypeId}-${idx}`}
                className="flex items-center justify-between px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-gray-900">{item.name}</p>
                  <p className="text-xs text-gray-500">
                    {item.quantity} ×{' '}
                    {item.unitPriceKobo === 0 ? 'Free' : formatNaira(item.unitPriceKobo)}
                  </p>
                </div>
                <span className="font-medium text-gray-900">
                  {item.unitPriceKobo === 0
                    ? 'Free'
                    : formatNaira(item.unitPriceKobo * item.quantity)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between bg-gray-50 px-4 py-3 text-base font-bold text-gray-900">
              <span>Total</span>
              <span>{order.totalKobo === 0 ? 'Free' : formatNaira(order.totalKobo)}</span>
            </div>
          </div>
          <div className="text-xs text-gray-500">
            <p>Delivery email: {order.buyerEmail}</p>
            {order.paidAt && <p>Paid at: {formatDateTime(order.paidAt)}</p>}
          </div>
        </div>

        {actionError && <ErrorMessage message={actionError} />}

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          {order.status === 'paid' && (
            <Link to="/tickets" className="btn btn-primary flex-1">
              View My Tickets
            </Link>
          )}

          {order.status === 'pending' && !reservationExpired && order.totalKobo > 0 && (
            <button
              type="button"
              onClick={() => {
                setActionError('');
                payMutation.mutate();
              }}
              disabled={payMutation.isPending}
              className="btn btn-primary flex-1 gap-2"
            >
              <CreditCard className="h-4 w-4" />
              {payMutation.isPending ? 'Redirecting to Paystack...' : 'Pay with Paystack'}
            </button>
          )}

          {order.status === 'pending' && (
            <button
              type="button"
              onClick={() => {
                setActionError('');
                cancelMutation.mutate();
              }}
              disabled={cancelMutation.isPending}
              className="btn btn-secondary"
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Order'}
            </button>
          )}

          <Link to="/orders" className="btn btn-secondary">
            All Orders
          </Link>
        </div>
      </div>
    </div>
  );
}

export default OrderStatusPage;
