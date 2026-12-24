import { useState } from 'react';
import type { TicketType } from '@/types';
import { formatNaira } from '@/lib/utils';

export interface TicketCardProps {
  ticketType: TicketType;
  quantity?: number;
  onQuantityChange?: (ticketTypeId: string, quantity: number) => void;
}

export function TicketCard({
  ticketType,
  quantity: controlledQuantity,
  onQuantityChange,
}: TicketCardProps) {
  const [internalQuantity, setInternalQuantity] = useState(0);
  const quantity = controlledQuantity ?? internalQuantity;

  const remaining = Math.max(0, ticketType.capacity - ticketType.sold - (ticketType.reserved || 0));
  const maxAllowed = Math.min(ticketType.maxPerOrder || 10, remaining);
  const now = Date.now();
  const saleNotStarted = now < new Date(ticketType.saleStartsAt).getTime();
  const saleEnded = now > new Date(ticketType.saleEndsAt).getTime();
  const unavailable = remaining === 0 || saleNotStarted || saleEnded;

  const updateQuantity = (next: number) => {
    const clamped = Math.max(0, Math.min(next, maxAllowed));
    if (controlledQuantity === undefined) {
      setInternalQuantity(clamped);
    }
    onQuantityChange?.(ticketType._id, clamped);
  };

  return (
    <div className="mb-3 rounded-lg border border-gray-200 p-4">
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <span className="font-semibold text-gray-900">{ticketType.name}</span>
        <span className="text-base font-bold text-gray-900">
          {ticketType.priceKobo === 0 ? 'Free' : formatNaira(ticketType.priceKobo)}
        </span>
      </div>
      <p className="mb-3 line-clamp-2 text-xs text-gray-600">{ticketType.description}</p>
      <div className="mb-3 flex items-center justify-between text-xs text-gray-500">
        <span>{remaining === 0 ? 'Sold out' : `${remaining} remaining`}</span>
        <span>
          {saleNotStarted
            ? 'Sales not started'
            : saleEnded
              ? 'Sales ended'
              : `Max ${ticketType.maxPerOrder} per order`}
        </span>
      </div>

      {unavailable ? (
        <div className="rounded-md bg-gray-100 py-1.5 text-center text-xs font-medium text-gray-500">
          {remaining === 0 ? 'Sold Out' : saleNotStarted ? 'Coming Soon' : 'Sale Closed'}
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateQuantity(quantity - 1)}
              disabled={quantity === 0}
              aria-label={`Decrease quantity for ${ticketType.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-sm font-medium hover:bg-gray-50 disabled:pointer-events-none disabled:opacity-50"
            >
              -
            </button>
            <span className="w-8 text-center font-mono text-sm font-medium">{quantity}</span>
            <button
              type="button"
              onClick={() => updateQuantity(quantity + 1)}
              disabled={quantity >= maxAllowed}
              aria-label={`Increase quantity for ${ticketType.name}`}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-sm font-medium hover:bg-gray-50 disabled:pointer-events-none disabled:opacity-50"
            >
              +
            </button>
          </div>
          {quantity > 0 && (
            <span className="text-xs font-medium text-indigo-600">
              {ticketType.priceKobo === 0 ? 'Free' : formatNaira(ticketType.priceKobo * quantity)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default TicketCard;
