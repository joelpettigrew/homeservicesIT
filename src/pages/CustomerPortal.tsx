import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { db, doc, getDoc, collection, query, where, getDocs } from '../firebase';
import { format, parseISO } from 'date-fns';
import { Building, Calendar, MapPin, Camera, Lock, ArrowRight, Loader2, CheckCircle2, FileText, CreditCard, AlertCircle, Navigation } from 'lucide-react';
import { cn } from '../lib/utils';
import { PaymentModal } from '../components/PaymentModal';

export const CustomerPortal: React.FC = () => {
  const { customerId } = useParams();
  const [customer, setCustomer] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Payment state
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);

  useEffect(() => {
    const fetchCustomer = async () => {
      if (!customerId) return;
      try {
        const docRef = doc(db, 'customers', customerId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          setCustomer({ id: snap.id, ...snap.data() });
        } else {
          setError('Portal not found.');
        }
      } catch (err) {
        console.error('Error fetching customer:', err);
        setError('Failed to load portal.');
      } finally {
        setLoading(false);
      }
    };

    fetchCustomer();
  }, [customerId]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    const firstName = customer.name.split(' ')[0].toLowerCase();
    if (password.toLowerCase() === firstName) {
      setIsAuthenticated(true);
      fetchJobs();
      fetchInvoices();
      fetchBusinessInfo();
    } else {
      setError('Incorrect password. Hint: Your first name.');
    }
  };

  const fetchBusinessInfo = async () => {
    if (!customer?.ownerId) return;
    try {
      const snap = await getDoc(doc(db, 'users', customer.ownerId));
      if (snap.exists()) {
        setBusinessInfo(snap.data());
      }
    } catch (err) {
      console.error('Error fetching business info:', err);
    }
  };

  const fetchInvoices = async () => {
    if (!customerId) return;
    try {
      const q = query(
        collection(db, 'invoices'),
        where('customerId', '==', customerId),
        where('status', '==', 'unpaid')
      );
      const snap = await getDocs(q);
      setInvoices(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    } catch (err) {
      console.error('Error fetching invoices:', err);
    }
  };

  const fetchJobs = async () => {
    if (!customerId) return;
    try {
      const q = query(
        collection(db, 'jobs'),
        where('customerId', '==', customerId)
      );
      const snap = await getDocs(q);
      const jobsData = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      // Fetch photos for these jobs
      const jobsWithPhotos = await Promise.all(jobsData.map(async (job: any) => {
        const photosQ = query(collection(db, 'photos'), where('jobId', '==', job.id));
        const photosSnap = await getDocs(photosQ);
        const photos = photosSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        return { ...job, photos };
      }));

      setJobs(jobsWithPhotos.sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime()));
    } catch (err) {
      console.error('Error fetching jobs:', err);
    }
  };

  const handlePaymentSuccess = async () => {
    if (!paymentInvoice) return;
    try {
      const { updateDoc, doc } = await import('../firebase');
      await updateDoc(doc(db, 'invoices', paymentInvoice.id), {
        status: 'paid',
        paidAt: new Date().toISOString(),
        paymentMethod: 'stripe_cc'
      });
      setPaymentInvoice(null);
      fetchInvoices(); // Refresh invoices
    } catch (error) {
      console.error('Error updating invoice after payment:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  if (error && !customer) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 text-center space-y-4 max-w-sm">
          <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto">
            <Lock className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">{error}</h1>
          <p className="text-slate-500 font-medium text-sm">Please contact your service provider if you believe this is an error.</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-brand-navy flex items-center justify-center p-6">
        <div className="bg-white w-full max-w-md rounded-[2.5rem] p-8 shadow-2xl space-y-8 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-slate-50 rounded-full translate-x-1/2 -translate-y-1/2 blur-2xl" />
          
          <div className="text-center space-y-2 relative z-10">
            <div className="w-16 h-16 bg-brand-navy rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-brand-navy/20 mb-4">
              <Building className="text-white w-8 h-8" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Customer Portal</h1>
            <p className="text-slate-500 font-medium text-sm">Enter your first name to access your service history.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 relative z-10">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your first name"
                className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-4 focus:ring-brand-navy/10 focus:border-brand-navy transition-all text-center text-lg font-bold"
              />
            </div>
            {error && <p className="text-red-500 text-xs text-center font-bold">{error}</p>}
            <button
              type="submit"
              className="w-full bg-brand-navy text-white py-4 rounded-2xl font-black text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-xl shadow-brand-navy/10 flex items-center justify-center gap-2"
            >
              Access Portal <ArrowRight className="w-5 h-5" />
            </button>
          </form>
          
          <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            Secure access for {customer?.name}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-slate-100 sticky top-0 z-30">
        <div className="max-w-2xl mx-auto px-6 py-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-navy rounded-xl flex items-center justify-center shadow-lg shadow-brand-navy/10">
              <Building className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-900 tracking-tight">Service History</h1>
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Welcome, {customer.name.split(' ')[0]}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-8 space-y-8">
        {/* Welcome Card */}
        <section className="bg-brand-navy rounded-[2.5rem] p-8 text-white shadow-xl shadow-brand-navy/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full translate-x-1/2 -translate-y-1/2 blur-2xl" />
          <div className="relative z-10">
            <h2 className="text-3xl font-black tracking-tight mb-2">Your Home, <br/>Expertly Maintained.</h2>
            <p className="text-slate-200 text-sm font-medium opacity-90">View all your past services and photos below.</p>
          </div>
        </section>

        {/* Mileage Summary */}
        {jobs.some(j => j.miles) && (
          <section className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-brand-navy">
                <Navigation className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-slate-900">Service Mileage</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total distance to your property</p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-brand-navy">
                {jobs.reduce((acc, j) => acc + (j.miles || 0), 0).toFixed(1)}
              </span>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Miles</span>
            </div>
          </section>
        )}

        {/* Urgent Issues */}
        {jobs.filter(j => j.isUrgent).length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Urgent Issues</h3>
              <div className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                Attention
              </div>
            </div>
            
            <div className="space-y-4">
              {jobs.filter(j => j.isUrgent).map((job) => (
                <div key={job.id} className="bg-white p-6 rounded-[2rem] border border-red-100 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center",
                        job.isUrgentResolved ? "bg-green-50" : "bg-red-50"
                      )}>
                        <AlertCircle className={cn(
                          "w-6 h-6",
                          job.isUrgentResolved ? "text-green-600" : "text-red-600"
                        )} />
                      </div>
                      <div>
                        <h4 className="font-black text-slate-900">Issue from {format(parseISO(job.date), 'MMM d, yyyy')}</h4>
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full",
                            job.isUrgentResolved ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"
                          )}>
                            {job.isUrgentResolved ? 'Resolved' : 'Unresolved'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {job.urgentNotes && (
                    <div className="bg-slate-50 p-4 rounded-2xl text-sm text-slate-600 italic border border-slate-100">
                      "{job.urgentNotes}"
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Unpaid Invoices */}
        {invoices.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Unpaid Invoices</h3>
              <div className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                Action Required
              </div>
            </div>
            
            <div className="space-y-4">
              {invoices.map((invoice) => (
                <div key={invoice.id} className="bg-white p-6 rounded-[2rem] border border-orange-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-orange-50 rounded-2xl flex items-center justify-center">
                      <FileText className="w-6 h-6 text-orange-600" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900">Invoice #{invoice.invoiceNumber}</h4>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                        {format(parseISO(invoice.date), 'MMM d, yyyy')} • ${invoice.amount.toFixed(2)}
                      </p>
                    </div>
                  </div>
                  
                  {businessInfo?.allowCCPayments ? (
                    <button
                      onClick={() => setPaymentInvoice(invoice)}
                      className="bg-brand-navy text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-brand-deep transition-all flex items-center justify-center gap-2 shadow-lg shadow-brand-navy/10"
                    >
                      <CreditCard className="w-4 h-4" />
                      Pay Now
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium bg-slate-50 px-4 py-2 rounded-xl border border-slate-100">
                      <AlertCircle className="w-4 h-4" />
                      Please pay via cash or check
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* History List */}
        <section className="space-y-6">
          <h3 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em] px-2">Past Visits</h3>
          
          {jobs.filter(j => j.status === 'completed').length > 0 ? (
            <div className="space-y-6">
              {jobs.filter(j => j.status === 'completed').map((job) => (
                <div key={job.id} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                  <div className="p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center">
                          <CheckCircle2 className="w-6 h-6 text-brand-navy" />
                        </div>
                        <div>
                          <h4 className="font-black text-slate-900">{format(parseISO(job.date), 'MMMM d, yyyy')}</h4>
                          <div className="flex items-center gap-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                            <MapPin className="w-3 h-3" />
                            {job.address?.split(',')[0]}
                          </div>
                        </div>
                      </div>
                      <div className="bg-brand-navy/10 text-brand-navy px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">
                        Completed
                      </div>
                    </div>

                    {job.notes && (
                      <div className="bg-slate-50 p-4 rounded-2xl text-sm text-slate-600 italic">
                        "{job.notes}"
                      </div>
                    )}

                    {job.photos && job.photos.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <Camera className="w-3 h-3" />
                          Visit Photos
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          {job.photos.map((photo: any, idx: number) => (
                            <div key={idx} className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 border border-slate-50">
                              <img 
                                src={photo.imageUrl} 
                                alt={`Service photo ${idx + 1}`} 
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute top-2 left-2 flex flex-col gap-1">
                                <div className="bg-black/40 backdrop-blur-sm text-white text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full w-fit">
                                  {photo.tag}
                                </div>
                                {photo.address && job.addresses?.length > 1 && (
                                  <div className="bg-brand-navy/80 backdrop-blur-sm text-white text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full w-fit truncate max-w-[100px]">
                                    {photo.address.split(',')[0]}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white p-12 rounded-[2rem] border border-dashed border-slate-200 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
                <Calendar className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-slate-400 text-sm font-bold uppercase tracking-widest">No service history found.</p>
            </div>
          )}
        </section>
      </main>

      <footer className="text-center py-12 text-slate-400">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Building className="w-4 h-4 text-brand-navy" />
          <span className="text-xs font-black text-slate-900 tracking-tight uppercase">HomeServicesIT</span>
        </div>
        <p className="text-[10px] font-bold uppercase tracking-widest">Powered by HomeServicesIT</p>
      </footer>

      {paymentInvoice && businessInfo && (
        <PaymentModal
          isOpen={!!paymentInvoice}
          onClose={() => setPaymentInvoice(null)}
          onSuccess={handlePaymentSuccess}
          amount={paymentInvoice.amount}
          invoiceNumber={paymentInvoice.invoiceNumber}
          stripePublicKey={businessInfo.stripePublicKey}
          stripeSecretKey={businessInfo.stripeSecretKey}
        />
      )}
    </div>
  );
};
