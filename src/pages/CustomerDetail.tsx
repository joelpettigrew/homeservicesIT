import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ChevronLeft, Phone, Mail, MapPin, Save, Trash2, Loader2, Calendar, FileText, AlertCircle, Plus, Upload, X, Map as MapIcon, Share2, CheckCircle2, PauseCircle, PlayCircle } from 'lucide-react';
import { MapComponent } from '../components/Map';
import { db, collection, query, where, onSnapshot, doc, getDoc, updateDoc, deleteDoc, getDocs } from '../firebase';
import { format, parseISO } from 'date-fns';
import { cn } from '../lib/utils';
import Papa from 'papaparse';

export const CustomerDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [customer, setCustomer] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showShareToast, setShowShareToast] = useState(false);
  const [showStatusConfirm, setShowStatusConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    const unsubscribeCustomer = onSnapshot(doc(db, 'customers', id), (snapshot) => {
      if (!snapshot.exists()) {
        navigate('/customers');
        return;
      }
      const data = snapshot.id ? { id: snapshot.id, ...snapshot.data() } as any : null;
      if (data) {
        if (!data.serviceAddresses) {
          data.serviceAddresses = data.addresses || (data.address ? [data.address] : []);
        }
        if (!data.billingAddress) {
          data.billingAddress = data.serviceAddresses[0] || '';
        }
      }
      setCustomer(data);
      setLoading(false);
    });

    const qJobs = query(collection(db, 'jobs'), where('customerId', '==', id));
    const unsubscribeJobs = onSnapshot(qJobs, (snapshot) => {
      setJobs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });

    return () => {
      unsubscribeCustomer();
      unsubscribeJobs();
    };
  }, [id, navigate]);

  const handleSharePortal = () => {
    const portalUrl = `${window.location.origin}/portal/${id}`;
    navigator.clipboard.writeText(portalUrl);
    setShowShareToast(true);
    setTimeout(() => setShowShareToast(false), 3000);
  };

  const toggleServiceStatus = async () => {
    if (!id || !customer) return;
    const newStatus = (customer.status || 'active') === 'active' ? 'paused' : 'active';
    
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'customers', id), {
        status: newStatus,
        statusChangedAt: now,
        updatedAt: now
      });
      setShowStatusConfirm(false);
    } catch (error) {
      console.error('Error toggling service status:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;

    const validServiceAddresses = customer.serviceAddresses.filter((a: string) => a.trim() !== '');
    if (validServiceAddresses.length === 0) {
      alert('Please add at least one service address.');
      return;
    }

    setSaving(true);
    try {
      const { id: _, ...updateData } = customer;
      await updateDoc(doc(db, 'customers', id), {
        ...updateData,
        serviceAddresses: validServiceAddresses,
        addresses: validServiceAddresses,
        updatedAt: new Date().toISOString()
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating customer:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;

    try {
      await deleteDoc(doc(db, 'customers', id));
      navigate('/customers');
    } catch (error) {
      console.error('Error deleting customer:', error);
    }
  };

  const handleAddAddressField = () => {
    setCustomer({ ...customer, serviceAddresses: [...(customer.serviceAddresses || []), ''] });
  };

  const handleRemoveAddressField = (index: number) => {
    const updated = [...customer.serviceAddresses];
    updated.splice(index, 1);
    setCustomer({ ...customer, serviceAddresses: updated });
  };

  const handleAddressChange = (index: number, value: string) => {
    const updated = [...customer.serviceAddresses];
    updated[index] = value;
    setCustomer({ ...customer, serviceAddresses: updated });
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
        
        setCustomer((prev: any) => ({
          ...prev,
          serviceAddresses: [...(prev.serviceAddresses || []).filter((a: string) => a.trim() !== ''), ...parsedAddresses]
        }));
        
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      },
      header: false,
      skipEmptyLines: true
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      <header className="flex items-center justify-between">
        <Link to="/customers" className="p-2 -ml-2 text-slate-500 hover:text-slate-900">
          <ChevronLeft className="w-6 h-6" />
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(`/jobs/new?customerId=${id}`)}
            className="bg-brand-navy text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md hover:bg-brand-deep transition-all active:scale-95 flex items-center gap-2"
          >
            <Calendar className="w-4 h-4" />
            Schedule Job
          </button>
          <button
            onClick={handleSharePortal}
            className="p-2 bg-white text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all active:scale-95 flex items-center gap-2 font-bold text-sm"
            title="Share Customer Portal Link"
          >
            <Share2 className="w-4 h-4" />
            Portal
          </button>
          <button
            onClick={() => setShowStatusConfirm(true)}
            disabled={saving}
            className={cn(
              "px-4 py-2 rounded-xl font-bold text-sm transition-all active:scale-95 flex items-center gap-2",
              (customer?.status || 'active') === 'active' 
                ? "bg-orange-50 text-orange-600 hover:bg-orange-100" 
                : "bg-brand-navy/10 text-brand-navy hover:bg-brand-navy/20"
            )}
          >
            {(customer?.status || 'active') === 'active' ? (
              <><PauseCircle className="w-4 h-4" /> Stop Servicing</>
            ) : (
              <><PlayCircle className="w-4 h-4" /> Resume Service</>
            )}
          </button>
          <button
            onClick={() => setIsEditing(!isEditing)}
            className={cn(
              "px-4 py-2 rounded-xl font-bold text-sm transition-all active:scale-95",
              isEditing ? "bg-slate-100 text-slate-600" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
            )}
          >
            {isEditing ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>
      </header>

      {showShareToast && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-6 py-3 rounded-2xl shadow-2xl z-50 flex items-center gap-3 animate-in slide-in-from-top duration-300">
          <CheckCircle2 className="w-5 h-5 text-brand-navy" />
          <span className="font-bold text-sm">Portal link copied to clipboard!</span>
        </div>
      )}

      {showStatusConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center",
                (customer?.status || 'active') === 'active' ? "bg-orange-50 text-orange-600" : "bg-brand-navy/10 text-brand-navy"
              )}>
                {(customer?.status || 'active') === 'active' ? <PauseCircle className="w-8 h-8" /> : <PlayCircle className="w-8 h-8" />}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {(customer?.status || 'active') === 'active' ? 'Stop Servicing?' : 'Resume Service?'}
                </h2>
                <p className="text-sm text-slate-500 mt-2">
                  {(customer?.status || 'active') === 'active' 
                    ? 'Are you sure you want to stop servicing this account? This will set the status to paused.' 
                    : 'Are you sure you want to resume servicing this account?'}
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowStatusConfirm(false)}
                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={toggleServiceStatus}
                disabled={saving}
                className={cn(
                  "flex-1 py-3 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2",
                  (customer?.status || 'active') === 'active' ? "bg-orange-600 hover:bg-orange-700" : "bg-brand-navy hover:bg-brand-deep"
                )}
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 bg-red-50 text-red-600 rounded-full flex items-center justify-center">
                <Trash2 className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">Delete Customer?</h2>
                <p className="text-sm text-slate-500 mt-2">
                  Are you sure you want to delete this customer? This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition-all"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {isEditing ? (
        <form onSubmit={handleUpdate} className="space-y-6 animate-in fade-in duration-300">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Full Name</label>
              <input
                required
                type="text"
                value={customer.name}
                onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email</label>
                <input
                  required
                  type="email"
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Phone</label>
                <input
                  required
                  type="tel"
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                />
              </div>
            </div>
            
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Billing Address</label>
                <input
                  required
                  type="text"
                  value={customer.billingAddress}
                  onChange={(e) => setCustomer({ ...customer, billingAddress: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                />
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
                {(customer.serviceAddresses || []).map((address: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <input
                      required={index === 0}
                      type="text"
                      value={address}
                      onChange={(e) => handleAddressChange(index, e.target.value)}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all"
                      placeholder="123 Service St, City, State"
                    />
                    {customer.serviceAddresses.length > 1 && (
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
                value={customer.notes}
                onChange={(e) => setCustomer({ ...customer, notes: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all h-32 resize-none"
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
                onClick={() => setCustomer({ ...customer, sendReminders: !customer.sendReminders })}
                className={cn(
                  "w-12 h-6 rounded-full p-1 transition-all duration-300",
                  customer.sendReminders ? "bg-brand-navy" : "bg-slate-300"
                )}
              >
                <div className={cn(
                  "w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-300",
                  customer.sendReminders ? "translate-x-6" : "translate-x-0"
                )} />
              </button>
            </div>
          </div>
          <div className="flex gap-4">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2"
            >
              {saving ? <Loader2 className="w-6 h-6 animate-spin" /> : <Save className="w-6 h-6" />}
              Save Changes
            </button>
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="p-4 bg-red-50 text-red-600 rounded-2xl hover:bg-red-100 transition-colors"
            >
              <Trash2 className="w-6 h-6" />
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-8 animate-in fade-in duration-300">
          <section className="space-y-4">
            <div className="flex items-center gap-3 px-2">
              <div className="p-2 bg-brand-navy/5 rounded-xl">
                <MapIcon className="w-5 h-5 text-brand-navy" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Service Locations</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">All service addresses for this customer</p>
              </div>
            </div>
            
            <div className="overflow-hidden rounded-3xl border border-slate-100 shadow-sm">
              <MapComponent 
                pins={(customer.serviceAddresses || []).map((addr: string, idx: number) => ({
                  id: `addr-${idx}`,
                  address: addr,
                  title: `Service Location ${idx + 1}`,
                  description: 'Service Address'
                }))}
                zoom={14}
              />
            </div>
          </section>

          <section className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col items-center text-center gap-4">
            <div className="w-24 h-24 bg-brand-navy/5 rounded-full flex items-center justify-center text-brand-navy font-bold text-4xl shadow-sm relative">
              {customer.name.charAt(0).toUpperCase()}
              {(customer.status || 'active') === 'paused' && (
                <div className="absolute -bottom-1 -right-1 bg-orange-500 text-white p-1.5 rounded-full border-4 border-white shadow-lg" title="Service Paused">
                  <PauseCircle className="w-4 h-4" />
                </div>
              )}
            </div>
            <div>
              <div className="flex items-center justify-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{customer.name}</h1>
                {(customer.status || 'active') === 'paused' && (
                  <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                    Paused
                  </span>
                )}
              </div>
              <div className="mt-2 space-y-2">
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center justify-center gap-2">
                  <span>Billing Address</span>
                  <div className="h-px flex-1 bg-slate-100"></div>
                </div>
                <p className="text-slate-900 text-sm flex items-center justify-center gap-1 font-medium">
                  <MapPin className="w-3 h-3 text-brand-navy" />
                  {customer.billingAddress}
                </p>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center justify-center gap-2 pt-2">
                  <span>Service Addresses</span>
                  <div className="h-px flex-1 bg-slate-100"></div>
                </div>
                {(customer.serviceAddresses || []).map((addr: string, idx: number) => (
                  <p key={idx} className="text-slate-500 text-sm flex items-center justify-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {addr}
                  </p>
                ))}
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <a href={`tel:${customer.phone}`} className="p-3 bg-brand-navy/5 text-brand-navy rounded-2xl hover:bg-brand-navy/10 transition-colors">
                <Phone className="w-6 h-6" />
              </a>
              <a href={`mailto:${customer.email}`} className="p-3 bg-brand-purple/5 text-brand-purple rounded-2xl hover:bg-brand-purple/10 transition-colors">
                <Mail className="w-6 h-6" />
              </a>
            </div>
          </section>

          {customer.notes && (
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest px-2">Notes</h3>
              <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm text-slate-600 text-sm leading-relaxed">
                {customer.notes}
              </div>
            </section>
          )}

          <section className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={cn(
                "p-2 rounded-xl",
                customer.sendReminders ? "bg-green-50 text-green-600" : "bg-slate-50 text-slate-400"
              )}>
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Email Reminders</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  {customer.sendReminders ? 'Active: 24h before service' : 'Inactive'}
                </p>
              </div>
            </div>
            {customer.sendReminders && (
              <div className="bg-green-100 text-green-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                Enabled
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Service History</h3>
              <Link to="/schedule" className="text-brand-navy text-xs font-bold hover:underline">Schedule New</Link>
            </div>
            {jobs.length > 0 ? (
              <div className="space-y-3">
                {jobs.sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime()).map((job) => (
                  <Link
                    key={job.id}
                    to={`/jobs/${job.id}`}
                    className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex items-center justify-between hover:border-brand-navy/20 transition-all group"
                  >
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center",
                        job.status === 'completed' ? "bg-green-50 text-green-600" : "bg-brand-navy/5 text-brand-navy"
                      )}>
                        {job.status === 'completed' ? <FileText className="w-5 h-5" /> : <Calendar className="w-5 h-5" />}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 group-hover:text-brand-navy transition-colors">
                          {format(parseISO(job.date), 'MMMM d, yyyy')}
                        </h4>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          {job.status} • {((job.addresses && job.addresses[0]) || job.address)?.split(',')[0] || 'No address'}
                          {job.addresses?.length > 1 && ` (+${job.addresses.length - 1})`}
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-5 h-5 text-slate-300 group-hover:text-brand-navy transition-colors rotate-180" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="bg-white p-8 rounded-3xl border border-dashed border-slate-200 text-center">
                <p className="text-slate-400 text-xs">No service history yet.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
