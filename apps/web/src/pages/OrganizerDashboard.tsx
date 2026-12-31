import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  DollarSign,
  Plus,
  Ticket as TicketIcon,
  TicketCheck,
} from 'lucide-react';
import { analyticsApi, eventsApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { Event, OrganizerStats } from '@/types';

const eventStatusBadge: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  pending_review: 'bg-amber-100 text-amber-800',
  published: 'bg-emerald-100 text-emerald-800',
  cancelled: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
  suspended: 'bg-orange-100 text-orange-800',
};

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

  const { data: myEvents = [], isLoading: eventsLoading } = useQuery<Event[]>({
    queryKey: ['organizer-events'],
    queryFn: async () => {
      const res = await eventsApi.listMine({ page: 1, limit: 50 });
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
  });

  const [statusFilter, setStatusFilter] = useState<string>('all');

  const statusOptions = [
    { value: 'all', label: 'All' },
    { value: 'draft', label: 'Draft' },
    { value: 'pending_review', label: 'Pending Review' },
    { value: 'published', label: 'Published' },
    { value: 'cancelled', label: 'Cancelled' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'suspended', label: 'Suspended' },
  ];

  const filteredEvents =
    statusFilter === 'all' ? myEvents : myEvents.filter((ev) => ev.status === statusFilter);

  if (isLoading) return <Loader />;
  if (error || !stats) {
    return (
      <ErrorMessage message={getApiErrorMessage(error, 'Failed to load organizer dashboard.')} />
    );
  }

  const maxRevenue = Math.max(1, ...stats.salesOverTime.map((d) => d.revenueKobo));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Organizer Dashboard</h1>
          <p className="mt-0.5 text-sm text-gray-600">
            Track ticket sales, platform fees, refunds, and net earnings across your events
          </p>
        </div>
        <Link to="/organizer/events/new" className="btn btn-primary gap-2 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Create Event
        </Link>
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

      {/* My Events */}
      <section className="card">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-gray-900">My Events</h2>
            <div className="flex items-center gap-1">
              <span className="text-xs font-medium text-gray-500">Filter:</span>
              <div className="flex gap-1">
                {statusOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`px-2 py-1 text-xs rounded border transition-colors ${
                      statusFilter === opt.value
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Link
            to="/organizer/events/new"
            className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            + New event
          </Link>
        </div>
        <p className="text-xs text-gray-500 mb-3">
          {filteredEvents.length} of {myEvents.length} event(s)
        </p>
        {eventsLoading ? (
          <p className="py-6 text-center text-sm text-gray-500">Loading your events...</p>
        ) : filteredEvents.length === 0 ? (
          <div className="rounded-lg bg-gray-50 py-10 text-center">
            <p className="text-sm text-gray-600">
              {statusFilter === 'all'
                ? 'You have not created any events yet.'
                : `No ${statusFilter.replace('_', ' ')} events found.`}
            </p>
            <Link to="/organizer/events/new" className="btn btn-primary mt-4 gap-2">
              <Plus className="h-4 w-4" />
              Create your first event
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-gray-500">
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Starts</th>
                  <th className="px-4 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredEvents.map((ev) => (
                  <tr key={ev._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-medium text-gray-900">{ev.title}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          eventStatusBadge[ev.status] ?? 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {ev.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(ev.startsAt).toLocaleDateString('en-NG', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/organizer/events/${ev._id}`}
                        className="font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
