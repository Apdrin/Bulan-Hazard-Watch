'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

const AuthContext = createContext({
  user: null,
  profile: null,
  loading: true,
  profileLoading: false,
  profileError: '',
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const profileRequest = useRef(0);

  const loadProfile = useCallback(async (u) => {
    const request = ++profileRequest.current;
    if (!u) {
      setProfile(null);
      setProfileError('');
      setProfileLoading(false);
      return;
    }

    setProfile(null);
    setProfileError('');
    setProfileLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', u.id)
        .maybeSingle();
      if (error) throw error;
      if (request !== profileRequest.current) return;
      if (!data) {
        setProfileError(
          'No account profile was found. Confirm supabase/schema.sql ran successfully and this user has a row in public.profiles.'
        );
        return;
      }
      setProfile(data);
    } catch (error) {
      if (request === profileRequest.current) {
        setProfileError(`Unable to load your account profile: ${error.message || 'Unknown error'}`);
      }
    } finally {
      if (request === profileRequest.current) setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      setUser(u);
      if (!u) {
        loadProfile(null);
      } else {
        // Defer Supabase queries until the auth callback has returned.
        setTimeout(() => {
          if (active) loadProfile(u);
        }, 0);
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) throw error;
      const u = data.session?.user ?? null;
      setUser(u);
      setLoading(false);
      loadProfile(u);
    }).catch((error) => {
      if (!active) return;
      setProfileError(`Unable to restore your session: ${error.message || 'Unknown error'}`);
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
      profileRequest.current += 1;
    };
  }, [loadProfile]);

  return (
    <AuthContext.Provider value={{ user, profile, loading, profileLoading, profileError }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

// Redirects to /login if not signed in, and to /dashboard if the role does not match.
export function useGuard(requiredRole) {
  const auth = useAuth();
  const router = useRouter();
  const { user, profile, loading } = auth;

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
    } else if (requiredRole && profile && profile.role !== requiredRole) {
      router.replace('/dashboard');
    }
  }, [loading, user, profile, requiredRole, router]);

  const ready = !loading && !!user && (!requiredRole || (!!profile && profile.role === requiredRole));
  return { ...auth, ready };
}
