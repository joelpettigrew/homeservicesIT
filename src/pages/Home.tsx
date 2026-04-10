import React from 'react';
import { motion } from 'motion/react';
import heroImage from '../components/HomeServicesITHero.png';
import { 
  Calendar, Users, Camera, Repeat, 
  Wrench, Zap, Hammer, Paintbrush, 
  Shovel, Shield, Home as HomeIcon, 
  Trash2, Sparkles, Settings, ArrowRight
} from 'lucide-react';

export function Home() {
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
      {/* Header / Logo */}
      <header className="max-w-7xl mx-auto px-6 py-8 flex justify-between items-center relative z-20">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-brand-navy rounded-lg flex items-center justify-center">
            <HomeIcon className="text-white w-5 h-5" />
          </div>
          <span className="font-display font-extrabold text-xl tracking-tighter text-brand-deep">HOMESERVICES<span className="text-brand-light">IT</span></span>
        </div>
        <nav className="hidden md:flex gap-8 text-sm font-semibold text-brand-deep/70">
          <a href="#features" className="hover:text-brand-light transition-colors">Features</a>
          <a href="#jobs" className="hover:text-brand-light transition-colors">Who it's for</a>
        </nav>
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
              className="bg-brand-navy text-white px-10 py-5 rounded-full font-display font-extrabold text-lg shadow-xl shadow-brand-navy/30 hover:bg-brand-deep transition-all flex items-center gap-3"
            >
              Coming Soon <ArrowRight className="w-5 h-5" />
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
            <h2 className="text-4xl md:text-5xl font-display font-black text-brand-deep mb-4">Top 5 Things It Does</h2>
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
            <button className="bg-brand-light text-white px-10 py-5 rounded-full font-display font-extrabold text-lg hover:bg-brand-light/90 transition-all">
              Coming Soon
            </button>
          </div>
          <div className="text-right">
            <div className="font-display font-black text-3xl mb-4 tracking-tighter">HOMESERVICES<span className="text-brand-light">IT</span></div>
            <div className="flex flex-col gap-2 text-white/40 text-sm">
              <p>&copy; {new Date().getFullYear()} PettigrewLab LLC. All rights reserved.</p>
              <div className="flex justify-end gap-4">
                <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
                <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

