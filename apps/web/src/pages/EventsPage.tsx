import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { eventsApi } from '@/lib/api';
import { EventCard } from '@/components/EventCard';
import { ErrorMessage, Loader } from '@/components/Loader';
import { getApiErrorMessage } from '@/lib/utils';
import type { Event, PaginationMeta } from '@/types';

const PAGE_SIZE = 12;

export function EventsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Debounce keyword input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, error, isFetching } = useQuery<{
    events: Event[];
    meta: PaginationMeta;
  }>({
    queryKey: ['events', search, city, category, dateFrom, dateTo, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: PAGE_SIZE };
      if (search) params.search = search;
      if (city) params.city = city;
      if (category) params.category = category;
      if (dateFrom) params.dateFrom = new Date(`${dateFrom}T00:00:00.000Z`).toISOString();
      if (dateTo) params.dateTo = new Date(`${dateTo}T23:59:59.999Z`).toISOString();

      const res = await eventsApi.list(params);
      return {
        events: Array.isArray(res.data?.data) ? res.data.data : [],
        meta: res.data?.meta ?? { page, limit: PAGE_SIZE, total: 0, totalPages: 1 },
      };
    },
  });

  const events = data?.events ?? [];
  const meta = data?.meta;
  const hasFilters = !!(searchInput || city || category || dateFrom || dateTo);

  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setCity('');
    setCategory('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Discover Events</h1>
          <p className="mt-0.5 text-sm text-gray-600">
            Find your next experience by keyword, city, category, or date
          </p>
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="self-start text-sm font-medium text-indigo-600 hover:text-indigo-700"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search events..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="input pl-9"
            aria-label="Search events"
          />
        </div>

        <select
          value={city}
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          className="input"
          aria-label="Filter by city"
        >
          <option value="">All Cities</option>
          <option value="Lagos">Lagos</option>
          <option value="Abuja">Abuja</option>
          <option value="Port Harcourt">Port Harcourt</option>
          <option value="Ibadan">Ibadan</option>
          <option value="Enugu">Enugu</option>
        </select>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="input"
          aria-label="Filter by category"
        >
          <option value="">All Categories</option>
          <option value="technology">Technology</option>
          <option value="music">Music</option>
          <option value="business">Business</option>
          <option value="arts">Arts</option>
          <option value="sports">Sports</option>
          <option value="food">Food</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="input"
          aria-label="Start date"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="input"
          aria-label="End date"
        />
      </div>

      {isLoading ? (
        <Loader />
      ) : error ? (
        <ErrorMessage message={getApiErrorMessage(error, 'Failed to load events.')} />
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <SlidersHorizontal className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <h3 className="text-lg font-medium text-gray-900">No events found</h3>
          <p className="mt-1 text-sm text-gray-500">
            Try adjusting your search query or clearing your filters.
          </p>
          {hasFilters && (
            <button type="button" onClick={clearFilters} className="btn btn-secondary mt-4">
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>
              Showing {events.length} of {meta?.total ?? events.length} event(s)
              {isFetching ? ' · Updating...' : ''}
            </span>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {events.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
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
        </>
      )}
    </div>
  );
}

export default EventsPage;
