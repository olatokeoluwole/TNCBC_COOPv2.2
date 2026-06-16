import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, type Profile } from '../lib/supabase';
import { User, Session } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
  checkStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string, userEmail?: string, fullName?: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      
      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching profile:', error);
      }
      
      if (data) {
        let currentProfile = data as Profile;
        if ((userEmail?.toLowerCase() === 'olatokeoluwole@gmail.com' || userEmail?.toLowerCase() === 'citymakersdiary@gmail.com') && data.role !== 'admin') {
           const { data: updated } = await supabase.from('profiles').update({ role: 'admin' }).eq('id', userId).select().single();
           if (updated) { 
               setProfile(updated as Profile); 
               return; 
           } else {
               console.warn('Backend role update failed due to RLS, coercing UI role to admin locally.');
               currentProfile = { ...currentProfile, role: 'admin' };
           }
        }
        setProfile(currentProfile);
      } else {
        console.warn('Profile not found. Creating fallback profile.');
        const fallbackRole = (userEmail?.toLowerCase() === 'olatokeoluwole@gmail.com' || userEmail?.toLowerCase() === 'citymakersdiary@gmail.com') ? 'admin' : 'member';
        
        const { data: newProfile, error: insertError } = await supabase.from('profiles').insert({
          id: userId,
          email: userEmail || 'unknown@example.com',
          full_name: fullName || 'System User',
          role: fallbackRole
        }).select().single();
        
        if (newProfile) {
          setProfile(newProfile as Profile);
        } else {
          console.error('Insert fallback failed. RLS might be blocking. Using local artificial profile.', insertError);
          setProfile({
            id: userId,
            email: userEmail || 'unknown@example.com',
            full_name: fullName || 'System User',
            role: fallbackRole,
            created_at: new Date().toISOString()
          });
        }
      }
    } catch (error) {
      console.error('Unexpected error fetching profile:', error);
    }
  };

  const checkStatus = async () => {
    setLoading(true);
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id, session.user.email, session.user.user_metadata?.full_name);
      } else {
        setProfile(null);
      }
    } catch (err) {
      console.error("Auth status error:", err);
      setSession(null);
      setUser(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Handle popup session transmission
    if (window.opener) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          window.opener.postMessage({ type: 'OAUTH_SESSION', session }, '*');
          window.close();
        }
      }).catch(err => console.error("Popup session error:", err));
      
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
          window.opener.postMessage({ type: 'OAUTH_SESSION', session }, '*');
          window.close();
        }
      });
      return () => subscription.unsubscribe();
    }

    const handleMessage = async (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_SESSION' && event.data.session) {
        const { session: newSession } = event.data;
        const { data, error } = await supabase.auth.setSession({
          access_token: newSession.access_token,
          refresh_token: newSession.refresh_token,
        });
        
        if (error) {
          console.error("Failed to set session from popup:", error);
        } else if (data.session) {
          setSession(data.session);
          setUser(data.session.user);
          await fetchProfile(data.session.user.id, data.session.user.email, data.session.user.user_metadata?.full_name);
        }
      }
    };
    window.addEventListener('message', handleMessage);

    checkStatus();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id, session.user.email, session.user.user_metadata?.full_name);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      window.removeEventListener('message', handleMessage);
      subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, profile, session, loading, signOut, checkStatus }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
