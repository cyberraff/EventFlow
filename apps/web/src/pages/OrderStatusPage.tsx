import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, CreditCard, XCircle } from 'lucide-react';
import { ordersApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatDateTime, formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { OrderDetail } from '@/types';
import { Link, useParams } from 'react-router-dom';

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
      return res.data.data as { authorizationUrl?: string; reference: string; status?: string };
    },
    onSuccess: (data) => {
      if (data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      } else if (data.status === 'paid') {
        queryClient.invalidateQueries({ queryKey: ['order', id] });
        queryClient.invalidateQueries({ queryKey: ['orders'] });
      } else {
        setActionError('Payment could not be completed. Please try again.');
      }
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to process payment.'));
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

  const [refundModalOpen, setRefundModalOpen] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [refundTickets, setRefundTickets] = useState<{ id: string; code: string }[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const refundMutation = useMutation({
    mutationFn: async () => {
      await ordersApi.requestRefund(order!.id, {
        ticketIds: selectedTicketIds,
        reason: refundReason,
      });
    },
    onSuccess: () => {
      setRefundModalOpen(false);
      setRefundReason('');
      setSelectedTicketIds([]);
      queryClient.invalidateQueries({ queryKey: ['order', id] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to request refund.'));
    },
  });

  const fetchTicketsForOrder = async () => {
    setLoadingTickets(true);
    try {
      const res = await ordersApi.listMine();
      const tickets = (res.data?.data || []).filter(
        (t: any) => t.orderId === order!.id && t.status === 'valid',
      );
      setRefundTickets(tickets.map((t: any) => ({ id: t._id, code: t.code })));
      setSelectedTicketIds(tickets.map((t: any) => t._id));
    } catch {
      setRefundTickets([]);
      setSelectedTicketIds([]);
    } finally {
      setLoadingTickets(false);
    }
  };

  const openRefundModal = () => {
    setActionError('');
    void fetchTicketsForOrder();
    setRefundModalOpen(true);
  };

  const closeRefundModal = () => {
    setRefundModalOpen(false);
    setRefundReason('');
    setSelectedTicketIds([]);
    setRefundTickets([]);
  };

  const toggleTicket = (ticketId: string) => {
    setSelectedTicketIds((prev) =>
      prev.includes(ticketId) ? prev.filter((id) => id !== ticketId) : [...prev, ticketId],
    );
  };

  const isTicketSelected = (ticketId: string) => selectedTicketIds.includes(ticketId);

  const allTicketsSelected =
    refundTickets.length > 0 && selectedTicketIds.length === refundTickets.length;

  const toggleAllTickets = () => {
    if (allTicketsSelected) {
      setSelectedTicketIds([]);
    } else {
      setSelectedTicketIds(refundTickets.map((t) => t.id));
    }
  };

  const submitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundReason.trim()) {
      setActionError('Reason is required.');
      return;
    }
    if (selectedTicketIds.length === 0) {
      setActionError('Please select at least one ticket.');
      return;
    }
    await refundMutation.mutateAsync();
  };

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

        <div className="flex flex-wrap gap-3">
          {order.status === 'paid' && (
            <>
              <Link to="/tickets" className="btn btn-primary flex-1">
                View My Tickets
              </Link>
              <button
                type="button"
                onClick={openRefundModal}
                disabled={refundMutation.isPending}
                className="btn btn-outline flex-1 gap-2"
              >
                {refundMutation.isPending ? 'Requesting...' : 'Request Refund'}
              </button>
            </>
          )}
          {order.status === 'pending' && order.totalKobo === 0 && (
            <button
              type="button"
              onClick={() => {
                setActionError('');
                payMutation.mutate();
              }}
              disabled={payMutation.isPending}
              className="btn btn-primary flex-1 gap-2"
            >
              {payMutation.isPending ? 'Confirming...' : 'Confirm Free Order'}
            </button>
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

        {refundModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm"
              onClick={closeRefundModal}
            />
            <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 p-6 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-bold text-gray-900">Request Refund</h2>
                <button
                  type="button"
                  onClick={closeRefundModal}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
              {loadingTickets ? (
                <div className="flex flex-col items-center justify-center py-10">
                  <Loader />
                  <p className="mt-2 text-sm text-gray-600">Loading tickets...</p>
                </div>
              ) : (
                <>
                  <form onSubmit={submitRefund} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Select Tickets to Refund
                      </label>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm text-gray-600">
                          {selectedTicketIds.length} of {refundTickets.length} selected
                        </span>
                        <button
                          type="button"
                          onClick={toggleAllTickets}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          {allTicketsSelected ? 'Deselect All' : 'Select All'}
                        </button>
                      </div>
                      <div className="space-y-2 max-h-40 overflow-y-auto rounded-lg border border-gray-200 p-3 bg-gray-50">
                        {refundTickets.map((ticket) => (
                          <tr key={ticket.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 font-mono font-medium text-gray-900">
                              {ticket.code}
                            </td>
                            <td className="px-4 py-3 text-gray-600">{ticket.code}</td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => toggleTicket(ticket.id)}
                                disabled={selectedTicketIds.includes(ticket.id)}
                                className="text-xs text-gray-600 hover:text-red-500"
                              >
                                {isTicketSelected(ticket.id) ? 'Deselect' : 'Select'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700">
                        Reason for Refund
                      </label>
                      <textarea
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="Please explain why you are requesting a refund (minimum 10 characters)..."
                        rows={4}
                        className="w-full rounded-lg border border-gray-300 p-3 text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                        minLength={10}
                        maxLength={1000}
                        required
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        {refundReason.length}/1000 characters
                      </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={closeRefundModal}
                        disabled={refundMutation.isPending}
                        className="btn btn-secondary"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={
                          refundMutation.isPending ||
                          selectedTicketIds.length === 0 ||
                          refundReason.trim().length < 10
                        }
                        className="btn btn-primary"
                      >
                        {refundMutation.isPending ? 'Requesting...' : 'Request Refund'}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default OrderStatusPage;
