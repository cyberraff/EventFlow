import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import { eventsApi, ordersApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { ErrorMessage, Loader } from '@/components/Loader';
import { TicketCard } from '@/components/TicketCard';
import { formatDateTime, formatNaira, getApiErrorMessage } from '@/lib/utils';
import type { Event, TicketType } from '@/types';

export function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [buyerEmail, setBuyerEmail] = useState('');
  const [checkoutError, setCheckoutError] = useState('');

  const {
    data: event,
    isLoading,
    error,
  } = useQuery<Event>({
    queryKey: ['event', slug],
    queryFn: async () => {
      const res = await eventsApi.getBySlug(slug!);
      return res.data.data;
    },
    enabled: !!slug,
  });

  const ticketTypes: TicketType[] = useMemo(
    () => (event?.ticketTypes ?? []).filter((tt) => !tt.isHidden),
    [event],
  );

  const selectedItems = useMemo(
    () =>
      ticketTypes
        .filter((tt) => (quantities[tt._id] || 0) > 0)
        .map((tt) => ({
          ticketTypeId: tt._id,
          name: tt.name,
          unitPriceKobo: tt.priceKobo,
          quantity: quantities[tt._id],
        })),
    [ticketTypes, quantities],
  );

  const subtotalKobo = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.unitPriceKobo * item.quantity, 0),
    [selectedItems],
  );

  const totalTickets = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems],
  );

  const effectiveEmail = buyerEmail.trim() || user?.email || '';

  const createOrderMutation = useMutation({
    mutationFn: async () => {
      const res = await ordersApi.create({
        eventId: event!._id,
        items: selectedItems.map(({ ticketTypeId, quantity }) => ({ ticketTypeId, quantity })),
        buyerEmail: effectiveEmail,
      });
      return res.data.data as { id: string };
    },
    onSuccess: (order) => {
      navigate(`/orders/${order.id}/status`);
    },
    onError: (err) => {
      setCheckoutError(getApiErrorMessage(err, 'Could not reserve tickets. Please try again.'));
    },
  });

  const handleQuantityChange = (ticketTypeId: string, qty: number) => {
    setCheckoutError('');
    setQuantities((prev) => ({ ...prev, [ticketTypeId]: qty }));
  };

  const handleCheckout = () => {
    setCheckoutError('');
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/events/${slug}` } });
      return;
    }
    if (selectedItems.length === 0) {
      setCheckoutError('Please select at least one ticket.');
      return;
    }
    if (!effectiveEmail) {
      setCheckoutError('Please enter a valid email address for your tickets.');
      return;
    }
    createOrderMutation.mutate();
  };

  if (isLoading) return <Loader />;
  if (error || !event) {
    return (
      <div className="space-y-4 py-12 text-center">
        <ErrorMessage message={getApiErrorMessage(error, 'Event not found.')} />
        <Link to="/events" className="btn btn-secondary">
          Back to Events
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Events
      </Link>

      <div className="grid gap-8 lg:grid-cols-3">
        {/* Main content */}
        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            {event.coverImage ? (
              <img
                src={event.coverImage}
                alt={event.title}
                className="h-64 w-full object-cover sm:h-80"
              />
            ) : (
              <div className="flex h-64 w-full items-center justify-center bg-gradient-to-br from-indigo-50 to-purple-50 sm:h-80">
                <TicketIcon className="h-16 w-16 text-indigo-300" />
              </div>
            )}

            <div className="space-y-5 p-6">
              <div>
                <span className="inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold capitalize text-indigo-700">
                  {event.category}
                </span>
                <h1 className="mt-3 text-3xl font-bold text-gray-900">{event.title}</h1>
              </div>

              <div className="grid gap-3 rounded-xl bg-gray-50 p-4 text-sm text-gray-700 sm:grid-cols-2">
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div>
                    <p className="font-medium text-gray-900">Starts</p>
                    <p>{formatDateTime(event.startsAt)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div>
                    <p className="font-medium text-gray-900">Ends</p>
                    <p>{formatDateTime(event.endsAt)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 sm:col-span-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div>
                    <p className="font-medium text-gray-900">{event.venue.name}</p>
                    <p>
                      {event.venue.address}, {event.venue.city}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-lg font-semibold text-gray-900">About this event</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-600">
                  {event.description}
                </p>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                <div>
                  <h3 className="text-sm font-semibold text-blue-900">Refund Policy</h3>
                  <p className="mt-0.5 text-sm text-blue-800">
                    {event.refundPolicy.type === 'none'
                      ? 'No refunds are available for this event.'
                      : event.refundPolicy.type === 'full_until'
                        ? `Full refund available up to ${event.refundPolicy.daysBeforeEvent ?? 0} day(s) before the event starts.`
                        : 'Refunds are reviewed at the organizer’s discretion.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Ticket selector */}
        <aside className="lg:col-span-1">
          <div className="sticky top-20 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-xl font-bold text-gray-900">Select Tickets</h2>

            {ticketTypes.length === 0 ? (
              <div className="rounded-lg bg-gray-50 p-6 text-center text-sm text-gray-500">
                No ticket types are currently available for this event.
              </div>
            ) : (
              <>
                {ticketTypes.map((ticketType) => (
                  <TicketCard
                    key={ticketType._id}
                    ticketType={ticketType}
                    quantity={quantities[ticketType._id] || 0}
                    onQuantityChange={handleQuantityChange}
                  />
                ))}

                {totalTickets > 0 && (
                  <div className="mt-4 space-y-3 border-t border-gray-200 pt-4">
                    <div>
                      <label htmlFor="buyer-email" className="label">
                        Ticket delivery email
                      </label>
                      <input
                        id="buyer-email"
                        type="email"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder={user?.email || 'you@example.com'}
                        className="input"
                      />
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">
                        Total ({totalTickets} {totalTickets === 1 ? 'ticket' : 'tickets'})
                      </span>
                      <span className="text-lg font-bold text-gray-900">
                        {subtotalKobo === 0 ? 'Free' : formatNaira(subtotalKobo)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">
                      Tickets are reserved for 10 minutes while you complete checkout. No extra
                      buyer service fee is added.
                    </p>
                  </div>
                )}

                {checkoutError && (
                  <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    {checkoutError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleCheckout}
                  disabled={
                    createOrderMutation.isPending || (isAuthenticated && totalTickets === 0)
                  }
                  className="btn btn-primary mt-4 w-full py-2.5"
                >
                  {createOrderMutation.isPending
                    ? 'Reserving tickets...'
                    : !isAuthenticated
                      ? 'Sign in to reserve tickets'
                      : totalTickets === 0
                        ? 'Select tickets'
                        : subtotalKobo === 0
                          ? 'Reserve Free Tickets'
                          : `Reserve · ${formatNaira(subtotalKobo)}`}
                </button>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default EventDetailPage;
