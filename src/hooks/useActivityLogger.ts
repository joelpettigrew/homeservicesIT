import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { logActivity } from '../firebase';

export const useActivityLogger = () => {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    
    if (path === '/dashboard') {
      logActivity('today');
    } else if (path.startsWith('/customers')) {
      logActivity('customers');
    } else if (path === '/schedule' || path === '/jobs/new' || path.startsWith('/jobs/')) {
      logActivity('schedule');
    } else if (path === '/invoices') {
      logActivity('invoices');
    } else if (path === '/settings') {
      logActivity('business');
    } else if (path.startsWith('/portal/') || path.startsWith('/view/') || path.startsWith('/pay/')) {
      logActivity('portal');
    } else if (path === '/crew-dashboard') {
      logActivity('crew_dashboard');
    }
  }, [location.pathname]);
};
