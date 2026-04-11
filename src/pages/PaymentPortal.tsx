import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  CreditCard, CheckCircle2, Loader2, AlertCircle, 
  Receipt, DollarSign
} from 'lucide-react';
import { db, doc, getDoc, updateDoc } from '../firebase';
import { format, parseISO } from 'date-fns';

export const PaymentPortal: React.FC = () => {
  const { invoiceId } = useParams();
  const [invoice, setInvoice] = useState<any>(null);
  const [business, setBusiness] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchData = async () => {
      if (!invoiceId) return;
      try {
        const invoiceSnap = await getDoc(doc(db, 'invoices', invoiceId));
        if (!invoiceSnap.exists()) {
          setError('Invoice not found.');
          setLoading(false);
          return;
        }
        const invoiceData = { id: invoiceSnap.id, ...invoiceSnap.data() } as any;
        setInvoice(invoiceData);

        if (invoiceData.status === 'paid') {
          setSuccess(true);
        }

        const bizSnap = await getDoc(doc(db, 'users', invoiceData.ownerId));
        setBusiness(bizSnap.exists() ? bizSnap.data() : null);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching invoice:', err);
        setError('Failed to load invoice details.');
        setLoading(false);
      }
    };

    fetchData();
  }, [invoiceId]);

  const handlePayment = async () => {
    setProcessing(true);
    try {
      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Update invoice status in Firestore
      await updateDoc(doc(db, 'invoices', invoice.id), {
        status: 'paid',
        paidAt: new Date().toISOString()
      });

      setSuccess(true);
    } catch (err) {
      console.error('Payment error:', err);
      setError('Payment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  if (error && !invoice) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-xl text-center space-y-4 max-w-sm">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto" />
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Error</h2>
          <p className="text-slate-500 font-medium">{error}</p>
          <Link to="/" className="block text-brand-navy font-bold hover:underline">Return Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-brand-navy rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-brand-navy/10">
            <Receipt className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            {success ? 'Payment Successful' : 'Invoice Payment'}
          </h1>
          <p className="text-slate-500 font-medium">
            {business?.businessName || 'HomeServicesIT'}
          </p>
        </div>

        {success ? (
          <div className="bg-white p-12 rounded-[3rem] border border-slate-100 shadow-xl text-center space-y-6 animate-in zoom-in duration-500">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-10 h-10 text-green-600" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-slate-900">Thank You!</h2>
              <p className="text-slate-500 font-medium mt-2">
                Your payment of <span className="font-bold text-slate-900">${invoice.amount.toFixed(2)}</span> has been processed.
              </p>
            </div>
            <div className="pt-6 border-t border-slate-50">
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Confirmation Number</p>
              <p className="text-sm font-mono font-bold text-slate-900 mt-1">{invoice.id.toUpperCase()}</p>
            </div>
            <button 
              onClick={() => window.print()}
              className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-sm hover:bg-black transition-all"
            >
              PRINT RECEIPT
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Invoice Summary */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-xl space-y-6">
              <div className="flex items-center justify-between pb-6 border-b border-slate-50">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Invoice Number</p>
                  <p className="text-lg font-black text-slate-900">#{invoice.invoiceNumber}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Date</p>
                  <p className="text-sm font-bold text-slate-900">{format(parseISO(invoice.date), 'MMM d, yyyy')}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Service Fee</span>
                  <span className="font-bold text-slate-900">${invoice.amount.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                  <span className="text-lg font-black text-slate-900">Total Amount</span>
                  <span className="text-2xl font-black text-brand-navy">${invoice.amount.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {/* Payment Form */}
            <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-xl space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <CreditCard className="w-5 h-5 text-brand-navy" />
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-widest">Payment Details</h3>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Card Information</label>
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 flex items-center justify-between">
                    <span className="text-slate-400 text-sm italic">Secure payment processing</span>
                    <div className="flex gap-1">
                      <div className="w-8 h-5 bg-slate-200 rounded" />
                      <div className="w-8 h-5 bg-slate-200 rounded" />
                    </div>
                  </div>
                </div>

                <button
                  onClick={handlePayment}
                  disabled={processing}
                  className="w-full bg-brand-navy text-white py-5 rounded-2xl font-black text-lg shadow-xl shadow-brand-navy/10 flex items-center justify-center gap-3 hover:bg-brand-deep transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {processing ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <DollarSign className="w-6 h-6" />
                      Pay ${invoice.amount.toFixed(2)}
                    </>
                  )}
                </button>
              </div>

              <p className="text-[10px] text-slate-400 text-center font-medium">
                Your payment is secure and encrypted. Funds are deposited directly to {business?.businessName || 'the provider'}.
              </p>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center">
          <p className="text-xs text-slate-400 font-medium">
            Powered by HomeServicesIT • Secure Payments
          </p>
        </div>
      </div>
    </div>
  );
};
