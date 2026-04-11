import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Calendar, Users, Plus, ChevronRight, MapPin, Navigation, 
  Loader2, CreditCard, Map as MapIcon, Route as RouteIcon,
  Clock, AlertCircle, Send, X, CheckCircle2, ArrowRight, Zap
} from 'lucide-react';
import { db, auth, collection, query, where, getDocs, doc, getDoc, onSnapshot, addDoc, updateDoc, handleFirestoreError, OperationType, onAuthStateChanged } from '../firebase';
import { format, parseISO, startOfToday, isBefore, isSameDay, addDays } from 'date-fns';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';
import { MapComponent } from '../components/Map';
import { WeatherForecast } from '../components/WeatherForecast';
import { OnboardingModal } from '../components/OnboardingModal';
import { useJsApiLoader } from '@react-google-maps/api';
import { useHistoryData } from '../hooks/useHistoryData';

import { ResponsiveContainer, AreaChart, Area, YAxis, Tooltip } from 'recharts';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey || ''
  });

  const today = format(startOfToday(), 'yyyy-MM-dd');

  const [loading, setLoading] = useState(true);
  const [overdueCount, setOverdueCount] = useState(0);
  const [todayJobs, setTodayJobs] = useState<any[]>([]);
  const [overdueJobs, setOverdueJobs] = useState<any[]>([]);
  const [reschedulingJobId, setReschedulingJobId] = useState<string | null>(null);
  const [newJobDate, setNewJobDate] = useState(today);
  const [crews, setCrews] = useState<any[]>([]);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [routePreview, setRoutePreview] = useState<{ stops: number; miles: number; duration: string } | null>(null);
  const [showRouteOptions, setShowRouteOptions] = useState(() => {
    return localStorage.getItem('owner_route_visible') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('owner_route_visible', showRouteOptions.toString());
  }, [showRouteOptions]);
  const [startAddress, setStartAddress] = useState('');
  const [endAddress, setEndAddress] = useState('');
  const [showMap, setShowMap] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [savedRoute, setSavedRoute] = useState<any>(null);
  const [timePeriod, setTimePeriod] = useState<'7d' | '30d' | '6m' | '12m'>('7d');
  const { historyData, stats: historyStats } = useHistoryData(timePeriod);

    const safeParseDate = (dateStr: any) => {
      if (!dateStr) return new Date();
      if (typeof dateStr === 'string') return parseISO(dateStr);
      if ((dateStr as any).toDate) return (dateStr as any).toDate();
      return new Date(dateStr as any);
    };

    const usage = {
    trialDaysLeft: businessInfo?.trialStartedAt 
      ? Math.max(0, 30 - Math.floor((new Date().getTime() - safeParseDate(businessInfo.trialStartedAt).getTime()) / (1000 * 60 * 60 * 24)))
      : 30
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

    const fetchData = async () => {
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          const data = userSnap.data();
          if (!data.createdAt || !data.serviceType || !data.trialStartedAt) {
            const now = new Date().toISOString();
            const updates: any = {};
            
            if (!data.createdAt) {
              updates.createdAt = data.trialStartedAt || now;
              data.createdAt = updates.createdAt;
            }
            
            if (!data.serviceType) {
              updates.serviceType = 'trial';
              data.serviceType = 'trial';
            }
            
            if (!data.trialStartedAt) {
              updates.trialStartedAt = data.createdAt || now;
              data.trialStartedAt = updates.trialStartedAt;
            }
            
            await updateDoc(doc(db, 'users', user.uid), updates);
          }
          setBusinessInfo(data);
          setStartAddress(data.businessAddress || '');
          setEndAddress(data.businessAddress || '');
          
          if (!data.hasCompletedOnboarding) {
            setShowOnboarding(true);
          }
        }

        const crewsSnap = await getDocs(query(collection(db, 'crews'), where('ownerId', '==', user.uid)));
        setCrews(crewsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

        const jobsQuery = query(collection(db, 'jobs'), where('ownerId', '==', user.uid));
        const unsubscribeJobs = onSnapshot(jobsQuery, async (snapshot) => {
          const allJobs = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
          const todayList = allJobs.filter(j => (j.date === today || j.scheduledDate === today) && (j.status === 'scheduled' || j.status === 'completed'));
          const overdueList = allJobs.filter(j => isBefore(safeParseDate(j.date || j.scheduledDate), startOfToday()) && j.status !== 'completed' && j.status !== 'cancelled');

          const customerCache: Record<string, any> = {};
          
          const enrichJobs = async (list: any[]) => {
            return Promise.all(list.map(async (job) => {
              if (!customerCache[job.customerId]) {
                const custSnap = await getDoc(doc(db, 'customers', job.customerId));
                customerCache[job.customerId] = custSnap.exists() ? custSnap.data() : null;
              }
              const customer = customerCache[job.customerId];
              const allAddresses = job.addresses || (job.address ? [job.address] : (customer?.address ? [customer.address] : []));
              return {
                ...job,
                customerName: customer?.name || 'Unknown Customer',
                address: allAddresses[0] || 'No address',
                allAddresses,
                customer
              };
            }));
          };

          const [enrichedToday, enrichedOverdue] = await Promise.all([
            enrichJobs(todayList),
            enrichJobs(overdueList)
          ]);

          enrichedToday.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
          setTodayJobs(enrichedToday);
          setOverdueJobs(enrichedOverdue);
          
          setOverdueCount(overdueList.length);
        }, (error) => {
          if (auth.currentUser) {
            handleFirestoreError(error, OperationType.GET, 'jobs');
          } else {
            console.warn('Permission denied on jobs listener during logout/session lapse');
          }
        });

        const routeId = `${today}_owner`;
        const unsubscribeRoute = onSnapshot(doc(db, 'routes', routeId), (doc) => {
          if (doc.exists()) {
            setSavedRoute(doc.data());
          } else {
            setSavedRoute(null);
          }
        }, (error) => {
          if (auth.currentUser) {
            handleFirestoreError(error, OperationType.GET, `routes/${routeId}`);
          } else {
            console.warn('Permission denied on routes listener during logout/session lapse');
          }
        });

        setLoading(false);

        return () => {
          unsubscribeJobs();
          unsubscribeRoute();
        };
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setLoading(false);
      }
    };

    fetchData();
  }, [today, timePeriod, user]);

  const ownerJobs = React.useMemo(() => {
    const jobs = todayJobs.filter(j => j.crewId === 'owner');
    if (savedRoute && savedRoute.stopOrder) {
      return jobs.sort((a, b) => {
        const aIdx = savedRoute.stopOrder.findIndex((s: any) => s.jobId === a.id);
        const bIdx = savedRoute.stopOrder.findIndex((s: any) => s.jobId === b.id);
        if (aIdx === -1) return 1;
        if (bIdx === -1) return -1;
        return aIdx - bIdx;
      });
    }
    return jobs;
  }, [todayJobs, savedRoute]);

  const overdueOwnerJobs = overdueJobs.filter(j => j.crewId === 'owner');

  const handleStartRoute = () => {
    console.log('Starting route optimization...');
    const activeJobs = ownerJobs.filter(j => j.status !== 'completed');
    if (activeJobs.length === 0) {
      setToast('No active jobs to optimize.');
      return;
    }
    
    if (!apiKey) {
      setToast('Google Maps API key is missing. Please add it in Settings.');
      return;
    }
    if (loadError) {
      setToast(`Google Maps error: ${loadError.message}`);
      return;
    }
    if (!isLoaded || !window.google || !window.google.maps) {
      console.warn('Google Maps not fully loaded:', { isLoaded, hasGoogle: !!window.google, hasMaps: !!window.google?.maps });
      setToast('Google Maps not loaded yet. Please wait.');
      return;
    }

    setOptimizing(true);
    
    try {
      const directionsService = new google.maps.DirectionsService();
      
      const allStops = activeJobs.flatMap(j => j.allAddresses || [j.address]);
      
      const origin = startAddress || allStops[0];
      const destination = endAddress || allStops[allStops.length - 1];

      const waypoints = allStops
        .filter(addr => addr !== origin && addr !== destination)
        .map(addr => ({
          location: addr,
          stopover: true
        }));

      console.log('Requesting directions...', { origin, destination, waypointsCount: waypoints.length });

      directionsService.route({
        origin: origin,
        destination: destination,
        waypoints: waypoints,
        optimizeWaypoints: true,
        travelMode: google.maps.TravelMode.DRIVING,
      }, (result, status) => {
        setOptimizing(false);
        if (status === google.maps.DirectionsStatus.OK && result) {
          console.log('Directions received successfully');
          setDirections(result);
          const route = result.routes[0];
          let totalDistance = 0;
          let totalDuration = 0;
          
          route.legs.forEach(leg => {
            totalDistance += leg.distance?.value || 0;
            totalDuration += leg.duration?.value || 0;
          });

          const miles = totalDistance / 1609.34;
          const hours = Math.floor(totalDuration / 3600);
          const mins = Math.round((totalDuration % 3600) / 60);

          setRoutePreview({
            stops: allStops.length,
            miles: miles,
            duration: hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
          });
          setShowRouteOptions(true);
        } else {
          console.error('Directions request failed:', status, result);
          if (status === 'REQUEST_DENIED') {
            setToast('Directions API not enabled. Please enable "Directions API" in your Google Cloud Console.');
          } else {
            setToast(`Route optimization failed: ${status}. Check your addresses.`);
          }
        }
      });
    } catch (err) {
      console.error('Error in handleStartRoute:', err);
      setOptimizing(false);
      setToast('An error occurred while starting the route.');
    }
  };

  const recordMileage = async () => {
    if (!routePreview) return;
    const user = auth.currentUser;
    if (!user) return;

    try {
      await addDoc(collection(db, 'mileageLogs'), {
        ownerId: user.uid,
        crewId: 'owner',
        date: today,
        miles: routePreview.miles,
        stops: routePreview.stops,
        duration: routePreview.duration,
        createdAt: new Date().toISOString()
      });
      setToast('Real mileage recorded for today!');
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      console.error('Error recording mileage:', err);
      setToast('Failed to record mileage.');
    }
  };

  const openGoogleMaps = () => {
    const activeJobs = ownerJobs.filter(j => j.status !== 'completed');
    const allStops = activeJobs.flatMap(j => j.allAddresses || [j.address]);
    if (allStops.length === 0) return;

    const originAddr = startAddress || allStops[0];
    const destAddr = endAddress || allStops[allStops.length - 1];
    
    let waypoints = '';
    
    if (directions && directions.routes[0]) {
      const route = directions.routes[0];
      const order = route.waypoint_order;
      const originalWaypoints = allStops.filter(addr => addr !== originAddr && addr !== destAddr);
      const optimizedWaypoints = order.map(idx => originalWaypoints[idx]);
      waypoints = optimizedWaypoints.map(addr => encodeURIComponent(addr)).join('|');
    } else {
      const waypointAddresses = allStops.filter(addr => addr !== originAddr && addr !== destAddr);
      waypoints = waypointAddresses.map(addr => encodeURIComponent(addr)).join('|');
    }
    
    const url = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originAddr)}&destination=${encodeURIComponent(destAddr)}&waypoints=${waypoints}&travelmode=driving`;
    window.open(url, '_blank');
  };

  const handleSendDay = async (crew: any, type: 'email' | 'link') => {
    if (type === 'link') {
      const link = `${window.location.origin}/crew-login?crewId=${crew.id}`;
      navigator.clipboard.writeText(link);
      setToast('Crew link copied to clipboard!');
      setTimeout(() => setToast(null), 3000);
    } else {
      alert("Email functionality is not functioning during alpha testing.");
      return;
      try {
        setToast(`Sending schedule to ${crew.name}...`);
        const response = await fetch('/api/send-invoice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: crew.email || businessInfo?.email,
            customerName: crew.name,
            invoiceNumber: 'CREW_SCHEDULE',
            fromName: businessInfo?.businessName,
            businessContact: {
              name: businessInfo?.businessName,
              phone: businessInfo?.businessPhone,
              email: businessInfo?.email,
              address: businessInfo?.businessAddress
            }
          })
        });

        if (response.ok) {
          setToast(`Daily schedule sent to ${crew.name}!`);
        } else {
          throw new Error('Failed to send email');
        }
      } catch (err) {
        console.error('Error sending crew schedule:', err);
        setToast('Failed to send schedule email.');
      }
      setTimeout(() => setToast(null), 3000);
    }
  };

  const handleSendReminders = async () => {
    alert("Email functionality is not functioning during alpha testing.");
    return;
    if (!todayJobs.length) {
      setToast('No jobs scheduled for today to remind.');
      setTimeout(() => setToast(null), 3000);
      return;
    }

    setSendingReminders(true);
    setToast('Sending reminders for tomorrow...');
    
    try {
      const tomorrow = format(addDays(startOfToday(), 1), 'yyyy-MM-dd');
      const tomorrowJobsQuery = query(
        collection(db, 'jobs'),
        where('ownerId', '==', auth.currentUser?.uid),
        where('date', '==', tomorrow),
        where('status', '==', 'scheduled')
      );
      
      const snap = await getDocs(tomorrowJobsQuery);
      const jobs = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      if (jobs.length === 0) {
        setToast('No jobs scheduled for tomorrow.');
        setSendingReminders(false);
        setTimeout(() => setToast(null), 3000);
        return;
      }

      let sentCount = 0;
      for (const job of jobs as any[]) {
        const customerSnap = await getDoc(doc(db, 'customers', job.customerId));
        if (customerSnap.exists()) {
          const customer = customerSnap.data();
          if (customer.email) {
            await fetch('/api/send-invoice', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                to: customer.email,
                customerName: customer.name,
                invoiceNumber: 'REMINDER',
                fromName: businessInfo?.businessName,
                businessContact: {
                  name: businessInfo?.businessName,
                  phone: businessInfo?.businessPhone,
                  email: businessInfo?.email,
                  address: businessInfo?.businessAddress
                }
              })
            });
            
            await updateDoc(doc(db, 'jobs', job.id), {
              emailSentAt: new Date().toISOString(),
              lastEmailType: 'reminder'
            });
            sentCount++;
          }
        }
      }

      setToast(`Sent ${sentCount} reminders for tomorrow!`);
    } catch (err) {
      console.error('Error sending reminders:', err);
      setToast('Error sending some reminders.');
    } finally {
      setSendingReminders(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const handleCloseOnboarding = async () => {
    setShowOnboarding(false);
    const user = auth.currentUser;
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          hasCompletedOnboarding: true
        });
      } catch (err) {
        console.error('Error updating onboarding status:', err);
      }
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  const handleReschedule = async (jobId: string) => {
    try {
      await updateDoc(doc(db, 'jobs', jobId), {
        date: newJobDate,
        updatedAt: new Date().toISOString()
      });
      setReschedulingJobId(null);
      setToast('Job rescheduled successfully!');
    } catch (err) {
      console.error('Error rescheduling job:', err);
      setToast('Failed to reschedule job.');
    }
  };

  const MetricCard = ({ title, value, icon: Icon, color, history, data, onClick }: any) => {
    const strokeColor = color.includes('blue') ? '#272757' : color.includes('brand') ? '#0F0E47' : '#f97316';
    const gradientId = `colorGradient-${title.replace(/[^a-zA-Z0-9]/g, '-')}`;

    return (
      <div 
        onClick={onClick}
        className="bg-white p-4 rounded-[2rem] border border-slate-100 shadow-sm space-y-2 relative overflow-hidden group hover:shadow-md transition-all cursor-pointer active:scale-[0.98]"
      >
        <div className={cn("absolute top-0 right-0 w-16 h-16 rounded-full translate-x-6 -translate-y-6 opacity-5", color)} />
        <div className="flex items-start justify-between">
          <div className={cn("p-2 rounded-xl", color.replace('bg-', 'bg-opacity-10 text-'))}>
            <Icon className="w-4 h-4" />
          </div>
        </div>
        <div>
          <div className="text-xl font-black text-slate-900 tracking-tight">{value}</div>
          <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">{title}</div>
        </div>
        
        <div className="h-12 w-full mt-2 opacity-50 group-hover:opacity-100 transition-opacity">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data || history}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.3}/>
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <Tooltip 
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    return (
                      <div className="bg-slate-900 text-white px-2 py-1 rounded text-[10px] font-bold shadow-xl">
                        {payload[0].payload.date || `Point ${payload[0].payload.i}`}: {payload[0].value}
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <YAxis hide domain={['dataMin', 'dataMax']} />
              <Area 
                type="monotone" 
                dataKey="val" 
                stroke={strokeColor} 
                strokeWidth={1.5}
                fillOpacity={1} 
                fill={`url(#${gradientId})`} 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    );
  };

  const mapPins = [
    ...(startAddress ? [{ id: 'start', address: startAddress, title: 'Start Point', type: 'start' as const }] : []),
    ...ownerJobs
      .filter(j => j.status !== 'completed')
      .flatMap(j => (j.allAddresses || [j.address]).map((addr: string, idx: number) => ({
        id: `${j.id}-${idx}`,
        address: addr,
        title: j.customerName,
        description: j.allAddresses?.length > 1 ? `Stop ${idx + 1} of ${j.allAddresses.length}` : (j.timeWindowStart || j.time),
        type: 'job' as const
      }))),
    ...(endAddress ? [{ id: 'end', address: endAddress, title: 'End Point', type: 'end' as const }] : [])
  ];

  return (
    <div className="space-y-8 pb-24 max-w-2xl mx-auto">
      <OnboardingModal 
        isOpen={showOnboarding} 
        onClose={handleCloseOnboarding} 
      />
      {businessInfo?.serviceType === 'trial' && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-brand-deep p-4 rounded-[2rem] border border-brand-navy shadow-xl flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4">
            <div className="p-3 bg-brand-light/10 rounded-2xl">
              <Zap className="w-6 h-6 text-brand-light" />
            </div>
            <div>
              <p className="text-sm font-black text-white tracking-tight">Free Trial Active</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                {usage.trialDaysLeft} days remaining
              </p>
            </div>
          </div>
          <button 
            onClick={() => navigate('/subscription')}
            className="bg-brand-navy text-white px-6 py-3 rounded-2xl font-black text-xs hover:bg-brand-muted transition-all shadow-lg shadow-brand-deep/20 flex items-center gap-2"
          >
            Upgrade <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      )}

      <div className="flex items-center justify-between px-2">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Business Metrics</h3>
        <div className="flex bg-slate-100 p-1 rounded-xl">
          {(['7d', '30d', '6m', '12m'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setTimePeriod(p)}
              className={cn(
                "px-3 py-1 rounded-lg text-[10px] font-black uppercase transition-all",
                timePeriod === p ? "bg-white text-slate-900 shadow-sm" : "text-slate-400 hover:text-slate-600"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <MetricCard 
          title="Customers" 
          value={historyStats.customers} 
          icon={Users} 
          color="bg-brand-navy" 
          history={historyData.customers}
          onClick={() => navigate('/customers')}
        />
        <MetricCard 
          title="Today's Jobs" 
          value={historyStats.jobs} 
          icon={Calendar} 
          color="bg-brand-deep" 
          history={historyData.jobs}
          onClick={() => navigate('/schedule')}
        />
        <MetricCard 
          title="Unpaid" 
          value={historyStats.unpaidInvoices} 
          icon={CreditCard} 
          color="bg-orange-600" 
          history={historyData.unpaid}
          onClick={() => navigate('/invoices')}
        />
      </div>

      <section className="space-y-6">
        <div className="flex items-end justify-between px-2">
          <div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Today</h2>
            <p className="text-slate-500 font-medium">{format(new Date(), 'EEEE, MMMM do')}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-bold text-slate-900">Hello, {businessInfo?.name?.split(' ')[0] || 'Joel'}</p>
            <p className="text-xs text-slate-500 font-medium">
              {ownerJobs.length} jobs assigned to you
              {overdueCount > 0 && <span className="text-red-500 ml-1 font-bold">• {overdueCount} overdue</span>}
            </p>
          </div>
        </div>

        <div className="px-2">
          <WeatherForecast 
            address={todayJobs.length > 0 ? todayJobs[0].address : (businessInfo?.businessAddress || 'No address')} 
            date={today} 
            startTime={todayJobs.length > 0 ? (todayJobs[0].timeWindowStart || todayJobs[0].time || '08:00') : '08:00'} 
          />
        </div>

        <AnimatePresence>
          {showMap && mapPins.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="px-2 overflow-hidden"
            >
              <div className="h-64 rounded-[2.5rem] overflow-hidden border border-slate-100 shadow-sm">
                <MapComponent pins={mapPins} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="px-2">
          {ownerJobs.length > 0 ? (
            <button
              onClick={handleStartRoute}
              disabled={optimizing}
              className="w-full bg-brand-navy text-white py-6 rounded-[2.5rem] font-black text-xl shadow-xl shadow-brand-navy/10 flex items-center justify-center gap-4 hover:bg-brand-deep transition-all active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
            >
              {optimizing ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : (
                <>
                  <Navigation className="w-8 h-8" />
                  Start My Route
                </>
              )}
            </button>
          ) : (
            <div className="bg-slate-50 rounded-[2.5rem] p-8 text-center border-2 border-dashed border-slate-200">
              <p className="text-slate-500 font-bold italic">There aren't any jobs assigned to you today.</p>
            </div>
          )}
        </div>

        <AnimatePresence>
          {showRouteOptions && routePreview && (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="mx-2 p-6 bg-slate-50 rounded-[2.5rem] border border-slate-100 space-y-6 relative"
            >
              <button 
                onClick={() => setShowRouteOptions(false)}
                className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="flex items-center gap-4">
                <div className="p-3 bg-white rounded-2xl shadow-sm">
                  <RouteIcon className="w-6 h-6 text-brand-navy" />
                </div>
                <div>
                  <h3 className="font-black text-brand-deep uppercase tracking-widest text-sm">Route Optimization</h3>
                  <p className="text-xs text-brand-navy font-bold">
                    {routePreview.stops} stops • {routePreview.miles.toFixed(1)} miles • {routePreview.duration}
                  </p>
                </div>
              </div>

              <div className="h-80 rounded-2xl overflow-hidden border border-slate-100 shadow-inner bg-white">
                <MapComponent pins={mapPins} directions={directions} />
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-2 scrollbar-hide">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Stops Sequence</p>
                {(savedRoute?.stopOrder || ownerJobs.filter(j => j.status !== 'completed').flatMap(j => (j.allAddresses || [j.address]).map((addr: string, idx: number) => ({
                  jobId: j.id,
                  customerName: j.customerName,
                  address: addr,
                  isMulti: (j.allAddresses?.length || 0) > 1,
                  stopIdx: idx + 1
                })))).map((stop: any, idx: number) => {
                  const job = ownerJobs.find(j => j.id === stop.jobId);
                  const customerName = stop.customerName || job?.customerName || 'Unknown';
                  
                  return (
                    <button 
                      key={`stop-${stop.jobId}-${idx}-${stop.address}`} 
                      onClick={() => navigate(`/jobs/${stop.jobId}`)}
                      className="w-full flex items-center gap-3 bg-white/50 p-3 rounded-xl border border-slate-50 hover:bg-white transition-all text-left group"
                    >
                      <div className="w-6 h-6 bg-brand-navy text-white rounded-full flex items-center justify-center text-[10px] font-black shrink-0">
                        {idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {customerName} {stop.isMulti && <span className="text-[10px] text-brand-light">(Stop {stop.stopIdx})</span>}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">{stop.address}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-brand-navy transition-colors" />
                    </button>
                  );
                })}
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Start Point</label>
                  <input 
                    type="text" 
                    value={startAddress}
                    onChange={(e) => setStartAddress(e.target.value)}
                    className="w-full bg-white border border-slate-100 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">End Point</label>
                  <input 
                    type="text" 
                    value={endAddress}
                    onChange={(e) => setEndAddress(e.target.value)}
                    className="w-full bg-white border border-slate-100 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-2">
                <button 
                  onClick={openGoogleMaps}
                  className="w-full bg-brand-navy text-white py-4 rounded-2xl font-black text-sm shadow-lg shadow-brand-navy/10 hover:bg-brand-deep transition-all flex items-center justify-center gap-2"
                >
                  <Navigation className="w-4 h-4" />
                  OPEN IN GOOGLE MAPS
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <button 
                    onClick={handleStartRoute}
                    disabled={optimizing}
                    className="bg-white text-brand-navy py-4 rounded-2xl font-black text-xs border border-slate-100 hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
                  >
                    {optimizing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RouteIcon className="w-4 h-4" />}
                    RE-OPTIMIZE
                  </button>
                  <button 
                    onClick={recordMileage}
                    className="bg-white text-brand-navy py-4 rounded-2xl font-black text-xs border border-slate-100 hover:bg-slate-50 transition-all flex items-center justify-center gap-2"
                  >
                    <MapPin className="w-4 h-4" />
                    RECORD MILES
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 px-2">
          <button 
            onClick={() => navigate('/jobs/new')}
            className="bg-white p-4 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group"
          >
            <div className="w-10 h-10 bg-brand-navy/5 rounded-xl flex items-center justify-center text-brand-navy group-hover:scale-110 transition-transform">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">New Job</span>
          </button>
          
          <button 
            onClick={() => navigate('/customers')}
            className="bg-white p-4 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group"
          >
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Portal</span>
          </button>

          <button 
            onClick={handleSendReminders}
            disabled={sendingReminders}
            className="bg-white p-4 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-all flex flex-col items-center gap-2 group disabled:opacity-50"
          >
            <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center text-orange-600 group-hover:scale-110 transition-transform">
              {sendingReminders ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Reminders</span>
          </button>

          <button 
            onClick={() => setShowMap(!showMap)}
            className={cn(
              "p-4 rounded-[2rem] border flex flex-col items-center gap-2 transition-all active:scale-95 shadow-sm",
              showMap ? "bg-brand-navy border-brand-navy text-white" : "bg-white border-slate-100 text-slate-900"
            )}
          >
            <MapIcon className={cn("w-6 h-6", showMap ? "text-white" : "text-brand-muted")} />
            <span className={cn("text-[10px] font-black uppercase tracking-widest", showMap ? "text-white" : "text-slate-500")}>
              {showMap ? 'Hide Map' : 'Show Map'}
            </span>
          </button>
        </div>

        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 50 }}
              className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white px-6 py-3 rounded-full text-xs font-bold shadow-2xl flex items-center gap-2"
            >
              <div className="w-2 h-2 bg-brand-light rounded-full animate-pulse" />
              {toast}
            </motion.div>
          )}
        </AnimatePresence>

        {overdueJobs.length > 0 && (
          <div className="space-y-4 px-2">
            <div className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              <h3 className="text-sm font-black uppercase tracking-widest">Overdue Jobs</h3>
            </div>
            <div className="space-y-3">
              {overdueJobs.map((job) => (
                <div 
                  key={job.id}
                  className="bg-red-50 p-5 rounded-[2rem] border border-red-100 shadow-sm flex items-center justify-between group hover:shadow-md transition-all"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-12 h-12 bg-white rounded-2xl flex flex-col items-center justify-center flex-shrink-0 border border-red-100 cursor-pointer hover:bg-red-50 transition-colors"
                         onClick={() => {
                           setReschedulingJobId(job.id);
                           setNewJobDate(job.date);
                         }}>
                      <span className="text-[10px] font-black text-red-600 uppercase">{format(parseISO(job.date), 'MMM d')}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-slate-900 truncate">{job.customerName}</h4>
                        <span className={cn(
                          "text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tighter",
                          job.crewId === 'owner' ? "bg-brand-navy/10 text-brand-navy" : "bg-orange-100 text-orange-600"
                        )}>
                          {job.crewId === 'owner' ? 'Owner' : crews.find(c => c.id === job.crewId)?.name || 'Crew'}
                        </span>
                      </div>
                      {reschedulingJobId === job.id ? (
                        <div className="flex items-center gap-2 mt-1">
                          <input 
                            type="date" 
                            value={newJobDate}
                            onChange={(e) => setNewJobDate(e.target.value)}
                            className="text-[10px] p-1 border rounded bg-white"
                          />
                          <button 
                            onClick={() => handleReschedule(job.id)}
                            className="bg-brand-navy text-white px-2 py-1 rounded text-[10px] font-bold"
                          >
                            Save
                          </button>
                          <button 
                            onClick={() => setReschedulingJobId(null)}
                            className="text-slate-400 text-[10px]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {job.address}
                          {job.allAddresses?.length > 1 && (
                            <span className="text-red-500 font-bold ml-1">
                              (+{job.allAddresses.length - 1} more)
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => navigate(`/jobs/${job.id}`)}
                      className="p-3 text-red-600 hover:bg-red-100 rounded-xl transition-all"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-8 px-2">
          <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest ml-2">Today's Schedule</h3>
          
          {['owner', ...crews.map(c => c.id)].map(cid => {
            const crewJobs = todayJobs.filter(j => j.crewId === cid);
            if (crewJobs.length === 0) return null;
            const crewName = cid === 'owner' ? 'Owner' : crews.find(c => c.id === cid)?.name || 'Crew';

            return (
              <div key={cid} className="space-y-3">
                <div className="flex items-center gap-2 ml-2">
                  <div className={cn(
                    "w-2 h-2 rounded-full",
                    cid === 'owner' ? "bg-brand-navy" : "bg-orange-500"
                  )} />
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{crewName}</h4>
                </div>
                
                <div className="space-y-3">
                  {crewJobs.map((job) => (
                    <div 
                      key={job.id}
                      className={cn(
                        "bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm flex items-center justify-between group hover:shadow-md transition-all",
                        job.status === 'completed' && "opacity-60 grayscale-[0.5]"
                      )}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-12 h-12 bg-slate-50 rounded-2xl flex flex-col items-center justify-center flex-shrink-0">
                          <span className="text-xs font-black text-slate-900">{job.timeWindowStart || job.time || '--:--'}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-slate-900 truncate">{job.customerName}</h4>
                            {job.status === 'completed' ? (
                              <span className="text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tighter bg-brand-navy/10 text-brand-navy flex items-center gap-1">
                                <CheckCircle2 className="w-2 h-2" /> Complete
                              </span>
                            ) : (
                              <span className={cn(
                                "text-[8px] px-1.5 py-0.5 rounded-full font-black uppercase tracking-tighter",
                                job.crewId === 'owner' ? "bg-brand-navy/10 text-brand-navy" : "bg-orange-100 text-orange-600"
                              )}>
                                {job.crewId === 'owner' ? 'Owner' : crews.find(c => c.id === job.crewId)?.name || 'Crew'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            {job.address}
                            {job.allAddresses?.length > 1 && (
                              <span className="text-brand-navy font-bold ml-1">
                                (+{job.allAddresses.length - 1} more)
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {job.status !== 'completed' && (
                          <button 
                            onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(job.address)}`, '_blank')}
                            className="p-3 text-brand-navy hover:bg-brand-navy/5 rounded-xl transition-all"
                            title="Navigate"
                          >
                            <Navigation className="w-5 h-5" />
                          </button>
                        )}
                        <button 
                          onClick={() => navigate(`/jobs/${job.id}`)}
                          className="p-3 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-all"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {todayJobs.length === 0 && (
            <div className="bg-slate-50 rounded-[2rem] p-12 text-center border-2 border-dashed border-slate-200">
              <Calendar className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <p className="text-slate-500 font-medium">No jobs scheduled for today.</p>
              <button 
                onClick={() => navigate('/jobs/new')}
                className="mt-4 text-brand-navy font-bold text-sm hover:underline"
              >
                + Add your first job
              </button>
            </div>
          )}
        </div>

        {crews.length > 0 && (
          <div className="space-y-4 px-2 pt-8">
            <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest ml-2">Crews</h3>
            <div className="grid grid-cols-1 gap-3">
              {crews.map(crew => (
                <div key={crew.id} className="bg-white p-5 rounded-[2rem] border border-slate-100 shadow-sm flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
                      <Users className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900">{crew.name}</h4>
                      <div className="flex items-center gap-2">
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                          {todayJobs.filter(j => j.crewId === crew.id).length} jobs today
                        </p>
                        {overdueJobs.filter(j => j.crewId === crew.id).length > 0 && (
                          <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">
                            • {overdueJobs.filter(j => j.crewId === crew.id).length} overdue
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => handleSendDay(crew, 'email')}
                      className="p-2 bg-orange-50 text-orange-600 rounded-xl text-xs font-bold hover:bg-orange-100 transition-all flex items-center gap-2"
                      title="Send Email"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={() => handleSendDay(crew, 'link')}
                      className="p-2 bg-blue-50 text-blue-600 rounded-xl text-xs font-bold hover:bg-blue-100 transition-all flex items-center gap-2"
                      title="Copy Link"
                    >
                      <Navigation className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
