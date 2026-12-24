import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShoppingBag } from 'lucide-react';
import { ordersApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatDateTime, formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { OrderSummary, PaginationMeta } from '@/types';

const statusStyles: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-700',
  partially_refunded: 'bg-purple-100 text-purple-700',
  refunded: 'bg-purple-100 text-purple-700',
  expired: 'bg-gray-100 text-gray-600',
  failed: 'bg-red-100 text-red-700',
};

export function OrdersPage() {
  const [page, setPage] = useState(1);

  const { data, isLoading, error } = useQuery<{
    orders: OrderSummary[];
    meta: PaginationMeta;
  }>({
    queryKey: ['orders', page],
    queryFn: async () => {
      const res = await ordersApi.listMine({ page, limit: 15 });
      return {
        orders: Array.isArray(res.data?.data) ? res.data.data : [],
        meta: res.data?.meta ?? { page, limit: 15, total: 0, totalPages: 1 },
      };
    },
  });

  if (isLoading) return <Loader />;
  if (error) return <ErrorMessage message={getApiErrorMessage(error, 'Failed to load orders.')} />;

  const orders = data?.orders ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Orders</h1>
        <p className="mt-0.5 text-sm text-gray-600">
          Track your reservations and completed purchases
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <h3 className="text-lg font-medium text-gray-900">No orders yet</h3>
          <p className="mt-1 text-sm text-gray-500">Find an event and reserve your tickets.</p>
          <Link to="/events" className="btn btn-primary mt-4">
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Order</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Total</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono font-medium text-gray-900">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatDateTime(order.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          statusStyles[order.status] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {order.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">
                      {order.totalKobo === 0 ? 'Free' : formatNaira(order.totalKobo)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/orders/${order.id}/status`}
                        className="font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        View
                      </Link>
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

export default OrdersPage;
