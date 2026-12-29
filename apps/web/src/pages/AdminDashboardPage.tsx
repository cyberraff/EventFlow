import { useQuery } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  DollarSign,
  Ticket as TicketIcon,
  TicketCheck,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { analyticsApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { AdminStats } from '@/types';

export function AdminDashboardPage() {
  const {
    data: stats,
    isLoading,
    error,
  } = useQuery<AdminStats>({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const res = await analyticsApi.getAdminStats();
      return res.data.data;
    },
  });

  if (isLoading) return <Loader />;
  if (error || !stats) {
    return <ErrorMessage message={getApiErrorMessage(error, 'Failed to load admin stats.')} />;
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="mt-0.5 text-sm text-gray-600">Platform-wide statistics and oversight</p>
      </div>

      {/* Primary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Users"
          value={stats.totalUsers}
          icon={<Users className="h-7 w-7 text-blue-500" />}
          accent="bg-blue-50"
        />
        <StatCard
          title="Total Organizers"
          value={stats.totalOrganizers}
          icon={<ShieldAlert className="h-7 w-7 text-orange-500" />}
          accent="bg-orange-50"
        />
        <StatCard
          title="Total Events"
          value={stats.totalEvents}
          icon={<CalendarIcon className="h-7 w-7 text-indigo-500" />}
          accent="bg-indigo-50"
        />
        <StatCard
          title="Total Orders"
          value={stats.totalOrders}
          icon={<TicketIcon className="h-7 w-7 text-purple-500" />}
          accent="bg-purple-50"
        />
      </div>

      {/* Financial breakdown */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Gross Sales"
          value={formatNaira(stats.totalKobo)}
          icon={<TicketCheck className="h-7 w-7 text-emerald-500" />}
          accent="bg-emerald-50"
        />
        <StatCard
          title="Platform Fees"
          value={`-${formatNaira(stats.platformFeeKobo)}`}
          icon={<DollarSign className="h-7 w-7 text-gray-500" />}
          accent="bg-gray-50"
        />
        <StatCard
          title="Refunds"
          value={`-${formatNaira(stats.totalRefundedKobo)}`}
          icon={<TicketCheck className="h-7 w-7 text-red-500" />}
          accent="bg-red-50"
        />
        <StatCard
          title="Net Earnings"
          value={formatNaira(stats.netEarningsKobo)}
          icon={<DollarSign className="h-7 w-7 text-green-600" />}
          accent="bg-green-50"
        />
      </div>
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

export default AdminDashboardPage;
