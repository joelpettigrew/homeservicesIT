import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Calendar, Clock, MapPin, CheckCircle2, ChevronRight, LogOut, Loader2, AlertCircle, Camera, Check, X, Navigation, Route as RouteIcon } from 'lucide-react';
import { db, auth, collection, query, where, onSnapshot, doc, getDoc, updateDoc, addDoc, handleFirestoreError, OperationType, onAuthStateChanged } from '../firebase';
import { format, startOfToday, parseISO } from 'date-fns';
import { cn } from '../lib/utils';
import { useJsApiLoader } from '@react-google-maps/api';
import { MapComponent } from '../components/Map';

export const CrewDashboard: React.FC = () => {
  const navigate = useNavigate();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey || ''
  });

  const [crew, setCrew] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(format(startOfToday(), 'yyyy-MM-dd'));
  const [completingJob, setCompletingJob] = useState<string | null>(null);
  
  const [optimizing, setOptimizing] = useState(false);
  const [routePreview, setRoutePreview] = useState<{ stops: number; miles: number; duration: string } | null>(null);
  const [showRouteOptions, setShowRouteOptions] = useState(() => {
    return localStorage.getItem('crew_route_visible') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('crew_route_visible', showRouteOptions.toString());
  }, [showRouteOptions]);
  const [startAddress, setStartAddress] = useState('');
  const [endAddress, setEndAddress] = useState('');
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [savedRoute, setSavedRoute] = useState<any>(null);

  useEffect(() => {
    const session = localStorage.getItem('crew_session');
    if (!session) {
      navigate('/crew-login');
      return;
    }

    const crewData = JSON.parse(session);
    setCrew(crewData);

    const fetchOwner = async () => {
      const ownerSnap = await getDoc(doc(db, 'users', crewData.ownerId));
      if (ownerSnap.exists()) {
        const data = ownerSnap.data();
        setStartAddress(data.businessAddress || '');
        setEndAddress(data.businessAddress || '');
      }
    };
    fetchOwner();

    const q = query(
      collection(db, 'jobs'),
      where('crewId', '==', crewData.id),
      where('date', '==', selectedDate)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      try {
        const jobsData = await Promise.all(snapshot.docs.map(async (jobDoc) => {
          const data = jobDoc.data();
          const customerSnap = await getDoc(doc(db, 'customers', data.customerId));
          return {
            id: jobDoc.id,
            ...data,
            customer: customerSnap.exists() ? customerSnap.data() : { name: 'Unknown Customer' }
          };
        }));
        setJobs(jobsData);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching crew jobs:', err);
        setError('Failed to fetch jobs.');
        setLoading(false);
      }
    }, (err) => {
      console.error('Snapshot error:', err);
      // Only report to system if we are actually authenticated
      if (auth.currentUser) {
        handleFirestoreError(err, OperationType.LIST, 'jobs');
      }
    });

    const routeId = `${selectedDate}_${crewData.id}`;
    const unsubscribeRoute = onSnapshot(doc(db, 'routes', routeId), (doc) => {
      if (doc.exists()) {
        setSavedRoute(doc.data());
      } else {
        setSavedRoute(null);
      }
    }, (error) => {
      // Only report to system if we are actually authenticated
      if (auth.currentUser) {
        handleFirestoreError(error, OperationType.GET, `routes/${routeId}`);
      } else {
        console.warn('Permission denied on routes listener (Crew)');
      }
    });

    return () => {
      unsubscribe();
      unsubscribeRoute();
    };
  }, [navigate, selectedDate]);

  const sortedJobs = React.useMemo(() => {
    if (savedRoute && savedRoute.stopOrder) {
      return [...jobs].sort((a, b) => {
        const aIdx = savedRoute.stopOrder.findIndex((s: any) => s.jobId === a.id);
        const bIdx = savedRoute.stopOrder.findIndex((s: any) => s.jobId === b.id);
        if (aIdx === -1) return 1;
        if (bIdx === -1) return -1;
        return aIdx - bIdx;
      });
    }
    return jobs;
  }, [jobs, savedRoute]);

  const handleLogout = () => {
    localStorage.removeItem('crew_session');
    navigate('/crew-login');
  };

  const handleStartRoute = () => {
    console.log('Starting route optimization in CrewDashboard...');
    const activeJobs = jobs.filter(j => j.status !== 'completed');
    if (activeJobs.length === 0) {
      setToast('No active jobs to optimize.');
      return;
    }
    
    if (!apiKey) {
      setToast('Google Maps API key is missing.');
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
      const allStops = activeJobs.flatMap(j => j.addresses || [j.address]);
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
            setToast(`Route optimization failed: ${status}. Check addresses.`);
          }
        }
      });
    } catch (err) {
      console.error('Error in handleStartRoute:', err);
      setOptimizing(false);
      setToast('An error occurred while starting the route.');
    }
  };

  const handleRecordMiles = async () => {
    if (!routePreview || !crew) return;
    try {
      await addDoc(collection(db, 'mileageLogs'), {
        ownerId: crew.ownerId,
        crewId: crew.id,
        crewName: crew.name,
        date: selectedDate,
        miles: routePreview.miles,
        stops: routePreview.stops,
        createdAt: new Date().toISOString()
      });
      setToast('Mileage recorded successfully!');
    } catch (err) {
      console.error('Error recording miles:', err);
      setToast('Failed to record mileage.');
    }
  };

  const openGoogleMaps = () => {
    const activeJobs = jobs.filter(j => j.status !== 'completed');
    const allStops = activeJobs.flatMap(j => j.addresses || [j.address]);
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

  const mapPins = [
    ...(startAddress ? [{ id: 'start', address: startAddress, title: 'Start Point', type: 'start' as const }] : []),
    ...jobs.filter(j => j.status !== 'completed').flatMap(j => (j.addresses || [j.address]).map((addr: string, idx: number) => ({
      id: `${j.id}-${idx}`,
      address: addr,
      title: j.customer?.name || 'Job Location',
      type: 'job' as const
    }))),
    ...(endAddress ? [{ id: 'end', address: endAddress, title: 'End Point', type: 'end' as const }] : [])
  ];

  const handleCompleteJob = async (jobId: string) => {
    if (!window.confirm('Mark this job as complete?')) return;
    setCompletingJob(jobId);
    try {
      const jobRef = doc(db, 'jobs', jobId);
      const jobSnap = await getDoc(jobRef);
      if (!jobSnap.exists()) return;
      const jobData = jobSnap.data();

      await updateDoc(jobRef, {
        status: 'completed',
        completedAt: new Date().toISOString()
      });

      await addDoc(collection(db, 'invoices'), {
        ownerId: crew.ownerId,
        jobId: jobId,
        customerId: jobData.customerId,
        addresses: jobData.addresses || [jobData.address],
        invoiceNumber: 0,
        date: format(new Date(), 'yyyy-MM-dd'),
        amount: 50.00,
        status: 'unpaid',
        createdAt: new Date().toISOString()
      });

    } catch (err) {
      console.error('Error completing job:', err);
      alert('Failed to complete job. Please try again.');
    } finally {
      setCompletingJob(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-30 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand-navy/5 rounded-xl flex items-center justify-center text-brand-navy shadow-sm">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 tracking-tight">{crew?.name}</h1>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Crew Dashboard</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      <main className="p-6 space-y-6 max-w-2xl mx-auto">
        <section className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
          <Calendar className="w-5 h-5 text-brand-navy" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
          />
        </section>

        {jobs.length > 0 && (
          <div className="px-2">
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
                  START MY ROUTE
                </>
              )}
            </button>
          </div>
        )}

        {showRouteOptions && routePreview && (
          <div className="mx-2 p-6 bg-brand-navy/5 rounded-[2.5rem] border border-brand-navy/10 space-y-6 relative">
            <button 
              onClick={() => setShowRouteOptions(false)}
              className="absolute top-4 right-4 p-2 text-brand-navy/40 hover:text-brand-navy transition-colors"
            >
              <X className="w-6 h-6" />
            </button>

            <div className="flex items-center gap-4">
              <div className="p-3 bg-white rounded-2xl shadow-sm">
                <RouteIcon className="w-6 h-6 text-brand-navy" />
              </div>
              <div>
                <h3 className="font-black text-brand-navy uppercase tracking-widest text-sm">Route Optimization</h3>
                <p className="text-xs text-brand-navy/70 font-bold">
                  {routePreview.stops} stops • {routePreview.miles.toFixed(1)} miles • {routePreview.duration}
                </p>
              </div>
            </div>

            <div className="h-80 rounded-2xl overflow-hidden border border-brand-navy/10 shadow-inner bg-white">
              <MapComponent pins={mapPins} directions={directions} />
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pr-2 scrollbar-hide">
              <p className="text-[10px] font-black text-brand-navy/40 uppercase tracking-widest ml-1">Stops Sequence</p>
              {(savedRoute?.stopOrder || jobs.filter(j => j.status !== 'completed').flatMap(j => (j.addresses || [j.address]).map((addr: string, idx: number) => ({
                jobId: j.id,
                customerName: j.customer?.name || 'Unknown',
                address: addr,
                isMulti: (j.addresses?.length || 0) > 1,
                stopIdx: idx + 1
              })))).map((stop: any, idx: number) => {
                const job = jobs.find(j => j.id === stop.jobId);
                const customerName = stop.customerName || job?.customer?.name || 'Unknown';
                
                return (
                  <button 
                    key={`${stop.jobId}-${idx}`} 
                    onClick={() => navigate(`/jobs/${stop.jobId}`)}
                    className="w-full flex items-center gap-3 bg-white/50 p-3 rounded-xl border border-brand-navy/5 hover:bg-white transition-all text-left group"
                  >
                    <div className="w-6 h-6 bg-brand-navy text-white rounded-full flex items-center justify-center text-[10px] font-black shrink-0">
                      {idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {customerName} {stop.isMulti && <span className="text-[10px] text-brand-purple">(Stop {stop.stopIdx})</span>}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">{stop.address}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-brand-navy/30 group-hover:text-brand-navy transition-colors" />
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-brand-navy/40 uppercase tracking-widest ml-1">Start Point</label>
                <input 
                  type="text" 
                  value={startAddress}
                  onChange={(e) => setStartAddress(e.target.value)}
                  className="w-full bg-white border border-brand-navy/10 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-brand-navy/40 uppercase tracking-widest ml-1">End Point</label>
                <input 
                  type="text" 
                  value={endAddress}
                  onChange={(e) => setEndAddress(e.target.value)}
                  className="w-full bg-white border border-brand-navy/10 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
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
                  className="bg-white text-brand-navy py-4 rounded-2xl font-black text-xs border border-brand-navy/10 hover:bg-brand-navy/5 transition-all flex items-center justify-center gap-2"
                >
                  <RouteIcon className="w-4 h-4" />
                  RE-OPTIMIZE
                </button>
                <button 
                  onClick={handleRecordMiles}
                  className="bg-white text-brand-purple py-4 rounded-2xl font-black text-xs border border-brand-purple/10 hover:bg-brand-purple/5 transition-all flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  RECORD MILES
                </button>
              </div>
            </div>
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest">Today's Jobs</h2>
            <span className="bg-brand-navy/5 text-brand-navy px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
              {sortedJobs.length} Total
            </span>
          </div>

          {sortedJobs.length > 0 ? (
            <div className="grid gap-4">
              {sortedJobs.map((job) => (
                <div key={job.id} className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm space-y-4 relative overflow-hidden group">
                  {job.status === 'completed' && (
                    <div className="absolute top-0 left-0 w-1 h-full bg-brand-purple" />
                  )}
                  
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-brand-navy/5 rounded-2xl flex items-center justify-center text-brand-navy font-black text-xl shadow-sm">
                        {job.customer.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="font-black text-slate-900 text-lg">{job.customer.name}</h3>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <Clock className="w-3 h-3 text-brand-navy" />
                          <span>{job.timeWindowStart} - {job.timeWindowEnd}</span>
                        </div>
                      </div>
                    </div>
                    {job.status === 'completed' ? (
                      <div className="bg-brand-purple/10 text-brand-purple px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        Done
                      </div>
                    ) : (
                      <div className="bg-brand-navy/5 text-brand-navy px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                        Scheduled
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    {(job.addresses || [job.address]).map((addr: string, idx: number) => (
                      <div key={idx} className="flex items-center gap-3 text-sm text-slate-600">
                        <MapPin className="w-4 h-4 text-brand-navy shrink-0" />
                        <span className="font-medium">{addr}</span>
                      </div>
                    ))}
                  </div>

                  {job.notes && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <p className="text-xs text-slate-500 leading-relaxed italic">"{job.notes}"</p>
                    </div>
                  )}

                  <div className="pt-2 flex gap-3">
                    <button 
                      onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(job.addresses?.[0] || job.address)}`, '_blank')}
                      className="p-3 bg-brand-purple/5 text-brand-purple rounded-xl hover:bg-brand-purple/10 transition-all"
                      title="Navigate"
                    >
                      <Navigation className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => navigate(`/jobs/${job.id}`)}
                      className="flex-1 bg-slate-50 text-slate-600 py-3 rounded-xl font-bold text-xs hover:bg-slate-100 transition-all flex items-center justify-center gap-2"
                    >
                      <Camera className="w-4 h-4" />
                      Photos & Info
                    </button>
                    {job.status !== 'completed' && (
                      <button
                        onClick={() => handleCompleteJob(job.id)}
                        disabled={completingJob === job.id}
                        className="flex-1 bg-brand-navy text-white py-3 rounded-xl font-bold text-xs hover:bg-brand-deep transition-all shadow-lg shadow-brand-navy/10 flex items-center justify-center gap-2"
                      >
                        {completingJob === job.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white p-12 rounded-[2.5rem] border border-dashed border-slate-200 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
                <Calendar className="w-8 h-8 text-slate-300" />
              </div>
              <div>
                <p className="text-slate-900 font-black">No jobs scheduled</p>
                <p className="text-xs text-slate-500">Enjoy your break or check another date!</p>
              </div>
            </div>
          )}
        </section>
      </main>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 p-4 flex items-center justify-center gap-4 z-40">
        <button
          onClick={() => window.location.reload()}
          className="bg-brand-navy text-white px-8 py-3 rounded-2xl font-black text-sm shadow-lg shadow-brand-navy/10 active:scale-95 transition-all"
        >
          Refresh Schedule
        </button>
      </div>

      {toast && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-3 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-brand-purple" />
          <span className="font-bold text-sm">{toast}</span>
          <button onClick={() => setToast(null)} className="ml-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
