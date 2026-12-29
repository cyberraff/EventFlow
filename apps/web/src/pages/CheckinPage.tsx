import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, QrCode, XCircle } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { eventsApi } from '@/lib/api';
import { ErrorMessage } from '@/components/Loader';
import { getApiErrorMessage } from '@/lib/utils';
import type { CheckinResult, CheckinStats, Event } from '@/types';

const resultMeta: Record<
  CheckinResult['result'],
  { label: string; classes: string; icon: React.ReactNode }
> = {
  success: {
    label: 'Valid — Checked In',
    classes: 'border-green-200 bg-green-50 text-green-800',
    icon: <CheckCircle2 className="mx-auto h-10 w-10 text-green-600" />,
  },
  already_used: {
    label: 'Already Used',
    classes: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />,
  },
  wrong_event: {
    label: 'Wrong Event',
    classes: 'border-orange-200 bg-orange-50 text-orange-800',
    icon: <AlertTriangle className="mx-auto h-10 w-10 text-orange-600" />,
  },
  cancelled: {
    label: 'Cancelled / Refunded',
    classes: 'border-red-200 bg-red-50 text-red-800',
    icon: <XCircle className="mx-auto h-10 w-10 text-red-600" />,
  },
  invalid: {
    label: 'Invalid Ticket',
    classes: 'border-red-200 bg-red-50 text-red-800',
    icon: <XCircle className="mx-auto h-10 w-10 text-red-600" />,
  },
};

