import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCcw } from 'lucide-react';
import { eventsApi, ordersApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { Event } from '@/types';

export function OrganizerEventPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');

  const {
    data: event,
    isLoading: eventLoading,
    error: eventError,
  } = useQuery<Event>({
    queryKey: ['event', id],
    queryFn: async () => {
      const res = await eventsApi.getById(id!);
      return res.data.data;
    },
    enabled: !!id,
  });

  const { data: checkinStats } = useQuery({
    queryKey: ['checkin-stats', id],
    queryFn: async () => {
      const res = await eventsApi.getCheckinStats(id!);
      return res.data.data;
    },
    enabled: !!id,
  });

  const [refundRequests, setRefundRequests] = useState<any[]>([]);
  const [refundsLoading, setRefundsLoading] = useState(false);

  const loadRefundRequests = async () => {
    setRefundsLoading(true);
    try {
      const res = await eventsApi.getEventRefundRequests(id!);
      setRefundRequests(res.data?.data || []);
    } catch {
      setRefundRequests([]);
    } finally {
      setRefundsLoading(false);
    }
  };

  useEffect(() => {
    loadRefundRequests();
  }, [id]);

  const approveRefundMutation = useMutation({
    mutationFn: async ({ refundId }: { refundId: string }) => {
      await ordersApi.decideRefund(refundId, { decision: 'approve' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event-refund-requests', id] });
      loadRefundRequests();
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to approve refund.'));
    },
  });

  const rejectRefundMutation = useMutation({
    mutationFn: async ({ refundId }: { refundId: string }) => {
      await ordersApi.decideRefund(refundId, { decision: 'reject' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event-refund-requests', id] });
      loadRefundRequests();
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to reject refund.'));
    },
  });

  const cancelEventMutation = useMutation({
    mutationFn: async () => {
      await eventsApi.cancel(id!);
    },
    onSuccess: () => {
      navigate('/organizer/dashboard');
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to cancel event.'));
    },
  });

  if (eventLoading) return <Loader />;
  if (eventError || !event) {
    return (
      <div className="space-y-4 py-10 text-center">
        <ErrorMessage message={getApiErrorMessage(eventError, 'Event not found.')} />
        <Link to="/organizer/dashboard" className="btn btn-secondary">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{event.title}</h1>
        <div className="flex gap-2">
          <Link to="/organizer/dashboard" className="btn btn-secondary">
            ← Back to Dashboard
          </Link>
          <button
            type="button"
            onClick={() => navigate(`/organizer/events/${id}/edit`)}
            className="btn btn-outline"
          >
            Edit Event
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'Are you sure you want to cancel this event? All paid orders will be refunded.',
                )
              ) {
                cancelEventMutation.mutate();
              }
            }}
            disabled={cancelEventMutation.isPending}
            className="btn btn-error"
          >
            {cancelEventMutation.isPending ? 'Cancelling...' : 'Cancel Event'}
          </button>
        </div>
      </div>

      {actionError && <ErrorMessage message={actionError} />}

      {/* Event Overview */}
      <div className="card space-y-6">
        <h2 className="text-lg font-bold text-gray-900">Event Details</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-gray-600">Status</p>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                event.status === 'published'
                  ? 'bg-green-100 text-green-700'
                  : event.status === 'pending_review'
                    ? 'bg-amber-100 text-amber-700'
                    : event.status === 'cancelled'
                      ? 'bg-red-100 text-red-700'
                      : event.status === 'suspended'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-gray-100 text-gray-700'
              }`}
            >
              {event.status.replace('_', ' ')}
            </span>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-600">Category</p>
            <p className="font-medium text-gray-900">{event.category}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-600">Venue</p>
            <p className="font-medium text-gray-900">{event.venue.name}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-600">Starts</p>
            <p className="font-medium text-gray-900">
              {new Date(event.startsAt).toLocaleDateString()}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-600">Ends</p>
            <p className="font-medium text-gray-900">
              {new Date(event.endsAt).toLocaleDateString()}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-gray-600">Refund Policy</p>
            <p className="font-medium text-gray-900 capitalize">
              {event.refundPolicy.type.replace('_', ' ')}
            </p>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-6 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
            Refund Requests
          </p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{refundRequests.length}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Check-ins</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{checkinStats?.success || 0}</p>
        </div>
      </div>

      {/* Refund Requests */}
      <div className="card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Refund Requests</h2>
          <button
            type="button"
            onClick={loadRefundRequests}
            disabled={refundsLoading}
            className="text-xs text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
          >
            <RefreshCcw className="h-4 w-4" /> Refresh
          </button>
        </div>
        {refundsLoading ? (
          <div className="p-4 text-center">
            <Loader />
          </div>
        ) : refundRequests.length === 0 ? (
          <div className="p-4 text-center text-sm text-gray-500">No refund requests.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3">Refund ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {refundRequests.map((refund) => (
                  <tr key={refund._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono font-medium text-gray-900">
                      {refund._id?.slice(-8)}
                    </td>
                    <td className="px-4 py-3">{formatNaira(refund.amountKobo)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          refund.status === 'approved'
                            ? 'bg-green-100 text-green-700'
                            : refund.status === 'rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {refund.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {refund.status === 'requested' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              approveRefundMutation.mutate({
                                refundId: refund._id,
                              })
                            }
                            disabled={approveRefundMutation.isPending}
                            className="text-xs text-green-600 hover:text-green-700 mr-2"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              rejectRefundMutation.mutate({
                                refundId: refund._id,
                              })
                            }
                            disabled={rejectRefundMutation.isPending}
                            className="text-xs text-red-600 hover:text-red-700"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Management */}
      <div className="card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Staff Management</h2>
        </div>
        <div className="pt-4">
          <p className="text-sm text-gray-600">
            Staff members can scan tickets at check-in for this event.
          </p>
        </div>
      </div>
    </div>
  );
}

export default OrganizerEventPage;
