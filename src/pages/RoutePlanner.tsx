import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { 
  ChevronLeft, Calendar as CalendarIcon, Users, Navigation, 
  Loader2, Route as RouteIcon, Save, MapPin, X, CheckCircle2,
  AlertCircle, GripVertical
} from 'lucide-react';
import { 
  db, auth, collection, query, where, getDocs, doc, getDoc, 
  onSnapshot, addDoc, updateDoc, setDoc, handleFirestoreError, OperationType 
} from '../firebase';
import { format, parseISO, startOfToday } from 'date-fns';
import { cn } from '../lib/utils';
import { useJsApiLoader } from '@react-google-maps/api';
import { MapComponent } from '../components/Map';

export const RoutePlanner: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey || ''
  });

  const initialDate = searchParams.get('date') || format(startOfToday(), 'yyyy-MM-dd');
  const initialCrewId = searchParams.get('crewId') || 'owner';

  const [date, setDate] = useState(initialDate);
  const [crewId, setCrewId] = useState(initialCrewId);
  const [crews, setCrews] = useState<any[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [routePreview, setRoutePreview] = useState<{ stops: number; miles: number; duration: string } | null>(null);
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [startAddress, setStartAddress] = useState('');
  const [endAddress, setEndAddress] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [stopOrder, setStopOrder] = useState<{ jobId: string; address: string; customerName: string }[]>([]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const fetchData = async () => {
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          const data = userSnap.data();
          setStartAddress(data.businessAddress || '');
          setEndAddress(data.businessAddress || '');
        }

        const crewsSnap = await getDocs(query(collection(db, 'crews'), where('ownerId', '==', user.uid)));
        setCrews(crewsSnap.docs.map(d => ({ id: d.id, ...d.data() })));

        const jobsQuery = query(
          collection(db, 'jobs'),
          where('ownerId', '==', user.uid),
          where('date', '==', date),
          where('crewId', '==', crewId)
        );

        const snapshot = await getDocs(jobsQuery);
        const jobsData = await Promise.all(snapshot.docs.map(async (jobDoc) => {
          const data = jobDoc.data();
          const customerSnap = await getDoc(doc(db, 'customers', data.customerId));
          return {
            id: jobDoc.id,
            ...data,
            customer: customerSnap.exists() ? customerSnap.data() : { name: 'Unknown' }
          };
        }));
        setJobs(jobsData);

        const routeId = `${date}_${crewId}`;
        const routeSnap = await getDoc(doc(db, 'routes', routeId));
        if (routeSnap.exists()) {
          const routeData = routeSnap.data();
          const enrichedOrder = routeData.stopOrder.map((stop: any) => {
            const job = jobsData.find(j => j.id === stop.jobId);
            return {
              ...stop,
              customerName: job?.customer?.name || 'Unknown'
            };
          });
          setStopOrder(enrichedOrder);
        } else {
          const defaultOrder = jobsData.flatMap((j: any) => (j.addresses || [j.address]).map((addr: string) => ({
            jobId: j.id,
            address: addr,
            customerName: j.customer?.name || 'Unknown'
          })));
          setStopOrder(defaultOrder);
        }

        setLoading(false);
      } catch (err) {
        console.error('Error fetching route data:', err);
        setLoading(false);
      }
    };

    fetchData();
  }, [date, crewId]);

  const handleOptimize = () => {
    console.log('Starting route optimization in RoutePlanner...');
    if (stopOrder.length === 0) {
      setToast('No jobs to optimize.');
      return;
    }
    
    if (!isLoaded || !window.google || !window.google.maps) {
      console.warn('Google Maps not fully loaded:', { isLoaded, hasGoogle: !!window.google, hasMaps: !!window.google?.maps });
      setToast('Google Maps not loaded yet.');
      return;
    }

    setOptimizing(true);
    try {
      const directionsService = new google.maps.DirectionsService();
      
      const allStops = stopOrder.map(s => s.address);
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
          const order = route.waypoint_order;
          
          const originalWaypoints = stopOrder.filter(s => s.address !== origin && s.address !== destination);
          const optimizedWaypoints = order.map(idx => originalWaypoints[idx]);
          
          const newOrder = [
            ...stopOrder.filter(s => s.address === origin),
            ...optimizedWaypoints,
            ...stopOrder.filter(s => s.address === destination && s.address !== origin)
          ];
          
          setStopOrder(newOrder);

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
        } else {
          console.error('Directions request failed:', status, result);
          if (status === 'REQUEST_DENIED') {
            setToast('Directions API not enabled. Please enable "Directions API" in your Google Cloud Console.');
          } else {
            setToast(`Optimization failed: ${status}. Check addresses.`);
          }
        }
      });
    } catch (err) {
      console.error('Error in handleOptimize:', err);
      setOptimizing(false);
      setToast('An error occurred during optimization.');
    }
  };

  const handleSaveRoute = async () => {
    const user = auth.currentUser;
    if (!user || stopOrder.length === 0) return;

    setSaving(true);
    try {
      const routeId = `${date}_${crewId}`;
      await setDoc(doc(db, 'routes', routeId), {
        ownerId: user.uid,
        crewId: crewId,
        date: date,
        stopOrder: stopOrder.map(s => ({ jobId: s.jobId, address: s.address })),
        optimizedAt: new Date().toISOString()
      });
      setToast('Route saved successfully!');
    } catch (err) {
      console.error('Error saving route:', err);
      setToast('Failed to save route.');
    } finally {
      setSaving(false);
    }
  };

  const mapPins = [
    ...(startAddress ? [{ id: 'start', address: startAddress, title: 'Start Point', type: 'start' as const }] : []),
    ...stopOrder.map((stop, idx) => ({
      id: `${stop.jobId}-${idx}`,
      address: stop.address,
      title: stop.customerName,
      type: 'job' as const
    })),
    ...(endAddress ? [{ id: 'end', address: endAddress, title: 'End Point', type: 'end' as const }] : [])
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-30 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <Link to="/schedule" className="p-2 -ml-2 text-slate-400 hover:text-slate-900">
            <ChevronLeft className="w-6 h-6" />
          </Link>
          <div>
            <h1 className="text-lg font-black text-slate-900 tracking-tight">Route Planner</h1>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-bold">Optimize & Save</p>
          </div>
        </div>
        <button
          onClick={handleSaveRoute}
          disabled={saving || stopOrder.length === 0}
          className="bg-brand-navy text-white px-4 py-2 rounded-xl font-bold text-xs shadow-lg hover:bg-brand-deep transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          SAVE ROUTE
        </button>
      </header>

      <main className="p-6 space-y-6 max-w-4xl mx-auto">
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
            <CalendarIcon className="w-5 h-5 text-brand-navy" />
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSearchParams({ date: e.target.value, crewId });
              }}
              className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-2 text-sm font-bold focus:outline-none"
            />
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center gap-4">
            <Users className="w-5 h-5 text-brand-navy" />
            <select
              value={crewId}
              onChange={(e) => {
                setCrewId(e.target.value);
                setSearchParams({ date, crewId: e.target.value });
              }}
              className="flex-1 bg-slate-50 border border-slate-100 rounded-xl p-2 text-sm font-bold focus:outline-none"
            >
              <option value="owner">Owner</option>
              {crews.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
          </div>
        ) : (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest">Stops List</h3>
                  <span className="bg-brand-navy/10 text-brand-navy px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                    {stopOrder.length} Stops
                  </span>
                </div>

                <div className="space-y-2">
                  {stopOrder.map((stop, idx) => (
                    <div key={`stop-${stop.jobId}-${idx}-${stop.address}`} className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100 group">
                      <div className="w-6 h-6 bg-brand-navy text-white rounded-full flex items-center justify-center text-[10px] font-black shrink-0">
                        {idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">{stop.customerName}</p>
                        <p className="text-[10px] text-slate-500 truncate">{stop.address}</p>
                      </div>
                      <GripVertical className="w-4 h-4 text-slate-300 cursor-move" />
                    </div>
                  ))}
                  {stopOrder.length === 0 && (
                    <div className="text-center py-8">
                      <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-xs text-slate-500 font-medium italic">No jobs assigned for this day/crew</p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-50">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Start Point</label>
                    <input 
                      type="text" 
                      value={startAddress}
                      onChange={(e) => setStartAddress(e.target.value)}
                      placeholder="Business Address"
                      className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">End Point</label>
                    <input 
                      type="text" 
                      value={endAddress}
                      onChange={(e) => setEndAddress(e.target.value)}
                      placeholder="Business Address"
                      className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 text-sm focus:ring-2 focus:ring-brand-navy/20 outline-none"
                    />
                  </div>
                </div>

                <button
                  onClick={handleOptimize}
                  disabled={optimizing || stopOrder.length === 0}
                  className="w-full bg-brand-navy text-white py-4 rounded-2xl font-black text-sm shadow-lg shadow-brand-navy/10 flex items-center justify-center gap-3 hover:bg-brand-deep transition-all active:scale-95 disabled:opacity-50"
                >
                  {optimizing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Navigation className="w-5 h-5" />}
                  OPTIMIZE ROUTE
                </button>
              </div>

              {routePreview && (
                <div className="bg-brand-navy/5 p-6 rounded-[2rem] border border-brand-navy/10 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="p-3 bg-white rounded-2xl shadow-sm">
                      <RouteIcon className="w-6 h-6 text-brand-navy" />
                    </div>
                    <div>
                      <h4 className="font-black text-brand-navy uppercase tracking-widest text-[10px]">Optimized Stats</h4>
                      <p className="text-sm text-brand-navy font-bold">
                        {routePreview.miles.toFixed(1)} miles • {routePreview.duration}
                      </p>
                    </div>
                  </div>
                  <button 
                    onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(startAddress)}&destination=${encodeURIComponent(endAddress)}&waypoints=${stopOrder.map(s => encodeURIComponent(s.address)).join('|')}&travelmode=driving`, '_blank')}
                    className="text-xs font-black text-brand-navy hover:underline"
                  >
                    PREVIEW IN MAPS
                  </button>
                </div>
              )}
            </div>

            <div className="h-[600px] bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden sticky top-24">
              <MapComponent pins={mapPins} directions={directions} />
            </div>
          </div>
        )}
      </main>

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-3 animate-in slide-in-from-bottom duration-300">
          <CheckCircle2 className="w-5 h-5 text-brand-navy" />
          <span className="font-bold text-sm">{toast}</span>
          <button onClick={() => setToast(null)} className="ml-2">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