export function CheckinPage() {
  const queryClient = useQueryClient();
  const [selectedEventId, setSelectedEventId] = useState('');
  const [manualEventId, setManualEventId] = useState('');
  const [input, setInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [error, setError] = useState('');

  // Camera QR scanner state
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const html5QrcodeRef = useRef<InstanceType<typeof Html5Qrcode> | null>(null);
  const cameraContainerRef = useRef<HTMLDivElement>(null);

  const eventId = manualEventId.trim() || selectedEventId;

  const { data: events = [] } = useQuery<Event[]>({
    queryKey: ['events', 'checkin-list'],
    queryFn: async () => {
      const res = await eventsApi.list({ page: 1, limit: 100 });
      return Array.isArray(res.data?.data) ? res.data.data : [];
    },
  });

  const { data: stats } = useQuery<CheckinStats>({
    queryKey: ['checkin-stats', eventId],
    queryFn: async () => {
      const res = await eventsApi.getCheckinStats(eventId);
      return res.data.data;
    },
    enabled: !!eventId,
  });

  const handleScanFromPayload = async (payload: string): Promise<void> => {
    setError('');
    setResult(null);

    if (!eventId) {
      setError('Select an event (or enter an event ID) before scanning.');
      return;
    }

    const trimmed = payload.trim();
    if (!trimmed) {
      setError('No ticket code or QR payload detected.');
      return;
    }

    const parsedPayload =
      trimmed.split('.').length >= 3 ? { qrPayload: trimmed } : { code: trimmed };

    setSubmitting(true);
    try {
      const res = await eventsApi.checkin(eventId, parsedPayload);
      setResult(res.data.data);
      queryClient.invalidateQueries({ queryKey: ['checkin-stats', eventId] });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Check-in failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleScanFromPayload(input);
    setInput('');
  };

  const startCamera = async (): Promise<void> => {
    if (!cameraContainerRef.current) {
      setCameraError('Camera container not available.');
      return;
    }

    setCameraError('');
    setCameraEnabled(true);
    const qrScanner = new Html5Qrcode(cameraContainerRef.current.id);
    html5QrcodeRef.current = qrScanner;

    try {
      await qrScanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        (decodedText: string) => {
          void stopCamera();
          handleScanFromPayload(decodedText);
        },
        () => {
          // Ignore per-scan errors (no QR found yet)
        },
      );
    } catch (err) {
      try {
        qrScanner.clear();
      } catch {
        // Ignore clear errors if scanner never started
      }
      html5QrcodeRef.current = null;
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Failed to start camera. Camera permissions may be required.',
      );
      setCameraEnabled(false);
    }
  };

  const stopCamera = async (): Promise<void> => {
    if (html5QrcodeRef.current) {
      try {
        await html5QrcodeRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      html5QrcodeRef.current.clear();
      html5QrcodeRef.current = null;
    }
    setCameraEnabled(false);
  };

  useEffect(() => {
    return () => {
      if (html5QrcodeRef.current) {
        void html5QrcodeRef.current.stop().catch(() => {});
        html5QrcodeRef.current.clear();
      }
    };
  }, []);

  const activeMeta = result ? resultMeta[result.result] : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Door Check-in</h1>
        <p className="mt-0.5 text-sm text-gray-600">
          Validate attendee tickets by scanning QR codes or entering ticket codes manually
        </p>
      </div>

      {/* Event selection */}
      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="checkin-event" className="label">
              Select Event
            </label>
            <select
              id="checkin-event"
              value={selectedEventId}
              onChange={(e) => {
                setSelectedEventId(e.target.value);
                setManualEventId('');
                setResult(null);
                setError('');
              }}
              className="input"
            >
              <option value="">Choose an event...</option>
              {events.map((evt) => (
                <option key={evt._id} value={evt._id}>
                  {evt.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="checkin-event-id" className="label">
              Or paste Event ID
            </label>
            <input
              id="checkin-event-id"
              type="text"
              value={manualEventId}
              onChange={(e) => setManualEventId(e.target.value)}
              placeholder="MongoDB ObjectId"
              className="input font-mono text-xs"
            />
          </div>
        </div>

        {/* Camera QR scanner */}
        <div className="card space-y-3">
          <div className="flex items-center justify-between">
            <label className="label">Camera QR Scanner</label>
            <button
              type="button"
              onClick={cameraEnabled ? stopCamera : startCamera}
              disabled={!eventId || submitting}
              className={`btn ${cameraEnabled ? 'btn-error' : 'btn-primary'} gap-2 whitespace-nowrap`}
            >
              {cameraEnabled ? <XCircle className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
              {cameraEnabled ? 'Stop Camera' : 'Start Camera'}
            </button>
          </div>
          {!eventId && (
            <p className="text-xs text-gray-500">
              Select an event first to enable camera scanning.
            </p>
          )}
          {cameraError && (
            <div className="rounded-md bg-red-50 p-3 border border-red-100">
              <p className="text-sm text-red-700">{cameraError}</p>
            </div>
          )}
          <div
            ref={cameraContainerRef}
            id="qr-reader"
            className={
              cameraEnabled
                ? 'w-full max-w-md aspect-video mx-auto rounded-lg border border-gray-200 bg-black overflow-hidden'
                : 'hidden'
            }
          />
        </div>

        {/* Manual code / QR payload form */}
        <form onSubmit={handleScan} className="space-y-3 pt-2">
          <label htmlFor="checkin-code" className="label">
            Ticket Code or QR Payload
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="checkin-code"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. A1B2C3D4E5F6 or ticketId.code.signature"
              className="input flex-1 font-mono"
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={submitting || !eventId}
              className="btn btn-primary gap-2 whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" />
              {submitting ? 'Checking...' : 'Validate Ticket'}
            </button>
          </div>
        </form>

        {error && <ErrorMessage message={error} />}
      </div>

      {/* Scan result & stats */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Latest Scan Result
          </h2>
          {result && activeMeta ? (
            <div className={`space-y-2 rounded-lg border p-6 text-center ${activeMeta.classes}`}>
              {activeMeta.icon}
              <p className="text-lg font-bold">{activeMeta.label}</p>
              {result.ticketCode && (
                <p className="font-mono text-sm">Ticket: {result.ticketCode}</p>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-gray-50 py-10 text-center text-sm text-gray-500">
              Select an event and validate a ticket to see results here.
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Event Check-in Stats
          </h2>
          {!eventId ? (
            <p className="py-10 text-center text-sm text-gray-500">No event selected.</p>
          ) : !stats ? (
            <p className="py-10 text-center text-sm text-gray-500">Loading stats...</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">Total Scans</p>
                <p className="text-xl font-bold text-gray-900">{stats.total}</p>
              </div>
              <div className="rounded-lg bg-green-50 p-3">
                <p className="text-xs text-green-700">Success</p>
                <p className="text-xl font-bold text-green-800">{stats.success}</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-3">
                <p className="text-xs text-amber-700">Already Used</p>
                <p className="text-xl font-bold text-amber-800">{stats.alreadyUsed}</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xs text-red-700">Invalid / Other</p>
                <p className="text-xl font-bold text-red-800">
                  {stats.invalid + stats.wrongEvent + stats.cancelled}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CheckinPage;
