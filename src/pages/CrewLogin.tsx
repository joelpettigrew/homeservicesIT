import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Lock, Loader2, AlertCircle, ChevronRight, Building } from 'lucide-react';
import { db, collection, query, where, getDocs } from '../firebase';

export const CrewLogin: React.FC = () => {
  const navigate = useNavigate();
  const [crewName, setCrewName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const q = query(
        collection(db, 'crews'),
        where('name', '==', crewName),
        where('password', '==', password)
      );
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        setError('Invalid crew name or password.');
        setLoading(false);
        return;
      }

      const crewData = { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as any;
      
      localStorage.setItem('crew_session', JSON.stringify({
        id: crewData.id,
        name: crewData.name,
        ownerId: crewData.ownerId,
        loginTime: new Date().toISOString()
      }));

      navigate('/crew-dashboard');
    } catch (err) {
      console.error('Crew login error:', err);
      setError('An error occurred during login. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="w-20 h-20 bg-brand-navy/5 rounded-[2.5rem] flex items-center justify-center mx-auto shadow-lg shadow-brand-navy/5">
            <Users className="w-10 h-10 text-brand-navy" />
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">Crew Login</h1>
          <p className="text-slate-500 font-medium">Enter your crew credentials to start your day</p>
        </div>

        <form onSubmit={handleLogin} className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-xl shadow-slate-200/50 space-y-6">
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Crew Name</label>
              <div className="relative">
                <Building className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  required
                  type="text"
                  value={crewName}
                  onChange={(e) => setCrewName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all font-medium"
                  placeholder="e.g. North Crew"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Shared Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-100 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy transition-all font-medium"
                  placeholder="••••••••"
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-center gap-3 text-red-700 text-sm animate-in shake duration-300">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-brand-navy text-white py-4 rounded-2xl font-bold text-lg hover:bg-brand-deep transition-all active:scale-95 shadow-lg shadow-brand-navy/10 flex items-center justify-center gap-3"
          >
            {loading ? (
              <Loader2 className="w-6 h-6 animate-spin" />
            ) : (
              <>
                Access Dashboard
                <ChevronRight className="w-6 h-6" />
              </>
            )}
          </button>
        </form>

        <div className="text-center">
          <button
            onClick={() => navigate('/')}
            className="text-slate-400 text-sm font-bold hover:text-slate-600 transition-colors"
          >
            Owner Login
          </button>
        </div>
      </div>
    </div>
  );
};
