import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Camera, Check, Clock, MapPin, Phone, AlertCircle, Trash2, Tag, ChevronLeft, Share2, FileText, Loader2, Calendar, X, Users } from 'lucide-react';
import { db, auth, storage, collection, query, where, onSnapshot, doc, getDoc, updateDoc, addDoc, deleteDoc, getDocs, writeBatch, runTransaction, handleFirestoreError, OperationType } from '../firebase';
import { ref, uploadBytes, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import { format, parseISO, startOfToday } from 'date-fns';
import imageCompression from 'browser-image-compression';
import { cn } from '../lib/utils';
import { useUsageLimits } from '../hooks/useUsageLimits';

export const JobDetail: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState<any>(null);
  const [customer, setCustomer] = useState<any>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [crews, setCrews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const { usage, LIMITS } = useUsageLimits();
  const [isEditing, setIsEditing] = useState(false);
  const [isCrew, setIsCrew] = useState(false);
  const [crewSession, setCrewSession] = useState<any>(null);
  const [editData, setEditData] = useState({
    date: '',
    timeWindowStart: '',
    timeWindowEnd: '',
    notes: '',
    crewId: 'owner'
  });
  const [urgentNotes, setUrgentNotes] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [isUrgentResolved, setIsUrgentResolved] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditSeriesModal, setShowEditSeriesModal] = useState(false);
  const [deleteSeries, setDeleteSeries] = useState(false);
  const [seriesData, setSeriesData] = useState({
    frequency: 'weekly' as 'weekly' | 'biweekly' | 'monthly',
    occurrences: 4
  });
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [invoiceConfig, setInvoiceConfig] = useState({
    number: '',
    amount: '50.00',
    splitInvoices: false
  });
  const [selectedAddress, setSelectedAddress] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    const fetchUser = async () => {
      const session = localStorage.getItem('crew_session');
      if (session) {
        const crewData = JSON.parse(session);
        setCrewSession(crewData);
        setIsCrew(true);
        const ownerSnap = await getDoc(doc(db, 'users', crewData.ownerId));
        if (ownerSnap.exists()) {
          const data = ownerSnap.data();
          setUserProfile(data);
          setInvoiceConfig(prev => ({
            ...prev,
            number: (data.nextInvoiceNumber || 1001).toString()
          }));
        }
      } else if (auth.currentUser) {
        const userSnap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (userSnap.exists()) {
          const data = userSnap.data();
          setUserProfile(data);
          setInvoiceConfig(prev => ({
            ...prev,
            number: (data.nextInvoiceNumber || 1001).toString()
          }));
        }
      }
    };
    fetchUser();

    const unsubscribeJob = onSnapshot(doc(db, 'jobs', id), async (snapshot) => {
      try {
        if (!snapshot.exists()) {
          navigate('/');
          return;
        }
        const jobData = { id: snapshot.id, ...snapshot.data() } as any;
        setJob(jobData);
        if (jobData.seriesId) {
          setSeriesData({
            frequency: jobData.frequency || 'weekly',
            occurrences: jobData.occurrences || 4
          });
        }
        if (jobData.addresses && jobData.addresses.length > 0 && !selectedAddress) {
          setSelectedAddress(jobData.addresses[0]);
        } else if (jobData.address && !selectedAddress) {
          setSelectedAddress(jobData.address);
        }
        setEditData({
          date: jobData.date,
          timeWindowStart: jobData.timeWindowStart,
          timeWindowEnd: jobData.timeWindowEnd,
          notes: jobData.notes || '',
          crewId: jobData.crewId || 'owner'
        });
        setUrgentNotes(jobData.urgentNotes || '');
        setIsUrgent(jobData.isUrgent || false);
        setIsUrgentResolved(jobData.isUrgentResolved || false);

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
      if (auth.currentUser) {
        handleFirestoreError(error, OperationType.GET, `jobs/${id}`);
      } else {
        console.warn('Permission denied on job listener during logout/session lapse');
      }
      setLoading(false);
    });

    const qPhotos = query(collection(db, 'photos'), where('jobId', '==', id));
    const unsubscribePhotos = onSnapshot(qPhotos, (snapshot) => {
      setPhotos(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      if (auth.currentUser) {
        handleFirestoreError(error, OperationType.LIST, 'photos');
      } else {
        console.warn('Permission denied on photos listener during logout/session lapse');
      }
    });

    const fetchCrews = async () => {
      if (auth.currentUser) {
        try {
          const crewsSnap = await getDocs(query(collection(db, 'crews'), where('ownerId', '==', auth.currentUser.uid)));
          setCrews(crewsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
        } catch (err) {
          console.error('Error fetching crews:', err);
        }
      }
    };
    fetchCrews();

    return () => {
      unsubscribeJob();
      unsubscribePhotos();
    };
  }, [id, navigate]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'before' | 'after') => {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    if (usage.isOverPhotoLimit) {
      alert(`You have reached your monthly limit of ${LIMITS.PHOTOS_PER_MONTH} photos. Please upgrade your plan.`);
      return;
    }

    setUploading(true);
    setUploadStatus('Compressing...');
    try {
      const options = {
        maxSizeMB: 0.8,
        maxWidthOrHeight: 1600,
        useWebWorker: true
      };
      const compressedFile = await imageCompression(file, options);

      setUploadStatus('Uploading...');
      const storageRef = ref(storage, `jobs/${id}/${type}_${Date.now()}_${file.name}`);
      const uploadTask = uploadBytesResumable(storageRef, compressedFile);

      await new Promise<void>((resolve, reject) => {
        uploadTask.on('state_changed', 
          (snapshot) => {
            const progress = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
            setUploadStatus(`Uploading ${progress}%`);
          }, 
          (error) => {
            reject(error);
          }, 
          () => {
            resolve();
          }
        );
      });

      const imageUrl = await getDownloadURL(storageRef);

      setUploadStatus('Saving...');
      
      await runTransaction(db, async (transaction) => {
        const ownerId = isCrew ? crewSession.ownerId : auth.currentUser!.uid;
        const userRef = doc(db, 'users', ownerId);
        const userSnap = await transaction.get(userRef);
        
        if (!userSnap.exists()) throw new Error("User profile not found");
        
        const userData = userSnap.data();
        const currentMonth = format(new Date(), 'yyyy-MM');
        const photoCount = userData.usage?.lastResetMonth === currentMonth 
          ? (userData.usage?.photoCount || 0) + 1 
          : 1;

        transaction.update(userRef, {
          'usage.photoCount': photoCount,
          'usage.lastResetMonth': currentMonth
        });

        const photoRef = doc(collection(db, 'photos'));
        transaction.set(photoRef, {
          jobId: id,
          ownerId: ownerId,
          type,
          tag: 'other',
          address: selectedAddress || job.addresses?.[0] || job.address || '',
          imageUrl,
          isUrgent: false,
          createdAt: new Date().toISOString()
        });
      });

    } catch (err: any) {
      console.error('Error uploading photo:', err);
      let message = 'Failed to upload photo. Please check your connection and storage permissions.';
      
      if (err.code === 'storage/unauthorized') {
        message = 'Permission denied. Please ensure Firebase Storage is enabled and rules allow uploads.';
      } else if (err.code === 'storage/quota-exceeded') {
        message = 'Storage quota exceeded. Please check your Firebase plan.';
      } else if (err.code === 'storage/unknown') {
        message = 'An unknown error occurred during upload. Check the console for details.';
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setUploading(false);
    }
  };

  const updatePhotoTag = async (photoId: string, tag: string) => {
    try {
      await updateDoc(doc(db, 'photos', photoId), { tag });
    } catch (error) {
      console.error('Error updating tag:', error);
    }
  };

  const updatePhotoAddress = async (photoId: string, address: string) => {
    try {
      await updateDoc(doc(db, 'photos', photoId), { address });
    } catch (error) {
      console.error('Error updating address:', error);
    }
  };

  const toggleUrgent = async (photoId: string, current: boolean) => {
    try {
      await updateDoc(doc(db, 'photos', photoId), { isUrgent: !current });
    } catch (error) {
      console.error('Error toggling urgent:', error);
    }
  };

  const toggleJobUrgent = async () => {
    if (!id) return;
    try {
      await updateDoc(doc(db, 'jobs', id), { 
        isUrgent: !isUrgent,
        isUrgentResolved: !isUrgent ? false : isUrgentResolved 
      });
    } catch (error) {
      console.error('Error toggling job urgent:', error);
    }
  };

  const toggleUrgentResolved = async () => {
    if (!id) return;
    try {
      await updateDoc(doc(db, 'jobs', id), { isUrgentResolved: !isUrgentResolved });
    } catch (error) {
      console.error('Error toggling urgent resolved:', error);
    }
  };

  const handleCompleteJob = async () => {
    if (!id || !job || !customer) return;

    try {
      const startInvoiceNumber = parseInt(invoiceConfig.number);
      const finalAmount = parseFloat(invoiceConfig.amount);
      const addresses = job.addresses || [job.address];

      await updateDoc(doc(db, 'jobs', id), {
        status: 'completed',
        isUrgent,
        isUrgentResolved,
        urgentNotes: isUrgent ? urgentNotes : '',
        completedAt: new Date().toISOString()
      });

      if (invoiceConfig.splitInvoices && addresses.length > 1) {
        const batch = writeBatch(db);
        addresses.forEach((addr: string, idx: number) => {
          const invoiceRef = doc(collection(db, 'invoices'));
          batch.set(invoiceRef, {
            ownerId: auth.currentUser?.uid,
            jobId: id,
            customerId: job.customerId,
            addresses: [addr],
            invoiceNumber: startInvoiceNumber + idx,
            date: format(new Date(), 'yyyy-MM-dd'),
            amount: finalAmount,
            status: 'unpaid',
            createdAt: new Date().toISOString()
          });
        });

        if (auth.currentUser) {
          batch.update(doc(db, 'users', auth.currentUser.uid), {
            nextInvoiceNumber: startInvoiceNumber + addresses.length
          });
        }
        await batch.commit();
      } else {
        await addDoc(collection(db, 'invoices'), {
          ownerId: auth.currentUser?.uid,
          jobId: id,
          customerId: job.customerId,
          addresses: addresses,
          invoiceNumber: startInvoiceNumber,
          date: format(new Date(), 'yyyy-MM-dd'),
          amount: finalAmount,
          status: 'unpaid',
          createdAt: new Date().toISOString()
        });

        if (auth.currentUser) {
          await updateDoc(doc(db, 'users', auth.currentUser.uid), {
            nextInvoiceNumber: startInvoiceNumber + 1
          });
        }
      }

      navigate('/invoices');
    } catch (error) {
      console.error('Error completing job:', error);
    }
  };

  const shareJobLink = () => {
    const url = `${window.location.origin}/view/${id}`;
    navigator.clipboard.writeText(url);
    alert('Public job link copied to clipboard!');
  };

  const handleDeleteJob = async () => {
    if (!id || !job) return;

    try {
      if (deleteSeries && job.seriesId) {
        const q = query(collection(db, 'jobs'), where('seriesId', '==', job.seriesId));
        const snapshot = await getDocs(q);
        const batch = writeBatch(db);
        snapshot.docs.forEach((doc) => {
          batch.delete(doc.ref);
        });
        await batch.commit();
      } else {
        await deleteDoc(doc(db, 'jobs', id));
      }
      navigate('/schedule');
    } catch (error) {
      console.error('Error deleting job:', error);
    }
  };

  const handleUpdateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    try {
      await updateDoc(doc(db, 'jobs', id), {
        ...editData,
        updatedAt: new Date().toISOString()
      });
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating job:', error);
    }
  };

  const handleUpdateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !job.seriesId) return;

    try {
      setLoading(true);
      const q = query(
        collection(db, 'jobs'), 
        where('seriesId', '==', job.seriesId),
        where('status', '==', 'scheduled')
      );
      const snapshot = await getDocs(q);
      
      const batch = writeBatch(db);
      snapshot.docs.forEach(doc => {
        batch.delete(doc.ref);
      });
      
      const startDate = new Date(job.date + 'T00:00:00');
      const jobsToCreate = [];
      
      for (let i = 0; i < seriesData.occurrences; i++) {
        const nextDate = new Date(startDate);
        if (seriesData.frequency === 'weekly') {
          nextDate.setDate(startDate.getDate() + (i * 7));
        } else if (seriesData.frequency === 'biweekly') {
          nextDate.setDate(startDate.getDate() + (i * 14));
        } else if (seriesData.frequency === 'monthly') {
          nextDate.setMonth(startDate.getMonth() + i);
        }

        jobsToCreate.push({
          ...job,
          date: format(nextDate, 'yyyy-MM-dd'),
          frequency: seriesData.frequency,
          occurrences: seriesData.occurrences,
          seriesIndex: i,
          updatedAt: new Date().toISOString()
        });
      }

      await batch.commit();
      
      await Promise.all(jobsToCreate.map(j => {
        const { id, ...data } = j;
        return addDoc(collection(db, 'jobs'), data);
      }));

      setShowEditSeriesModal(false);
      navigate('/schedule');
    } catch (error) {
      console.error('Error updating series:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-brand-navy" />
      </div>
    );
  }

  const beforePhotos = photos.filter(p => p.type === 'before');
  const afterPhotos = photos.filter(p => p.type === 'after');

  return (
    <div className="space-y-6 pb-24">
      <header className="flex items-center justify-between">
        <button 
          onClick={() => isCrew ? navigate('/crew-dashboard') : navigate('/schedule')}
          className="p-2 -ml-2 text-slate-500 hover:text-slate-900"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
          {job.status === 'scheduled' && !isCrew && (
            <>
              <button
                onClick={() => setIsEditing(true)}
                className="p-2 text-slate-500 hover:text-brand-navy rounded-full hover:bg-brand-navy/5 transition-colors"
              >
                <FileText className="w-5 h-5" />
              </button>
              <button
                onClick={() => setShowDeleteModal(true)}
                className="p-2 text-slate-500 hover:text-red-600 rounded-full hover:bg-red-50 transition-colors"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </>
          )}
          {!isCrew && (
            <button
              onClick={shareJobLink}
              className="p-2 text-slate-500 hover:text-brand-navy rounded-full hover:bg-brand-navy/5 transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
          )}
          <span className={cn(
            "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
            job.status === 'completed' ? "bg-green-100 text-green-700" : "bg-brand-navy/10 text-brand-navy"
          )}>
            {job.status}
          </span>
          {job.seriesId && (
            <div className="flex items-center gap-1 bg-brand-purple/10 text-brand-purple px-2 py-1 rounded-full text-[8px] font-black uppercase tracking-widest">
              <Calendar className="w-3 h-3" />
              Series
            </div>
          )}
        </div>
      </header>

      <section className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-brand-navy/5 rounded-2xl flex items-center justify-center text-brand-navy font-bold text-2xl shadow-sm">
              {customer?.name?.charAt(0).toUpperCase()}
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{customer?.name}</h1>
              <div className="flex flex-col gap-2 text-sm text-slate-500 mt-1">
                {(job?.addresses || [job?.address]).map((addr: string, idx: number) => (
                  <div key={idx} className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-brand-navy shrink-0" />
                    <span>{addr}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {job.seriesId && !isCrew && (
            <div className="flex gap-2">
              <button
                onClick={() => setShowEditSeriesModal(true)}
                className="flex items-center gap-2 px-4 py-2 bg-brand-navy/5 text-brand-navy rounded-xl text-xs font-bold hover:bg-brand-navy/10 transition-all border border-brand-navy/10"
              >
                <Calendar className="w-4 h-4" />
                Edit Series
              </button>
              <button
                onClick={() => {
                  setDeleteSeries(true);
                  setShowDeleteModal(true);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 rounded-xl text-xs font-bold hover:bg-red-100 transition-all border border-red-100"
              >
                <Trash2 className="w-4 h-4" />
                Delete Series
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Calendar className="w-4 h-4 text-brand-navy" />
            {format(parseISO(job.date), 'EEE, MMM d')}
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Clock className="w-4 h-4 text-brand-navy" />
            {job.timeWindowStart} - {job.timeWindowEnd}
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Users className="w-4 h-4 text-brand-navy" />
            <select
              value={job.crewId || 'owner'}
              onChange={async (e) => {
                try {
                  await updateDoc(doc(db, 'jobs', id!), { crewId: e.target.value });
                } catch (err) {
                  console.error('Error updating crew:', err);
                }
              }}
              className="bg-transparent border-none p-0 focus:ring-0 cursor-pointer hover:text-brand-navy transition-colors font-medium"
            >
              <option value="owner">Owner</option>
              {crews.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>
      </section>
      
      {customer?.notes && (
        <section className="bg-brand-navy/5 p-6 rounded-3xl border border-brand-navy/10 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-brand-navy">
            <AlertCircle className="w-5 h-5" />
            <h3 className="font-bold">Customer Notes (Internal)</h3>
          </div>
          <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
            {customer.notes}
          </p>
        </section>
      )}

      {(['before', 'after'] as const).map((type) => (
        <section key={type} className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex flex-col min-w-0">
              <h2 className="text-lg font-bold text-slate-900 capitalize">{type} Photos</h2>
              {job.addresses?.length > 1 && (
                <div className="flex items-center gap-2 mt-1">
                  <MapPin className="w-3 h-3 text-brand-navy shrink-0" />
                  <select 
                    value={selectedAddress}
                    onChange={(e) => setSelectedAddress(e.target.value)}
                    className="text-[10px] font-bold text-brand-navy bg-brand-navy/5 border-none p-0 focus:ring-0 cursor-pointer uppercase tracking-widest truncate max-w-[150px]"
                  >
                    {job.addresses.map((addr: string, i: number) => (
                      <option key={i} value={addr}>To: {addr.split(',')[0]}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <label className="bg-brand-navy text-white p-2 rounded-xl shadow-lg hover:bg-brand-deep transition-all active:scale-95 cursor-pointer shrink-0">
              <Camera className="w-5 h-5" />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhotoUpload(e, type)}
                disabled={uploading}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {(type === 'before' ? beforePhotos : afterPhotos).map((photo) => (
              <div key={photo.id} className="space-y-2">
                <div className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shadow-sm">
                  <img src={photo.imageUrl} alt={type} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  <button
                    onClick={() => toggleUrgent(photo.id, photo.isUrgent)}
                    className={cn(
                      "absolute top-2 right-2 p-2 rounded-xl transition-all shadow-lg",
                      photo.isUrgent ? "bg-red-500 text-white" : "bg-white/80 backdrop-blur-sm text-red-500 hover:bg-red-500 hover:text-white"
                    )}
                  >
                    <AlertCircle className="w-4 h-4" />
                  </button>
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

                <div className="space-y-1">
                  <div className="grid grid-cols-2 gap-1">
                    {['front', 'back', 'side', 'other'].map((t) => (
                      <button
                        key={t}
                        onClick={() => updatePhotoTag(photo.id, t)}
                        className={cn(
                          "py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all border",
                          photo.tag === t 
                            ? "bg-brand-navy text-white border-brand-navy shadow-sm" 
                            : "bg-white text-slate-400 border-slate-100 hover:bg-slate-50"
                        )}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  {job.addresses?.length > 1 && (
                    <select
                      value={photo.address || ''}
                      onChange={(e) => updatePhotoAddress(photo.id, e.target.value)}
                      className="w-full bg-white border border-slate-100 rounded-lg text-[8px] font-black uppercase tracking-widest p-1.5 focus:ring-0"
                    >
                      <option value="">Select Address</option>
                      {job.addresses.map((addr: string, i: number) => (
                        <option key={i} value={addr}>{addr.split(',')[0]}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ))}
            {error && (
              <div className="col-span-2 p-3 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2 text-red-600 text-[10px] font-medium">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
                <button onClick={() => setError(null)} className="ml-auto hover:text-red-800">
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {uploading && (
              <div className="aspect-square rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span className="text-[10px] font-bold uppercase">{uploadStatus}</span>
              </div>
            )}
            {(type === 'before' ? beforePhotos : afterPhotos).length === 0 && !uploading && (
              <div className="col-span-2 py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200 text-center">
                <p className="text-slate-400 text-xs">No {type} photos captured yet.</p>
              </div>
            )}
          </div>
        </section>
      ))}

      <section className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              "p-2 rounded-xl",
              isUrgent ? "bg-red-100 text-red-600" : "bg-slate-100 text-slate-400"
            )}>
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Urgent Issue?</h3>
              <p className="text-xs text-slate-500">Flag this job for immediate attention</p>
            </div>
          </div>
          <button
            onClick={toggleJobUrgent}
            className={cn(
              "w-12 h-6 rounded-full transition-colors relative",
              isUrgent ? "bg-red-500" : "bg-slate-200"
            )}
          >
            <div className={cn(
              "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
              isUrgent ? "left-7" : "left-1"
            )} />
          </button>
        </div>

        {isUrgent && (
          <div className="flex items-center justify-between pt-4 border-t border-slate-50">
            <div className="flex items-center gap-3">
              <div className={cn(
                "p-2 rounded-xl",
                isUrgentResolved ? "bg-green-100 text-green-600" : "bg-orange-100 text-orange-600"
              )}>
                {isUrgentResolved ? <Check className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Status</h3>
                <p className="text-xs text-slate-500">{isUrgentResolved ? 'Issue Resolved' : 'Pending Resolution'}</p>
              </div>
            </div>
            <button
              onClick={toggleUrgentResolved}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all",
                isUrgentResolved ? "bg-slate-100 text-slate-500" : "bg-brand-navy text-white shadow-lg shadow-brand-navy/10"
              )}
            >
              {isUrgentResolved ? 'Mark Unresolved' : 'Mark Resolved'}
            </button>
          </div>
        )}
      </section>

      {isUrgent && (
        <section className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
          <label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-500" />
            Urgent Issues / Notes
          </label>
          <textarea
            value={urgentNotes}
            onChange={(e) => setUrgentNotes(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all h-24 resize-none shadow-sm"
            placeholder="Document the urgent issue for the customer..."
          />
        </section>
      )}

      {job.status === 'scheduled' && (
        <div className="fixed bottom-20 md:bottom-8 left-4 right-4 md:left-auto md:right-8 md:w-64 z-20">
          <button
            onClick={() => setShowCompleteModal(true)}
            className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-2xl flex items-center justify-center gap-2"
          >
            <Check className="w-6 h-6" />
            Complete Job
          </button>
        </div>
      )}

      {showEditSeriesModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-t-[32px] md:rounded-[32px] p-8 space-y-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Edit Series Rule</h2>
              <button onClick={() => setShowEditSeriesModal(false)} className="p-2 text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <p className="text-sm text-slate-500">
              Updating the series will re-generate all future scheduled visits starting from this job's date ({format(parseISO(job.date), 'MMM d')}).
            </p>

            <form onSubmit={handleUpdateSeries} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Frequency</label>
                  <select
                    value={seriesData.frequency}
                    onChange={(e) => setSeriesData({ ...seriesData, frequency: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Every 2 Weeks</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Occurrences</label>
                  <input
                    type="number"
                    min="1"
                    max="52"
                    value={seriesData.occurrences}
                    onChange={(e) => setSeriesData({ ...seriesData, occurrences: parseInt(e.target.value) || 1 })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2"
              >
                <Check className="w-6 h-6" />
                Update Series
              </button>
            </form>
          </div>
        </div>
      )}

      {isEditing && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-t-[32px] md:rounded-[32px] p-8 space-y-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Edit Job</h2>
              <button onClick={() => setIsEditing(false)} className="p-2 text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleUpdateJob} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Service Date</label>
                <input
                  type="date"
                  min={format(startOfToday(), 'yyyy-MM-dd')}
                  value={editData.date}
                  onChange={(e) => setEditData({ ...editData, date: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Start Time</label>
                  <input
                    type="time"
                    value={editData.timeWindowStart}
                    onChange={(e) => setEditData({ ...editData, timeWindowStart: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">End Time</label>
                  <input
                    type="time"
                    value={editData.timeWindowEnd}
                    onChange={(e) => setEditData({ ...editData, timeWindowEnd: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Service Notes</label>
                <textarea
                  value={editData.notes}
                  onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all h-24 resize-none shadow-sm"
                  placeholder="Special instructions..."
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Assign Crew</label>
                <div className="relative">
                  <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <select
                    value={editData.crewId}
                    onChange={(e) => setEditData({ ...editData, crewId: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all shadow-sm appearance-none"
                  >
                    <option value="owner">Owner (Default)</option>
                    {crews.map(crew => (
                      <option key={crew.id} value={crew.id}>{crew.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-4 pt-4">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-brand-navy text-white py-4 rounded-2xl font-bold hover:bg-brand-deep transition-all active:scale-95 shadow-lg"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCompleteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-t-[32px] md:rounded-[32px] p-8 space-y-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Complete Job</h2>
              <button onClick={() => setShowCompleteModal(false)} className="p-2 text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              {job.addresses?.length > 1 && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Invoice Strategy</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setInvoiceConfig({ ...invoiceConfig, splitInvoices: false })}
                      className={cn(
                        "p-3 rounded-xl border text-xs font-bold transition-all",
                        !invoiceConfig.splitInvoices ? "bg-brand-navy text-white border-brand-navy" : "bg-slate-50 text-slate-500 border-slate-100"
                      )}
                    >
                      Single Invoice
                    </button>
                    <button
                      onClick={() => setInvoiceConfig({ ...invoiceConfig, splitInvoices: true })}
                      className={cn(
                        "p-3 rounded-xl border text-xs font-bold transition-all",
                        invoiceConfig.splitInvoices ? "bg-brand-navy text-white border-brand-navy" : "bg-slate-50 text-slate-500 border-slate-100"
                      )}
                    >
                      Individual Invoices
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 italic">
                    {invoiceConfig.splitInvoices 
                      ? `Will create ${job.addresses.length} separate invoices.` 
                      : "Will create one invoice listing all addresses."}
                  </p>
                </div>
              )}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {invoiceConfig.splitInvoices ? "Starting Invoice #" : "Invoice Number"}
                </label>
                <input
                  type="number"
                  value={invoiceConfig.number}
                  onChange={(e) => setInvoiceConfig({ ...invoiceConfig, number: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all font-mono"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  {invoiceConfig.splitInvoices ? "Amount Per Address ($)" : "Invoice Amount ($)"}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={invoiceConfig.amount}
                  onChange={(e) => setInvoiceConfig({ ...invoiceConfig, amount: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl p-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all font-bold text-xl"
                />
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <button
                onClick={() => setShowCompleteModal(false)}
                className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleCompleteJob}
                className="flex-1 bg-brand-navy text-white py-4 rounded-2xl font-bold hover:bg-brand-deep transition-all active:scale-95 shadow-lg"
              >
                Confirm & Finish
              </button>
            </div>
          </div>
        </div>
      )}

      {job.status === 'completed' && !isCrew && (
        <div className="bg-green-50 p-6 rounded-3xl border border-green-100 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 bg-green-600 text-white rounded-full flex items-center justify-center shadow-lg">
            <Check className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-green-900">Job Completed</h3>
            <p className="text-sm text-green-700">Service summary and invoice have been generated.</p>
          </div>
          <Link
            to="/invoices"
            className="flex items-center gap-2 text-green-700 font-bold hover:underline"
          >
            <FileText className="w-5 h-5" />
            View Invoice
          </Link>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-t-[32px] md:rounded-[32px] p-8 space-y-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-slate-900">Delete Job</h2>
              <button onClick={() => setShowDeleteModal(false)} className="p-2 text-slate-400 hover:text-slate-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-slate-500">Are you sure you want to delete this job? This action cannot be undone.</p>
              
              {job.seriesId && (
                <div className="bg-orange-50 p-6 rounded-[2rem] border border-orange-100 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-orange-100 rounded-xl">
                      <Calendar className="w-5 h-5 text-orange-600" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-orange-900 uppercase tracking-tight">Recurring Series</p>
                      <p className="text-[10px] text-orange-600 font-bold uppercase tracking-widest">Multiple jobs detected</p>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <button
                      onClick={() => {
                        setDeleteSeries(false);
                        handleDeleteJob();
                      }}
                      className="w-full bg-white border border-orange-200 text-orange-900 py-3 rounded-xl font-bold text-sm hover:bg-orange-100 transition-all"
                    >
                      Delete Only This Job
                    </button>
                    <button
                      onClick={() => {
                        setDeleteSeries(true);
                        handleDeleteJob();
                      }}
                      className="w-full bg-orange-600 text-white py-3 rounded-xl font-bold text-sm hover:bg-orange-700 transition-all shadow-lg shadow-orange-100"
                    >
                      Delete Entire Series
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!job.seriesId && (
              <div className="flex gap-4 pt-4">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteJob}
                  className="flex-1 bg-red-600 text-white py-4 rounded-2xl font-bold hover:bg-red-700 transition-all active:scale-95 shadow-lg"
                >
                  Delete Job
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
