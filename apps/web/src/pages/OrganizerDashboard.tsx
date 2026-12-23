import { useQuery } from '@tanstack/react-query';
import { analyticsApi } from '@/lib/api';
import { Loader } from '@/components/Loader';
import {
  Calendar as CalendarIcon,
  Ticket as TicketIcon,
  DollarSign as DollarIcon,
  TicketCheck as TicketCheckIcon,
} from 'lucide-react';

interface OrganizerStats {
  totalEvents: number;
  totalOrders: number;
  totalOrdersPaid: number;
  netEarningsKobo: number;
  salesOverTime: Array<{ date: string; revenueKobo: number }>;
  ticketsSoldPerType: Array<{
    ticketTypeId: string;
    ticketTypeName: string;
    quantity: number;
    revenueKobo: number;
  }>;
}

export function OrganizerDashboard() {
  const { data: stats, isLoading } = useQuery<OrganizerStats>({
    queryKey: ['organizer-stats'],
    queryFn: async () => {
      const res = await analyticsApi.get('/organizer/stats');
      return res.data.data;
    },
  });

  if (isLoading) return <Loader />;
  if (!stats) return <div className="text-center py-20 text-gray-500">Loading dashboard...</div>;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Organizer Dashboard</h1>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          icon={<CalendarIcon className="w-8 h-8 opacity-20" />}
          color="bg-blue-50 text-blue-600"
        />
        <StatCard
          title="Total Orders"
          value={stats.totalOrders}
          icon={<TicketIcon className="w-8 h-8 opacity-20" />}
          color="bg-green-50 text-green-600"
        />
        <StatCard
          title="Paid Orders"
          value={stats.totalOrdersPaid}
          icon={<TicketCheckIcon className="w-8 h-8 opacity-20" />}
          color="bg-purple-50 text-purple-600"
        />
        <StatCard
          title="Net Earnings"
          value={`₦${(stats.netEarningsKobo / 100).toLocaleString()}`}
          icon={<DollarIcon className="w-8 h-8 opacity-20" />}
          color="bg-emerald-50 text-emerald-600"
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Sales Over Time</h3>
        <div className="flex items-end gap-2 h-64">
          {stats.salesOverTime.map((day, i) => (
            <div key={day.date} className="flex flex-col items-center justify-end gap-1 w-full">
              <div
                className={`w-full rounded-t-md bg-indigo-200 transition-all duration-300`}
                style={{ height: `${Math.min((day.revenueKobo / 100000) * 100, 100)}%` }}
              >
                <span className="absolute -top-4 right-1/2 -translate-x-1/2 text-xs text-gray-600">
                  ₦{(day.revenueKobo / 100).toLocaleString()}
                </span>
              </div>
              <span className="text-xs text-gray-500">
                {new Date(day.date).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8 bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Tickets Sold by Type</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b text-sm text-gray-600">
                <th className="px-4 py-3 font-medium">Ticket Type</th>
                <th className="px-4 py-3 text-right font-medium">Quantity</th>
                <th className="px-4 py-3 text-right font-medium">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {stats.ticketsSoldPerType.map((tt) => (
                <tr key={tt.ticketTypeId} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-3">{tt.ticketTypeName}</td>
                  <td className="px-4 py-3 text-right font-medium">{tt.quantity}</td>
                  <td className="px-4 py-3 text-right">
                    ₦{(tt.revenueKobo / 100).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className={`${color} rounded-xl p-6`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
        </div>
        {icon}
      </div>
    </div>
  );
}

export default OrganizerDashboard;
