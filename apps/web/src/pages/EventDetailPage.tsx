import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { eventsApi, ordersApi } from '@/lib/api';
import { Loader } from '@/components/Loader';
import { EventCard } from '@/components/EventCard';
import { TicketCard } from '@/components/TicketCard';

export function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const {
    data: event,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['event', slug],
    queryFn: async () => {
      const res = await eventsApi.get(`/${slug!}`);
      return res.data.data;
    },
    enabled: !!slug,
  });

  useMutation({
    mutationFn: async (data: any) => {
      const res = await ordersApi.post('', data);
      return res.data;
    },
    onSuccess: () => {
      navigate('/tickets');
    },
  });

  if (isLoading) return <Loader />;
  if (error || !event)
    return <div className="text-center py-20 text-gray-500">Event not found.</div>;

  const ticketTypes = event.ticketTypes || [];

  return (
    <div className="max-w-7xl mx-auto py-8 px-4">
      <div className="flex flex-col lg:flex-row gap-8">
        <div className="lg:w-2/3">
          <EventCard event={event as any} />
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{event.title}</h1>
          <p className="text-gray-600 mb-4">{event.description}</p>

          <div className="grid gap-4 md:grid-cols-2 mb-6">
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                •
              </span>
              <span>{new Date(event.startsAt).toLocaleDateString()}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                •
              </span>
              <span className="line-clamp-1">{event.venue.name}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                •
              </span>
              <span>{event.category}</span>
            </div>
          </div>

          <div className="bg-blue-50 rounded-lg p-4 mb-6">
            <h3 className="text-sm font-semibold text-blue-800 mb-2">Refund Policy</h3>
            <p className="text-sm text-blue-700">
              {event.refundPolicy.type === 'none'
                ? 'No refunds available.'
                : event.refundPolicy.type === 'full_until'
                  ? `Full refund available until ${event.refundPolicy.daysBeforeEvent} days before the event.`
                  : 'Organizer discretion - refunds may be available upon request.'}
            </p>
          </div>
        </div>

        <div className="lg:w-1/3">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 sticky top-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Select Tickets</h2>

            {ticketTypes.length === 0 ? (
              <div className="text-center py-4 text-gray-500">No ticket types available yet.</div>
            ) : (
              ticketTypes.map((ticketType: any) => (
                <TicketCard key={ticketType._id} ticketType={ticketType} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default EventDetailPage;
