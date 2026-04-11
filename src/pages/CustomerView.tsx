import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Calendar, Clock, MapPin, AlertCircle, Loader2, Download, FileText } from 'lucide-react';
import { db, collection, query, where, onSnapshot, doc, getDoc } from '../firebase';
import { format, parseISO } from 'date-fns';
import { jsPDF } from 'jspdf';
import { cn } from '../lib/utils';

export const CustomerView: React.FC = () => {
  const { jobId } = useParams();
  const [job, setJob] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [businessInfo, setBusinessInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [generatingId, setGeneratingId] = useState<string | null>(null);

  useEffect(() => {
    if (!jobId) return;

    const unsubscribeJob = onSnapshot(doc(db, 'jobs', jobId), async (snapshot) => {
      try {
        if (!snapshot.exists()) {
          setLoading(false);
          return;
        }
        const jobData = { id: snapshot.id, ...snapshot.data() } as any;
        setJob(jobData);

        // Fetch business info
        if (jobData.ownerId) {
          const userSnap = await getDoc(doc(db, 'users', jobData.ownerId));
          if (userSnap.exists()) {
            setBusinessInfo(userSnap.data());
          }
        }

        const customerSnap = await getDoc(doc(db, 'customers', jobData.customerId));
        if (customerSnap.exists()) {
          setCustomer(customerSnap.data());
        }

        setLoading(false);
      } catch (error) {
        console.error("Error processing job data:", error);
        setLoading(false);
      }
    }, (error) => {
      console.error("Error fetching job:", error);
      setLoading(false);
    });

    const qPhotos = query(collection(db, 'photos'), where('jobId', '==', jobId));
    const unsubscribePhotos = onSnapshot(qPhotos, (snapshot) => {
      setPhotos(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error("Error fetching photos:", error);
    });

    const qInvoices = query(collection(db, 'invoices'), where('jobId', '==', jobId));
    const unsubscribeInvoices = onSnapshot(qInvoices, (snapshot) => {
      setInvoices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error("Error fetching invoices:", error);
    });

    return () => {
      unsubscribeJob();
      unsubscribePhotos();
      unsubscribeInvoices();
    };
  }, [jobId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Job Not Found</h1>
        <p className="text-slate-500 font-medium mt-2 max-w-xs">The link you followed may be invalid or the job has been removed.</p>
      </div>
    );
  }

  const tags = ['front', 'back', 'side', 'other'];
  const photosByTag = tags.reduce((acc, tag) => {
    acc[tag] = {
      before: photos.find(p => p.tag === tag && p.type === 'before'),
      after: photos.find(p => p.tag === tag && p.type === 'after')
    };
    return acc;
  }, {} as any);

  const urgentPhotos = photos.filter(p => p.isUrgent);

  const generatePDF = async (invoice: any) => {
    setGeneratingId(invoice.id);
    try {
      const doc = new jsPDF();
      const margin = 20;
      let y = margin;

      // Add Logo if exists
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
            doc.addImage(img, 'PNG', 190 - logoWidth, margin - 5, logoWidth, logoHeight);
          }
        } catch (error) {
          console.error('Error adding logo to PDF:', error);
        }
      }

      // Header
      doc.setFontSize(24);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 14, 71); // Brand Navy
      doc.text(businessInfo?.businessName || 'HomeServicesIT', margin, y);
      y += 10;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100);
      doc.text(businessInfo?.businessAddress || '123 Service Lane', margin, y);
      y += 5;
      doc.text(businessInfo?.businessPhone || '(555) 000-0000', margin, y);
      y += 15;

      // Invoice Info
      doc.setFontSize(18);
      doc.setTextColor(0);
      doc.setFont('helvetica', 'bold');
      doc.text(`INVOICE #${invoice.invoiceNumber}`, margin, y);
      y += 10;

      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text(`Service Date: ${format(parseISO(invoice.date), 'MMMM d, yyyy')}`, margin, y);
      y += 20;

      // Customer Info
      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('BILL TO:', margin, y);
      y += 7;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(customer?.name || 'Customer Name', margin, y);
      y += 5;
      
      const billingAddr = customer?.billingAddress || customer?.addresses?.[0] || customer?.address;
      if (billingAddr) {
        doc.text(billingAddr, margin, y);
        y += 5;
      }
      
      if (customer?.phone) {
        doc.text(customer.phone, margin, y);
        y += 5;
      }
      y += 10;

      // Table Header
      doc.setFillColor(240, 240, 240);
      doc.rect(margin, y, 170, 10, 'F');
      doc.setFont('helvetica', 'bold');
      doc.text('Description', margin + 5, y + 7);
      doc.text('Amount', margin + 140, y + 7);
      y += 15;

      // Table Body
      doc.setFont('helvetica', 'normal');
      doc.text('Home Service', margin + 5, y);
      doc.text(`$${invoice.amount.toFixed(2)}`, margin + 140, y);
      y += 5;
      
      doc.setFontSize(8);
      doc.setTextColor(100);
      const serviceAddresses = invoice.addresses || [invoice.address];
      const serviceText = `Service Addresses: ${serviceAddresses.filter(Boolean).join(', ')}`;
      const splitText = doc.splitTextToSize(serviceText, 130);
      doc.text(splitText, margin + 5, y);
      y += (splitText.length * 4) + 5;
      
      doc.setFontSize(10);
      doc.setTextColor(0);

      // Total
      doc.setDrawColor(200);
      doc.line(margin, y, 190, y);
      y += 10;
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('TOTAL DUE:', margin + 100, y);
      doc.text(`$${invoice.amount.toFixed(2)}`, margin + 140, y);
      y += 30;

      // Footer
      doc.setFontSize(10);
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(150);
      doc.text('Thank you for your business!', 105, y, { align: 'center' });

      doc.save(`Invoice_${invoice.invoiceNumber}.pdf`);
    } catch (error) {
      console.error('Error generating PDF:', error);
    } finally {
      setGeneratingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Hero Header */}
      <div className="bg-brand-navy text-white p-8 pt-12 rounded-b-[3rem] shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl" />
        <div className="relative z-10 space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center overflow-hidden">
                {businessInfo?.businessLogoUrl ? (
                  <img src={businessInfo.businessLogoUrl} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full bg-brand-navy flex items-center justify-center">
                    <FileText className="w-4 h-4 text-white" />
                  </div>
                )}
              </div>
              <h1 className="text-xl font-black tracking-tight uppercase">
                {businessInfo?.businessName || 'HomeServicesIT'}
              </h1>
            </div>
            <div className="bg-white/20 backdrop-blur-md px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border border-white/30">
              {job.status}
            </div>
          </div>
          
          <div className="space-y-2">
            <h2 className="text-xl font-bold">{customer?.name}</h2>
            <div className="flex flex-col gap-1 text-slate-200 text-sm">
              {(job?.addresses || [job?.address || customer?.address]).map((addr: string, idx: number) => (
                <div key={idx} className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>{addr}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/20">
            <div className="flex items-center gap-2 text-sm text-slate-200">
              <Calendar className="w-4 h-4" />
              <span>Service Date: {format(parseISO(job.date), 'MMM d, yyyy')}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-200">
              <Clock className="w-4 h-4" />
              {job.timeWindowStart} - {job.timeWindowEnd}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-xl mx-auto p-4 -mt-6 space-y-8 relative z-10">
        {/* Urgent Issues */}
        {(urgentPhotos.length > 0 || job.urgentNotes) && (
          <section className="bg-red-50 p-6 rounded-3xl border border-red-100 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertCircle className="w-6 h-6" />
              <h3 className="text-lg font-bold">Urgent Issues</h3>
            </div>
            {job.urgentNotes && (
              <p className="text-red-800 text-sm leading-relaxed whitespace-pre-wrap bg-white/50 p-4 rounded-2xl border border-red-200">
                {job.urgentNotes}
              </p>
            )}
            {urgentPhotos.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                {urgentPhotos.map((photo) => (
                  <div key={photo.id} className="aspect-square rounded-2xl overflow-hidden border-2 border-red-200 shadow-sm">
                    <img src={photo.imageUrl} alt="Urgent Issue" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Invoices */}
        {invoices.length > 0 && (
          <section className="bg-white p-6 rounded-[32px] border border-slate-100 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-slate-900">
              <FileText className="w-6 h-6 text-brand-navy" />
              <h3 className="text-lg font-bold">Service Invoices</h3>
            </div>
            <div className="space-y-3">
              {invoices.map((invoice) => (
                <div key={invoice.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div>
                    <div className="text-sm font-bold text-slate-900">Invoice #{invoice.invoiceNumber}</div>
                    <div className="text-xs text-slate-500">{format(parseISO(invoice.date), 'MMM d, yyyy')}</div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-lg font-black text-slate-900">${invoice.amount.toFixed(2)}</div>
                    <button
                      onClick={() => generatePDF(invoice)}
                      disabled={generatingId === invoice.id}
                      className="p-3 bg-brand-navy text-white rounded-xl hover:bg-brand-deep transition-all disabled:opacity-50 shadow-lg shadow-brand-navy/20"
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
              ))}
            </div>
          </section>
        )}

        {/* Before vs After */}
        <section className="space-y-6">
          <h3 className="text-xl font-black text-slate-900 px-2">Service Results</h3>
          <div className="space-y-8">
            {tags.map((tag) => {
              const { before, after } = photosByTag[tag];
              if (!before && !after) return null;

              return (
                <div key={tag} className="space-y-3">
                  <div className="flex items-center gap-2 px-2">
                    <div className="w-1.5 h-6 bg-brand-navy rounded-full" />
                    <h4 className="text-sm font-black uppercase tracking-widest text-slate-400">{tag} View</h4>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="aspect-square rounded-3xl overflow-hidden bg-white shadow-sm border border-slate-100 relative group">
                        {before ? (
                          <img src={before.imageUrl} alt="Before" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-2">
                            <AlertCircle className="w-6 h-6" />
                            <span className="text-[10px] font-bold uppercase">No Photo</span>
                          </div>
                        )}
                        <div className="absolute top-3 left-3 bg-black/40 backdrop-blur-md text-white text-[8px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-white/20">
                          Before
                        </div>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="aspect-square rounded-3xl overflow-hidden bg-white shadow-sm border border-slate-100 relative group">
                        {after ? (
                          <img src={after.imageUrl} alt="After" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-300 gap-2">
                            <AlertCircle className="w-6 h-6" />
                            <span className="text-[10px] font-bold uppercase">No Photo</span>
                          </div>
                        )}
                        <div className="absolute top-3 left-3 bg-brand-navy/80 backdrop-blur-md text-white text-[8px] font-black uppercase tracking-widest px-3 py-1 rounded-full border border-white/20">
                          After
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="pt-12 pb-8 text-center space-y-6">
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-lg border border-slate-100 overflow-hidden">
              {businessInfo?.businessLogoUrl ? (
                <img src={businessInfo.businessLogoUrl} alt="Logo" className="w-full h-full object-contain p-2" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-full h-full bg-brand-navy flex items-center justify-center">
                  <FileText className="w-8 h-8 text-white" />
                </div>
              )}
            </div>
            <h4 className="text-lg font-black text-slate-900">Service Completed!</h4>
            <p className="text-sm text-slate-500 font-medium max-w-xs mx-auto">Thank you for choosing {businessInfo?.businessName || 'HomeServicesIT'}. We appreciate your business!</p>
          </div>
          <div className="pt-8 border-t border-slate-200">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">&copy; 2026 HomeServicesIT. All rights reserved.</p>
          </div>
        </footer>
      </div>
    </div>
  );
};
