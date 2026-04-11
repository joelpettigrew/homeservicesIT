import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, ChevronLeft, ChevronRight, Clock, MapPin, Calendar as CalendarIcon, User, Route as RouteIcon, Send, Loader2 } from 'lucide-react';
import { db, auth, collection, query, where, onSnapshot, getDocs, handleFirestoreError, OperationType, doc, getDoc, onAuthStateChanged } from '../firebase';
import { format, addDays, startOfToday, isSameDay, parseISO, endOfMonth, startOfMonth, isWithinInterval } from 'date-fns';
import { cn } from '../lib/utils';
import { useHistoryData } from '../hooks/useHistoryData';
import { MetricGraph } from '../components/MetricGraph';

export const JobsCalendar: React.FC = () => {
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<any[]>([]);
  const [customers, setCustomers] = useState<Record<string, any>>({});
  const [crews, setCrews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [assignedFilter, setAssignedFilter] = useState('all');
  const [timePeriod, setTimePeriod] = useState('7d');
  const { historyData, stats } = useHistoryData(timePeriod);
  
  const [sendingSchedule, setSendingSchedule] = useState(false);
  
  // Generate next 14 days
  const today = startOfToday();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));

  const handleSendSchedule = async (period: 'week' | 'month') => {
    const user = auth.currentUser;
    if (!user) return;

    setSendingSchedule(true);
    try {
      const start = startOfToday();
      const end = period === 'week' ? addDays(start, 7) : endOfMonth(start);
      
      const upcomingJobs = jobs.filter(job => {
        const jobDate = parseISO(job.date);
        return isWithinInterval(jobDate, { start, end });
      }).sort((a, b) => a.date.localeCompare(b.date));

      const scheduleData = {
        period: period === 'week' ? 'Next 7 Days' : format(start, 'MMMM yyyy'),
        jobs: upcomingJobs.map(j => ({
          date: format(parseISO(j.date), 'EEE, MMM d'),
          customerName: customers[j.customerId]?.name || 'Unknown',
          address: j.addresses?.[0] || 'No address',
          time: j.timeWindowStart ? `${j.timeWindowStart} - ${j.timeWindowEnd}` : null
        }))
      };

      const userSnap = await getDoc(doc(db, 'users', user.uid));
      const businessName = userSnap.exists() ? userSnap.data().businessName : 'HomeServicesIT';

      const res = await fetch('/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: user.email,
          invoiceNumber: 'SCHEDULE',
          fromName: businessName,
          scheduleData
        })
      });

      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.data) {
          alert(`Schedule for ${period} sent to ${user.email}`);
        } else {
          throw new Error(data.error?.message || JSON.stringify(data.error) || 'Failed to send schedule');
        }
      } else {
        const text = await res.text();
        console.error('Non-JSON response:', text);
        throw new Error(`Server Error (${res.status}): The server returned an unexpected response.`);
      }
    } catch (err) {
      console.error('Error sending schedule:', err);
      alert('Error: ' + (err as Error).message);
    } finally {
      setSendingSchedule(false);
    }
  };

  const [user, setUser] = useState(auth.currentUser);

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

    const jobsQuery = query(
      collection(db, 'jobs'),
      where('ownerId', '==', user.uid),
      where('status', '==', 'scheduled')
    );

    const unsubscribeJobs = onSnapshot(jobsQuery, async (snapshot) => {
      try {
        const jobsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setJobs(jobsData);
        
        const customersQuery = query(collection(db, 'customers'), where('ownerId', '==', user.uid));
        const customersSnap = await getDocs(customersQuery);
        const customersData: Record<string, any> = {};
        customersSnap.docs.forEach(doc => {
          customersData[doc.id] = doc.data();
        });
        setCustomers(customersData);
        
        const crewsQuery = query(collection(db, 'crews'), where('ownerId', '==', user.uid));
        const crewsSnap = await getDocs(crewsQuery);
        setCrews(crewsSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        
        setLoading(false);
      } catch (err) {
        console.error('Error processing jobs snapshot:', err);
      }
    }, (err) => {
      if (auth.currentUser) {
        handleFirestoreError(err, OperationType.GET, 'jobs');
      } else {
        console.warn('Permission denied on jobs listener during logout/session lapse');
      }
      setLoading(false);
    });

    return () => unsubscribeJobs();
  }, [user]);

  const getJobsForDay = (date: Date) => {
    const safeParseDate = (dateStr: any) => {
      if (!dateStr) return new Date();
      if (typeof dateStr === 'string') return parseISO(dateStr);
      if ((dateStr as any).toDate) return (dateStr as any).toDate();
      return new Date(dateStr as any);
    };

    const dayJobs = jobs.filter(job => isSameDay(safeParseDate(job.date || job.scheduledDate), date));
    if (assignedFilter === 'all') return dayJobs;
    return dayJobs.filter(job => job.crewId === assignedFilter);
  };

  const getAssignedName = (crewId: string) => {
    if (!crewId || crewId === 'owner') return 'Owner';
    const crew = crews.find(c => c.id === crewId);
    return crew ? crew.name : 'Unknown Crew';
  };

  const groupJobsByCrew = (dayJobs: any[]) => {
    const groups: Record<string, any[]> = {};
    dayJobs.forEach(job => {
      const crewId = job.crewId || 'owner';
      if (!groups[crewId]) groups[crewId] = [];
      groups[crewId].push(job);
    });
    return groups;
  };

  return (
    <div className="space-y-6 pb-24">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="p-2 -ml-2 text-slate-500 hover:text-slate-900">
            <ChevronLeft className="w-6 h-6" />
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Schedule</h1>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-hide">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl mr-2 shrink-0">
            <button
              onClick={() => handleSendSchedule('week')}
              disabled={sendingSchedule}
              className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:text-brand-navy transition-colors disabled:opacity-50 flex items-center gap-1"
            >
              {sendingSchedule ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Email Week
            </button>
            <div className="w-px h-4 bg-slate-200" />
            <button
              onClick={() => handleSendSchedule('month')}
              disabled={sendingSchedule}
              className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:text-brand-navy transition-colors disabled:opacity-50"
            >
              Email Month
            </button>
          </div>
          <select
            value={assignedFilter}
            onChange={(e) => setAssignedFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 shrink-0"
          >
            <option value="all">All Assigned</option>
            <option value="owner">Owner</option>
            {crews.map(crew => (
              <option key={crew.id} value={crew.id}>{crew.name}</option>
            ))}
          </select>
          <Link
            to={`/route-planner?crewId=${assignedFilter === 'all' ? 'owner' : assignedFilter}&date=${format(today, 'yyyy-MM-dd')}`}
            className="bg-brand-purple text-white p-2 rounded-xl shadow-lg hover:bg-brand-deep transition-all active:scale-95 shrink-0"
            title="Route Planner"
          >
            <RouteIcon className="w-5 h-5" />
          </Link>
          <Link
            to="/jobs/new"
            className="bg-brand-navy text-white px-4 py-2 rounded-xl font-bold text-sm shadow-lg hover:bg-brand-deep transition-all active:scale-95 flex items-center gap-2 shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Job
          </Link>
        </div>
      </header>

      <MetricGraph 
        title="Today's Jobs"
        data={historyData.jobs}
        color="bg-brand-navy"
        timePeriod={timePeriod}
        setTimePeriod={setTimePeriod}
        totalValue={stats.jobs}
      />

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-navy"></div>
        </div>
      ) : (
        <div className="space-y-8">
          {days.map((day) => {
            const dayJobs = getJobsForDay(day);
            const isTodayDay = isSameDay(day, today);
            const jobsByCrew = groupJobsByCrew(dayJobs);

            return (
              <div key={day.toISOString()} className="space-y-4">
                <div className="flex items-center justify-between px-2 border-b border-slate-100 pb-2">
                  <h3 className={cn(
                    "text-sm font-black uppercase tracking-widest",
                    isTodayDay ? "text-brand-navy" : "text-slate-400"
                  )}>
                    {isTodayDay ? 'Today' : format(day, 'EEEE, MMM d')}
                  </h3>
                  <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                    {dayJobs.length} {dayJobs.length === 1 ? 'Job' : 'Jobs'}
                  </span>
                </div>

                <div className="space-y-6">
                  {Object.entries(jobsByCrew).length > 0 ? (
                    Object.entries(jobsByCrew).map(([crewId, crewJobs]) => (
                      <div key={crewId} className="space-y-3">
                        <div className="flex items-center justify-between px-2">
                          <div className="flex items-center gap-2">
                            <div className={cn(
                              "w-2 h-2 rounded-full",
                              crewId === 'owner' ? "bg-brand-navy" : "bg-brand-purple"
                            )} />
                            <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                              {getAssignedName(crewId)}
                            </h4>
                          </div>
                          <Link
                            to={`/route-planner?date=${format(day, 'yyyy-MM-dd')}&crewId=${crewId}`}
                            className="text-[10px] font-bold text-brand-purple bg-brand-purple/5 px-2 py-0.5 rounded-full hover:bg-brand-purple/10 transition-colors flex items-center gap-1"
                          >
                            <RouteIcon className="w-2.5 h-2.5" />
                            Plan Route
                          </Link>
                        </div>
                        <div className="grid gap-2">
                          {crewJobs.map((job) => (
                            <Link
                              key={job.id}
                              to={`/jobs/${job.id}`}
                              className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-brand-navy/20 transition-all group"
                            >
                              <div className="flex items-center gap-4">
                                <div className="w-10 h-10 bg-brand-navy/5 rounded-xl flex items-center justify-center text-brand-navy font-bold">
                                  {customers[job.customerId]?.name?.charAt(0).toUpperCase() || '?'}
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="font-bold text-slate-900 group-hover:text-brand-navy transition-colors">
                                      {customers[job.customerId]?.name || 'Loading...'}
                                    </h4>
                                    {job.seriesId && (
                                      <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest flex items-center gap-1">
                                        <CalendarIcon className="w-2 h-2" /> Recurring
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-3 text-[10px] text-slate-500 mt-0.5">
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      {job.timeWindowStart} - {job.timeWindowEnd}
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <MapPin className="w-3 h-3" />
                                      {((job.addresses && job.addresses[0]) || job.address)?.split(',')[0] || 'No address'}
                                      {job.addresses?.length > 1 && ` (+${job.addresses.length - 1})`}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-brand-navy transition-colors" />
                            </Link>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="bg-slate-50/50 border border-dashed border-slate-200 rounded-2xl p-4 text-center">
                      <p className="text-[10px] text-slate-400 font-medium italic">No jobs scheduled</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
