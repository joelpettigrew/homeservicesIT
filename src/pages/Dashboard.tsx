import React, { useState, useEffect, useMemo } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { User as FirebaseUser } from 'firebase/auth';
import { 
  collection, query, where, onSnapshot, orderBy, 
  addDoc, serverTimestamp, Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Plus, Calendar, Clock, MapPin, Wrench, 
  CheckCircle2, AlertCircle, ChevronRight, Loader2,
  TrendingUp, Users, DollarSign, Map as MapIcon,
  BarChart3, ListTodo
} from 'lucide-react';
import { JobForm } from '../components/JobForm';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from 'date-fns';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';

interface DashboardProps {
  user: FirebaseUser;
  profile: any;
}

export function Dashboard({ user, profile }: DashboardProps) {
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!profile) return;

    const jobsRef = collection(db, 'jobs');
    let q;

    if (profile.role === 'customer') {
      q = query(jobsRef, where('customerId', '==', user.uid), orderBy('createdAt', 'desc'));
    } else {
      q = query(jobsRef, orderBy('createdAt', 'desc'));
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const jobsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setJobs(jobsData);
      setLoading(false);
    }, (error) => {
      console.error('Firestore error:', error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid, profile]);

  const isCustomer = profile?.role === 'customer';

  // Analytics Data
  const chartData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d;
    });

    return last7Days.map(date => {
      const dayJobs = jobs.filter(j => {
        const jobDate = j.createdAt instanceof Timestamp ? j.createdAt.toDate() : new Date();
        return isSameDay(jobDate, date);
      });
      return {
        name: format(date, 'MMM d'),
        jobs: dayJobs.length,
        revenue: dayJobs.length * 150 // Mock revenue
      };
    });
  }, [jobs]);

  const statusData = useMemo(() => {
    const counts = jobs.reduce((acc: any, job) => {
      acc[job.status] = (acc[job.status] || 0) + 1;
      return acc;
    }, {});

    return Object.keys(counts).map(status => ({
      name: status.charAt(0).toUpperCase() + status.slice(1),
      value: counts[status]
    }));
  }, [jobs]);

  const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#6366f1'];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold text-slate-900">
            {isCustomer ? 'My Service Dashboard' : 'Business Command Center'}
          </h1>
          <p className="text-slate-500">
            {isCustomer 
              ? 'Track your home maintenance and upcoming appointments.' 
              : 'Monitor operations, revenue, and service performance.'}
          </p>
        </div>
        {isCustomer && (
          <Link to="/dashboard/book">
            <Button className="rounded-xl shadow-lg shadow-blue-100 h-11 px-6">
              <Plus className="w-4 h-4 mr-2" />
              Book New Service
            </Button>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        {/* Sidebar Nav */}
        <aside className="lg:col-span-1">
          <nav className="space-y-1 sticky top-24">
            {[
              { label: 'Overview', path: '/dashboard', icon: BarChart3 },
              { label: 'Jobs List', path: '/dashboard/list', icon: ListTodo },
              { label: 'Map View', path: '/dashboard/map', icon: MapIcon },
              { label: 'My Profile', path: '/dashboard/profile', icon: Wrench },
            ].map((item) => (
              <Link 
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                  location.pathname === item.path 
                    ? 'bg-primary text-white shadow-lg shadow-blue-200 translate-x-1' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <item.icon className="w-4 h-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="lg:col-span-3">
          <Routes>
            <Route path="/" element={
              <div className="space-y-6">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Card className="border-none shadow-sm bg-white">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                      <CardDescription className="text-slate-500 font-bold text-[10px] uppercase tracking-wider">Total Jobs</CardDescription>
                      <div className="bg-blue-50 p-1.5 rounded-lg">
                        <TrendingUp className="w-4 h-4 text-blue-600" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-display font-bold text-slate-900">{jobs.length}</div>
                      <p className="text-[10px] text-slate-400 mt-1">+12% from last month</p>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-white">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                      <CardDescription className="text-slate-500 font-bold text-[10px] uppercase tracking-wider">Active Revenue</CardDescription>
                      <div className="bg-green-50 p-1.5 rounded-lg">
                        <DollarSign className="w-4 h-4 text-green-600" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-display font-bold text-slate-900">
                        ${jobs.filter(j => j.status !== 'cancelled').length * 150}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">Projected earnings</p>
                    </CardContent>
                  </Card>
                  <Card className="border-none shadow-sm bg-white">
                    <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                      <CardDescription className="text-slate-500 font-bold text-[10px] uppercase tracking-wider">Completion Rate</CardDescription>
                      <div className="bg-purple-50 p-1.5 rounded-lg">
                        <CheckCircle2 className="w-4 h-4 text-purple-600" />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-display font-bold text-slate-900">
                        {jobs.length > 0 ? Math.round((jobs.filter(j => j.status === 'completed').length / jobs.length) * 100) : 0}%
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">Efficiency score</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Charts Area */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Card className="border-none shadow-sm bg-white overflow-hidden">
                    <CardHeader>
                      <CardTitle className="text-lg">Job Volume</CardTitle>
                      <CardDescription>Activity over the last 7 days</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[250px] pt-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="colorJobs" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1}/>
                              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis 
                            dataKey="name" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: 10, fill: '#94a3b8' }}
                          />
                          <YAxis 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: 10, fill: '#94a3b8' }}
                          />
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          />
                          <Area 
                            type="monotone" 
                            dataKey="jobs" 
                            stroke="#3b82f6" 
                            strokeWidth={2}
                            fillOpacity={1} 
                            fill="url(#colorJobs)" 
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  <Card className="border-none shadow-sm bg-white">
                    <CardHeader>
                      <CardTitle className="text-lg">Status Distribution</CardTitle>
                      <CardDescription>Current job pipeline</CardDescription>
                    </CardHeader>
                    <CardContent className="h-[250px] pt-0 flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={statusData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {statusData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend verticalAlign="bottom" height={36} iconType="circle" />
                        </PieChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                </div>

                {/* Recent Activity */}
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900">Recent Activity</h3>
                    <Link to="/dashboard/list">
                      <Button variant="ghost" size="sm" className="text-xs">View All</Button>
                    </Link>
                  </div>
                  
                  {loading ? (
                    <div className="p-12 flex justify-center">
                      <Loader2 className="w-6 h-6 animate-spin text-slate-300" />
                    </div>
                  ) : jobs.length === 0 ? (
                    <div className="p-12 text-center">
                      <div className="bg-slate-50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Calendar className="w-6 h-6 text-slate-300" />
                      </div>
                      <p className="text-slate-500 text-sm">No jobs found. Start by booking a service!</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {jobs.slice(0, 5).map((job) => (
                        <div key={job.id} className="p-6 hover:bg-slate-50 transition-colors cursor-pointer group">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex gap-4">
                              <div className="bg-slate-100 p-3 rounded-xl group-hover:bg-white transition-colors">
                                <Wrench className="w-5 h-5 text-slate-600" />
                              </div>
                              <div>
                                <h4 className="font-bold text-slate-900 mb-1">{job.title}</h4>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    {job.scheduledDate instanceof Timestamp 
                                      ? format(job.scheduledDate.toDate(), 'MMM d, h:mm a') 
                                      : 'Date TBD'}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3" />
                                    {job.address}
                                  </span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                    job.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                                    job.status === 'assigned' ? 'bg-blue-100 text-blue-700' :
                                    job.status === 'completed' ? 'bg-green-100 text-green-700' :
                                    'bg-slate-100 text-slate-700'
                                  }`}>
                                    {job.status}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-primary transition-colors" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            } />
            <Route path="/list" element={
              <Card className="border-none shadow-sm bg-white">
                <CardHeader>
                  <CardTitle>All Jobs</CardTitle>
                  <CardDescription>Complete history of your service requests.</CardDescription>
                </CardHeader>
                <CardContent>
                  {/* Reuse the list logic here or expand it */}
                  <div className="divide-y divide-slate-100">
                    {jobs.map((job) => (
                      <div key={job.id} className="py-4 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-slate-900">{job.title}</p>
                          <p className="text-xs text-slate-500">{job.address}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-medium">{job.status}</p>
                          <p className="text-[10px] text-slate-400">
                            {job.scheduledDate instanceof Timestamp ? format(job.scheduledDate.toDate(), 'MMM d') : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            } />
            <Route path="/map" element={
              <Card className="border-none shadow-sm bg-white h-[600px] flex flex-col">
                <CardHeader>
                  <CardTitle>Service Map</CardTitle>
                  <CardDescription>Geographic distribution of active jobs.</CardDescription>
                </CardHeader>
                <CardContent className="flex-grow relative bg-slate-100 rounded-xl m-6 mt-0 overflow-hidden">
                  {/* Stylized Map Placeholder */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-20">
                    <MapIcon className="w-64 h-64" />
                  </div>
                  {jobs.map((job, i) => (
                    <div 
                      key={job.id}
                      className="absolute p-2 bg-white rounded-lg shadow-lg border border-slate-200 flex items-center gap-2 animate-in fade-in zoom-in duration-500"
                      style={{ 
                        top: `${20 + (i * 15) % 60}%`, 
                        left: `${20 + (i * 25) % 60}%` 
                      }}
                    >
                      <div className="bg-primary p-1 rounded-full">
                        <Wrench className="w-3 h-3 text-white" />
                      </div>
                      <div className="text-[10px] font-bold pr-2">{job.title.slice(0, 15)}...</div>
                    </div>
                  ))}
                  <div className="absolute bottom-4 right-4 bg-white p-4 rounded-xl shadow-xl border border-slate-200">
                    <p className="text-xs font-bold mb-2">Map Legend</p>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[10px]">
                        <div className="w-2 h-2 rounded-full bg-primary" /> Active Job
                      </div>
                      <div className="flex items-center gap-2 text-[10px]">
                        <div className="w-2 h-2 rounded-full bg-green-500" /> Completed
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            } />
            <Route path="/book" element={<JobForm user={user} />} />
            <Route path="/profile" element={
              <Card className="border-none shadow-sm bg-white">
                <CardHeader>
                  <CardTitle>My Profile</CardTitle>
                  <CardDescription>Manage your personal information and preferences.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-8">
                    <div className="flex items-center gap-6">
                      <div className="w-24 h-24 rounded-2xl bg-slate-100 flex items-center justify-center border-2 border-dashed border-slate-200">
                        {profile?.photoURL ? (
                          <img src={profile.photoURL} alt="Profile" className="w-full h-full rounded-2xl object-cover" />
                        ) : (
                          <Users className="w-8 h-8 text-slate-300" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-slate-900">{profile?.name}</h3>
                        <p className="text-slate-500 text-sm">{profile?.email}</p>
                        <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 capitalize">
                          {profile?.role}
                        </div>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-8 border-t border-slate-100">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Full Name</label>
                        <p className="font-medium text-slate-900">{profile?.name}</p>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Email Address</label>
                        <p className="font-medium text-slate-900">{profile?.email}</p>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Member Since</label>
                        <p className="font-medium text-slate-900">
                          {profile?.createdAt instanceof Timestamp ? format(profile.createdAt.toDate(), 'MMMM yyyy') : 'N/A'}
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            } />
          </Routes>
        </main>
      </div>
    </div>
  );
}

