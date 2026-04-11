import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { auth, db, doc, getDoc, onAuthStateChanged, onSnapshot } from '../firebase';

interface AuthGuardProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children, requireAdmin = false }) => {
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const location = useLocation();

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log('AuthGuard: Auth state changed', { email: user?.email, uid: user?.uid });
      
      if (user) {
        setAuthenticated(true);
        if (requireAdmin) {
          const userDocRef = doc(db, 'users', user.uid);
          unsubDoc = onSnapshot(userDocRef, (snap) => {
            const isDefaultAdmin = user.email?.toLowerCase() === 'pettigrewjoel@gmail.com';
            const data = snap.exists() ? snap.data() : null;
            const role = data?.role;
            
            console.log('AuthGuard: Admin check', { isDefaultAdmin, role, exists: snap.exists() });

            // Robust check: either role matches OR it's the default admin email
            if (role === 'admin' || role === 'site_admin' || isDefaultAdmin) {
              setIsAdmin(true);
            } else {
              setIsAdmin(false);
            }
            setLoading(false);
          }, (err) => {
            console.error('AuthGuard: Error checking admin status:', err);
            // Fallback to email check if Firestore fails
            setIsAdmin(user.email?.toLowerCase() === 'pettigrewjoel@gmail.com');
            setLoading(false);
          });
        } else {
          setLoading(false);
        }
      } else {
        setAuthenticated(false);
        setIsAdmin(false);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (unsubDoc) unsubDoc();
    };
  }, [requireAdmin]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-brand-navy"></div>
      </div>
    );
  }

  if (!authenticated) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};
