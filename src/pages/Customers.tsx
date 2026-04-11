import React, { useEffect, useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, User, Phone, Mail, MapPin, ChevronRight, X, Upload, Trash2, ChevronLeft, PauseCircle, Check, Zap } from 'lucide-react';
import { db, auth, collection, query, where, onSnapshot, addDoc, handleFirestoreError, OperationType } from '../firebase';
import { cn } from '../lib/utils';
import Papa from 'papaparse';
import { useUsageLimits } from '../hooks/useUsageLimits';
import { useHistoryData } from '../hooks/useHistoryData';
import { MetricGraph } from '../components/MetricGraph';

export const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [billingSameAsService, setBillingSameAsService] = useState(true);
  const [timePeriod, setTimePeriod] = useState('7d');
  const { historyData, stats } = useHistoryData(timePeriod);
  const { usage, LIMITS } = useUsageLimits();
  const navigate = useNavigate();
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    email: '',
    phone: '',
    billingAddress: '',
    serviceAddresses: [''],
    notes: '',
    sendReminders: false
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'customers'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setCustomers(data);
      setLoading(false);
    }, (err) => {
      console.error('Error in customers snapshot:', err);
      handleFirestoreError(err, OperationType.LIST, 'customers');
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    if (usage.isOverCustomerLimit) {
      alert(`You have reached your limit of ${LIMITS.CUSTOMERS} customers. Please upgrade your plan.`);
      return;
    }

    const capitalize = (str: string) => str.split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    
    const customerToSave = {
      ...newCustomer,
      name: capitalize(newCustomer.name),
      billingAddress: billingSameAsService ? newCustomer.serviceAddresses[0] : capitalize(newCustomer.billingAddress),
      serviceAddresses: newCustomer.serviceAddresses.map(a => capitalize(a)).filter(a => a.trim() !== ''),
      notes: newCustomer.notes
    };

    if (customerToSave.serviceAddresses.length === 0) {
      alert('Please add at least one service address.');
      return;
    }

    if (usage.addressCount + customerToSave.serviceAddresses.length > LIMITS.ADDRESSES) {
      alert(`This would exceed your limit of ${LIMITS.ADDRESSES} addresses. You currently have ${usage.addressCount} addresses.`);
      return;
    }

    try {
      await addDoc(collection(db, 'customers'), {
        ...customerToSave,
        status: 'active',
        addresses: customerToSave.serviceAddresses,
        ownerId: user.uid,
        createdAt: new Date().toISOString()
      });
      setIsAdding(false);
      setNewCustomer({ name: '', email: '', phone: '', billingAddress: '', serviceAddresses: [''], notes: '', sendReminders: false });
      setBillingSameAsService(true);
    } catch (error) {
      console.error('Error adding customer:', error);
    }
  };

  const handleAddAddressField = () => {
    setNewCustomer({ ...newCustomer, serviceAddresses: [...newCustomer.serviceAddresses, ''] });
  };

  const handleRemoveAddressField = (index: number) => {
    const updated = [...newCustomer.serviceAddresses];
    updated.splice(index, 1);
    setNewCustomer({ ...newCustomer, serviceAddresses: updated });
  };

  const handleAddressChange = (index: number, value: string) => {
    const updated = [...newCustomer.serviceAddresses];
    updated[index] = value;
    setNewCustomer({ ...newCustomer, serviceAddresses: updated });
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    Papa.parse(file, {
      complete: (results) => {
        const parsedAddresses = results.data
          .flat()
          .map((a: any) => String(a).trim())
          .filter(a => a !== '');
        
        setNewCustomer(prev => ({
          ...prev,
          serviceAddresses: [...prev.serviceAddresses.filter(a => a.trim() !== ''), ...parsedAddresses]
        }));
        
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      },
      header: false,
      skipEmptyLines: true
    });
  };

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (c.addresses && c.addresses.some((a: string) => a.toLowerCase().includes(searchTerm.toLowerCase())))
  );

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/" className="p-2 -ml-2 text-slate-500 hover:text-slate-900">
            <ChevronLeft className="w-6 h-6" />
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Customers</h1>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="bg-brand-navy text-white px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 hover:bg-brand-deep transition-all active:scale-95 shadow-md"
        >
          <Plus className="w-4 h-4" />
          Add New
        </button>
      </header>

      <MetricGraph 
        title="Total Customers"
        data={historyData.customers}
        color="bg-brand-navy"
        timePeriod={timePeriod}
        setTimePeriod={setTimePeriod}
        totalValue={stats.customers}
      />

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search customers..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-white border border-slate-200 rounded-2xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
        />
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-brand-navy"></div>
        </div>
      ) : filteredCustomers.length > 0 ? (
        <div className="grid gap-4">
          {filteredCustomers.map((customer) => (
            <Link
              key={customer.id}
              to={`/customers/${customer.id}`}
              className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-brand-navy/20 transition-all group"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-brand-navy/5 rounded-full flex items-center justify-center text-brand-navy font-bold text-lg">
                  {customer.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 group-hover:text-brand-navy transition-colors">
                      {customer.name}
                    </h3>
                    {(customer.status || 'active') === 'paused' && (
                      <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest flex items-center gap-1">
                        <PauseCircle className="w-2 h-2" /> Paused
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {customer.phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {(customer.serviceAddresses?.[0] || customer.addresses?.[0])?.split(',')[0] || 'No address'}
                      {(customer.serviceAddresses?.length || customer.addresses?.length) > 1 && ` (+${(customer.serviceAddresses?.length || customer.addresses?.length) - 1} more)`}
                    </span>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        navigate(`/portal/${customer.id}`);
                      }}
                      className="flex items-center gap-1 text-brand-navy hover:text-brand-deep font-bold ml-2 bg-brand-navy/5 px-2 py-0.5 rounded-lg transition-colors"
                    >
                      <Zap className="w-3 h-3 fill-brand-navy" />
                      Portal
                    </button>
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-brand-navy transition-colors" />
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-slate-200 text-center space-y-4">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
            <User className="w-8 h-8 text-slate-300" />
          </div>
          <p className="text-slate-500 font-medium">No customers found.</p>
          <button
            onClick={() => setIsAdding(true)}
            className="text-brand-navy font-bold hover:underline"
          >
            Add your first customer
          </button>
        </div>
      )}

      {isAdding && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-t-3xl md:rounded-3xl p-6 space-y-6 shadow-2xl animate-in slide-in-from-bottom duration-300 my-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">New Customer</h2>
              <button
                onClick={() => setIsAdding(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-6 h-6 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleAddCustomer} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Full Name</label>
                <input
                  required
                  type="text"
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                  placeholder="John Doe"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email</label>
                  <input
                    required
                    type="email"
                    value={newCustomer.email}
                    onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                    placeholder="john@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Phone</label>
                  <input
                    required
                    type="tel"
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                    placeholder="(555) 000-0000"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Billing Address</label>
                <div className="space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer group">
                    <div 
                      onClick={() => setBillingSameAsService(!billingSameAsService)}
                      className={cn(
                        "w-5 h-5 rounded border transition-all flex items-center justify-center",
                        billingSameAsService ? "bg-brand-navy border-brand-navy" : "bg-white border-slate-300 group-hover:border-brand-navy"
                      )}
                    >
                      {billingSameAsService && <Check className="w-3 h-3 text-white" />}
                    </div>
                    <span className="text-sm font-medium text-slate-700">Same as Service Address</span>
                  </label>
                  
                  {!billingSameAsService && (
                    <input
                      required
                      type="text"
                      value={newCustomer.billingAddress}
                      onChange={(e) => setNewCustomer({ ...newCustomer, billingAddress: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all animate-in fade-in slide-in-from-top-1 duration-200"
                      placeholder="123 Billing St, City, State"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Service Addresses</label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-bold text-brand-navy flex items-center gap-1 hover:underline"
                    >
                      <Upload className="w-3 h-3" />
                      Import CSV
                    </button>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleCsvUpload}
                      accept=".csv"
                      className="hidden"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  {newCustomer.serviceAddresses.map((address, index) => (
                    <div key={index} className="flex gap-2">
                      <input
                        required={index === 0}
                        type="text"
                        value={address}
                        onChange={(e) => handleAddressChange(index, e.target.value)}
                        className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                        placeholder="123 Service St, City, State"
                      />
                      {newCustomer.serviceAddresses.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAddressField(index)}
                          className="p-3 text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                
                <button
                  type="button"
                  onClick={handleAddAddressField}
                  className="w-full py-2 border-2 border-dashed border-slate-200 rounded-xl text-slate-400 text-sm font-bold hover:border-brand-navy hover:text-brand-navy transition-all flex items-center justify-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Add Another Address
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Notes</label>
                <textarea
                  value={newCustomer.notes}
                  onChange={(e) => setNewCustomer({ ...newCustomer, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all h-24 resize-none"
                  placeholder="Any special instructions..."
                />
              </div>

              <div className="flex items-center justify-between p-4 bg-brand-navy/5 rounded-2xl border border-brand-navy/10">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white rounded-xl shadow-sm">
                    <Mail className="w-5 h-5 text-brand-navy" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-brand-navy">Email Reminders</h4>
                    <p className="text-[10px] text-brand-navy/70 font-medium">Send automated email 24h before service</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNewCustomer({ ...newCustomer, sendReminders: !newCustomer.sendReminders })}
                  className={cn(
                    "w-12 h-6 rounded-full p-1 transition-all duration-300",
                    newCustomer.sendReminders ? "bg-brand-navy" : "bg-slate-300"
                  )}
                >
                  <div className={cn(
                    "w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-300",
                    newCustomer.sendReminders ? "translate-x-6" : "translate-x-0"
                  )} />
                </button>
              </div>

              <button
                type="submit"
                className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg"
              >
                Create Customer
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
