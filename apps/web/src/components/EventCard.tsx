import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, MapPin, Ticket } from 'lucide-react';
import { formatDate } from '@/lib/utils';

export interface EventCardProps {
  event: {
    _id: string;
    title: string;
    slug: string;
    description: string;
    category: string;
    coverImage?: string;
    venue: { name: string; address: string; city: string };
    startsAt: string;
    endsAt: string;
    status: string;
  };
}

const categoryColors: Record<string, string> = {
  technology: 'bg-blue-100 text-blue-700',
  music: 'bg-purple-100 text-purple-700',
  business: 'bg-green-100 text-green-700',
  arts: 'bg-pink-100 text-pink-700',
  sports: 'bg-orange-100 text-orange-700',
  food: 'bg-yellow-100 text-yellow-700',
  other: 'bg-gray-100 text-gray-700',
};

export function EventCard({ event }: EventCardProps) {
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow duration-200 hover:shadow-md">
      <Link
        to={`/events/${event.slug}`}
        className="relative block h-48 overflow-hidden bg-gray-100"
      >
        {event.coverImage ? (
          <img
            src={event.coverImage}
            alt={event.title}
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-50 to-purple-50">
            <Ticket className="h-10 w-10 text-indigo-300" />
          </div>
        )}
        <span
          className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
            categoryColors[event.category.toLowerCase()] || categoryColors.other
          }`}
        >
          {event.category}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-4">
        <Link to={`/events/${event.slug}`}>
          <h3 className="line-clamp-2 text-lg font-bold text-gray-900 hover:text-indigo-600">
            {event.title}
          </h3>
        </Link>
        <p className="mt-1.5 line-clamp-2 text-sm text-gray-600">{event.description}</p>

        <div className="mt-4 space-y-1.5 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 shrink-0 text-gray-400" />
            <span>{formatDate(event.startsAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0 text-gray-400" />
            <span className="line-clamp-1">
              {event.venue.name}, {event.venue.city}
            </span>
          </div>
        </div>

        <div className="mt-auto pt-4">
          <Link
            to={`/events/${event.slug}`}
            className="block w-full rounded-md bg-indigo-600 px-4 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            View Details
          </Link>
        </div>
      </div>
    </article>
  );
}

export default EventCard;
