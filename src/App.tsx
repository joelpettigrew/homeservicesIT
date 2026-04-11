import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { auth, db, doc, getDoc } from './firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGuard } from './components/AuthGuard';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { Customers } from './pages/Customers';
import { CustomerDetail } from './pages/CustomerDetail';
import { ScheduleJob } from './pages/ScheduleJob';
import { JobsCalendar } from './pages/JobsCalendar';
import { JobDetail } from './pages/JobDetail';
import { CustomerView } from './pages/CustomerView';
import { CustomerPortal } from './pages/CustomerPortal';
import { Invoices } from './pages/Invoices';
import { Settings } from './pages/Settings';
import { Landing } from './pages/Landing';
import { AdminConsole } from './pages/AdminConsole';
import { Subscription } from './pages/Subscription';
import { CrewLogin } from './pages/CrewLogin';
import { CrewDashboard } from './pages/CrewDashboard';
import { RoutePlanner } from './pages/RoutePlanner';
import { PaymentPortal } from './pages/PaymentPortal';
import logoImg from './homeservicesIT.png';

export default function App() {
  useEffect(() => {
    const updateFavicon = async () => {
      // Set default favicon first
      const links = document.querySelectorAll("link[rel*='icon']") as NodeListOf<HTMLLinkElement>;
      if (links.length === 0) {
        const link = document.createElement('link');
        link.rel = 'icon';
        link.href = logoImg;
        document.head.appendChild(link);
      } else {
        links.forEach(link => {
          link.href = logoImg;
        });
      }

      const user = auth.currentUser;
      if (!user) return;

      try {
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          const logoUrl = data.businessLogoUrl || data.businessLogoBase64;
          if (logoUrl) {
            const links = document.querySelectorAll("link[rel*='icon']") as NodeListOf<HTMLLinkElement>;
            links.forEach(link => {
              link.href = logoUrl;
            });
          }
        }
      } catch (err) {
        console.error('Error updating favicon:', err);
      }
    };

    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (user) {
        updateFavicon();
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Landing />} />
          <Route path="/view/:jobId" element={<CustomerView />} />
          <Route path="/portal/:customerId" element={<CustomerPortal />} />
          <Route path="/pay/:invoiceId" element={<PaymentPortal />} />
          <Route path="/subscription" element={<Subscription />} />
          <Route path="/crew-login" element={<CrewLogin />} />
          <Route path="/crew-dashboard" element={<CrewDashboard />} />

          {/* Protected Routes */}
          <Route
            element={
              <AuthGuard>
                <Layout />
              </AuthGuard>
            }
          >
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/customers/:id" element={<CustomerDetail />} />
            <Route path="/schedule" element={<JobsCalendar />} />
            <Route path="/route-planner" element={<RoutePlanner />} />
            <Route path="/jobs/new" element={<ScheduleJob />} />
            <Route path="/jobs/:id" element={<JobDetail />} />
            <Route path="/invoices" element={<Invoices />} />
            <Route path="/settings" element={<Settings />} />
          </Route>

          {/* Admin Routes */}
          <Route
            element={
              <AuthGuard requireAdmin>
                <Layout />
              </AuthGuard>
            }
          >
            <Route path="/admin" element={<AdminConsole />} />
          </Route>

          {/* Catch-all redirect to landing */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Analytics />
      </Router>
    </ErrorBoundary>
  );
}
