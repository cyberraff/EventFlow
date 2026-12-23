import { TicketType } from '@/types';
import { useState } from 'react';

export interface TicketCardProps {
  ticketType: TicketType;
  onQuantityChange?: (ticketTypeId: string, quantity: number) => void;
}

export function TicketCard({ ticketType, onQuantityChange }: TicketCardProps) {
  const [quantity, setQuantity] = useState(0);

  const increment = () => {
    if (quantity < ticketType.maxPerOrder) {
      setQuantity(quantity + 1);
      onQuantityChange?.(ticketType._id, quantity + 1);
    }
  };

  const decrement = () => {
    if (quantity > 0) {
      setQuantity(quantity - 1);
      onQuantityChange?.(ticketType._id, quantity - 1);
    }
  };

  return (
    <div className="border border-gray-200 rounded-lg p-3 mb-3">
      <div className="flex justify-between items-start mb-2">
        <span className="font-semibold text-gray-900">{ticketType.name}</span>
        <span className="text-lg font-bold text-gray-900">
          ₦{(ticketType.priceKobo / 100).toLocaleString()}
        </span>
      </div>
      <p className="text-xs text-gray-500 mb-3 line-clamp-2">{ticketType.description}</p>
      <div className="flex items-center justify-between text-xs text-gray-600 mb-3">
        <span>
          Capacity: {ticketType.sold}/{ticketType.capacity}
        </span>
        <span>{ticketType.isHidden ? 'Hidden' : 'Available'}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={decrement}
          disabled={quantity === 0}
          className="w-8 h-8 rounded-lg border border-gray-200 bg-white flex items-center justify-center hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none"
        >
          <span className="text-sm">-</span>
        </button>
        <span className="w-8 text-center font-mono text-sm font-medium">{quantity}</span>
        <button
          onClick={increment}
          disabled={
            quantity >= ticketType.maxPerOrder || quantity >= ticketType.capacity - ticketType.sold
          }
          className="w-8 h-8 rounded-lg border border-gray-200 bg-white flex items-center justify-center hover:bg-gray-50 disabled:opacity-50 disabled:pointer-events-none"
        >
          <span className="text-sm">+</span>
        </button>
      </div>
    </div>
  );
}

export default TicketCard;
