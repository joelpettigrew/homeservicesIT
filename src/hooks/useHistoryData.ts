import { useState, useEffect } from 'react';
import { db, auth, collection, query, where, onSnapshot, getDocs, onAuthStateChanged } from '../firebase';
import { 
  subDays, 
  isBefore, 
  isAfter,
  isSameDay, 
  parseISO, 
  format,
  startOfDay
} from 'date-fns';

export const useHistoryData = (timePeriod: string) => {
  const [user, setUser] = useState(auth.currentUser);
  const [historyData, setHistoryData] = useState<any>({
    customers: [],
    jobs: [],
    unpaid: []
  });
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    customers: 0,
    jobs: 0,
    unpaidInvoices: 0
  });

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    let customers: any[] = [];
    let jobs: any[] = [];
    let invoices: any[] = [];
    let isInitialLoad = true;

    const updateAll = () => {
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      setStats({
        customers: customers.filter((c: any) => (c.status || 'active') === 'active').length,
        jobs: jobs.filter((j: any) => j.date === todayStr && (j.status === 'scheduled' || j.status === 'completed')).length,
        unpaidInvoices: invoices.filter((i: any) => i.status === 'unpaid').length
      });

      generateHistory(customers, jobs, invoices, timePeriod);
      if (isInitialLoad) {
        setLoading(false);
        isInitialLoad = false;
      }
    };

    const unsubCust = onSnapshot(query(collection(db, 'customers'), where('ownerId', '==', user.uid)), (snap) => {
      customers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      updateAll();
    }, (err) => {
      console.error('Error listening to customers:', err);
    });

    const unsubJobs = onSnapshot(query(collection(db, 'jobs'), where('ownerId', '==', user.uid)), (snap) => {
      jobs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      updateAll();
    }, (err) => {
      console.error('Error listening to jobs:', err);
    });

    const unsubInvoices = onSnapshot(query(collection(db, 'invoices'), where('ownerId', '==', user.uid)), (snap) => {
      invoices = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      updateAll();
    }, (err) => {
      console.error('Error listening to invoices:', err);
    });

    return () => {
      unsubCust();
      unsubJobs();
      unsubInvoices();
    };
  }, [timePeriod, user]);

  const generateHistory = (customers: any[], jobs: any[], unpaid: any[], period: string) => {
    const now = new Date();
    let startDate: Date;
    let intervals: Date[];
    let isWeek = false;

    if (period === '7d') {
      startDate = subDays(now, 6);
      intervals = [];
      for (let i = 0; i < 7; i++) {
        intervals.push(subDays(now, 6 - i));
      }
    } else if (period === '30d') {
      startDate = subDays(now, 29);
      intervals = [];
      for (let i = 0; i < 30; i++) {
        intervals.push(subDays(now, 29 - i));
      }
    } else if (period === '6m') {
      startDate = subDays(now, 180);
      intervals = [];
      let current = startDate;
      while (isBefore(current, now) || isSameDay(current, now)) {
        intervals.push(current);
        current = new Date(current.getTime() + 7 * 24 * 60 * 60 * 1000);
      }
      isWeek = true;
    } else {
      startDate = subDays(now, 365);
      intervals = [];
      let current = startDate;
      while (isBefore(current, now) || isSameDay(current, now)) {
        intervals.push(current);
        current = new Date(current.getTime() + 7 * 24 * 60 * 60 * 1000);
      }
      isWeek = true;
    }

    const history = {
      customers: [] as any[],
      jobs: [] as any[],
      unpaid: [] as any[]
    };

    intervals.forEach(date => {
      const dateStr = format(date, 'MMM d');
      const dateISO = format(date, 'yyyy-MM-dd');
      
      const custCount = customers.filter(c => {
        const created = c.createdAt ? new Date(c.createdAt) : new Date(0);
        const isCreated = isBefore(created, date) || isSameDay(created, date);
        
        const currentStatus = c.status || 'active';
        const statusChangedAt = c.statusChangedAt ? new Date(c.statusChangedAt) : null;
        
        let isActiveOnDate = currentStatus === 'active';
        if (currentStatus === 'paused' && statusChangedAt) {
          isActiveOnDate = isBefore(date, statusChangedAt);
        }
        
        return isCreated && isActiveOnDate;
      }).length;
      history.customers.push({ val: custCount, date: dateStr });

      const jobCount = jobs.filter(j => {
        return j.date === dateISO;
      }).length;
      history.jobs.push({ val: jobCount, date: dateStr });

      const unpaidCount = unpaid.filter(i => {
        const created = i.createdAt ? new Date(i.createdAt) : new Date(0);
        const wasCreated = isBefore(created, date) || isSameDay(created, date);
        
        const paidDate = i.paidAt ? new Date(i.paidAt) : null;
        const isCurrentlyUnpaid = i.status === 'unpaid';
        const wasPaidAfterThisDate = paidDate && isAfter(startOfDay(paidDate), date);
        const wasStillUnpaid = wasCreated && (isCurrentlyUnpaid || wasPaidAfterThisDate);
        
        return wasStillUnpaid;
      }).length;
      history.unpaid.push({ val: unpaidCount, date: dateStr });
    });

    setHistoryData(history);
  };

  return { historyData, stats, loading };
};
