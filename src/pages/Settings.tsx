import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Save, 
  Loader2, 
  CheckCircle2, 
  Camera, 
  Building, 
  Users, 
  Plus, 
  Trash2, 
  X, 
  Route as RouteIcon,
  BarChart3,
  AlertCircle,
  CreditCard,
  Lock,
  Send,
  Mail,
  Phone,
  MapPin,
  Hash,
  ArrowRight,
  FileSpreadsheet
} from 'lucide-react';
import { auth, db, storage, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, addDoc, deleteDoc, writeBatch } from '../firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import imageCompression from 'browser-image-compression';
import { cn } from '../lib/utils';
import { format, parseISO, startOfToday } from 'date-fns';
import { useNavigate } from 'react-router-dom';

export const Settings: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState({
    customers: 0,
    invoices: 0,
    photos: 0,
    subscription: 'Free Trial',
    trialDaysLeft: 30,
    nextPaymentDate: null as string | null
  });
  const [crews, setCrews] = useState<any[]>([]);
  const [newCrew, setNewCrew] = useState({ name: '', password: '' });
  const [crewLoading, setCrewLoading] = useState(false);
  const [businessInfo, setBusinessInfo] = useState({
    name: '',
    email: '',
    businessName: '',
    businessAddress: '',
    businessPhone: '',
    businessEmail: '',
    businessLogoUrl: '',
    businessLogoBase64: '',
    defaultJobFrequency: 'none', // 'none', 'biweekly-6m', 'monthly-12m', 'weekly-3m'
    nextInvoiceNumber: 1001,
    allowCCPayments: false,
    stripePublicKey: '',
    stripeSecretKey: '',
    serviceType: 'trial',
    role: 'owner',
    createdAt: '',
    trialStartedAt: '',
    subscriptionStatus: 'trial',
    lastPaymentDate: ''
  });

  // Mileage State
  const [mileageLogs, setMileageLogs] = useState<any[]>([]);
  const [mileageFilter, setMileageFilter] = useState({
    date: '',
    crewId: 'all'
  });
  const [mileageGrouping, setMileageGrouping] = useState<'none' | 'daily' | 'weekly' | 'monthly'>('none');
  const [showManualAdd, setShowManualAdd] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [manualLog, setManualLog] = useState({ date: format(startOfToday(), 'yyyy-MM-dd'), miles: '', crewId: 'owner' });

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const mockSuccess = params.get('mock_success');

    if (sessionId || mockSuccess) {
      const updateSubscription = async () => {
        try {
          const nextMonth = new Date();
          nextMonth.setMonth(nextMonth.getMonth() + 1);
          
          await updateDoc(doc(db, 'users', user.uid), {
            subscriptionStatus: 'active',
            serviceType: 'paid',
            lastPaymentAt: new Date().toISOString(),
            nextPaymentDate: nextMonth.toISOString()
          });
          setToast('Subscription activated successfully!');
          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error('Error updating subscription:', err);
        }
      };
      updateSubscription();
    }
  }, []);

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchInfo = async () => {
      try {
        const docRef = doc(db, 'users', user.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data() as any;
          setBusinessInfo({
            ...businessInfo,
            ...data,
            nextInvoiceNumber: data.nextInvoiceNumber || 1001
          });

          let daysLeft = 30;
          if (data.trialStartedAt) {
            const trialDate = typeof data.trialStartedAt === 'string' ? parseISO(data.trialStartedAt) : ((data.trialStartedAt as any).toDate ? (data.trialStartedAt as any).toDate() : new Date(data.trialStartedAt as any));
            const diff = 30 - Math.max(0, Math.floor((new Date().getTime() - trialDate.getTime()) / (1000 * 60 * 60 * 24)));
            daysLeft = diff;
          }

          setUsage(prev => ({
            ...prev,
            subscription: data.serviceType === 'paid' ? 'Pro Plan' : 
                          data.serviceType === 'friend' ? 'Friend Plan' : 
                          data.serviceType === 'trial' ? 'Free Trial' : 'No Service',
            trialDaysLeft: daysLeft,
            nextPaymentDate: data.nextPaymentDate || null
          }));
        }

        const [customersSnap, invoicesSnap, photosSnap, crewsSnap, mileageSnap] = await Promise.all([
          getDocs(query(collection(db, 'customers'), where('ownerId', '==', user.uid))),
          getDocs(query(collection(db, 'invoices'), where('ownerId', '==', user.uid))),
          getDocs(query(collection(db, 'photos'), where('ownerId', '==', user.uid))),
          getDocs(query(collection(db, 'crews'), where('ownerId', '==', user.uid))),
          getDocs(query(collection(db, 'mileageLogs'), where('ownerId', '==', user.uid)))
        ]);

        setUsage(prev => ({
          ...prev,
          customers: customersSnap.size,
          invoices: invoicesSnap.size,
          photos: photosSnap.size
        }));

        setCrews(crewsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        setMileageLogs(mileageSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })).sort((a: any, b: any) => b.date.localeCompare(a.date)));
      } catch (err) {
        console.error('Error fetching settings:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchInfo();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    setSaving(true);
    setError(null);
    try {
      await setDoc(doc(db, 'users', user.uid), {
        ...businessInfo,
        nextInvoiceNumber: Number(businessInfo.nextInvoiceNumber),
        email: user.email,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: any) {
      console.error('Error saving settings:', err);
      setError(err.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const user = auth.currentUser;
    if (!file || !user) return;

    setUploadingLogo(true);
    setError(null);
    try {
      const options = { maxSizeMB: 0.5, maxWidthOrHeight: 512, useWebWorker: true };
      const compressedFile = await imageCompression(file, options);

      const storageRef = ref(storage, `logos/${user.uid}/${Date.now()}_${file.name}`);
      await uploadBytes(storageRef, compressedFile);
      const businessLogoUrl = await getDownloadURL(storageRef);
      
      const reader = new FileReader();
      const businessLogoBase64 = await new Promise<string>((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(compressedFile);
      });
      
      setBusinessInfo(prev => ({ ...prev, businessLogoUrl, businessLogoBase64 }));
      await updateDoc(doc(db, 'users', user.uid), { businessLogoUrl, businessLogoBase64 });
    } catch (err: any) {
      console.error('Error uploading logo:', err);
      setError('Failed to upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleAddCrew = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || crews.length >= 5) return;

    setCrewLoading(true);
    try {
      const crewData = {
        ownerId: user.uid,
        name: newCrew.name,
        password: newCrew.password,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, 'crews'), crewData);
      setCrews([...crews, { id: docRef.id, ...crewData }]);
      setNewCrew({ name: '', password: '' });
    } catch (err) {
      console.error('Error adding crew:', err);
      setError('Failed to add crew.');
    } finally {
      setCrewLoading(false);
    }
  };

  const handleDeleteCrew = async (id: string) => {
    if (!window.confirm('Are you sure?')) return;
    try {
      await deleteDoc(doc(db, 'crews', id));
      setCrews(crews.filter(c => c.id !== id));
    } catch (err) {
      setError('Failed to delete crew.');
    }
  };

  const deleteMileageLog = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'mileageLogs', id));
      setMileageLogs(mileageLogs.filter(l => l.id !== id));
      setToast('Log deleted successfully');
    } catch (err) {
      console.error('Error deleting log:', err);
    }
  };

  const exportMileageCSV = () => {
    const headers = ['Date', 'Crew', 'Miles'];
    const rows = filteredMileage.map(log => [
      format(parseISO(log.date), 'yyyy-MM-dd'),
      log.crewId === 'owner' ? 'Owner' : crews.find(c => c.id === log.crewId)?.name || 'Unknown',
      log.miles.toFixed(2)
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `mileage_report_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredMileage = mileageLogs.filter(log => {
    const dateMatch = !mileageFilter.date || log.date === mileageFilter.date;
    const crewMatch = mileageFilter.crewId === 'all' || log.crewId === mileageFilter.crewId;
    return dateMatch && crewMatch;
  });

  const groupedMileage = React.useMemo(() => {
    const safeParseDate = (dateStr: any) => {
      if (!dateStr) return new Date();
      if (typeof dateStr === 'string') return parseISO(dateStr);
      if ((dateStr as any).toDate) return (dateStr as any).toDate();
      return new Date(dateStr as any);
    };

    if (mileageGrouping === 'none') {
      return filteredMileage.map(log => ({
        ...log,
        displayDate: format(safeParseDate(log.date), 'MMM d, yyyy'),
        crewName: log.crewId === 'owner' ? 'Owner' : crews.find(c => c.id === log.crewId)?.name || 'Unknown'
      }));
    }

    const groups: { [key: string]: any } = {};
    filteredMileage.forEach(log => {
      const date = safeParseDate(log.date);
      let key = format(date, 'yyyy-MM-dd');
      let displayDate = format(date, 'MMM d, yyyy');
      
      if (mileageGrouping === 'weekly') {
        const start = format(date, 'yyyy-ww');
        key = start;
        displayDate = `Week ${format(date, 'w')} (${format(date, 'MMM d')})`;
      } else if (mileageGrouping === 'monthly') {
        key = format(date, 'yyyy-MM');
        displayDate = format(date, 'MMMM yyyy');
      }

      if (!groups[key]) {
        groups[key] = {
          id: key,
          date: log.date,
          displayDate,
          miles: 0,
          logs: []
        };
      }
      groups[key].miles = Number((groups[key].miles + Number(log.miles)).toFixed(2));
      groups[key].logs.push(log);
    });

    return Object.values(groups).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredMileage, mileageGrouping, crews]);

  const totalMiles = Number(filteredMileage.reduce((acc, log) => acc + Number(log.miles), 0).toFixed(2));

  const addManualMileage = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !manualLog.miles) return;

    try {
      const logData = {
        ownerId: user.uid,
        crewId: manualLog.crewId,
        date: manualLog.date,
        miles: Number(manualLog.miles),
        isManual: true,
        createdAt: new Date().toISOString()
      };
      const docRef = await addDoc(collection(db, 'mileageLogs'), logData);
      setMileageLogs([{ id: docRef.id, ...logData }, ...mileageLogs].sort((a, b) => b.date.localeCompare(a.date)));
      setShowManualAdd(false);
      setManualLog({ date: format(startOfToday(), 'yyyy-MM-dd'), miles: '', crewId: 'owner' });
    } catch (err) {
      setError('Failed to add mileage.');
    }
  };

  const handleResetAccount = async () => {
    const user = auth.currentUser;
    if (!user) return;

    setResetLoading(true);
    try {
      const collections = ['customers', 'jobs', 'invoices', 'photos', 'mileageLogs', 'crews'];
      
      for (const collName of collections) {
        const q = query(collection(db, collName), where('ownerId', '==', user.uid));
        const snap = await getDocs(q);
        
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 500) {
          const batch = writeBatch(db);
          const chunk = docs.slice(i, i + 500);
          chunk.forEach(d => batch.delete(d.ref));
          await batch.commit();
        }
      }

      await updateDoc(doc(db, 'users', user.uid), {
        nextInvoiceNumber: 1001,
        updatedAt: new Date().toISOString()
      });

      setToast('Account data reset successfully');
      setShowResetConfirm(false);
      window.location.reload();
    } catch (err) {
      console.error('Error resetting account:', err);
      setError('Failed to reset account data.');
    } finally {
      setResetLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-24">
      <header>
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">Settings</h1>
        <p className="text-slate-500 font-medium">Manage your business profile and operations</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <section className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-8">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-brand-navy/5 rounded-2xl">
                <Building className="w-6 h-6 text-brand-navy" />
              </div>
              <h3 className="text-xl font-bold tracking-tight">Business Profile</h3>
            </div>

            <form onSubmit={handleSave} className="space-y-6">
              <div className="flex items-center gap-6 pb-4">
                <div className="relative group">
                  <div className="w-24 h-24 rounded-3xl bg-slate-50 border-2 border-dashed border-slate-200 flex items-center justify-center overflow-hidden relative">
                    {uploadingLogo && (
                      <div className="absolute inset-0 bg-white/80 flex items-center justify-center z-10">
                        <Loader2 className="w-6 h-6 animate-spin text-brand-navy" />
                      </div>
                    )}
                    {businessInfo.businessLogoUrl ? (
                      <img src={businessInfo.businessLogoUrl} alt="Logo" className="w-full h-full object-contain p-2" referrerPolicy="no-referrer" />
                    ) : (
                      <Building className="w-8 h-8 text-slate-300" />
                    )}
                  </div>
                  <label className="absolute -bottom-2 -right-2 bg-brand-navy text-white p-2 rounded-xl shadow-lg cursor-pointer hover:bg-brand-deep transition-all">
                    <Camera className="w-4 h-4" />
                    <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} disabled={uploadingLogo} />
                  </label>
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">Business Logo</h4>
                  <p className="text-xs text-slate-500">Appears on your invoices and reports</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Name</label>
                  <input
                    required
                    type="text"
                    value={businessInfo.businessName}
                    onChange={(e) => setBusinessInfo({ ...businessInfo, businessName: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Owner Name</label>
                  <input
                    required
                    type="text"
                    value={businessInfo.name}
                    onChange={(e) => setBusinessInfo({ ...businessInfo, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Business Address</label>
                <input
                  type="text"
                  value={businessInfo.businessAddress}
                  onChange={(e) => setBusinessInfo({ ...businessInfo, businessAddress: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Phone</label>
                  <input
                    type="tel"
                    value={businessInfo.businessPhone}
                    onChange={(e) => setBusinessInfo({ ...businessInfo, businessPhone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Email</label>
                  <input
                    type="email"
                    value={businessInfo.businessEmail}
                    onChange={(e) => setBusinessInfo({ ...businessInfo, businessEmail: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Default Job Frequency</label>
                <select
                  value={businessInfo.defaultJobFrequency}
                  onChange={(e) => setBusinessInfo({ ...businessInfo, defaultJobFrequency: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 focus:ring-2 focus:ring-brand-navy/20 outline-none font-medium"
                >
                  <option value="none">Single Occurrence (Default)</option>
                  <option value="biweekly-6m">Every other week for 6 months</option>
                  <option value="monthly-12m">Every month for 12 months</option>
                  <option value="weekly-3m">Weekly for 3 months</option>
                </select>
                <p className="text-[10px] text-slate-400 mt-1 ml-1">This will be pre-selected when scheduling new jobs.</p>
              </div>

              <button
                type="submit"
                disabled={saving}
                className={cn(
                  "w-full py-4 rounded-2xl font-black text-lg shadow-lg flex items-center justify-center gap-3 transition-all active:scale-95",
                  saved ? "bg-brand-navy/10 text-brand-navy" : "bg-brand-navy text-white hover:bg-brand-deep"
                )}
              >
                {saving ? <Loader2 className="w-6 h-6 animate-spin" /> : saved ? <CheckCircle2 className="w-6 h-6" /> : <Save className="w-6 h-6" />}
                {saved ? 'Changes Saved!' : 'Save Business Profile'}
              </button>
            </form>
          </section>

          <section className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-brand-purple/5 rounded-2xl">
                  <RouteIcon className="w-6 h-6 text-brand-purple" />
                </div>
                <h3 className="text-xl font-bold tracking-tight">Mileage Logs</h3>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={exportMileageCSV}
                  className="p-3 bg-slate-50 text-slate-600 rounded-xl hover:bg-slate-100 transition-all flex items-center gap-2 text-xs font-bold"
                  title="Export CSV"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button 
                  onClick={() => setShowManualAdd(true)}
                  className="p-3 bg-brand-purple text-white rounded-xl hover:bg-brand-deep transition-all shadow-lg shadow-brand-purple/10"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Filter Date</label>
                <input 
                  type="date" 
                  value={mileageFilter.date}
                  onChange={(e) => setMileageFilter({ ...mileageFilter, date: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl p-2 text-sm outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Filter Crew</label>
                <select 
                  value={mileageFilter.crewId}
                  onChange={(e) => setMileageFilter({ ...mileageFilter, crewId: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl p-2 text-sm outline-none"
                >
                  <option value="all">All Crews</option>
                  <option value="owner">Owner</option>
                  {crews.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Group By</label>
                <select 
                  value={mileageGrouping}
                  onChange={(e) => setMileageGrouping(e.target.value as any)}
                  className="w-full bg-white border border-slate-200 rounded-xl p-2 text-sm outline-none"
                >
                  <option value="none">None (Individual)</option>
                  <option value="daily">Daily Totals</option>
                  <option value="weekly">Weekly Totals</option>
                  <option value="monthly">Monthly Totals</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-50">
                    <th className="pb-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      {mileageGrouping === 'none' ? 'Date' : 'Period'}
                    </th>
                    <th className="pb-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      {mileageGrouping === 'none' ? 'Crew' : 'Entries'}
                    </th>
                    <th className="pb-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Miles</th>
                    <th className="pb-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {groupedMileage.map((item: any) => (
                    <tr key={item.id} className="group">
                      <td className="py-4 text-sm font-bold text-slate-900">
                        {item.displayDate}
                      </td>
                      <td className="py-4 text-xs text-slate-500">
                        {mileageGrouping === 'none' 
                          ? item.crewName
                          : `${item.logs.length} entries`
                        }
                      </td>
                      <td className="py-4 text-sm font-black text-brand-navy text-right">{item.miles.toFixed(1)}</td>
                      <td className="py-4 text-right">
                        {mileageGrouping === 'none' && (
                          <button 
                            onClick={(e) => {
                              e.stopPropagation();
                              if (window.confirm('Delete this mileage log?')) {
                                deleteMileageLog(item.id);
                              }
                            }}
                            className="p-2 text-slate-300 hover:text-red-600 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {groupedMileage.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400 text-sm italic">No logs found</td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-100 bg-slate-50/50">
                    <td colSpan={2} className="py-4 px-4 text-sm font-black text-slate-900">TOTAL MILES</td>
                    <td className="py-4 text-right text-lg font-black text-brand-navy">{totalMiles.toFixed(1)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </div>

        <div className="space-y-8">
          <section className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-brand-navy/5 rounded-xl">
                  <BarChart3 className="w-5 h-5 text-brand-navy" />
                </div>
                <h3 className="font-bold">Account & Usage</h3>
              </div>
              <button 
                onClick={() => navigate('/subscription')}
                className="text-[10px] font-black text-brand-navy uppercase tracking-widest hover:underline"
              >
                Manage Plan
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <div className="text-xl font-black text-slate-900">{usage.customers}</div>
                  <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">Customers</div>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <div className="text-xl font-black text-slate-900">{usage.invoices}</div>
                  <div className="text-[9px] text-slate-400 uppercase tracking-widest font-bold">Invoices</div>
                </div>
              </div>

              <div className="bg-brand-navy/5 p-5 rounded-2xl border border-brand-navy/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-black text-brand-navy uppercase tracking-widest mb-1">Current Plan</p>
                    <p className="text-lg font-black text-brand-navy">{usage.subscription}</p>
                  </div>
                  <div className="text-right">
                    {businessInfo.serviceType !== 'trial' ? (
                      <>
                        <p className="text-[10px] font-black text-brand-navy uppercase tracking-widest mb-1">Status</p>
                        <p className="text-sm font-bold text-brand-navy capitalize">{businessInfo.serviceType || 'Active'}</p>
                      </>
                    ) : (
                      <>
                        <p className="text-[10px] font-black text-brand-navy uppercase tracking-widest mb-1">Trial Status</p>
                        <p className="text-sm font-bold text-brand-navy">{usage.trialDaysLeft} days left</p>
                      </>
                    )}
                  </div>
                </div>
                
                <div className="pt-2 border-t border-brand-navy/10">
                  <div className="flex items-center justify-between text-[10px] font-bold text-brand-navy/40 uppercase tracking-widest">
                    <span>Member Since</span>
                    <span>
                      {(() => {
                        const dateStr = businessInfo.createdAt || businessInfo.trialStartedAt;
                        if (!dateStr) return 'N/A';
                        const date = typeof dateStr === 'string' ? parseISO(dateStr) : ((dateStr as any).toDate ? (dateStr as any).toDate() : new Date(dateStr as any));
                        return format(date, 'MMM d, yyyy');
                      })()}
                    </span>
                  </div>
                </div>

                {businessInfo.serviceType === 'trial' && (
                  <button 
                    onClick={() => navigate('/subscription')}
                    className="w-full bg-brand-navy text-white py-3 rounded-xl font-black text-xs hover:bg-brand-deep transition-all shadow-lg shadow-brand-navy/10 flex items-center justify-center gap-2"
                  >
                    Upgrade to Pro <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-brand-purple/5 rounded-xl">
                  <Users className="w-5 h-5 text-brand-purple" />
                </div>
                <h3 className="font-bold">Crews</h3>
              </div>
              <span className="text-xs font-bold text-slate-400">{crews.length}/5</span>
            </div>

            <div className="space-y-3">
              {crews.map(crew => (
                <div key={crew.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 flex items-center justify-between group">
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-900 truncate">{crew.name}</h4>
                    <p className="text-[10px] text-slate-400 font-mono">PW: {crew.password}</p>
                  </div>
                  <button 
                    onClick={() => handleDeleteCrew(crew.id)}
                    className="p-2 text-slate-300 hover:text-red-600 transition-all"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              {crews.length < 5 && (
                <form onSubmit={handleAddCrew} className="space-y-3 pt-4 border-t border-slate-100">
                  <input
                    required
                    type="text"
                    placeholder="Crew Name"
                    value={newCrew.name}
                    onChange={(e) => setNewCrew({ ...newCrew, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-sm outline-none"
                  />
                  <input
                    required
                    type="text"
                    placeholder="Shared Password"
                    value={newCrew.password}
                    onChange={(e) => setNewCrew({ ...newCrew, password: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-sm outline-none"
                  />
                  <button
                    type="submit"
                    disabled={crewLoading}
                    className="w-full bg-brand-purple text-white py-2 rounded-xl font-bold text-xs hover:bg-brand-deep transition-all flex items-center justify-center gap-2"
                  >
                    {crewLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                    Add Crew Member
                  </button>
                </form>
              )}
            </div>
          </section>

          <section className="bg-red-50 p-8 rounded-[2.5rem] border border-red-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-white rounded-xl">
                <AlertCircle className="w-5 h-5 text-red-600" />
              </div>
              <h3 className="font-bold text-red-900">Danger Zone</h3>
            </div>
            <p className="text-xs text-red-700">Irreversibly delete all your business data. This cannot be undone.</p>
            <button
              onClick={() => setShowResetConfirm(true)}
              className="w-full bg-white border border-red-200 text-red-600 py-3 rounded-xl font-bold text-xs hover:bg-red-600 hover:text-white transition-all"
            >
              Reset Account Data
            </button>
          </section>
        </div>
      </div>

      <AnimatePresence>
        {showManualAdd && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] p-8 w-full max-w-md shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">Add Manual Mileage</h3>
                <button onClick={() => setShowManualAdd(false)} className="p-2 hover:bg-slate-100 rounded-xl transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={addManualMileage} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Date</label>
                  <input 
                    type="date" 
                    required
                    value={manualLog.date}
                    onChange={(e) => setManualLog({ ...manualLog, date: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Crew</label>
                  <select 
                    value={manualLog.crewId}
                    onChange={(e) => setManualLog({ ...manualLog, crewId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 outline-none"
                  >
                    <option value="owner">Owner</option>
                    {crews.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Miles</label>
                  <input 
                    type="number" 
                    step="0.1"
                    required
                    placeholder="0.0"
                    value={manualLog.miles}
                    onChange={(e) => setManualLog({ ...manualLog, miles: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3 outline-none"
                  />
                </div>
                <button 
                  type="submit"
                  className="w-full bg-brand-navy text-white py-4 rounded-2xl font-black text-lg shadow-lg hover:bg-brand-deep transition-all active:scale-95"
                >
                  Save Log
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showResetConfirm && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-[2.5rem] p-8 w-full max-w-md shadow-2xl space-y-6"
            >
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle className="w-8 h-8 text-red-600" />
              </div>
              <div className="text-center space-y-2">
                <h3 className="text-xl font-bold">Are you absolutely sure?</h3>
                <p className="text-slate-500 text-sm">This will delete all customers, jobs, invoices, photos, and crews. This action cannot be undone.</p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowResetConfirm(false)}
                  className="flex-1 py-4 rounded-2xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleResetAccount}
                  disabled={resetLoading}
                  className="flex-1 py-4 rounded-2xl font-bold text-white bg-red-600 hover:bg-red-700 transition-all flex items-center justify-center gap-2"
                >
                  {resetLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Yes, Reset All'}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl z-50 font-bold text-sm flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-brand-purple" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
