import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { eventsApi } from '@/lib/api';
import { EventCard } from '@/components/EventCard';
import { Loader } from '@/components/Loader';

export function EventsPage() {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');

  const { data: events, isLoading } = useQuery({
    queryKey: ['events', search, city, category],
    queryFn: async () => {
      const res = await eventsApi.get('', { params: { search, city, category } });
      return res.data.data || [];
    },
  });

  if (isLoading) return <Loader />;

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Discover Events</h1>
          <p className="text-gray-600 mt-1">Find your next experience</p>
        </div>
        <Link
          to="/organizer/dashboard"
          className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
        >
          Create Event
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-4 lg:grid-cols-5 mb-8">
        <div className="relative">
          <input
            type="text"
            placeholder="Search events..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-10"
          />
          <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-4a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="input">
          <option value="">All Cities</option>
          <option value="Lagos">Lagos</option>
          <option value="Abuja">Abuja</option>
          <option value="Port Harcourt">Port Harcourt</option>
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="input">
          <option value="">All Categories</option>
          <option value="technology">Technology</option>
          <option value="music">Music</option>
          <option value="business">Business</option>
          <option value="arts">Arts</option>
          <option value="sports">Sports</option>
          <option value="food">Food</option>
        </select>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {events.length === 0 ? (
          <div className="col-span-full text-center py-20">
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
                  strokeWidth={2}
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v1m-6 9h1.264a1 1 0 000-19.999L5.23 16c.27-.603.854-1.043 1.48-1.043H9a1 1 0 011 1z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-900">No events found</h3>
            <p className="text-gray-500 mt-1">Try adjusting your search or filters.</p>
          </div>
        ) : (
          events.map((event: any) => <EventCard key={event._id} event={event} />)
        )}
      </div>
    </div>
  );
}

export default EventsPage;
