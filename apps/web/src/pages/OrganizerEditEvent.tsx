import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { eventsApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { formatDateTime, getApiErrorMessage, toIsoDateTime } from '@/lib/utils';
import type { Event } from '@/types';

type RefundPolicyType = 'none' | 'full_until' | 'organizer_discretion';

type TicketTypeForm = {
  _id?: string;
  name: string;
  description: string;
  priceKobo: string;
  capacity: string;
  maxPerOrder: string;
  saleStartsAt: string;
  saleEndsAt: string;
  isHidden: boolean;
};

export function OrganizerEditEvent() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState('');

  const {
    data: event,
    isLoading: eventLoading,
    error: eventError,
  } = useQuery<Event>({
    queryKey: ['event', id],
    queryFn: async () => {
      const res = await eventsApi.getById(id!);
      return res.data.data;
    },
    enabled: !!id,
  });

  const [ticketTypes, setTicketTypes] = useState<TicketTypeForm[]>([]);
  const [ticketTypesLoading, setTicketTypesLoading] = useState(false);

  const categories = [
    { value: 'technology', label: 'Technology' },
    { value: 'music', label: 'Music' },
    { value: 'business', label: 'Business' },
    { value: 'sports', label: 'Sports' },
    { value: 'arts', label: 'Arts & Culture' },
    { value: 'food', label: 'Food & Drink' },
    { value: 'other', label: 'Other' },
  ];

  const refundPolicyTypes = [
    { value: 'none', label: 'No Refunds' },
    { value: 'full_until', label: 'Full Refund Until Date' },
    { value: 'organizer_discretion', label: 'Organizer Discretion' },
  ];

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'technology',
    venueName: '',
    venueAddress: '',
    venueCity: '',
    startsAt: '',
    endsAt: '',
    timezone: 'Africa/Lagos',
    refundPolicyType: 'organizer_discretion' as RefundPolicyType,
    refundPolicyDaysBefore: '',
  });

  useEffect(() => {
    if (event) {
      setFormData({
        title: event.title,
        description: event.description,
        category: event.category,
        venueName: event.venue.name,
        venueAddress: event.venue.address,
        venueCity: event.venue.city,
        startsAt: new Date(event.startsAt).toISOString().slice(0, 16),
        endsAt: new Date(event.endsAt).toISOString().slice(0, 16),
        timezone: event.timezone,
        refundPolicyType: event.refundPolicy.type as RefundPolicyType,
        refundPolicyDaysBefore: String(event.refundPolicy.daysBeforeEvent || ''),
      });
    }
  }, [event]);

  useEffect(() => {
    loadTicketTypes();
  }, [id]);

  const loadTicketTypes = async () => {
    setTicketTypesLoading(true);
    try {
      const res = await eventsApi.getById(id!);
      const types = res.data.data.ticketTypes || [];
      setTicketTypes(
        types.map((t: any) => ({
          _id: t._id,
          name: t.name,
          description: t.description,
          priceKobo: String(t.priceKobo),
          capacity: String(t.capacity),
          maxPerOrder: String(t.maxPerOrder),
          saleStartsAt: new Date(t.saleStartsAt).toISOString().slice(0, 16),
          saleEndsAt: new Date(t.saleEndsAt).toISOString().slice(0, 16),
          isHidden: t.isHidden,
        })),
      );
    } catch {
      setTicketTypes([]);
    } finally {
      setTicketTypesLoading(false);
    }
  };

  const updateEventMutation = useMutation({
    mutationFn: async () => {
      await eventsApi.update(id!, {
        title: formData.title,
        description: formData.description,
        category: formData.category,
        venue: {
          name: formData.venueName,
          address: formData.venueAddress,
          city: formData.venueCity,
        },
        startsAt: toIsoDateTime(formData.startsAt),
        endsAt: toIsoDateTime(formData.endsAt),
        timezone: formData.timezone,
        refundPolicy: {
          type: formData.refundPolicyType,
          daysBeforeEvent:
            formData.refundPolicyType === 'full_until'
              ? parseInt(formData.refundPolicyDaysBefore || '0')
              : undefined,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['event', id] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to update event.'));
    },
  });

  const updateTicketTypeMutation = useMutation({
    mutationFn: async ({ typeId, payload }: { typeId: string; payload: any }) => {
      await eventsApi.updateTicketType(id!, typeId, payload);
    },
    onSuccess: () => {
      loadTicketTypes();
      queryClient.invalidateQueries({ queryKey: ['event', id] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to update ticket type.'));
    },
  });

  const deleteTicketTypeMutation = useMutation({
    mutationFn: async (typeId: string) => {
      await eventsApi.deleteTicketType(id!, typeId);
    },
    onSuccess: () => {
      loadTicketTypes();
      queryClient.invalidateQueries({ queryKey: ['event', id] });
    },
    onError: (err) => {
      setActionError(getApiErrorMessage(err, 'Failed to delete ticket type.'));
    },
  });

  const saveEvent = async () => {
    setActionError('');

    if (!formData.title.trim()) {
      setActionError('Event title is required.');
      return;
    }
    if (!formData.description.trim()) {
      setActionError('Event description is required.');
      return;
    }
    if (!formData.venueName.trim()) {
      setActionError('Venue name is required.');
      return;
    }
    if (!formData.venueAddress.trim()) {
      setActionError('Venue address is required.');
      return;
    }
    if (!formData.venueCity.trim()) {
      setActionError('Venue city is required.');
      return;
    }
    if (!formData.startsAt || !formData.endsAt) {
      setActionError('Event start and end dates are required.');
      return;
    }
    if (new Date(formData.endsAt) <= new Date(formData.startsAt)) {
      setActionError('End date must be after start date.');
      return;
    }

    await updateEventMutation.mutateAsync();
  };

  const saveTicketType = async (index: number) => {
    const tt = ticketTypes[index];
    setActionError('');

    if (!tt.name.trim()) {
      setActionError('Ticket type name is required.');
      return;
    }
    if (parseFloat(tt.priceKobo) < 0) {
      setActionError('Price must be a valid number.');
      return;
    }
    if (parseInt(tt.capacity) < 1) {
      setActionError('Capacity must be at least 1.');
      return;
    }
    if (parseInt(tt.maxPerOrder) < 1) {
      setActionError('Max per order must be at least 1.');
      return;
    }
    if (!tt.saleStartsAt || !tt.saleEndsAt) {
      setActionError('Sale start and end dates are required.');
      return;
    }

    if (tt._id) {
      await updateTicketTypeMutation.mutateAsync({
        typeId: tt._id,
        payload: {
          name: tt.name,
          description: tt.description,
          priceKobo: parseInt(tt.priceKobo),
          capacity: parseInt(tt.capacity),
          maxPerOrder: parseInt(tt.maxPerOrder),
          saleStartsAt: toIsoDateTime(tt.saleStartsAt),
          saleEndsAt: toIsoDateTime(tt.saleEndsAt),
          isHidden: tt.isHidden,
        },
      });
    } else {
      await eventsApi.addTicketType(id!, {
        name: tt.name,
        description: tt.description,
        priceKobo: parseInt(tt.priceKobo),
        capacity: parseInt(tt.capacity),
        maxPerOrder: parseInt(tt.maxPerOrder),
        saleStartsAt: toIsoDateTime(tt.saleStartsAt),
        saleEndsAt: toIsoDateTime(tt.saleEndsAt),
        isHidden: tt.isHidden,
      });
    }
  };

  const handleDeleteTicketType = async (typeId: string | undefined) => {
    if (!typeId) return;
    if (!window.confirm('Are you sure you want to delete this ticket type?')) return;
    await deleteTicketTypeMutation.mutateAsync(typeId);
  };

  const addTicketType = () => {
    setTicketTypes([
      ...ticketTypes,
      {
        name: '',
        description: '',
        priceKobo: '0',
        capacity: '1',
        maxPerOrder: '1',
        saleStartsAt: '',
        saleEndsAt: '',
        isHidden: false,
      },
    ]);
  };

  const removeTicketType = (index: number) => {
    const tt = ticketTypes[index];
    if (tt._id) {
      handleDeleteTicketType(tt._id);
    } else {
      setTicketTypes(ticketTypes.filter((_, i) => i !== index));
    }
  };

  if (eventLoading) return <Loader />;
  if (eventError || !event) {
    return (
      <div className="space-y-4 py-10 text-center">
        <ErrorMessage message={getApiErrorMessage(eventError, 'Event not found.')} />
        <Link to="/organizer/dashboard" className="btn btn-secondary">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Edit Event</h1>
        <div className="flex gap-2">
          <Link to={`/organizer/events/${id}`} className="btn btn-outline">
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Event
          </Link>
          <button
            type="button"
            onClick={saveEvent}
            disabled={updateEventMutation.isPending}
            className="btn btn-primary gap-2"
          >
            {updateEventMutation.isPending ? (
              'Saving...'
            ) : (
              <>
                <ChevronRight className="h-4 w-4 mr-2" /> Save Changes
              </>
            )}
          </button>
        </div>
      </div>

      {actionError && <ErrorMessage message={actionError} />}

      {/* Event Info */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          saveEvent();
        }}
        className="card space-y-6"
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Event Title</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="input"
              placeholder="e.g. Lagos Tech Conference 2026"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Category</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
              className="input"
            >
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Description</label>
          <textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            rows={4}
            className="input"
            placeholder="Describe your event..."
          />
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Venue Name</label>
            <input
              value={formData.venueName}
              onChange={(e) => setFormData({ ...formData, venueName: e.target.value })}
              className="input"
              placeholder="e.g. Tech Hub Lagos"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Venue Address</label>
            <input
              value={formData.venueAddress}
              onChange={(e) => setFormData({ ...formData, venueAddress: e.target.value })}
              className="input"
              placeholder="e.g. 123 Allen Avenue, Ikeja"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">City</label>
            <input
              value={formData.venueCity}
              onChange={(e) => setFormData({ ...formData, venueCity: e.target.value })}
              className="input"
              placeholder="e.g. Lagos"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Timezone</label>
            <select
              value={formData.timezone}
              onChange={(e) => setFormData({ ...formData, timezone: e.target.value as any })}
              className="input"
            >
              <option value="Africa/Lagos">Africa/Lagos</option>
              <option value="Africa/Johannesburg">Africa/Johannesburg</option>
              <option value="Africa/Nairobi">Africa/Nairobi</option>
              <option value="UTC">UTC</option>
            </select>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Start Date &amp; Time</label>
            <input
              type="datetime-local"
              value={formData.startsAt}
              onChange={(e) => setFormData({ ...formData, startsAt: e.target.value })}
              className="input"
            />
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">End Date &amp; Time</label>
            <input
              type="datetime-local"
              value={formData.endsAt}
              onChange={(e) => setFormData({ ...formData, endsAt: e.target.value })}
              className="input"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Refund Policy</label>
          <select
            value={formData.refundPolicyType}
            onChange={(e) => setFormData({ ...formData, refundPolicyType: e.target.value as any })}
            className="input"
          >
            {refundPolicyTypes.map((rp) => (
              <option key={rp.value} value={rp.value}>
                {rp.label}
              </option>
            ))}
          </select>
          {formData.refundPolicyType === 'full_until' && (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Days Before Event</label>
              <input
                type="number"
                value={formData.refundPolicyDaysBefore}
                onChange={(e) =>
                  setFormData({ ...formData, refundPolicyDaysBefore: e.target.value })
                }
                className="input"
                placeholder="e.g. 7"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end pt-4 border-t">
          <button
            type="submit"
            disabled={updateEventMutation.isPending}
            className="btn btn-primary gap-2"
          >
            {updateEventMutation.isPending ? (
              'Saving Event...'
            ) : (
              <>
                <ChevronRight className="h-4 w-4 mr-2" /> Save Event Changes
              </>
            )}
          </button>
        </div>
      </form>

      {/* Ticket Types */}
      <div className="card space-y-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-gray-900">Ticket Types</h2>
          <button
            type="button"
            onClick={addTicketType}
            disabled={ticketTypesLoading}
            className="btn btn-primary btn-sm flex items-center gap-2"
          >
            <Plus className="h-4 w-4" /> Add Ticket Type
          </button>
        </div>

        {ticketTypesLoading ? (
          <div className="p-4 text-center">
            <Loader />
          </div>
        ) : ticketTypes.length === 0 ? (
          <div className="p-4 text-center text-sm text-gray-500">
            No ticket types yet. Add one to get started.
          </div>
        ) : (
          <>
            {ticketTypes.map((tt, idx) => (
              <div key={tt._id || idx} className="rounded-lg border border-gray-200 p-4 space-y-4">
                <div className="flex justify-between items-start">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Ticket Type Name
                    </label>
                    <input
                      value={tt.name}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].name = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input"
                      placeholder="e.g. Standard"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTicketType(idx)}
                    disabled={ticketTypesLoading}
                    className="text-xs text-gray-500 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" /> Remove
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">Description</label>
                    <input
                      value={tt.description}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].description = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                      placeholder="e.g. Standard admission"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">Price (₦)</label>
                    <input
                      type="number"
                      value={tt.priceKobo}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].priceKobo = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">Capacity</label>
                    <input
                      type="number"
                      value={tt.capacity}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].capacity = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">Max Per Order</label>
                    <input
                      type="number"
                      value={tt.maxPerOrder}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].maxPerOrder = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">
                      Sale Starts At
                    </label>
                    <input
                      type="datetime-local"
                      value={tt.saleStartsAt}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].saleStartsAt = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-gray-600">Sale Ends At</label>
                    <input
                      type="datetime-local"
                      value={tt.saleEndsAt}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].saleEndsAt = e.target.value;
                        setTicketTypes(copy);
                      }}
                      className="input text-sm"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-4 pt-2 border-t">
                  <label className="flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={tt.isHidden}
                      onChange={(e) => {
                        const copy = [...ticketTypes];
                        copy[idx].isHidden = e.target.checked;
                        setTicketTypes(copy);
                      }}
                      className="form-checkbox"
                    />
                    Hidden from public
                  </label>
                  <button
                    type="button"
                    onClick={() => saveTicketType(idx)}
                    disabled={updateTicketTypeMutation.isPending}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Save
                  </button>
                </div>
              </div>
            ))}
          </>
        )}
      </div>

      <div className="mt-4 text-sm text-gray-500">
        <p>
          Current status:{' '}
          <span className="font-medium text-gray-900 capitalize">
            {event.status.replace('_', ' ')}
          </span>
        </p>
        <p>
          Published at:{' '}
          <span className="font-medium text-gray-900">
            {event.publishedAt ? formatDateTime(event.publishedAt) : 'Not yet published'}
          </span>
        </p>
      </div>
    </div>
  );
}

export default OrganizerEditEvent;
