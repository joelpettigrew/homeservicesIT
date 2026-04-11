import React, { useEffect, useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { Home, Users, Calendar, FileText, Settings, LogOut, ShieldCheck } from 'lucide-react';
import { auth, logout, db, doc, onSnapshot } from '../firebase';
import { cn } from '../lib/utils';
import { HomeServicesITLogo, HomeServicesITText } from './Logo';
import { useActivityLogger } from '../hooks/useActivityLogger';

export const Layout: React.FC = () => {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<any>(null);
  
  // Log activity on navigation
  useActivityLogger();

  useEffect(() => {
    const user = auth.currentUser;
    if (user) {
      const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (snap.exists()) {
          setProfile(snap.data());
        }
      });
      return () => unsubscribe();
    }
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const navItems = [
    { to: '/dashboard', icon: Home, label: 'Today' },
    { to: '/customers', icon: Users, label: 'Customers' },
    { to: '/schedule', icon: Calendar, label: 'Schedule' },
    { to: '/invoices', icon: FileText, label: 'Invoices' },
    { to: '/settings', icon: Settings, label: 'Business' },
  ];

  const isAdmin = profile?.role === 'site_admin' || auth.currentUser?.email?.toLowerCase() === 'pettigrewjoel@gmail.com';

  if (isAdmin) {
    navItems.push({ to: '/admin', icon: ShieldCheck, label: 'Admin' });
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 md:pb-0 md:pl-64">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-slate-200 fixed h-full left-0 top-0">
        <div className="p-6 border-b border-slate-200">
          <div className="flex flex-col items-center gap-3">
            <HomeServicesITLogo size="md" />
            <HomeServicesITText size="sm" />
            
            {/* Business Logo Branding */}
            {(profile?.businessLogoUrl || profile?.businessLogoBase64) && (
              <div className="mt-2 pt-4 border-t border-slate-100 w-full flex flex-col items-center gap-2">
                <img 
                  src={profile.businessLogoUrl || profile.businessLogoBase64} 
                  alt="Business Logo" 
                  className="h-12 w-auto object-contain rounded-lg"
                  referrerPolicy="no-referrer"
                />
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 text-center">
                  {profile.businessName || 'Your Business'}
                </span>
              </div>
            )}
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl transition-colors",
                  isActive
                    ? "bg-brand-deep text-white font-medium shadow-lg shadow-brand-deep/20"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                )
              }
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-slate-200">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-slate-600 hover:bg-red-50 hover:text-red-600 transition-colors"
          >
            <LogOut className="w-5 h-5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Header for Mobile */}
      <header className="md:hidden bg-white border-b border-slate-200 p-4 sticky top-0 z-50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HomeServicesITLogo size="sm" />
          <div className="text-xl font-bold tracking-tight">
            <span>HomeServices</span>
            <span className="text-brand-muted">IT</span>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="p-2 text-slate-500 hover:text-red-600"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8 max-w-5xl mx-auto w-full">
        <Outlet />
      </main>

      {/* Bottom Navigation for Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around items-center h-16 px-2 z-10">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn(
                "flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors",
                isActive ? "text-brand-deep" : "text-slate-500 hover:text-slate-900"
              )
            }
          >
            {({ isActive }) => (
              <>
                <item.icon className={cn("w-5 h-5", isActive && "stroke-[2.5px]")} />
                <span className="text-[10px] font-medium">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
