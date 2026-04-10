import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Wrench, Loader2 } from 'lucide-react';

export function Auth() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const requestedRole = searchParams.get('role') || 'customer';

  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Check if user profile exists
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        // Create new user profile
        await setDoc(userDocRef, {
          uid: user.uid,
          name: user.displayName || 'Anonymous',
          email: user.email,
          role: requestedRole,
          photoURL: user.photoURL,
          createdAt: serverTimestamp(),
        });
      }

      navigate('/dashboard');
    } catch (error) {
      console.error('Auth error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-slate-50 px-4 py-12">
      <Card className="max-w-md w-full shadow-xl border-slate-200">
        <CardHeader className="text-center">
          <div className="mx-auto bg-primary w-12 h-12 rounded-xl flex items-center justify-center mb-4">
            <Wrench className="w-6 h-6 text-white" />
          </div>
          <CardTitle className="text-2xl">Welcome to HomeServicesIT</CardTitle>
          <CardDescription>
            {requestedRole === 'provider' 
              ? 'Join our network of professionals and grow your business.' 
              : 'The easiest way to book and manage home services.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button 
            variant="outline" 
            className="w-full h-12 flex items-center justify-center gap-3 border-slate-300 hover:bg-slate-50"
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
                Continue with Google
              </>
            )}
          </Button>
        </CardContent>
        <CardFooter className="flex flex-col gap-4 text-center">
          <p className="text-xs text-slate-500 px-6">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
          {requestedRole === 'customer' ? (
            <p className="text-sm text-slate-600">
              Are you a service provider?{' '}
              <button 
                onClick={() => navigate('/auth?role=provider')}
                className="text-primary font-semibold hover:underline"
              >
                Join as a Pro
              </button>
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              Looking for a service?{' '}
              <button 
                onClick={() => navigate('/auth?role=customer')}
                className="text-primary font-semibold hover:underline"
              >
                Book a Service
              </button>
            </p>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
