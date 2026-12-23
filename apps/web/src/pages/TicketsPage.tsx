import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ticketsApi } from '@/lib/api';
import { Loader } from '@/components/Loader';
import { TicketCard } from '@/components/TicketCard';

export function TicketsPage() {
  const { data: tickets, isLoading } = useQuery({
    queryKey: ['tickets'],
    queryFn: async () => {
      const res = await ticketsApi.get('');
      return res.data.data;
    },
  });

  if (isLoading) return <Loader />;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-bold text-gray-900">My Tickets</h1>
      </div>

      {tickets.length === 0 ? (
        <div className="text-center py-20">
          <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1}
                d="M17 20h5v-2a3 3 0 00-5.356-1.584M5 7v4l2-2m2-2l2-2m-2 2l2-2m-2 2l2-2m-2 2l2-2m-2 2l2-2m-2 2l2-2"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No tickets yet</h3>
          <p className="text-gray-500 mt-1">Start browsing events to get your tickets.</p>
          <Link
            to="/events"
            className="mt-4 text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            Browse Events →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tickets.map((ticket: any) => (
            <TicketCard key={ticket._id} ticketType={ticket} />
          ))}
        </div>
      )}
    </div>
  );
}

export default TicketsPage;
