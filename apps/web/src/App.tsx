import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { Loader } from '@/components/Loader';
import { useAuth } from '@/context/AuthContext';

import HomePage from '@/pages/HomePage';
import EventsPage from '@/pages/EventsPage';
import EventDetailPage from '@/pages/EventDetailPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import VerifyEmailPage from '@/pages/VerifyEmailPage';
import ForgotPasswordPage from '@/pages/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/ResetPasswordPage';
import OrganizerDashboard from '@/pages/OrganizerDashboard';
import OrganizerCreateEvent from '@/pages/OrganizerCreateEvent';
import OrganizerEditEvent from '@/pages/OrganizerEditEvent';
import OrganizerEventPage from '@/pages/OrganizerEventPage';
import CheckinPage from '@/pages/CheckinPage';
import TicketsPage from '@/pages/TicketsPage';
import OrdersPage from '@/pages/OrdersPage';
import OrderStatusPage from '@/pages/OrderStatusPage';
import ProfilePage from '@/pages/ProfilePage';
import AdminDashboardPage from '@/pages/AdminDashboardPage';
import AdminUsersPage from '@/pages/AdminUsersPage';
import AdminOrganizersPage from '@/pages/AdminOrganizersPage';

export function AuthenticatedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loader />;
  return isAuthenticated ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" state={{ from: location.pathname }} replace />
  );
}

export function OrganizerRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, hasRole } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loader />;
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return hasRole('organizer', 'admin') ? <>{children}</> : <Navigate to="/" replace />;
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, hasRole } = useAuth();
  const location = useLocation();

  if (isLoading) return <Loader />;
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }
  return hasRole('admin') ? <>{children}</> : <Navigate to="/" replace />;
}

function NotFoundPage() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-4xl font-bold text-gray-900">404</h1>
      <p className="mt-2 text-gray-600">The page you are looking for could not be found.</p>
      <Link to="/" className="btn btn-primary mt-6">
        Back to Home
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          {/* Public */}
          <Route path="/" element={<HomePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:slug" element={<EventDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Attendee */}
          <Route
            path="/orders"
            element={
              <AuthenticatedRoute>
                <OrdersPage />
              </AuthenticatedRoute>
            }
          />
          <Route
            path="/orders/:id/status"
            element={
              <AuthenticatedRoute>
                <OrderStatusPage />
              </AuthenticatedRoute>
            }
          />
          <Route
            path="/tickets"
            element={
              <AuthenticatedRoute>
                <TicketsPage />
              </AuthenticatedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <AuthenticatedRoute>
                <ProfilePage />
              </AuthenticatedRoute>
            }
          />

          {/* Organizer & staff */}
          <Route
            path="/organizer/dashboard"
            element={
              <OrganizerRoute>
                <OrganizerDashboard />
              </OrganizerRoute>
            }
          />
          <Route path="/dashboard" element={<Navigate to="/organizer/dashboard" replace />} />
          <Route
            path="/organizer/events/:id"
            element={
              <OrganizerRoute>
                <OrganizerEventPage />
              </OrganizerRoute>
            }
          />
          <Route
            path="/organizer/events/new"
            element={
              <OrganizerRoute>
                <OrganizerCreateEvent />
              </OrganizerRoute>
            }
          />
          <Route
            path="/organizer/events/:id/edit"
            element={
              <OrganizerRoute>
                <OrganizerEditEvent />
              </OrganizerRoute>
            }
          />
          <Route
            path="/checkin"
            element={
              <AuthenticatedRoute>
                <CheckinPage />
              </AuthenticatedRoute>
            }
          />

          {/* Admin */}
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminDashboardPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <AdminRoute>
                <AdminUsersPage />
              </AdminRoute>
            }
          />
          <Route
            path="/admin/organizers"
            element={
              <AdminRoute>
                <AdminOrganizersPage />
              </AdminRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
