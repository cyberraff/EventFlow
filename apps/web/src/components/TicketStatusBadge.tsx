interface TicketStatusBadgeProps {
  status: string;
}

export function TicketStatusBadge({ status }: TicketStatusBadgeProps) {
  const variants: Record<string, string> = {
    valid: 'bg-green-100 text-green-700',
    used: 'bg-gray-100 text-gray-700',
    cancelled: 'bg-red-100 text-red-700',
    refunded: 'bg-purple-100 text-purple-700',
  };

  const labels: Record<string, string> = {
    valid: 'Valid',
    used: 'Used',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  };

  return (
    <span
      className={`px-2 py-0.5 rounded text-xs font-medium ${variants[status] || 'bg-gray-100 text-gray-700'}`}
    >
      {labels[status] || status}
    </span>
  );
}

export default TicketStatusBadge;
