import React, { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, ArrowRight, LogOut, Loader2 } from 'lucide-react';
import { auth, db, doc, onSnapshot, handleFirestoreError, OperationType } from '../firebase';
import { signOut } from 'firebase/auth';
import { useNavigate } from 'react-router-dom';

export const Subscription: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const user = auth.currentUser;
    if (user) {
      const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (snap.exists()) {
          setProfile(snap.data());
        }
      }, (error) => {
        if (auth.currentUser) {
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
        } else {
          console.warn('Permission denied on profile listener during logout/session lapse');
        }
      });
      return () => unsubscribe();
    }
  }, []);

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/');
  };

  const handleSubscribe = async () => {
    alert("Subscription upgrades are not functioning during alpha testing.");
    return;
    const user = auth.currentUser;
    if (!user) return;

    setLoading(true);
    try {
      console.log('Initiating subscription for:', user.email);
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          userEmail: user.email,
          planType: 'monthly',
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Server error response:', errorText);
        throw new Error(`Server error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Subscription response data:', data);
      
      if (data.error) {
        console.error('Subscription error from server:', data.error);
        throw new Error(data.error);
      }
      
      if (data.url) {
        console.log('Redirecting to Stripe/Mock Checkout:', data.url);
        window.location.href = data.url;
      } else {
        console.warn('No URL returned from create-checkout-session');
        alert('Could not start checkout. No redirect URL received.');
      }
    } catch (err: any) {
      console.error('Subscription error:', err);
      alert(err.message || 'Failed to start checkout. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isNoService = profile?.serviceType === 'no_service';
  const price = 29;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-xl w-full bg-white rounded-[3rem] shadow-2xl shadow-brand-navy/5 overflow-hidden border border-slate-100">
        <div className="bg-brand-navy p-12 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full opacity-10">
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-brand-purple rounded-full blur-[120px]" />
          </div>
          
          <div className="relative z-10 space-y-4">
            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <CreditCard className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              {isNoService ? 'Membership Required' : 'Trial Expired'}
            </h1>
            <p className="text-slate-300 font-medium">
              {isNoService 
                ? 'Your account is currently inactive. Subscribe now to get full access to HomeServicesIT.'
                : 'Your 30-day free trial has come to an end. Subscribe now to keep growing your business.'}
            </p>
          </div>
        </div>

        <div className="p-12 space-y-8">
          <div className="bg-brand-navy/5 rounded-3xl p-8 border border-brand-navy/10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-xl font-black text-slate-900">Professional Plan</h3>
                <p className="text-sm text-slate-500 font-medium">Everything you need to scale</p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-black text-brand-navy">${price}</div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                  Per Month
                </div>
              </div>
            </div>

            <div className="space-y-4 mb-8">
              {[
                "Unlimited Customers & Jobs",
                "Professional PDF Invoicing",
                "Photo Proof & Storage",
                "Customer Service Portal",
                "Priority Support",
              ].map((feature, i) => (
                <div key={i} className="flex items-center gap-3 text-sm font-medium text-slate-700">
                  <CheckCircle2 className="w-5 h-5 text-brand-navy" />
                  {feature}
                </div>
              ))}
            </div>

            <button 
              onClick={handleSubscribe}
              disabled={loading}
              className="w-full bg-brand-navy text-white py-4 rounded-2xl font-black text-lg hover:bg-brand-deep transition-all shadow-xl shadow-brand-navy/10 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  Subscribe Now <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button 
              onClick={handleSignOut}
              className="text-slate-400 hover:text-slate-600 font-bold text-sm flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
