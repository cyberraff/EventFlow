import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Calendar,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Shield,
  ShoppingBag,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'inline-flex items-center gap-1.5 text-sm font-medium transition-colors',
    isActive ? 'text-indigo-600' : 'text-gray-600 hover:text-gray-900',
  );
}

function mobileNavLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-gray-700 hover:bg-gray-100',
  );
}

export function Navbar() {
  const { user, isAuthenticated, isLoading, logout, hasRole } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const isOrganizerOrAdmin = hasRole('organizer', 'admin');
  const isAdmin = hasRole('admin');

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const closeMenu = () => setMobileOpen(false);

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2" onClick={closeMenu}>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
            E
          </div>
          <span className="text-xl font-bold tracking-tight text-gray-900">EventFlow</span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden items-center gap-6 md:flex">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/events" className={navLinkClass}>
            <Calendar className="h-4 w-4" />
            Events
          </NavLink>
          {isAuthenticated && (
            <>
              <NavLink to="/orders" className={navLinkClass}>
                <ShoppingBag className="h-4 w-4" />
                Orders
              </NavLink>
              <NavLink to="/tickets" className={navLinkClass}>
                <Ticket className="h-4 w-4" />
                Tickets
              </NavLink>
              {isOrganizerOrAdmin && (
                <NavLink to="/organizer/dashboard" className={navLinkClass}>
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin" className={navLinkClass}>
                  <Shield className="h-4 w-4" />
                  Admin
                </NavLink>
              )}
              <NavLink to="/checkin" className={navLinkClass}>
                <QrCode className="h-4 w-4" />
                Check-in
              </NavLink>
            </>
          )}
        </div>

        {/* Desktop auth actions */}
        <div className="hidden items-center gap-3 md:flex">
          {isLoading ? (
            <div className="h-8 w-24 animate-pulse rounded-md bg-gray-100" />
          ) : isAuthenticated && user ? (
            <div className="flex items-center gap-2">
              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-200"
              >
                <UserIcon className="h-4 w-4 text-gray-500" />
                <span className="max-w-[140px] truncate">{user.name || user.email}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-md px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          className="rounded-md p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </nav>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            <NavLink to="/" end className={mobileNavLinkClass} onClick={closeMenu}>
              Home
            </NavLink>
            <NavLink to="/events" className={mobileNavLinkClass} onClick={closeMenu}>
              <Calendar className="h-4 w-4" />
              Events
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink to="/orders" className={mobileNavLinkClass} onClick={closeMenu}>
                  <ShoppingBag className="h-4 w-4" />
                  My Orders
                </NavLink>
                <NavLink to="/tickets" className={mobileNavLinkClass} onClick={closeMenu}>
                  <Ticket className="h-4 w-4" />
                  My Tickets
                </NavLink>
                {isOrganizerOrAdmin && (
                  <NavLink
                    to="/organizer/dashboard"
                    className={mobileNavLinkClass}
                    onClick={closeMenu}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </NavLink>
                )}
                {isAdmin && (
                  <NavLink to="/admin" className={mobileNavLinkClass} onClick={closeMenu}>
                    <Shield className="h-4 w-4" />
                    Admin
                  </NavLink>
                )}
                <NavLink to="/checkin" className={mobileNavLinkClass} onClick={closeMenu}>
                  <QrCode className="h-4 w-4" />
                  Check-in
                </NavLink>
                <NavLink to="/profile" className={mobileNavLinkClass} onClick={closeMenu}>
                  <UserIcon className="h-4 w-4" />
                  Profile
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-2 flex flex-col gap-2 border-t border-gray-100 pt-3">
                <Link
                  to="/login"
                  onClick={closeMenu}
                  className="rounded-md border border-gray-300 px-3 py-2 text-center text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  onClick={closeMenu}
                  className="rounded-md bg-indigo-600 px-3 py-2 text-center text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
