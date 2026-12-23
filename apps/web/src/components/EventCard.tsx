import { Link } from 'react-router-dom';
import { Calendar as CalendarIcon, MapPin, Ticket } from 'lucide-react';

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

export function EventCard({ event }: EventCardProps) {
  const categoryColors: Record<string, string> = {
    technology: 'bg-blue-100 text-blue-700',
    music: 'bg-purple-100 text-purple-700',
    business: 'bg-green-100 text-green-700',
    arts: 'bg-pink-100 text-pink-700',
    sports: 'bg-orange-100 text-orange-700',
    food: 'bg-yellow-100 text-yellow-700',
    other: 'bg-gray-100 text-gray-700',
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200">
      <div className="relative h-64 overflow-hidden">
        {event.coverImage ? (
          <img src={event.coverImage} alt={event.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gray-100 flex items-center justify-center">
            <Ticket className="w-12 h-12 text-gray-300" />
          </div>
        )}
        <div className="absolute top-3 right-3">
          <span
            className={`px-2 py-1 rounded text-xs font-medium ${categoryColors[event.category] || categoryColors.other}`}
          >
            {event.category}
          </span>
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1">
            <h3 className="text-lg font-bold text-gray-900 line-clamp-2">{event.title}</h3>
            <p className="mt-1 text-sm text-gray-600 line-clamp-2">{event.description}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <CalendarIcon className="h-4 w-4" />
            <span>{new Date(event.startsAt).toLocaleDateString()}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <MapPin className="h-4 w-4" />
            <span className="line-clamp-1">{event.venue.name}</span>
          </div>
          <Link
            to={`/events/${event.slug}`}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700"
          >
            View Details
          </Link>
        </div>
      </div>
    </div>
  );
}

export default EventCard;
