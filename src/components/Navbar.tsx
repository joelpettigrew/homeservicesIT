import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User as FirebaseUser, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { Button } from './ui/button';
import { Home, LayoutDashboard, LogOut, User as UserIcon, Wrench } from 'lucide-react';

interface NavbarProps {
  user: FirebaseUser | null;
  profile: any;
}

export function Navbar({ user, profile }: NavbarProps) {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('/');
  };

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <div className="bg-primary p-1.5 rounded-lg">
            <Wrench className="w-5 h-5 text-white" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight hidden sm:block">
            HomeServices<span className="text-primary">IT</span>
          </span>
        </Link>

        <div className="flex items-center gap-4">
          <Link to="/" className="text-sm font-medium text-slate-600 hover:text-primary transition-colors">
            Home
          </Link>
          {user ? (
            <>
              <Link to="/dashboard" className="text-sm font-medium text-slate-600 hover:text-primary transition-colors flex items-center gap-1">
                <LayoutDashboard className="w-4 h-4" />
                Dashboard
              </Link>
              <div className="flex items-center gap-2 ml-2 pl-4 border-l border-slate-200">
                <div className="text-right hidden md:block">
                  <p className="text-xs font-semibold text-slate-900">{profile?.name || user.email}</p>
                  <p className="text-[10px] text-slate-500 capitalize">{profile?.role || 'User'}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={handleSignOut} title="Sign Out">
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </>
          ) : (
            <Link to="/auth">
              <Button size="sm">Get Started</Button>
            </Link>
          )}
        </div>
      </div>
    </nav>
  );
}
