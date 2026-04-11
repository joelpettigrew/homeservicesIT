import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Download, Check, Clock, AlertCircle, Search, ChevronRight, Loader2, Filter, Mail, Archive, Edit2, Save, X, CreditCard, ChevronLeft } from 'lucide-react';
import { db, auth, collection, query, where, onSnapshot, getDoc, doc, updateDoc, getDocs, writeBatch, handleFirestoreError, OperationType } from '../firebase';
import { format, parseISO } from 'date-fns';
import * as jspdf from 'jspdf';
import JSZip from 'jszip';
import { cn } from '../lib/utils';
import { PaymentModal } from '../components/PaymentModal';
import { useHistoryData } from '../hooks/useHistoryData';
import { MetricGraph } from '../components/MetricGraph';

export const Invoices: React.FC = () => {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [timePeriod, setTimePeriod] = useState('7d');
  const { historyData, stats } = useHistoryData(timePeriod);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [emailingId, setEmailingId] = useState<string | null>(null);
  const [zipping, setZipping] = useState(false);
  const [selectedInvoices, setSelectedInvoices] = useState<string[]>([]);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  
  // Editing state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<{ invoiceNumber: number; amount: number }>({ invoiceNumber: 0, amount: 0 });
  const [savingId, setSavingId] = useState<string | null>(null);

  // Payment state
  const [paymentInvoice, setPaymentInvoice] = useState<any | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState<{ type: 'paid' | 'send'; count: number } | null>(null);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchBusinessInfo = async () => {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists()) {
        setBusinessInfo(userSnap.data());
      }
    };

    const q = query(collection(db, 'invoices'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const data = await Promise.all(snapshot.docs.map(async (invoiceDoc) => {
        const invoice = { id: invoiceDoc.id, ...invoiceDoc.data() } as any;
        const customerSnap = await getDoc(doc(db, 'customers', invoice.customerId));
        const customer = customerSnap.data();
        return { ...invoice, customer };
      }));
      setInvoices(data);
      setLoading(false);
    }, (err) => {
      console.error('Error in invoices snapshot:', err);
      handleFirestoreError(err, OperationType.LIST, 'invoices');
      setLoading(false);
    });

    fetchBusinessInfo();
    return () => unsubscribe();
  }, []);

  const generatePDF = async (invoice: any, returnBase64 = false) => {
    if (!returnBase64) setGeneratingId(invoice.id);
    try {
      const pdfDoc = new (jspdf as any).jsPDF();
      const margin = 20;
      let y = margin;

      let jobData: any = null;
      if (invoice.jobId) {
        try {
          const jobSnap = await getDoc(doc(db, 'jobs', invoice.jobId));
          if (jobSnap.exists()) {
            jobData = jobSnap.data();
          }
        } catch (e) {
          console.error('Error fetching job details:', e);
        }
      }

      if (businessInfo?.businessLogoBase64 || businessInfo?.businessLogoUrl) {
        try {
          let base64 = businessInfo.businessLogoBase64;
          
          if (!base64 && businessInfo.businessLogoUrl) {
            const response = await fetch(businessInfo.businessLogoUrl);
            const blob = await response.blob();
            base64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          }

          if (base64) {
            const img = new Image();
            img.src = base64;
            await new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            });

            const logoWidth = 40;
            const logoHeight = img.height ? (img.height * logoWidth) / img.width : 20;
            pdfDoc.addImage(img, 'PNG', 190 - logoWidth, margin - 5, logoWidth, logoHeight);
          }
        } catch (error) {
          console.error('Error adding logo to PDF:', error);
        }
      }

      pdfDoc.setFontSize(24);
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.setTextColor(15, 14, 71); // brand-navy
      pdfDoc.text(businessInfo?.businessName || 'HomeServicesIT', margin, y);
      y += 10;

      pdfDoc.setFontSize(10);
      pdfDoc.setFont('helvetica', 'normal');
      pdfDoc.setTextColor(100);
      pdfDoc.text(businessInfo?.businessAddress || '123 Service Lane', margin, y);
      y += 5;
      pdfDoc.text(businessInfo?.businessPhone || '(555) 000-0000', margin, y);
      y += 15;

      pdfDoc.setFontSize(18);
      pdfDoc.setTextColor(0);
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.text(`INVOICE #${invoice.invoiceNumber}`, margin, y);
      y += 10;

      pdfDoc.setFontSize(10);
      pdfDoc.setFont('helvetica', 'normal');
      pdfDoc.text(`Service Date: ${format(parseISO(invoice.date), 'MMMM d, yyyy')}`, margin, y);
      y += 20;

      pdfDoc.setFontSize(12);
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.text('BILL TO:', margin, y);
      y += 7;
      pdfDoc.setFont('helvetica', 'normal');
      pdfDoc.setFontSize(10);
      pdfDoc.text(invoice.customer?.name || 'Customer Name', margin, y);
      y += 5;
      
      const billingAddr = invoice.customer?.billingAddress || invoice.customer?.serviceAddresses?.[0] || invoice.customer?.addresses?.[0] || invoice.customer?.address;
      if (billingAddr) {
        pdfDoc.text(billingAddr, margin, y);
        y += 5;
      }
      
      if (invoice.customer?.phone) {
        pdfDoc.text(invoice.customer.phone, margin, y);
        y += 5;
      }
      y += 10;

      pdfDoc.setFillColor(240, 240, 240);
      pdfDoc.rect(margin, y, 170, 10, 'F');
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.text('Description', margin + 5, y + 7);
      pdfDoc.text('Amount', margin + 140, y + 7);
      y += 15;

      pdfDoc.setFont('helvetica', 'normal');
      pdfDoc.text('Home Service', margin + 5, y);
      pdfDoc.text(`$${invoice.amount.toFixed(2)}`, margin + 140, y);
      y += 8;
      
      pdfDoc.setFontSize(8);
      pdfDoc.setTextColor(100);
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.text('Service Addresses:', margin + 5, y);
      y += 5;
      pdfDoc.setFont('helvetica', 'normal');
      const serviceAddresses = invoice.addresses || [invoice.address];
      serviceAddresses.filter(Boolean).forEach((addr: string) => {
        pdfDoc.text(`• ${addr}`, margin + 8, y);
        y += 4;
      });
      y += 5;
      
      pdfDoc.setFontSize(10);
      pdfDoc.setTextColor(0);

      pdfDoc.setDrawColor(200);
      pdfDoc.line(margin, y, 190, y);
      y += 10;
      pdfDoc.setFontSize(14);
      pdfDoc.setFont('helvetica', 'bold');
      pdfDoc.text('TOTAL DUE:', margin + 100, y);
      pdfDoc.text(`$${invoice.amount.toFixed(2)}`, margin + 140, y);
      y += 15;

      if (jobData?.isUrgent && jobData?.urgentNotes) {
        if (y > 250) {
          pdfDoc.addPage();
          y = margin;
        }
        pdfDoc.setFontSize(12);
        pdfDoc.setFont('helvetica', 'bold');
        pdfDoc.setTextColor(220, 38, 38); // Red-600
        pdfDoc.text('URGENT ISSUES / NOTES:', margin, y);
        y += 7;
        pdfDoc.setFontSize(10);
        pdfDoc.setFont('helvetica', 'normal');
        pdfDoc.setTextColor(0);
        const splitNotes = pdfDoc.splitTextToSize(jobData.urgentNotes, 170);
        pdfDoc.text(splitNotes, margin, y);
        y += (splitNotes.length * 5) + 10;
      } else {
        y += 5;
      }

      if (y > 260) {
        pdfDoc.addPage();
        y = margin;
      } else {
        y += 10;
      }

      pdfDoc.setFontSize(10);
      pdfDoc.setFont('helvetica', 'italic');
      pdfDoc.setTextColor(150);
      pdfDoc.text('Thank you for your business!', 105, y, { align: 'center' });
      y += 10;

      if (returnBase64) {
        return pdfDoc.output('datauristring');
      } else {
        pdfDoc.save(`Invoice_${invoice.invoiceNumber}.pdf`);
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    } finally {
      if (!returnBase64) setGeneratingId(null);
    }
  };

  const sendEmail = async (invoice: any) => {
    alert("Email functionality is not functioning during alpha testing.");
    return;
    setEmailingId(invoice.id);
    try {
      const pdfBase64 = await generatePDF(invoice, true);
      if (!pdfBase64) throw new Error('Failed to generate PDF');

      const strippedName = (businessInfo?.businessName || 'Business')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toLowerCase();
      const domain = window.location.hostname.replace('www.', '') || 'homeservicesit.com';
      const fromEmail = `${strippedName}@${domain}`;

      const response = await fetch('/api/send-invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: invoice.customer?.email,
          customerName: invoice.customer?.name,
          invoiceNumber: invoice.invoiceNumber,
          pdfBase64,
          fromEmail,
          fromName: businessInfo?.businessName,
          paymentUrl: businessInfo?.allowCCPayments ? `${window.location.origin}/pay/${invoice.id}` : null,
          businessContact: {
            name: businessInfo?.businessName,
            address: businessInfo?.businessAddress,
            phone: businessInfo?.businessPhone,
            email: businessInfo?.businessEmail
          }
        })
      });

      const result = await response.json();
      if (!response.ok) {
        const errorMsg = typeof result.error === 'object' ? (result.error.message || JSON.stringify(result.error)) : result.error;
        throw new Error(errorMsg || 'Failed to send email');
      }

      if (invoice.jobId) {
        try {
          await updateDoc(doc(db, 'jobs', invoice.jobId), {
            emailSentAt: new Date().toISOString(),
            lastEmailType: 'invoice'
          });
        } catch (err) {
          console.error('Error updating job with email confirmation:', err);
        }
      }

      alert(`Invoice #${invoice.invoiceNumber} emailed to ${invoice.customer?.email}`);
    } catch (error) {
      console.error('Error sending email:', error);
      alert('Error sending email: ' + (error as Error).message);
    } finally {
      setEmailingId(null);
    }
  };

  const exportToZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      
      for (const invoice of filteredInvoices) {
        const pdfBase64 = await generatePDF(invoice, true);
        if (pdfBase64) {
          const base64Data = pdfBase64.split(',')[1];
          zip.file(`Invoice_${invoice.invoiceNumber}.pdf`, base64Data, { base64: true });
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `Invoices_Export_${format(new Date(), 'yyyy-MM-dd')}.zip`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      console.error('Error zipping invoices:', error);
      alert('Error creating zip file');
    } finally {
      setZipping(false);
    }
  };

  const toggleStatus = async (invoiceId: string, currentStatus: string) => {
    try {
      const newStatus = currentStatus === 'paid' ? 'unpaid' : 'paid';
      await updateDoc(doc(db, 'invoices', invoiceId), {
        status: newStatus,
        paidAt: newStatus === 'paid' ? new Date().toISOString() : null
      });
    } catch (error) {
      console.error('Error toggling status:', error);
    }
  };

  const handleStartEdit = (invoice: any) => {
    setEditingId(invoice.id);
    setEditValues({
      invoiceNumber: invoice.invoiceNumber,
      amount: invoice.amount
    });
  };

  const handleSaveEdit = async (invoiceId: string) => {
    setSavingId(invoiceId);
    try {
      await updateDoc(doc(db, 'invoices', invoiceId), {
        invoiceNumber: Number(editValues.invoiceNumber),
        amount: Number(editValues.amount)
      });
      setEditingId(null);
    } catch (error) {
      console.error('Error saving invoice:', error);
      alert('Failed to save invoice changes.');
    } finally {
      setSavingId(null);
    }
  };

  const handlePaymentSuccess = async () => {
    if (!paymentInvoice) return;
    try {
      await updateDoc(doc(db, 'invoices', paymentInvoice.id), {
        status: 'paid',
        paidAt: new Date().toISOString(),
        paymentMethod: 'stripe_cc'
      });
      setPaymentInvoice(null);
    } catch (error) {
      console.error('Error updating invoice after payment:', error);
    }
  };

  const uniqueCustomers = Array.from(new Set(invoices.map(i => i.customerId)))
    .map(id => {
      const invoice = invoices.find(i => i.customerId === id);
      return { id, name: invoice?.customer?.name || 'Unknown' };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const filteredInvoices = invoices
    .filter(i => {
      const matchesSearch = i.customer?.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          i.invoiceNumber.toString().includes(searchTerm);
      const matchesStatus = statusFilter === 'all' || i.status === statusFilter;
      const matchesCustomer = customerFilter === 'all' || i.customerId === customerFilter;
      return matchesSearch && matchesStatus && matchesCustomer;
    })
    .sort((a, b) => b.invoiceNumber - a.invoiceNumber);

  const toggleSelectAll = () => {
    if (selectedInvoices.length === filteredInvoices.length) {
      setSelectedInvoices([]);
    } else {
      setSelectedInvoices(filteredInvoices.map(i => i.id));
    }
  };

  const toggleSelectInvoice = (id: string) => {
    setSelectedInvoices(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleBulkSend = async () => {
    if (selectedInvoices.length === 0) return;
    
    setBulkActionLoading(true);
    for (const id of selectedInvoices) {
      const invoice = invoices.find(i => i.id === id);
      if (invoice && invoice.customer?.email) {
        try {
          await sendEmail(invoice);
        } catch (err) {
          console.error(`Failed to send invoice ${invoice.invoiceNumber}:`, err);
        }
      }
    }

    setBulkActionLoading(false);
    setShowBulkConfirm(null);
    setSelectedInvoices([]);
  };

  const handleBulkMarkPaid = async () => {
    if (selectedInvoices.length === 0) return;

    setBulkActionLoading(true);
    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      
      selectedInvoices.forEach(id => {
        batch.update(doc(db, 'invoices', id), {
          status: 'paid',
          paidAt: now
        });
      });
      
      await batch.commit();
      setShowBulkConfirm(null);
      setSelectedInvoices([]);
    } catch (err) {
      console.error('Error in bulk mark paid:', err);
      alert('Failed to update invoices. Please try again.');
    } finally {
      setBulkActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/" className="p-2 -ml-2 text-slate-500 hover:text-slate-900">
            <ChevronLeft className="w-6 h-6" />
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
        </div>
        <div className="flex items-center gap-3">
          {selectedInvoices.length > 0 && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4">
              <button
                onClick={() => setShowBulkConfirm({ type: 'paid', count: selectedInvoices.length })}
                disabled={bulkActionLoading}
                className="bg-brand-navy/10 text-brand-navy px-4 py-2 rounded-xl text-xs font-bold hover:bg-brand-navy/20 transition-all flex items-center gap-2"
              >
                {bulkActionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Mark Paid ({selectedInvoices.length})
              </button>
              <button
                onClick={() => setShowBulkConfirm({ type: 'send', count: selectedInvoices.length })}
                disabled={bulkActionLoading}
                className="bg-brand-purple/10 text-brand-purple px-4 py-2 rounded-xl text-xs font-bold hover:bg-brand-purple/20 transition-all flex items-center gap-2"
              >
                {bulkActionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                Send Email ({selectedInvoices.length})
              </button>
            </div>
          )}
          <div className="bg-white px-3 py-1 rounded-full border border-slate-200 text-[10px] font-bold uppercase tracking-widest text-slate-500 shadow-sm">
            {invoices.length} Total
          </div>
        </div>
      </header>

      <MetricGraph 
        title="Unpaid Invoices"
        data={historyData.unpaid}
        color="bg-orange-600"
        timePeriod={timePeriod}
        setTimePeriod={setTimePeriod}
        totalValue={stats.unpaidInvoices}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search invoices..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-2xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
          />
        </div>
        
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full bg-white border border-slate-200 rounded-2xl py-3 pl-10 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm appearance-none text-sm"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </div>
          <div className="relative flex-1">
            <select
              value={customerFilter}
              onChange={(e) => setCustomerFilter(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-2xl py-3 px-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm appearance-none text-sm"
            >
              <option value="all">All Customers</option>
              {uniqueCustomers.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={exportToZip}
          disabled={filteredInvoices.length === 0 || zipping}
          className="flex items-center justify-center gap-2 bg-brand-navy text-white rounded-2xl py-3 px-6 font-bold hover:bg-brand-deep transition-all shadow-lg shadow-brand-navy/20 disabled:opacity-50 disabled:shadow-none"
        >
          {zipping ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Archive className="w-5 h-5" />
          )}
          Export PDFs ({filteredInvoices.length})
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center p-12">
          <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
        </div>
      ) : filteredInvoices.length > 0 ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-2">
            <input
              type="checkbox"
              checked={selectedInvoices.length === filteredInvoices.length && filteredInvoices.length > 0}
              onChange={toggleSelectAll}
              className="w-4 h-4 rounded border-slate-300 text-brand-navy focus:ring-brand-navy"
            />
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Select All</span>
          </div>
          <div className="grid gap-4">
            {filteredInvoices.map((invoice) => (
              <div
                key={invoice.id}
                className={cn(
                  "bg-white p-5 rounded-3xl border shadow-sm space-y-4 hover:border-brand-navy/20 transition-all group relative",
                  selectedInvoices.includes(invoice.id) ? "border-brand-navy ring-1 ring-brand-navy/20" : "border-slate-100"
                )}
              >
                <div className="absolute left-4 top-1/2 -translate-y-1/2">
                  <input
                    type="checkbox"
                    checked={selectedInvoices.includes(invoice.id)}
                    onChange={() => toggleSelectInvoice(invoice.id)}
                    className="w-4 h-4 rounded border-slate-300 text-brand-navy focus:ring-brand-navy"
                  />
                </div>
                <div className="pl-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm",
                        invoice.status === 'paid' ? "bg-green-50 text-green-600" : "bg-orange-50 text-orange-600"
                      )}>
                        <FileText className="w-6 h-6" />
                      </div>
                      <div>
                        {editingId === invoice.id ? (
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400">#</span>
                              <input
                                type="number"
                                value={editValues.invoiceNumber}
                                onChange={(e) => setEditValues({ ...editValues, invoiceNumber: parseInt(e.target.value) })}
                                className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
                              />
                            </div>
                            <p className="text-xs text-slate-500">
                              {invoice.customer?.name}
                            </p>
                          </div>
                        ) : (
                          <>
                            <h3 className="font-bold text-slate-900 group-hover:text-brand-navy transition-colors">
                              Invoice #{invoice.invoiceNumber}
                            </h3>
                            <p className="text-xs text-slate-500">
                              {invoice.customer?.name}
                              {invoice.addresses && invoice.addresses.length > 0 && (
                                <span className="ml-2 text-slate-400">
                                  • {invoice.addresses[0].split(',')[0]}
                                  {invoice.addresses.length > 1 && ` (+${invoice.addresses.length - 1})`}
                                </span>
                              )}
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      {editingId === invoice.id ? (
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-bold text-slate-400">$</span>
                            <input
                              type="number"
                              step="0.01"
                              value={editValues.amount}
                              onChange={(e) => setEditValues({ ...editValues, amount: parseFloat(e.target.value) })}
                              className="w-24 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleSaveEdit(invoice.id)}
                              disabled={savingId === invoice.id}
                              className="p-1.5 bg-brand-navy text-white rounded-lg hover:bg-brand-deep transition-colors disabled:opacity-50"
                            >
                              {savingId === invoice.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="p-1.5 bg-slate-100 text-slate-500 rounded-lg hover:bg-slate-200 transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="text-lg font-black text-slate-900">${invoice.amount.toFixed(2)}</div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleStartEdit(invoice)}
                              className="p-1 text-slate-300 hover:text-brand-purple transition-colors"
                              title="Edit Invoice"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => toggleStatus(invoice.id, invoice.status)}
                              className={cn(
                                "text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border transition-colors",
                                invoice.status === 'paid' 
                                  ? "bg-green-100 text-green-700 border-green-200" 
                                  : "bg-orange-100 text-orange-700 border-orange-200"
                              )}
                            >
                              {invoice.status}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-50">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      <Clock className="w-3 h-3" />
                      Service Date: {format(parseISO(invoice.date), 'MMM d, yyyy')}
                    </div>
                    <div className="flex items-center gap-2">
                      {businessInfo?.allowCCPayments && invoice.status === 'unpaid' && (
                        <button
                          onClick={() => setPaymentInvoice(invoice)}
                          className="flex items-center gap-1.5 bg-brand-purple/5 text-brand-purple px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-brand-purple/10 transition-all border border-brand-purple/10"
                        >
                          <CreditCard className="w-3 h-3" />
                          Process Payment
                        </button>
                      )}
                      <button
                        onClick={() => sendEmail(invoice)}
                        disabled={emailingId === invoice.id}
                        className="p-2 text-slate-400 hover:text-brand-navy hover:bg-brand-navy/5 rounded-xl transition-all disabled:opacity-50"
                        title="Email to Customer"
                      >
                        {emailingId === invoice.id ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Mail className="w-5 h-5" />
                        )}
                      </button>
                      <button
                        onClick={() => generatePDF(invoice)}
                        disabled={generatingId === invoice.id}
                        className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-all disabled:opacity-50"
                        title="Download PDF"
                      >
                        {generatingId === invoice.id ? (
                          <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                          <Download className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white p-12 rounded-3xl border border-dashed border-slate-200 text-center space-y-4">
          <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
            <FileText className="w-8 h-8 text-slate-300" />
          </div>
          <p className="text-slate-500 font-medium">No invoices found.</p>
        </div>
      )}

      {/* Bulk Action Confirm Modals */}
      {showBulkConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex flex-col items-center text-center gap-4">
              <div className={cn(
                "w-16 h-16 rounded-full flex items-center justify-center",
                showBulkConfirm.type === 'paid' ? "bg-green-50 text-green-600" : "bg-brand-purple/10 text-brand-purple"
              )}>
                {showBulkConfirm.type === 'paid' ? <Check className="w-8 h-8" /> : <Mail className="w-8 h-8" />}
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {showBulkConfirm.type === 'paid' ? 'Mark as Paid?' : 'Send Bulk Emails?'}
                </h2>
                <p className="text-sm text-slate-500 mt-2">
                  Are you sure you want to {showBulkConfirm.type === 'paid' ? 'mark' : 'send'} {showBulkConfirm.count} invoices?
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowBulkConfirm(null)}
                className="flex-1 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold text-sm hover:bg-slate-200 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={showBulkConfirm.type === 'paid' ? handleBulkMarkPaid : handleBulkSend}
                disabled={bulkActionLoading}
                className={cn(
                  "flex-1 py-3 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2",
                  showBulkConfirm.type === 'paid' ? "bg-green-600 hover:bg-green-700" : "bg-brand-purple hover:bg-brand-deep"
                )}
              >
                {bulkActionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentInvoice && (
        <PaymentModal
          isOpen={!!paymentInvoice}
          onClose={() => setPaymentInvoice(null)}
          onSuccess={handlePaymentSuccess}
          amount={paymentInvoice.amount}
          invoiceNumber={paymentInvoice.invoiceNumber}
          stripePublicKey={businessInfo?.stripePublicKey || ''}
          stripeSecretKey={businessInfo?.stripeSecretKey || ''}
        />
      )}
    </div>
  );
};
