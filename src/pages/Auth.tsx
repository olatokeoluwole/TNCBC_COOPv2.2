import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { LogIn, Key, Mail, AlertTriangle, ShieldCheck } from 'lucide-react';
import { cn } from '../lib/utils';
import { useNavigate } from 'react-router-dom';

export default function Auth() {
  const [isFirstStartup, setIsFirstStartup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const { checkStatus, session } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (session) {
      navigate('/');
    }
  }, [session, navigate]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      if (isFirstStartup) {
        // Sign up with auto-confirmation for testing / actual setup
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });

        if (error) {
          if (error.message.includes('pre-registered')) {
             setErrorMsg('Your email is not on the admin pre-registered list.');
          } else {
             setErrorMsg(error.message);
          }
        } else {
          // If signup requires confirmation normally, maybe they can't login yet
          if (data.session) {
             await checkStatus();
             navigate('/');
          } else {
             setErrorMsg('Account created! Please check your email and verify your account to log in.');
          }
        }
      } else {
        // Sign in
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) setErrorMsg(error.message);
        if (data.session) {
          await checkStatus();
          navigate('/');
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
           skipBrowserRedirect: true,
           redirectTo: `${window.location.origin}/`,
        }
      });
      if (error) {
         setErrorMsg(error.message);
      } else if (data?.url) {
         // Open Google Auth in a popup to prevent iframe 403 errors
         const popup = window.open(data.url, 'google-oauth', 'width=500,height=600');
         if (!popup) setErrorMsg('Popup blocked. Please allow popups for this site.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error executing Google Login');
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 geometric-bg text-slate-100 font-sans">
      <div className="w-full max-w-md bg-slate-50 border-8 border-slate-900 text-slate-900 shadow-2xl relative">
        <div className="absolute -top-10 -left-10 w-20 h-20 bg-emerald-500 z-[-1]"></div>
        
        <div className="p-8 border-b border-slate-200">
           <div className="flex items-center gap-3 mb-2">
             <div className="w-10 h-10 bg-emerald-500 flex items-center justify-center font-bold text-xl text-slate-900">C</div>
             <h1 className="text-xl font-bold tracking-tight uppercase">Coop Investment</h1>
           </div>
           <p className="text-xs text-slate-500 font-mono tracking-tighter uppercase">Authorized Personnel Only</p>
        </div>

        <div className="p-8 space-y-6">
           {errorMsg && (
             <div className="p-3 bg-red-50 border-l-4 border-red-500 text-red-700 text-[11px] font-mono flex items-start gap-2">
               <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
               <span>{errorMsg}</span>
             </div>
           )}

           <form onSubmit={handleAuth} className="space-y-4">
             <div>
               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Email Address</label>
               <input 
                 type="email" 
                 required
                 value={email}
                 onChange={e => setEmail(e.target.value)}
                 className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
                 placeholder="your@email.com"
               />
             </div>
             <div>
               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Password</label>
               <input 
                 type="password" 
                 required
                 value={password}
                 onChange={e => setPassword(e.target.value)}
                 className="w-full px-3 py-2 border border-slate-300 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-colors"
                 placeholder="••••••••"
               />
             </div>

             <button 
               type="submit" 
               disabled={loading}
               className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold uppercase shadow-sm transition-colors flex items-center justify-center gap-2"
             >
               {isFirstStartup ? <ShieldCheck className="w-4 h-4"/> : <LogIn className="w-4 h-4" />}
               {loading ? 'Processing...' : isFirstStartup ? 'Claim Account' : 'Secure Login'}
             </button>
           </form>

           <div className="flex items-center gap-4 my-6">
             <div className="flex-1 h-px bg-slate-200"></div>
             <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">OR</span>
             <div className="flex-1 h-px bg-slate-200"></div>
           </div>

           <button 
             onClick={handleGoogle}
             type="button"
             className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold uppercase border border-slate-300 transition-colors flex items-center justify-center gap-2"
           >
             <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
             </svg>
             Google Single Sign-On
           </button>
        </div>

        <div className="p-4 bg-slate-900 border-t border-slate-800 text-center">
            <button 
              onClick={() => setIsFirstStartup(!isFirstStartup)}
              className="text-[10px] text-emerald-400 hover:text-emerald-300 font-mono tracking-tighter uppercase underline decoration-emerald-800 underline-offset-4"
            >
              {isFirstStartup ? 'Return to Default Login' : 'First Time Setup for Pre-registered Users?'}
            </button>
        </div>
      </div>
    </div>
  );
}
