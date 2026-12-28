import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { adminApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatDateTime, getApiErrorMessage } from '@/lib/utils';

export function AdminOrganizersPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-pending-organizers', page],
    queryFn: async () => {
      const res = await adminApi.listPendingOrganizers({ page, limit: 20 });
      return res.data.data;
    },
  });

  const decideOrganizerMutation = useMutation({
    mutationFn: async ({
      organizerId,
      decision,
    }: {
      organizerId: string;
      decision: 'approve' | 'reject';
    }) => {
      await adminApi.decideOrganizer(organizerId, { decision });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-pending-organizers', page] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to process organizer decision.'));
    },
  });

  if (isLoading) return <Loader />;
  if (error)
    return <ErrorMessage message={getApiErrorMessage(error, 'Failed to load organizers.')} />;

  const organizers = data?.data ?? [];
  const meta = data?.meta ?? { page, limit: 20, total: 0, totalPages: 1 };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Organizer Approvals</h1>
      </div>

      {actionError && <ErrorMessage message={actionError} />}

      {organizers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <h3 className="text-lg font-medium text-gray-900">No Pending Organizers</h3>
          <p className="mt-1 text-sm text-gray-500">No organizers are awaiting approval.</p>
        </div>
      ) : (
        <div className="card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Organizer</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Business Name</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Applied</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {organizers.map((user: any) => (
                  <tr key={user.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{user.name}</td>
                    <td className="px-4 py-3 text-gray-600">{user.email}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {user.organizerProfile?.businessName || '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {user.organizerProfile?.phone || '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatDateTime(user.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          decideOrganizerMutation.mutate({
                            organizerId: user.id,
                            decision: 'approve',
                          })
                        }
                        disabled={decideOrganizerMutation.isPending}
                        className="text-xs font-medium text-emerald-600 hover:bg-emerald-50 px-2 py-1 rounded"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          decideOrganizerMutation.mutate({
                            organizerId: user.id,
                            decision: 'reject',
                          })
                        }
                        disabled={decideOrganizerMutation.isPending}
                        className="text-xs text-red-600 hover:bg-red-50 px-2 py-1 rounded"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="btn btn-secondary"
          >
            Previous
          </button>
          <span className="text-sm text-gray-600">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            disabled={page >= meta.totalPages}
            className="btn btn-secondary"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export default AdminOrganizersPage;
