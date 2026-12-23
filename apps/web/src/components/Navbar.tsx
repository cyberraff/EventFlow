import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { cn } from '@/lib/utils';

type LinkClassName = (isActive: boolean) => string;

function makeLinkClassName(base: string): LinkClassName {
  return (isActive: boolean) =>
    cn(base, isActive ? 'text-indigo-600' : 'text-gray-600 hover:text-gray-900');
}

export function Navbar() {
  const token = localStorage.getItem('access_token');
  const isAuthenticated = !!token;

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    window.location.href = '/login';
  };

  const homeLinkClass = makeLinkClassName('text-sm font-medium transition-colors');
  const eventsLinkClass = makeLinkClassName('text-sm font-medium transition-colors');
  const dashboardLinkClass = makeLinkClassName('text-sm font-medium transition-colors');
  const ticketsLinkClass = makeLinkClassName('text-sm font-medium transition-colors');
  const checkinLinkClass = makeLinkClassName('text-sm font-medium transition-colors');

  return (
    <nav className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold">
            E
          </div>
          <h1 className="text-xl font-bold text-gray-900 tracking-tight">EventFlow</h1>
        </div>

        <div className="hidden md:flex items-center gap-8">
          <Link to="/" className={homeLinkClass(true)}>
            Home
          </Link>
          <Link to="/events" className={eventsLinkClass(false)}>
            <Ticket className="mr-1.5 h-4 w-4" /> Events
          </Link>
          {isAuthenticated && (
            <>
              <Link to="/organizer/dashboard" className={dashboardLinkClass(false)}>
                <Ticket className="mr-1.5 h-4 w-4" /> Dashboard
              </Link>
              <Link to="/tickets" className={ticketsLinkClass(false)}>
                <Ticket className="mr-1.5 h-4 w-4" /> My Tickets
              </Link>
            </>
          )}
          {isAuthenticated && (
            <Link to="/checkin" className={checkinLinkClass(false)}>
              <Ticket className="mr-1.5 h-4 w-4" /> Check-in
            </Link>
          )}
        </div>

        <div className="flex items-center gap-4">
          {isAuthenticated ? (
            <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-gray-100 text-sm font-medium text-gray-900">
              <span className="text-sm">{getUserName()}</span>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 text-red-600 hover:text-red-700"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <button className="text-sm font-medium text-gray-600 hover:text-gray-900">
                Log in
              </button>
              <button className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700">
                Sign up
              </button>
            </div>
          )}
          <button
            className="md:hidden p-2 rounded-md text-gray-400 hover:text-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            onClick={() => {}}
            aria-label="Open menu"
          >
            <span className="sr-only">Open menu</span>
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16m-7 6h7"
              />
            </svg>
          </button>
        </div>
      </div>
    </nav>
  );
}

function getUserName() {
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return user.name || user.email;
  } catch {
    return '';
  }
}

export function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
