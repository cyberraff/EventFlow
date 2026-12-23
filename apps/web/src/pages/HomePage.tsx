import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { eventsApi } from '@/lib/api';
import { EventCard } from '@/components/EventCard';
import { Loader } from '@/components/Loader';

export function HomePage() {
  const {
    data: events,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['events'],
    queryFn: async () => {
      const res = await eventsApi.get('');
      return res.data.data;
    },
  });

  if (isLoading) return <Loader />;
  if (error) return <div className="text-center py-20 text-gray-500">Failed to load events.</div>;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Discover Events</h1>
          <p className="text-gray-600 mt-1">
            Discover and attend the best events happening around you.
          </p>
        </div>
        <Link
          to="/organizer/dashboard"
          className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
        >
          Create Event
        </Link>
      </div>

      {events.length === 0 ? (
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
                d="M17 20h5v-2a3 3 0 00-5.356-1.584M5 7v4l2-2m0 0l2-2m-2 2l-2-2m-2 2l2-2m13 9v-4l-2 2m-2 2l2 2m-9-3h.01M8 7h.01M12 10v-3m0 0v3m0-3v3m0-10a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1H9a1 1 0 01-1-1V7a1 1 0 011-1Z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-900">No events yet</h3>
          <p className="text-gray-500 mt-1">Check back soon for upcoming events.</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {events.map((event: any) => (
            <EventCard key={event._id} event={event} />
          ))}
        </div>
      )}
    </div>
  );
}

export default HomePage;
