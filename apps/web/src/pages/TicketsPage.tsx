import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, QrCode, Ticket as TicketIcon } from 'lucide-react';
import { ticketsApi } from '@/lib/api';
import { ErrorMessage, Loader } from '@/components/Loader';
import { TicketStatusBadge } from '@/components/TicketStatusBadge';
import { formatDateTime, getApiErrorMessage } from '@/lib/utils';
import type { Ticket } from '@/types';

export function TicketsPage() {
  const [selectedQr, setSelectedQr] = useState<{ code: string; qrPayload: string } | null>(null);
  const [actionError, setActionError] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const {
    data: tickets = [],
    isLoading,
    error,
  } = useQuery<Ticket[]>({
    queryKey: ['tickets'],
    queryFn: async () => {
      const res = await ticketsApi.listMine();
      const payload = res.data?.data;
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.tickets)) return payload.tickets;
      return [];
    },
  });

  const handleViewTicket = async (ticketId: string) => {
    setActionError('');
    setLoadingId(ticketId);
    try {
      const res = await ticketsApi.getPdfInfo(ticketId);
      const data = res.data?.data;
      if (data?.pdfUrl) {
        window.open(data.pdfUrl, '_blank', 'noopener,noreferrer');
      } else if (data?.qrPayload) {
        setSelectedQr({ code: data.code, qrPayload: data.qrPayload });
      }
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Could not load ticket details.'));
    } finally {
      setLoadingId(null);
    }
  };

  if (isLoading) return <Loader />;
  if (error) return <ErrorMessage message={getApiErrorMessage(error, 'Failed to load tickets.')} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Tickets</h1>
          <p className="mt-0.5 text-sm text-gray-600">
            Access your event tickets, entry codes, and QR payloads
          </p>
        </div>
        <Link to="/orders" className="btn btn-secondary">
          View Orders
        </Link>
      </div>

      {actionError && <ErrorMessage message={actionError} />}

      {selectedQr && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-indigo-900">
                QR Payload for Ticket {selectedQr.code}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-indigo-800">
                {selectedQr.qrPayload}
              </p>
              <p className="mt-2 text-xs text-indigo-700">
                PDF download will be available once backend PDF generation is enabled (see TASKS.md
                P2-01).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedQr(null)}
              className="text-xs font-medium text-indigo-700 hover:text-indigo-900"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {tickets.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-white py-16 text-center">
          <TicketIcon className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <h3 className="text-lg font-medium text-gray-900">No tickets yet</h3>
          <p className="mt-1 text-sm text-gray-500">
            Once you complete an order, your tickets will appear here.
          </p>
          <Link to="/events" className="btn btn-primary mt-4">
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tickets.map((ticket) => (
            <div key={ticket._id} className="card flex flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-gray-900">{ticket.code}</span>
                  <TicketStatusBadge status={ticket.status} />
                </div>
                {ticket.holderName && (
                  <p className="text-sm text-gray-700">Holder: {ticket.holderName}</p>
                )}
                {ticket.usedAt && (
                  <p className="text-xs text-gray-500">Used at {formatDateTime(ticket.usedAt)}</p>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleViewTicket(ticket._id)}
                  disabled={loadingId === ticket._id}
                  className="btn btn-secondary flex-1 gap-1.5"
                >
                  <QrCode className="h-4 w-4" />
                  {loadingId === ticket._id ? 'Loading...' : 'QR / PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => handleViewTicket(ticket._id)}
                  disabled={loadingId === ticket._id}
                  className="btn btn-primary gap-1.5"
                  aria-label={`Download ticket ${ticket.code}`}
                >
                  <Download className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default TicketsPage;
