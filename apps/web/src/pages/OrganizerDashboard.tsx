import { useQuery } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  DollarSign,
  Ticket as TicketIcon,
  TicketCheck,
} from 'lucide-react';
import { analyticsApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { OrganizerStats } from '@/types';

export function OrganizerDashboard() {
  const {
    data: stats,
    isLoading,
    error,
  } = useQuery<OrganizerStats>({
    queryKey: ['organizer-stats'],
    queryFn: async () => {
      const res = await analyticsApi.getOrganizerStats();
      return res.data.data;
    },
  });

  if (isLoading) return <Loader />;
  if (error || !stats) {
    return (
      <ErrorMessage message={getApiErrorMessage(error, 'Failed to load organizer dashboard.')} />
    );
  }

  const maxRevenue = Math.max(1, ...stats.salesOverTime.map((d) => d.revenueKobo));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Organizer Dashboard</h1>
        <p className="mt-0.5 text-sm text-gray-600">
          Track ticket sales, platform fees, refunds, and net earnings across your events
        </p>
      </div>

      {/* Primary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          icon={<CalendarIcon className="h-7 w-7 text-blue-500" />}
          accent="bg-blue-50"
        />
        <StatCard
          title="Total Orders"
          value={stats.totalOrders}
          icon={<TicketIcon className="h-7 w-7 text-indigo-500" />}
          accent="bg-indigo-50"
        />
        <StatCard
          title="Paid Orders"
          value={stats.totalOrdersPaid}
          icon={<TicketCheck className="h-7 w-7 text-purple-500" />}
          accent="bg-purple-50"
        />
        <StatCard
          title="Net Earnings"
          value={formatNaira(stats.netEarningsKobo)}
          icon={<DollarSign className="h-7 w-7 text-emerald-600" />}
          accent="bg-emerald-50"
        />
      </div>

      {/* Financial breakdown */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Gross Sales</p>
          <p className="mt-1 text-xl font-bold text-gray-900">{formatNaira(stats.totalKobo)}</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Platform Fees</p>
          <p className="mt-1 text-xl font-bold text-gray-900">
            -{formatNaira(stats.platformFeeKobo)}
          </p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Refunds</p>
          <p className="mt-1 text-xl font-bold text-gray-900">-{formatNaira(stats.refundedKobo)}</p>
        </div>
      </div>

      {/* Sales over time */}
      <section className="card">
        <h2 className="mb-6 text-lg font-bold text-gray-900">Sales Over Time</h2>
        {stats.salesOverTime.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No paid sales recorded yet.</p>
        ) : (
          <div className="flex h-64 items-end gap-3 overflow-x-auto pb-2 pt-6">
            {stats.salesOverTime.map((day) => {
              const heightPct = Math.max(4, Math.round((day.revenueKobo / maxRevenue) * 100));
              return (
                <div
                  key={day.date}
                  className="flex min-w-[56px] flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[11px] font-medium text-gray-600">
                    {formatNaira(day.revenueKobo)}
                  </span>
                  <div className="flex h-44 w-full items-end">
                    <div
                      className="w-full rounded-t-md bg-indigo-500 transition-all duration-300 hover:bg-indigo-600"
                      style={{ height: `${heightPct}%` }}
                      title={`${day.date}: ${formatNaira(day.revenueKobo)} (${day.orders} orders)`}
                    />
                  </div>
                  <span className="text-xs text-gray-500">
                    {new Date(day.date).toLocaleDateString('en-NG', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Tickets sold by type */}
      <section className="card">
        <h2 className="mb-4 text-lg font-bold text-gray-900">Tickets Sold by Type</h2>
        {stats.ticketsSoldPerType.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No tickets sold yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-gray-500">
                  <th className="px-4 py-3 font-medium">Ticket Type</th>
                  <th className="px-4 py-3 text-right font-medium">Quantity</th>
                  <th className="px-4 py-3 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {stats.ticketsSoldPerType.map((tt) => (
                  <tr key={tt.ticketTypeId} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{tt.ticketTypeName}</td>
                    <td className="px-4 py-3 text-right font-medium">{tt.quantity}</td>
                    <td className="px-4 py-3 text-right text-gray-900">
                      {formatNaira(tt.revenueKobo)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
  accent,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className={`rounded-xl border border-gray-100 p-5 ${accent}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
        </div>
        {icon}
      </div>
    </div>
  );
}

export default OrganizerDashboard;
