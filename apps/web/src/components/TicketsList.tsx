import { TicketType } from '@/types';
import { TicketCard } from './TicketCard';

export interface TicketsListProps {
  tickets: TicketType[];
}

export function TicketsList({ tickets }: TicketsListProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {tickets.map((ticketType) => (
        <TicketCard key={ticketType._id} ticketType={ticketType} />
      ))}
    </div>
  );
}
