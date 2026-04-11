import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import heroImage from '../components/HomeServicesITHero.png';
import { 
  Calendar, Users, Camera, Repeat, 
  Wrench, Zap, Hammer, Paintbrush, 
  Shield, Home as HomeIcon, 
  Trash2, Sparkles, Settings, ArrowRight,
  BarChart3, Loader2, X, Mail
} from 'lucide-react';
import { signInWithGoogle, auth, db, doc, getDoc, setDoc, updateDoc, onAuthStateChanged } from '../firebase';
import { HomeServicesITLogo, HomeServicesITText } from '../components/Logo';

export const Landing = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLegal, setShowLegal] = useState<'terms' | 'privacy' | 'support' | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && !loading) {
        navigate('/dashboard');
      }
    });
    return () => unsubscribe();
  }, [navigate, loading]);

  const handleAuth = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithGoogle();
      const user = result.user;
      
      if (user) {
        const userDocRef = doc(db, 'users', user.uid);
        const userDocSnap = await getDoc(userDocRef);
        
        if (!userDocSnap.exists()) {
          const isDefaultAdmin = user.email === "pettigrewjoel@gmail.com";
          await setDoc(userDocRef, {
            name: user.displayName || 'Owner',
            email: user.email,
            businessName: '',
            businessAddress: '',
            businessPhone: '',
            businessLogoUrl: '',
            role: isDefaultAdmin ? 'site_admin' : 'owner',
            serviceType: 'trial',
            trialStartedAt: new Date().toISOString(),
            isFirstLogin: true,
            createdAt: new Date().toISOString()
          });
          navigate('/settings');
        } else {
          const userData = userDocSnap.data();
          const isDefaultAdmin = user.email === "pettigrewjoel@gmail.com";
          if (isDefaultAdmin && userData.role !== 'site_admin') {
            await updateDoc(userDocRef, { role: 'site_admin' });
          }
          navigate('/dashboard');
        }
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      setError(err.message || 'Failed to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const topFeatures = [
    {
      title: "Scheduling that actually works",
      description: "See your day, assign the work, and stop double-booking yourself. It's that simple.",
      icon: Calendar
    },
    {
      title: "Customer info, all in one spot",
      description: "No more lost numbers or forgotten notes. Everything you need to know about a client is right here, exactly where it should be.",
      icon: Users
    },
    {
      title: "Manage your crew, not their drama",
      description: "Know who's doing what and where they're at. Get the job done without the constant back-and-forth. You've got better things to do.",
      icon: Shield
    },
    {
      title: "Show off the results",
      description: "Take before and after photos in the field. We'll build a private page for your client to see the results. It builds trust, and it makes you look like the pro you are.",
      icon: Camera
    },
    {
      title: "Route optimization, made simple",
      description: "Capture your miles and optimize your day. Stop wasting time in traffic and start getting more done. Simple tracking that saves you time.",
      icon: Repeat
    },
    {
      title: "See the big picture",
      description: "Clean graphs and trends that show you exactly how the business is doing. No more guessing, just data that helps you make better moves.",
      icon: BarChart3
    }
  ];

  const jobTypes = [
    { name: "Plumbing", icon: Wrench },
    { name: "Electrical work", icon: Zap },
    { name: "HVAC services", icon: Settings },
    { name: "General contracting", icon: Hammer },
    { name: "Painting", icon: Paintbrush },
    { name: "Woodworking", icon: Hammer },
    { name: "Roofing", icon: HomeIcon },
    { name: "Cleaning services", icon: Sparkles },
    { name: "Handyman services", icon: Wrench },
    { name: "Pest control", icon: Trash2 }
  ];

  return (
    <div className="min-h-screen bg-white overflow-x-hidden">
      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 bg-white/80 backdrop-blur-sm z-[100] flex flex-col items-center justify-center gap-4">
          <Loader2 className="w-12 h-12 animate-spin text-brand-navy" />
          <p className="text-brand-deep font-bold text-xl animate-pulse">Connecting...</p>
        </div>
      )}

      {/* Header / Logo */}
      <header className="max-w-7xl mx-auto px-6 py-8 flex justify-between items-center relative z-20">
        <div className="flex items-center gap-2">
          <HomeServicesITLogo size="sm" />
          <HomeServicesITText size="sm" />
        </div>
        <div className="flex items-center gap-4">
          {error && <span className="text-xs text-red-500 font-medium hidden md:block">{error}</span>}
          <button
            onClick={handleAuth}
            disabled={loading}
            className="bg-brand-navy text-white px-6 py-2.5 rounded-full font-medium hover:bg-brand-deep transition-all disabled:opacity-50"
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Hero Section - Above the Fold */}
      <section className="relative min-h-[80vh] flex items-center">
        {/* Curved Background Shape */}
        <div className="absolute top-0 right-0 w-full h-full -z-10 pointer-events-none overflow-hidden">
          <motion.div 
            initial={{ x: 100, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 1, ease: "easeOut" }}
            className="absolute top-[-10%] right-[-10%] w-[70%] h-[120%] bg-brand-light/20 rounded-l-[40%] transform rotate-[-5deg]"
          />
        </div>

        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center w-full">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-brand-light font-bold tracking-widest uppercase text-sm mb-4 block">GET STARTED TODAY</span>
            <h1 className="text-6xl md:text-8xl font-display font-black leading-[0.9] text-brand-navy mb-6 drop-shadow-[4px_4px_0px_rgba(39,39,87,0.1)]">
              RUN YOUR <br />
              BUSINESS. <br />
              <span className="text-brand-muted">FOR REAL.</span>
            </h1>
            <p className="text-xl text-brand-deep/70 max-w-md mb-10 leading-relaxed font-medium">
              Stop chasing paper and missing calls. Run a tighter operation without the headache. You're here to work, not do admin.
            </p>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleAuth}
              disabled={loading}
              className="bg-brand-navy text-white px-10 py-5 rounded-full font-display font-extrabold text-lg shadow-xl shadow-brand-navy/30 hover:bg-brand-deep transition-all flex items-center gap-3 disabled:opacity-50"
            >
              Start Free Trial <ArrowRight className="w-5 h-5" />
            </motion.button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="relative flex justify-center lg:justify-end"
          >
            <motion.div 
              whileHover={{ scale: 1.05, rotate: 1 }}
              className="relative w-[320px] h-[320px] md:w-[500px] md:h-[500px]"
            >
              {/* Circular Image Container */}
              <div className="absolute inset-0 rounded-full border-[12px] border-white shadow-2xl overflow-hidden z-10 bg-white">
                <img 
                  src={heroImage} 
                  alt="Home Service Pro" 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
              {/* Decorative elements */}
              <div className="absolute -top-4 -right-4 w-24 h-24 bg-brand-light rounded-full opacity-20 blur-2xl" />
              <div className="absolute -bottom-8 -left-8 w-32 h-32 bg-brand-navy rounded-full opacity-20 blur-2xl" />
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-32 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center mb-20">
            <h2 className="text-4xl md:text-5xl font-display font-black text-brand-deep mb-4">Top 6 Things It Does</h2>
            <div className="w-24 h-2 bg-brand-light mx-auto rounded-full" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {topFeatures.map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: i * 0.1 }}
                className="bg-white p-10 rounded-[2rem] shadow-sm hover:shadow-xl transition-all border border-slate-100 group"
              >
                <div className="w-16 h-16 bg-brand-light/10 rounded-2xl flex items-center justify-center mb-8 group-hover:bg-brand-navy transition-colors">
                  <feature.icon className="text-brand-navy w-8 h-8 group-hover:text-white transition-colors" />
                </div>
                <h3 className="text-2xl font-display font-extrabold text-brand-deep mb-4 leading-tight">{feature.title}</h3>
                <p className="text-brand-deep/60 leading-relaxed">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Job Types Section */}
      <section id="jobs" className="py-32 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col md:flex-row justify-between items-end mb-20 gap-8">
            <div className="max-w-2xl">
              <h2 className="text-4xl md:text-6xl font-display font-black text-brand-deep mb-6 leading-[0.9]">
                BUILT FOR <br />
                <span className="text-brand-navy">EVERY TRADE.</span>
              </h2>
              <p className="text-xl text-brand-deep/60">Whether you're a solo pro or managing a crew, we've got the tools you need to scale. Built by people who get it.</p>
            </div>
            <div className="hidden md:block">
              <div className="w-32 h-32 border-4 border-brand-light/20 rounded-full flex items-center justify-center">
                <ArrowRight className="text-brand-light w-12 h-12" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {jobTypes.map((job, i) => (
              <motion.div
                key={i}
                whileHover={{ scale: 1.02, backgroundColor: "#f8fafc" }}
                className="bg-slate-50 p-6 rounded-2xl flex flex-col items-center text-center gap-4 transition-all cursor-default"
              >
                <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm">
                  <job.icon className="text-brand-navy w-6 h-6" />
                </div>
                <span className="font-display font-bold text-sm text-brand-deep">{job.name}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-brand-deep text-white py-20">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div>
            <h2 className="text-4xl font-display font-black mb-6">Ready to run a tighter ship?</h2>
            <p className="text-white/60 text-lg mb-10 max-w-md">Join the pros who stopped guessing and started growing. We'll handle the logistics.</p>
            <button 
              onClick={handleAuth}
              disabled={loading}
              className="bg-brand-light text-white px-10 py-5 rounded-full font-display font-extrabold text-lg hover:bg-brand-light/90 transition-all disabled:opacity-50"
            >
              Start Free Trial
            </button>
          </div>
          <div className="text-right">
            <div className="font-display font-black text-3xl mb-4 tracking-tighter">HOMESERVICES<span className="text-brand-light">IT</span></div>
            <div className="flex flex-col gap-2 text-white/40 text-sm">
              <p>&copy; {new Date().getFullYear()} PettigrewLab LLC. All rights reserved.</p>
              <div className="flex justify-end gap-4">
                <button onClick={() => setShowLegal('privacy')} className="hover:text-white transition-colors">Privacy Policy</button>
                <button onClick={() => setShowLegal('terms')} className="hover:text-white transition-colors">Terms of Service</button>
                <button onClick={() => setShowLegal('support')} className="hover:text-white transition-colors">Support</button>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Legal Modals */}
      <AnimatePresence>
        {showLegal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[200] flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white w-full max-w-2xl rounded-[2.5rem] p-8 md:p-12 shadow-2xl relative max-h-[90vh] overflow-y-auto"
            >
              <button 
                onClick={() => setShowLegal(null)}
                className="absolute top-6 right-6 p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-6 h-6 text-gray-400" />
              </button>

              {showLegal === 'terms' && (
                <div className="space-y-6">
                  <h2 className="text-3xl font-black text-gray-900">Terms of Service</h2>
                  <div className="prose prose-slate max-w-none text-gray-600 space-y-4">
                    <p>Welcome to HomeServicesIT. By using our service, you agree to these terms.</p>
                    <h3 className="text-lg font-bold text-gray-900">1. Service Description</h3>
                    <p>HomeServicesIT provides a business management platform for home service professionals, including scheduling, invoicing, and photo tracking.</p>
                    <h3 className="text-lg font-bold text-gray-900">2. Subscriptions</h3>
                    <p>Service is provided on a subscription basis. You may cancel at any time through your settings page.</p>
                    <h3 className="text-lg font-bold text-gray-900">3. User Data</h3>
                    <p>You retain all rights to your data. We use industry-standard security to protect your information.</p>
                    <h3 className="text-lg font-bold text-gray-900">4. Limitation of Liability</h3>
                    <p>HomeServicesIT is provided "as is". We are not liable for any business interruptions or data loss.</p>
                  </div>
                </div>
              )}

              {showLegal === 'privacy' && (
                <div className="space-y-6">
                  <h2 className="text-3xl font-black text-gray-900">Privacy Policy</h2>
                  <div className="prose prose-slate max-w-none text-gray-600 space-y-4">
                    <p>Your privacy is important to us. This policy explains how we handle your data.</p>
                    <h3 className="text-lg font-bold text-gray-900">1. Data Collection</h3>
                    <p>We collect information you provide (business name, customer details) and usage data to improve the service.</p>
                    <h3 className="text-lg font-bold text-gray-900">2. Data Usage</h3>
                    <p>Your data is used solely to provide the HomeServicesIT service. We do not sell your data to third parties.</p>
                    <h3 className="text-lg font-bold text-gray-900">3. Security</h3>
                    <p>We use Firebase (Google Cloud) for secure data storage and encryption.</p>
                    <h3 className="text-lg font-bold text-gray-900">4. Cookies</h3>
                    <p>We use essential cookies for authentication and session management.</p>
                  </div>
                </div>
              )}

              {showLegal === 'support' && (
                <div className="space-y-6 text-center py-8">
                  <div className="w-20 h-20 bg-brand-light/10 rounded-3xl flex items-center justify-center mx-auto mb-6">
                    <Mail className="w-10 h-10 text-brand-navy" />
                  </div>
                  <h2 className="text-3xl font-black text-gray-900">Need Help?</h2>
                  <p className="text-gray-600 text-lg max-w-md mx-auto">
                    Our team is here to support you. Send us an email and we'll get back to you as soon as possible.
                  </p>
                  <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 inline-block">
                    <a 
                      href="mailto:support@PettigrewLab.com" 
                      className="text-xl font-bold text-brand-navy hover:underline"
                    >
                      support@PettigrewLab.com
                    </a>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
