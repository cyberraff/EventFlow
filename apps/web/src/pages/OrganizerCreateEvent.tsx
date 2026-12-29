import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Image as ImageIcon, Plus, XCircle } from 'lucide-react';
import { eventsApi } from '@/lib/api';
import { ErrorMessage } from '@/components/Loader';
import { formatNaira, getApiErrorMessage, toIsoDateTime } from '@/lib/utils';

type TicketTypeForm = {
  name: string;
  description: string;
  priceKobo: string;
  capacity: string;
  maxPerOrder: string;
  saleStartsAt: string;
  saleEndsAt: string;
  isHidden: boolean;
};

const initialTicketType: TicketTypeForm = {
  name: '',
  description: '',
  priceKobo: '0',
  capacity: '1',
  maxPerOrder: '1',
  saleStartsAt: '',
  saleEndsAt: '',
  isHidden: false,
};

export function OrganizerCreateEvent() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Event details
  const [eventData, setEventData] = useState({
    title: '',
    description: '',
    category: 'technology',
    venueName: '',
    venueAddress: '',
    venueCity: '',
    startsAt: '',
    endsAt: '',
    timezone: 'Africa/Lagos',
    refundPolicyType: 'organizer_discretion' as const,
    refundPolicyDaysBefore: '',
  });

  // Step 2: Ticket types
  const [ticketTypes, setTicketTypes] = useState<TicketTypeForm[]>([initialTicketType]);

  // Step 3: Cover image
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverImagePreview, setCoverImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  const nextStep = () => {
    setError('');
    if (step === 1) {
      if (!eventData.title.trim()) {
        setError('Event title is required.');
        return;
      }
      if (!eventData.description.trim()) {
        setError('Event description is required.');
        return;
      }
      if (!eventData.venueName.trim()) {
        setError('Venue name is required.');
        return;
      }
      if (!eventData.venueAddress.trim()) {
        setError('Venue address is required.');
        return;
      }
      if (!eventData.venueCity.trim()) {
        setError('Venue city is required.');
        return;
      }
      if (!eventData.startsAt || !eventData.endsAt) {
        setError('Event start and end dates are required.');
        return;
      }
      if (new Date(eventData.endsAt) <= new Date(eventData.startsAt)) {
        setError('End date must be after start date.');
        return;
      }
    }
    if (step === 2) {
      for (const tt of ticketTypes) {
        if (!tt.name.trim()) {
          setError('Ticket type name is required.');
          return;
        }
        if (parseFloat(tt.priceKobo) < 0) {
          setError('Price must be a valid number.');
          return;
        }
        if (parseInt(tt.capacity) < 1) {
          setError('Capacity must be at least 1.');
          return;
        }
        if (parseInt(tt.maxPerOrder) < 1) {
          setError('Max per order must be at least 1.');
          return;
        }
        if (!tt.saleStartsAt || !tt.saleEndsAt) {
          setError('Sale start and end dates are required.');
          return;
        }
      }
    }
    setStep((prev) => prev + 1);
  };

  const prevStep = () => {
    setError('');
    setStep((prev) => prev - 1);
  };

  const addTicketType = () => {
    setTicketTypes([...ticketTypes, { ...initialTicketType }]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      // Step 1: Create event
      const eventRes = await eventsApi.create({
        title: eventData.title,
        description: eventData.description,
        category: eventData.category,
        venue: {
          name: eventData.venueName,
          address: eventData.venueAddress,
          city: eventData.venueCity,
        },
        startsAt: toIsoDateTime(eventData.startsAt),
        endsAt: toIsoDateTime(eventData.endsAt),
        timezone: eventData.timezone,
        refundPolicy: {
          type: eventData.refundPolicyType as 'none' | 'full_until' | 'organizer_discretion',
          daysBeforeEvent:
            (eventData.refundPolicyType as 'none' | 'full_until' | 'organizer_discretion') ===
            'full_until'
              ? parseInt(eventData.refundPolicyDaysBefore || '0')
              : undefined,
        },
      });
      const event = eventRes.data.data;
      const eventId = event._id;

      // Step 2: Create ticket types
      for (const tt of ticketTypes) {
        await eventsApi.addTicketType(eventId, {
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

      // Step 3: Upload cover image
      if (coverImage) {
        const formData = new FormData();
        formData.append('image', coverImage);
        await fetch(`/api/v1/events/${eventId}/image`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${localStorage.getItem('access_token')}`,
          },
          body: formData,
        });
      }

      // Step 4: Submit event for review/publish
      await eventsApi.submit(eventId, { action: 'publish' });

      navigate(`/organizer/events/${eventId}`);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create event.'));
      setSubmitting(false);
    }
  };

  const removeTicketType = (index: number) => {
    if (ticketTypes.length > 1) {
      setTicketTypes(ticketTypes.filter((_, i) => i !== index));
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverImage(file);
      setCoverImagePreview(URL.createObjectURL(file));
    }
  };

  const activeStepLabels: Record<number, string> = {
    1: 'Event Details',
    2: 'Ticket Types',
    3: 'Cover Image',
    4: 'Review & Publish',
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{activeStepLabels[step]}</h1>
        <div className="flex gap-2">
          {step > 1 && (
            <button type="button" onClick={prevStep} className="btn btn-outline">
              <ArrowLeft className="h-4 w-4 mr-2" /> Back
            </button>
          )}
          <button
            type="button"
            onClick={step === 4 ? handleSubmit : nextStep}
            disabled={submitting}
            className="btn btn-primary gap-2"
          >
            {step < 4 ? (
              'Next'
            ) : (
              <>
                <ChevronRight className="h-4 w-4 mr-2" /> Publish Event
              </>
            )}
          </button>
        </div>
      </div>

      {error && <ErrorMessage message={error} />}

      {/* Progress indicator */}
      <div className="flex items-center gap-4 text-xs text-gray-500">
        {[1, 2, 3, 4].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs font-bold transition-colors ${
                step >= s
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-gray-100 text-gray-400 border-gray-200'
              }`}
            >
              {s}
            </div>
            {s < 4 && <span className="w-px h-4 bg-gray-200 mx-1" />}
            <span className={step >= s ? 'font-medium text-gray-900' : 'text-gray-400'}>
              {activeStepLabels[s]}
            </span>
          </div>
        ))}
      </div>

      {/* Step 1: Event Details */}
      {step === 1 && (
        <div className="card space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Event Title</label>
              <input
                type="text"
                value={eventData.title}
                onChange={(e) => setEventData({ ...eventData, title: e.target.value })}
                className="input"
                placeholder="e.g. Lagos Tech Conference 2026"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Category</label>
              <select
                value={eventData.category}
                onChange={(e) => setEventData({ ...eventData, category: e.target.value as any })}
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
              value={eventData.description}
              onChange={(e) => setEventData({ ...eventData, description: e.target.value })}
              rows={4}
              className="input"
              placeholder="Describe your event..."
            />
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Venue Name</label>
              <input
                value={eventData.venueName}
                onChange={(e) => setEventData({ ...eventData, venueName: e.target.value })}
                className="input"
                placeholder="e.g. Tech Hub Lagos"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Venue Address</label>
              <input
                value={eventData.venueAddress}
                onChange={(e) => setEventData({ ...eventData, venueAddress: e.target.value })}
                className="input"
                placeholder="e.g. 123 Allen Avenue, Ikeja"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">City</label>
              <input
                value={eventData.venueCity}
                onChange={(e) => setEventData({ ...eventData, venueCity: e.target.value })}
                className="input"
                placeholder="e.g. Lagos"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Timezone</label>
              <select
                value={eventData.timezone}
                onChange={(e) => setEventData({ ...eventData, timezone: e.target.value as any })}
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
              <label className="block text-sm font-medium text-gray-700">Start Date & Time</label>
              <input
                type="datetime-local"
                value={eventData.startsAt}
                onChange={(e) => setEventData({ ...eventData, startsAt: e.target.value })}
                className="input"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">End Date & Time</label>
              <input
                type="datetime-local"
                value={eventData.endsAt}
                onChange={(e) => setEventData({ ...eventData, endsAt: e.target.value })}
                className="input"
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Refund Policy</label>
            <select
              value={eventData.refundPolicyType}
              onChange={(e) =>
                setEventData({
                  ...eventData,
                  refundPolicyType: e.target.value as any,
                })
              }
              className="input"
            >
              {refundPolicyTypes.map((rp) => (
                <option key={rp.value} value={rp.value}>
                  {rp.label}
                </option>
              ))}
            </select>
            {(eventData.refundPolicyType as 'none' | 'full_until' | 'organizer_discretion') ===
              'full_until' && (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Days Before Event</label>
                <input
                  type="number"
                  value={eventData.refundPolicyDaysBefore}
                  onChange={(e) =>
                    setEventData({
                      ...eventData,
                      refundPolicyDaysBefore: e.target.value,
                    })
                  }
                  className="input"
                  placeholder="e.g. 7"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 2: Ticket Types */}
      {step === 2 && (
        <div className="card space-y-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-gray-900">Ticket Types</h2>
            <button
              type="button"
              onClick={addTicketType}
              className="btn btn-primary btn-sm flex items-center gap-2"
            >
              <Plus className="h-4 w-4" /> Add Ticket Type
            </button>
          </div>
          {ticketTypes.map((tt, idx) => (
            <div key={idx} className="rounded-lg border border-gray-200 p-4 space-y-4">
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
                  disabled={ticketTypes.length === 1}
                  className="text-xs text-gray-500 hover:text-red-500"
                >
                  Remove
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
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-600">Sale Starts At</label>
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
            </div>
          ))}
          <div className="text-xs text-gray-500">
            Ticket types will be available for purchase during their sale windows.
          </div>
        </div>
      )}

      {/* Step 3: Cover Image */}
      {step === 3 && (
        <div className="card space-y-6">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">Cover Image</label>
            <p className="text-sm text-gray-500">
              Upload a cover image for your event (JPG, PNG, WebP, GIF - max 5MB)
            </p>
          </div>
          <div className="flex flex-col items-center gap-4">
            {coverImagePreview ? (
              <div className="relative group">
                <img
                  src={coverImagePreview}
                  alt="Cover preview"
                  className="w-48 h-48 rounded-lg object-cover border border-gray-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCoverImage(null);
                    setCoverImagePreview(null);
                  }}
                  className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                >
                  <XCircle className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div
                className="w-48 h-48 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center hover:border-indigo-500 hover:bg-indigo-50 cursor-pointer group"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon className="h-8 w-8 text-gray-400 group-hover:text-indigo-500" />
                <p className="mt-2 text-sm text-gray-600">Click to upload cover image</p>
              </div>
            )}
            <input
              id="fileInput"
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageChange}
            />
          </div>
          <div className="text-xs text-gray-500">
            Image will be uploaded to Cloudinary. You can change it later.
          </div>
        </div>
      )}

      {/* Step 4: Review & Publish */}
      {step === 4 && (
        <div className="card space-y-6">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-gray-600">Event Title</p>
                <p className="font-medium text-gray-900">{eventData.title}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-600">Category</p>
                <p className="font-medium text-gray-900">
                  {categories.find((c) => c.value === eventData.category)?.label}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-600">City</p>
                <p className="font-medium text-gray-900">{eventData.venueCity}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-600">Starts At</p>
                <p className="font-medium text-gray-900">
                  {new Date(eventData.startsAt).toLocaleDateString()}
                </p>
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg p-4">
              <p className="text-xs font-medium text-gray-600 mb-3">Ticket Types</p>
              <div className="space-y-2">
                {ticketTypes.map((tt, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span className="text-gray-600">{tt.name}</span>
                    <span className="font-medium text-gray-900">
                      ₦{formatNaira(parseInt(tt.priceKobo))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              <p className="text-xs font-medium text-blue-800">
                <strong>Note:</strong> Your event will be submitted for review. Once approved by an
                admin, it will be published and visible to attendees. Trusted organizers may have
                auto-publish enabled.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default OrganizerCreateEvent;
