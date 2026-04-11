import React, { useEffect, useState } from 'react';
import { db, auth, collection, getDocs, query, where, doc, updateDoc, addDoc, deleteDoc, handleFirestoreError, OperationType } from '../firebase';
import { format, parseISO, differenceInDays, isValid } from 'date-fns';
import { Users, FileText, Camera, CreditCard, Shield, User as UserIcon, Loader2, Search, Filter, MoreVertical, Plus, Trash2, X, DollarSign, Activity, Calendar, Send } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { cn } from '../lib/utils';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  Treemap
} from 'recharts';

interface UserStats {
  customers: number;
  invoices: number;
  photos: number;
  jobs: number;
}

interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: 'site_admin' | 'owner';
  serviceType: 'trial' | 'paid' | 'friend' | 'no_service';
  trialStartedAt?: string;
  lastPaymentAt?: string;
  createdAt: string;
  lastLoginAt?: string;
  stats?: UserStats;
}

export const AdminConsole: React.FC = () => {
  const navigate = useNavigate();
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [crews, setCrews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'users' | 'overview'>('overview');
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | '6m' | '12m'>('7d');
  const [activityData, setActivityData] = useState<any[]>([]);
  const [photoData, setPhotoData] = useState<any[]>([]);
  const [platformData, setPlatformData] = useState<any[]>([]);
  const [dauFilter, setDauFilter] = useState<'all' | 'today' | 'customers' | 'schedule' | 'invoices' | 'business' | 'portal' | 'crew_dashboard'>('all');
  const [healthStatus, setHealthStatus] = useState<any>(null);

  const safeDate = (dateVal: any): Date => {
    if (!dateVal) return new Date();
    try {
      if (typeof dateVal.toDate === 'function') return dateVal.toDate();
      if (typeof dateVal === 'string') {
        const d = parseISO(dateVal);
        return isValid(d) ? d : new Date(dateVal);
      }
      const d = new Date(dateVal);
      return isValid(d) ? d : new Date();
    } catch (e) {
      return new Date();
    }
  };

  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await fetch('/api/health');
        if (res.ok) {
          const data = await res.json();
          setHealthStatus(data);
        }
      } catch (err) {
        console.error('Health check failed:', err);
      }
    };
    checkHealth();
  }, []);

  useEffect(() => {
    fetchUsers();
    fetchChartData();
  }, [timeframe]);

  const fetchChartData = async () => {
    try {
      const days = timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : timeframe === '6m' ? 180 : 365;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      const startDateISO = startDate.toISOString();

      const [activitySnap, photosSnap, invoicesSnap, jobsSnap] = await Promise.all([
        getDocs(query(collection(db, 'activity'), where('timestamp', '>=', startDateISO))),
        getDocs(query(collection(db, 'photos'), where('createdAt', '>=', startDateISO))),
        getDocs(query(collection(db, 'invoices'), where('createdAt', '>=', startDateISO))),
        getDocs(query(collection(db, 'jobs'), where('status', '==', 'completed'), where('date', '>=', format(startDate, 'yyyy-MM-dd'))))
      ]);

      const activities = activitySnap.docs.map(d => d.data());
      const photos = photosSnap.docs.map(d => d.data());
      const invoices = invoicesSnap.docs.map(d => d.data());
      const completedJobs = jobsSnap.docs.map(d => d.data());

      const groupByDate = (items: any[], dateField: string, uniqueBy?: string) => {
        const groups: Record<string, any> = {};
        
        for (let i = 0; i < days; i++) {
          const d = new Date();
          d.setDate(d.getDate() - (days - 1 - i));
          const dateStr = format(d, 'MMM d');
          groups[dateStr] = {
            date: dateStr,
            count: 0,
            uniqueUsers: new Set(),
            today: 0,
            customers: 0,
            schedule: 0,
            invoices: 0,
            business: 0
          };
        }

        items.forEach(item => {
          try {
            const date = safeDate(item[dateField]);
            const dateStr = format(date, 'MMM d');
            if (groups[dateStr]) {
              groups[dateStr].count++;
              if (uniqueBy && item[uniqueBy]) {
                groups[dateStr].uniqueUsers.add(item[uniqueBy]);
              }
              if (item.area) {
                const area = item.area.toLowerCase();
                if (groups[dateStr][area] !== undefined) {
                  groups[dateStr][area]++;
                }
              }
            }
          } catch (e) {}
        });

        return Object.values(groups).map((g: any) => ({
          ...g,
          dau: g.uniqueUsers.size,
          photos: g.count,
          activity: g.count
        }));
      };

      const processedActivity = groupByDate(activities, 'timestamp', 'userId');
      const processedPhotos = groupByDate(photos, 'createdAt');
      
      const invoiceCounts = groupByDate(invoices, 'createdAt');
      const jobCounts = groupByDate(completedJobs, 'date');

      const combinedPlatform = invoiceCounts.map((inv, idx) => ({
        date: inv.date,
        invoices: inv.count,
        jobs: jobCounts[idx]?.count || 0
      }));

      setActivityData(processedActivity);
      setPhotoData(processedPhotos);
      setPlatformData(combinedPlatform);

    } catch (err) {
      console.error('Error fetching chart data:', err);
      handleFirestoreError(err, OperationType.LIST, 'analytics');
    }
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const usersData = usersSnap.docs.map(d => ({ id: d.id, ...d.data() } as UserAccount));
      
      // Fetch all related data in parallel to avoid N+1 queries
      const [customersSnap, invoicesSnap, jobsSnap, photosSnap] = await Promise.all([
        getDocs(collection(db, 'customers')),
        getDocs(collection(db, 'invoices')),
        getDocs(collection(db, 'jobs')),
        getDocs(collection(db, 'photos'))
      ]);

      const getCounts = (snap: any) => {
        const counts: Record<string, number> = {};
        snap.docs.forEach((d: any) => {
          const data = d.data();
          const ownerId = data.ownerId;
          if (ownerId) {
            counts[ownerId] = (counts[ownerId] || 0) + 1;
          }
        });
        return counts;
      };

      const customerCounts = getCounts(customersSnap);
      const invoiceCounts = getCounts(invoicesSnap);
      const jobCounts = getCounts(jobsSnap);
      const photoCounts = getCounts(photosSnap);

      const usersWithStats = usersData.map(user => ({
        ...user,
        stats: {
          customers: customerCounts[user.id] || 0,
          invoices: invoiceCounts[user.id] || 0,
          jobs: jobCounts[user.id] || 0,
          photos: photoCounts[user.id] || 0
        }
      }));

      setUsers(usersWithStats.sort((a, b) => {
        const dateA = safeDate(a.createdAt).getTime();
        const dateB = safeDate(b.createdAt).getTime();
        return dateB - dateA;
      }));
    } catch (error) {
      console.error('Error fetching users:', error);
      handleFirestoreError(error, OperationType.LIST, 'users');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateUser = async (userId: string, updates: Partial<UserAccount>) => {
    try {
      await updateDoc(doc(db, 'users', userId), updates);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...updates } : u));
    } catch (error) {
      console.error('Error updating user:', error);
    }
  };

  const filteredUsers = users.filter(u => {
    const name = u.name || '';
    const email = u.email || '';
    const matchesSearch = name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                         email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterType === 'all' || u.serviceType === filterType;
    return matchesSearch && matchesFilter;
  });

  const stats = {
    totalUsers: users.length,
    paidUsers: users.filter(u => u.serviceType === 'paid').length,
    trialUsers: users.filter(u => !u.serviceType || u.serviceType === 'trial').length,
    friendUsers: users.filter(u => u.serviceType === 'friend').length,
    totalRevenue: users.filter(u => u.serviceType === 'paid').length * 29,
    totalCustomers: users.reduce((acc, u) => acc + (u.stats?.customers || 0), 0),
    totalInvoices: users.reduce((acc, u) => acc + (u.stats?.invoices || 0), 0),
    totalJobs: users.reduce((acc, u) => acc + (u.stats?.jobs || 0), 0),
    totalPhotos: users.reduce((acc, u) => acc + (u.stats?.photos || 0), 0),
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-12 h-12 animate-spin text-brand-navy" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">Admin Console</h1>
          <p className="text-slate-500 font-medium">Manage platform users and business operations.</p>
        </div>
        <div className="flex items-center gap-3 bg-white p-1 rounded-2xl border border-slate-100 shadow-sm self-start">
          <button
            onClick={() => setActiveTab('overview')}
            className={cn(
              "px-6 py-2 rounded-xl text-sm font-bold transition-all",
              activeTab === 'overview' ? "bg-brand-navy text-white shadow-lg shadow-brand-navy/10" : "text-slate-500 hover:text-slate-900"
            )}
          >
            Overview
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={cn(
              "px-6 py-2 rounded-xl text-sm font-bold transition-all",
              activeTab === 'users' ? "bg-brand-navy text-white shadow-lg shadow-brand-navy/10" : "text-slate-500 hover:text-slate-900"
            )}
          >
            Users
          </button>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-brand-navy/5 rounded-2xl">
                  <Users className="w-6 h-6 text-brand-navy" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total Users</p>
                  <h3 className="text-2xl font-black text-slate-900">{stats.totalUsers}</h3>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[10px] font-black uppercase tracking-widest">
                <span className="text-brand-purple bg-brand-purple/5 px-2 py-1 rounded-lg">{stats.paidUsers} Paid</span>
                <span className="text-orange-600 bg-orange-50 px-2 py-1 rounded-lg">{stats.trialUsers} Trial</span>
                <span className="text-brand-navy bg-brand-navy/5 px-2 py-1 rounded-lg">{stats.friendUsers} Friend</span>
              </div>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-brand-purple/5 rounded-2xl">
                  <DollarSign className="w-6 h-6 text-brand-purple" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Est. Revenue</p>
                  <h3 className="text-2xl font-black text-slate-900">${stats.totalRevenue}</h3>
                </div>
              </div>
              <p className="text-xs text-slate-400 font-medium">Monthly recurring revenue estimate.</p>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-brand-navy/5 rounded-2xl">
                  <Calendar className="w-6 h-6 text-brand-navy" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total Jobs</p>
                  <h3 className="text-2xl font-black text-slate-900">{stats.totalJobs}</h3>
                </div>
              </div>
              <p className="text-xs text-slate-400 font-medium">Total jobs created across platform.</p>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-brand-purple/5 rounded-2xl">
                  <Activity className="w-6 h-6 text-brand-purple" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Total Invoices</p>
                  <h3 className="text-2xl font-black text-slate-900">{stats.totalInvoices}</h3>
                </div>
              </div>
              <p className="text-xs text-slate-400 font-medium">Total invoices generated across platform.</p>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm">
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-orange-50 rounded-2xl">
                  <Camera className="w-6 h-6 text-orange-600" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Photo Proofs</p>
                  <h3 className="text-2xl font-black text-slate-900">{stats.totalPhotos}</h3>
                </div>
              </div>
              <p className="text-xs text-slate-400 font-medium">Total job photos uploaded.</p>
            </div>

            <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex flex-col justify-between">
              <div className="flex items-center gap-4 mb-2">
                <div className="p-3 bg-red-50 rounded-2xl">
                  <Send className="w-6 h-6 text-red-600" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Email System</p>
                  <button 
                    onClick={async () => {
                      alert("Email functionality is not functioning during alpha testing.");
                      return;
                      try {
                        const res = await fetch('/api/send-invoice', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            to: auth.currentUser?.email,
                            invoiceNumber: 'TEST',
                            fromName: 'HomeServicesIT Admin'
                          })
                        });
                        
                        const contentType = res.headers.get('content-type');
                        if (contentType && contentType.includes('application/json')) {
                          const data = await res.json();
                          if (data.data) alert('Test email sent successfully to ' + auth.currentUser?.email);
                          else alert('Failed to send test email: ' + (data.error?.message || JSON.stringify(data.error) || 'Unknown error'));
                        } else {
                          const text = await res.text();
                          console.error('Non-JSON response:', text);
                          alert(`Server Error (${res.status}): The server returned an unexpected response.`);
                        }
                      } catch (err) {
                        alert('Error sending test email: ' + (err as Error).message);
                      }
                    }}
                    className="text-[10px] font-black uppercase tracking-widest text-red-600 hover:underline"
                  >
                    Send Test Email
                  </button>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 font-medium">Verify Resend configuration.</p>
              {healthStatus && (
                <div className="mt-2 pt-2 border-t border-slate-50 flex items-center gap-2">
                  <div className={`w-1.5 h-1.5 rounded-full ${healthStatus.status === 'ok' ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">
                    API: {healthStatus.status} | Key: {healthStatus.hasResendKey ? 'SET' : 'MISSING'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-8 rounded-[3rem] border border-slate-100 shadow-sm space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h2 className="text-xl font-black text-slate-900">Platform Analytics</h2>
                <p className="text-sm text-slate-500 font-medium">Visualizing growth and engagement metrics.</p>
              </div>
              
              <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-2xl border border-slate-100">
                {(['7d', '30d', '6m', '12m'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTimeframe(t)}
                    className={cn(
                      "px-4 py-1.5 rounded-xl text-xs font-bold transition-all",
                      timeframe === t ? "bg-white text-brand-navy shadow-sm" : "text-slate-400 hover:text-slate-600"
                    )}
                  >
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                    <Users className="w-4 h-4 text-brand-purple" />
                    Daily Active Users
                  </h3>
                  <select
                    value={dauFilter}
                    onChange={(e) => setDauFilter(e.target.value as any)}
                    className="text-[10px] font-black uppercase tracking-widest bg-slate-50 border-none rounded-lg focus:ring-2 focus:ring-brand-navy/20"
                  >
                    <option value="all">All Areas</option>
                    <option value="today">Today Page</option>
                    <option value="customers">Customers</option>
                    <option value="schedule">Schedule</option>
                    <option value="invoices">Invoices</option>
                    <option value="business">Business</option>
                    <option value="portal">Portals</option>
                    <option value="crew_dashboard">Crew Dashboard</option>
                  </select>
                </div>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={activityData}>
                      <defs>
                        <linearGradient id="colorDau" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#272757" stopOpacity={0.1}/>
                          <stop offset="95%" stopColor="#272757" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="date" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                        dy={10}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                      />
                      <Tooltip 
                        contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '1rem' }}
                        labelStyle={{ fontWeight: 900, marginBottom: '0.5rem', color: '#0f172a' }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey={dauFilter === 'all' ? 'dau' : dauFilter} 
                        stroke="#272757" 
                        strokeWidth={3}
                        fillOpacity={1} 
                        fill="url(#colorDau)" 
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                    <Activity className="w-4 h-4 text-brand-purple" />
                    Platform Activity
                  </h3>
                  <div className="flex items-center gap-4 text-[10px] font-bold uppercase tracking-widest">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-brand-purple" />
                      <span>Invoices</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full bg-brand-navy" />
                      <span>Jobs</span>
                    </div>
                  </div>
                </div>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={platformData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="date" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                        dy={10}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                      />
                      <Tooltip 
                        contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '1rem' }}
                        labelStyle={{ fontWeight: 900, marginBottom: '0.5rem', color: '#0f172a' }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="invoices" 
                        stroke="#8686AC" 
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#8686AC', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6, strokeWidth: 0 }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="jobs" 
                        stroke="#272757" 
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#272757', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6, strokeWidth: 0 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-2">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                  <Users className="w-4 h-4 text-brand-navy" />
                  User Scale (Jobs Completed)
                </h3>
                <div className="h-[400px] w-full bg-slate-50 rounded-3xl overflow-hidden p-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <Treemap
                      data={users.map(u => ({
                        name: u.name || u.email || 'Unknown',
                        size: u.stats?.jobs || 0
                      })).filter(u => u.size > 0)}
                      dataKey="size"
                      aspectRatio={4 / 3}
                      stroke="#fff"
                      fill="#272757"
                    >
                      <Tooltip 
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="bg-white p-3 rounded-xl shadow-xl border border-slate-100">
                                <p className="text-xs font-black text-slate-900">{payload[0].payload.name}</p>
                                <p className="text-[10px] font-bold text-brand-navy uppercase tracking-widest mt-1">
                                  {payload[0].value} Jobs Completed
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                    </Treemap>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="space-y-4 lg:col-span-2">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest flex items-center gap-2">
                  <Camera className="w-4 h-4 text-orange-600" />
                  Photo Proofs Uploaded
                </h3>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={photoData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                      <XAxis 
                        dataKey="date" 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                        dy={10}
                      />
                      <YAxis 
                        axisLine={false} 
                        tickLine={false} 
                        tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                      />
                      <Tooltip 
                        contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '1rem' }}
                        labelStyle={{ fontWeight: 900, marginBottom: '0.5rem', color: '#0f172a' }}
                        cursor={{ fill: '#f8fafc' }}
                      />
                      <Bar 
                        dataKey="photos" 
                        fill="#ea580c" 
                        radius={[6, 6, 0, 0]}
                        barSize={timeframe === '7d' ? 40 : timeframe === '30d' ? 12 : 4}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <>
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search users..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-4 py-2 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy font-medium text-slate-700"
            >
              <option value="all">All Types</option>
              <option value="trial">Trial</option>
              <option value="paid">Paid</option>
              <option value="friend">Friend</option>
              <option value="no_service">No Service</option>
            </select>
          </div>

          <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse table-fixed">
                <thead>
                  <tr className="bg-slate-50/50 border-b border-slate-100">
                    <th className="w-[200px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">User</th>
                    <th className="w-[100px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Created</th>
                    <th className="w-[100px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Last Login</th>
                    <th className="w-[120px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Service</th>
                    <th className="w-[180px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Stats</th>
                    <th className="w-[120px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Payments</th>
                    <th className="w-[120px] px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {filteredUsers.map((user) => {
                    const trialDaysLeft = user.trialStartedAt
                      ? Math.max(0, 30 - differenceInDays(new Date(), safeDate(user.trialStartedAt)))
                      : 30;

                    const safeFormatDate = (dateVal: any) => {
                      if (!dateVal) return 'N/A';
                      try {
                        return format(safeDate(dateVal), 'MMM d, yy');
                      } catch (e) {
                        return 'Invalid';
                      }
                    };

                    return (
                      <tr key={user.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-4">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-brand-navy/5 rounded-lg flex items-center justify-center shrink-0">
                              <UserIcon className="w-4 h-4 text-brand-navy" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 text-xs truncate">{user.name || 'Unknown'}</div>
                              <div className="text-[10px] text-slate-500 truncate">{user.email || 'No email'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-[10px] font-bold text-slate-700">
                            {safeFormatDate(user.createdAt)}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-[10px] font-bold text-brand-purple">
                            {user.lastLoginAt ? safeFormatDate(user.lastLoginAt) : 'Never'}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="space-y-1">
                            <select
                              value={user.serviceType || 'trial'}
                              onChange={(e) => handleUpdateUser(user.id, { serviceType: e.target.value as any })}
                              className={cn(
                                "w-full px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border-none focus:ring-1",
                                user.serviceType === 'paid' ? "bg-brand-purple/10 text-brand-purple focus:ring-brand-purple/20" :
                                user.serviceType === 'friend' ? "bg-brand-navy/10 text-brand-navy focus:ring-brand-navy/20" :
                                user.serviceType === 'no_service' ? "bg-red-100 text-red-700 focus:ring-red-500/20" :
                                "bg-orange-100 text-orange-700 focus:ring-orange-500/20"
                              )}
                            >
                              <option value="trial">Trial</option>
                              <option value="paid">Paid</option>
                              <option value="friend">Friend</option>
                              <option value="no_service">No Service</option>
                            </select>
                            {user.serviceType === 'trial' && (
                              <div className={cn(
                                "text-[8px] font-bold uppercase tracking-widest text-center",
                                trialDaysLeft <= 0 ? "text-red-500" : "text-slate-400"
                              )}>
                                {trialDaysLeft <= 0 ? 'Expired' : `${trialDaysLeft}d left`}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <div className="flex items-center justify-between gap-1">
                            <div className="text-center flex-1">
                              <div className="text-[10px] font-black text-slate-900">{user.stats?.customers || 0}</div>
                              <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Cust</div>
                            </div>
                            <div className="text-center flex-1">
                              <div className="text-[10px] font-black text-slate-900">{user.stats?.invoices || 0}</div>
                              <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Inv</div>
                            </div>
                            <div className="text-center flex-1">
                              <div className="text-[10px] font-black text-slate-900">{user.stats?.jobs || 0}</div>
                              <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Jobs</div>
                            </div>
                            <div className="text-center flex-1">
                              <div className="text-[10px] font-black text-slate-900">{user.stats?.photos || 0}</div>
                              <div className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Pics</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          {user.lastPaymentAt ? (
                            <div className="flex items-center gap-1">
                              <CreditCard className="w-3 h-3 text-brand-purple shrink-0" />
                              <span className="text-[10px] font-bold text-slate-700">
                                {safeFormatDate(user.lastPaymentAt)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-medium italic">None</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <select
                            value={user.role || 'owner'}
                            onChange={(e) => handleUpdateUser(user.id, { role: e.target.value as any })}
                            className="w-full text-[10px] font-bold text-slate-600 bg-slate-50 border-none rounded-lg focus:ring-1 focus:ring-brand-navy/20 py-1"
                          >
                            <option value="owner">Owner</option>
                            <option value="site_admin">Admin</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
