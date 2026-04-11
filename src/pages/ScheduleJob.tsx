import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, Clock, User, ChevronRight, X, Check, AlertCircle, MapPin, ChevronLeft, Search, Plus, Users } from 'lucide-react';
import { db, auth, collection, query, where, onSnapshot, addDoc, getDocs, doc, getDoc, handleFirestoreError, OperationType } from '../firebase';
import { format, addDays, startOfToday } from 'date-fns';
import { cn } from '../lib/utils';

export const ScheduleJob: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const customerIdParam = searchParams.get('customerId');
  const [customers, setCustomers] = useState<any[]>([]);
  const [crews, setCrews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(1); // 1: Select Customer, 2: Select Address (if multiple), 3: Select Date/Time
  const [selectedCustomer, setSelectedCustomer] = useState<any>(null);
  const [jobData, setJobData] = useState({
    addresses: [] as string[],
    date: format(startOfToday(), 'yyyy-MM-dd'),
    timeWindowStart: '08:00',
    timeWindowEnd: '10:00',
    recurring: false,
    frequency: 'weekly' as 'weekly' | 'biweekly' | 'monthly',
    occurrences: 4,
    notes: '',
    crewId: 'owner'
  });

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchSettings = async () => {
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          // We keep the settings fetch but we DON'T auto-set recurring to true anymore
          // as per user request to default to one-time.
          // We can still store the preferred frequency for when they DO toggle recurring.
        }
      } catch (err) {
        console.error('Error fetching settings:', err);
      }
    };
    fetchSettings();

    const q = query(collection(db, 'customers'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map((doc): any => {
        const d = doc.data() as any;
        if (!d.serviceAddresses) {
          d.serviceAddresses = d.addresses || (d.address ? [d.address] : []);
        }
        return { id: doc.id, ...d };
      });
      setCustomers(data);
      setLoading(false);

      if (customerIdParam && data.length > 0) {
        const customer = data.find((c: any) => c.id === customerIdParam);
        if (customer) {
          setSelectedCustomer(customer);
          if (customer.serviceAddresses && customer.serviceAddresses.length > 1) {
            setStep(2);
          } else {
            setJobData((prev: any) => ({ ...prev, addresses: customer.serviceAddresses || [] }));
            setStep(3);
          }
        }
      }
    }, (err) => {
      console.error('Error in customers snapshot:', err);
      handleFirestoreError(err, OperationType.LIST, 'customers');
      setLoading(false);
    });

    const fetchCrews = async () => {
      try {
        const crewsSnap = await getDocs(query(collection(db, 'crews'), where('ownerId', '==', user.uid)));
        setCrews(crewsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      } catch (err) {
        console.error('Error fetching crews:', err);
      }
    };
    fetchCrews();

    return () => unsubscribe();
  }, []);

  const handleSelectCustomer = (customer: any) => {
    setSelectedCustomer(customer);
    if (customer.serviceAddresses && customer.serviceAddresses.length > 1) {
      setStep(2);
    } else {
      setJobData(prev => ({ ...prev, addresses: customer.serviceAddresses || [] }));
      setStep(3);
    }
  };

  const toggleAddress = (addr: string) => {
    setJobData(prev => {
      const addresses = prev.addresses.includes(addr)
        ? prev.addresses.filter(a => a !== addr)
        : [...prev.addresses, addr];
      return { ...prev, addresses };
    });
  };

  const handleSchedule = async () => {
    const user = auth.currentUser;
    if (!user || !selectedCustomer || jobData.addresses.length === 0) return;

    try {
      const seriesId = jobData.recurring ? crypto.randomUUID() : null;
      const jobsToCreate = [];
      const startDate = new Date(jobData.date + 'T00:00:00');

      if (jobData.recurring) {
        for (let i = 0; i < jobData.occurrences; i++) {
          const nextDate = new Date(startDate);
          if (jobData.frequency === 'weekly') {
            nextDate.setDate(startDate.getDate() + (i * 7));
          } else if (jobData.frequency === 'biweekly') {
            nextDate.setDate(startDate.getDate() + (i * 14));
          } else if (jobData.frequency === 'monthly') {
            nextDate.setMonth(startDate.getMonth() + i);
          }

          jobsToCreate.push({
            ...jobData,
            date: format(nextDate, 'yyyy-MM-dd'),
            ownerId: user.uid,
            customerId: selectedCustomer.id,
            status: 'scheduled',
            seriesId,
            seriesIndex: i,
            createdAt: new Date().toISOString()
          });
        }
      } else {
        jobsToCreate.push({
          ...jobData,
          ownerId: user.uid,
          customerId: selectedCustomer.id,
          status: 'scheduled',
          seriesId: null,
          createdAt: new Date().toISOString()
        });
      }

      await Promise.all(
        jobsToCreate.map(job => addDoc(collection(db, 'jobs'), job))
      );

      navigate('/schedule');
    } catch (error) {
      console.error('Error scheduling job:', error);
      handleFirestoreError(error, OperationType.CREATE, 'jobs');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Schedule Job</h1>
          <p className="text-slate-500 text-sm">Step {step} of {selectedCustomer?.serviceAddresses?.length > 1 ? 3 : 2}</p>
        </div>
        {step > 1 && (
          <button
            onClick={() => setStep(step - 1)}
            className="text-slate-500 hover:text-slate-900 p-2"
          >
            <X className="w-6 h-6" />
          </button>
        )}
      </header>

      {step === 1 ? (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Select Customer</h2>
          {loading ? (
            <div className="flex justify-center p-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-navy"></div>
            </div>
          ) : customers.length > 0 ? (
            <div className="grid gap-3">
              {customers.map((customer) => (
                <button
                  key={customer.id}
                  onClick={() => handleSelectCustomer(customer)}
                  className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-brand-navy/20 transition-all text-left group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-brand-navy/5 rounded-full flex items-center justify-center text-brand-navy font-bold">
                      {customer.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 group-hover:text-brand-navy transition-colors">
                        {customer.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {(customer.serviceAddresses?.[0] || customer.addresses?.[0])?.split(',')[0] || 'No address'}
                        {(customer.serviceAddresses?.length || customer.addresses?.length) > 1 && ` (+${(customer.serviceAddresses?.length || customer.addresses?.length) - 1} more)`}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-brand-navy transition-colors" />
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white p-12 rounded-3xl border border-dashed border-slate-200 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
                <User className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-slate-500 font-medium">No customers found.</p>
              <button
                onClick={() => navigate('/customers')}
                className="text-brand-navy font-bold hover:underline"
              >
                Create a customer first
              </button>
            </div>
          )}
        </div>
      ) : step === 2 ? (
        <div className="space-y-4 animate-in fade-in slide-in-from-right duration-300">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setStep(1)}
                className="p-2 -ml-2 text-slate-400 hover:text-brand-navy hover:bg-brand-navy/5 rounded-xl transition-all"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-bold text-slate-900">Select Service Addresses</h2>
            </div>
            <p className="text-xs font-bold text-brand-navy">{jobData.addresses.length} selected</p>
          </div>
          <div className="grid gap-3">
            {selectedCustomer.serviceAddresses.map((addr: string, idx: number) => {
              const isSelected = jobData.addresses.includes(addr);
              return (
                <button
                  key={idx}
                  onClick={() => toggleAddress(addr)}
                  className={cn(
                    "bg-white p-4 rounded-2xl border shadow-sm flex items-center gap-4 transition-all text-left group",
                    isSelected ? "border-brand-navy ring-1 ring-brand-navy" : "border-slate-100 hover:border-brand-navy/20"
                  )}
                >
                  <div className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center transition-colors",
                    isSelected ? "bg-brand-navy text-white" : "bg-brand-navy/5 text-brand-navy"
                  )}>
                    {isSelected ? <Check className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
                  </div>
                  <div className="flex-1">
                    <p className={cn(
                      "font-bold transition-colors",
                      isSelected ? "text-brand-navy" : "text-slate-900 group-hover:text-brand-navy"
                    )}>{addr}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <button
            disabled={jobData.addresses.length === 0}
            onClick={() => setStep(3)}
            className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none"
          >
            Continue
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      ) : (
        <div className="space-y-6 animate-in fade-in slide-in-from-right duration-300">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setStep(2)}
              className="p-2 -ml-2 text-slate-400 hover:text-brand-navy hover:bg-brand-navy/5 rounded-xl transition-all"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-bold text-slate-900">Schedule Details</h2>
          </div>
          <div className="bg-brand-navy/5 p-4 rounded-2xl border border-brand-navy/10 flex items-center gap-4">
            <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-brand-navy font-bold text-lg shadow-sm">
              {selectedCustomer.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="font-bold text-brand-navy">{selectedCustomer.name}</h3>
              <p className="text-xs text-brand-navy/70">
                {jobData.addresses.length === 1 
                  ? jobData.addresses[0] 
                  : `${jobData.addresses.length} addresses selected`}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Service Date</label>
              <div className="relative">
                <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="date"
                  min={format(startOfToday(), 'yyyy-MM-dd')}
                  value={jobData.date}
                  onChange={(e) => setJobData({ ...jobData, date: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Start Time</label>
                <div className="relative">
                  <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="time"
                    value={jobData.timeWindowStart}
                    onChange={(e) => setJobData({ ...jobData, timeWindowStart: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">End Time</label>
                <div className="relative">
                  <Clock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="time"
                    value={jobData.timeWindowEnd}
                    onChange={(e) => setJobData({ ...jobData, timeWindowEnd: e.target.value })}
                    className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Assign Crew</label>
              <div className="relative">
                <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <select
                  value={jobData.crewId}
                  onChange={(e) => setJobData({ ...jobData, crewId: e.target.value })}
                  className="w-full bg-white border border-slate-200 rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm appearance-none"
                >
                  <option value="owner">Owner (Default)</option>
                  {crews.map(crew => (
                    <option key={crew.id} value={crew.id}>{crew.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={cn(
                    "p-2 rounded-lg transition-colors",
                    jobData.recurring ? "bg-brand-purple/10" : "bg-slate-100"
                  )}>
                    <Calendar className={cn(
                      "w-5 h-5 transition-colors",
                      jobData.recurring ? "text-brand-purple" : "text-slate-400"
                    )} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">Recurring Service</h4>
                    <p className="text-xs text-slate-500">
                      {jobData.recurring ? "Multiple visits scheduled" : "Single visit only"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJobData({ ...jobData, recurring: !jobData.recurring })}
                  className={cn(
                    "w-12 h-6 rounded-full transition-colors relative",
                    jobData.recurring ? "bg-brand-navy" : "bg-slate-200"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                    jobData.recurring ? "left-7" : "left-1"
                  )} />
                </button>
              </div>

              {jobData.recurring && (
                <div className="pt-4 border-t border-slate-50 grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top duration-300">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Frequency</label>
                    <select
                      value={jobData.frequency}
                      onChange={(e) => setJobData({ ...jobData, frequency: e.target.value as any })}
                      className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
                    >
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Every 2 Weeks</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Occurrences</label>
                    <input
                      type="number"
                      min="2"
                      max="52"
                      value={jobData.occurrences}
                      onChange={(e) => setJobData({ ...jobData, occurrences: parseInt(e.target.value) || 2 })}
                      className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Service Notes</label>
              <textarea
                value={jobData.notes}
                onChange={(e) => setJobData({ ...jobData, notes: e.target.value })}
                className="w-full bg-white border border-slate-200 rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all h-32 resize-none shadow-sm"
                placeholder="Special instructions for this job..."
              />
            </div>

            <button
              onClick={handleSchedule}
              className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2"
            >
              <Check className="w-6 h-6" />
              Confirm Schedule
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
