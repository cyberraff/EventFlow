import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar } from 'lucide-react';
import { eventsApi } from '@/lib/api';
import { EventCard } from '@/components/EventCard';
import { ErrorMessage, Loader } from '@/components/Loader';
import { getApiErrorMessage } from '@/lib/utils';
import type { Event } from '@/types';

export function HomePage() {
  const {
    data: events = [],
    isLoading,
    error,
  } = useQuery<Event[]>({
    queryKey: ['events', 'featured'],
    queryFn: async () => {
      const res = await eventsApi.list({ page: 1, limit: 8 });
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
  });

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-700 px-6 py-12 text-white shadow-sm sm:px-10 sm:py-16">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Discover and book unforgettable events across Nigeria
          </h1>
          <p className="mt-3 text-base text-indigo-100 sm:text-lg">
            Conferences, concerts, workshops, and meetups — instant QR tickets with secure Paystack
            checkout.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/events"
              className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Browse Events
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/organizer/dashboard"
              className="inline-flex items-center gap-2 rounded-md border border-indigo-300 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500/30"
            >
              Host an Event
            </Link>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Upcoming Events</h2>
            <p className="mt-0.5 text-sm text-gray-600">Handpicked events happening soon</p>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <Loader />
        ) : error ? (
          <ErrorMessage message={getApiErrorMessage(error, 'Failed to load events.')} />
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
            <Calendar className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <h3 className="text-lg font-medium text-gray-900">No upcoming events yet</h3>
            <p className="mt-1 text-sm text-gray-500">Check back soon for new events.</p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {events.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default HomePage;
