import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from '@/components/Layout';

import HomePage from '@/pages/HomePage';
import EventsPage from '@/pages/EventsPage';
import EventDetailPage from '@/pages/EventDetailPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import OrganizerDashboard from '@/pages/OrganizerDashboard';
import CheckinPage from '@/pages/CheckinPage';
import TicketsPage from '@/pages/TicketsPage';

export function AuthenticatedRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('access_token');
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('access_token');
  const user = localStorage.getItem('user');
  const isAdmin = user ? JSON.parse(user).roles?.includes('admin') : false;
  return token && isAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/events/:slug" element={<EventDetailPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/organizer/dashboard"
            element={
              <AuthenticatedRoute>
                <OrganizerDashboard />
              </AuthenticatedRoute>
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
          <Route
            path="/tickets"
            element={
              <AuthenticatedRoute>
                <TicketsPage />
              </AuthenticatedRoute>
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
