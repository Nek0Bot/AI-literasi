import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = belum dicek
  const [profile, setProfile] = useState(null);
  const [ready, setReady] = useState(false);

  const loadProfile = useCallback(async (uid) => {
    const { data } = await supabase
      .from('profiles')
      .select('id, full_name, role, class_id, class:classes(name, code)')
      .eq('id', uid)
      .maybeSingle();
    setProfile(data);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  useEffect(() => {
    if (session === undefined) return;
    if (!uid) {
      setProfile(null);
      setReady(true);
      return;
    }
    setReady(false);
    loadProfile(uid).finally(() => setReady(true));
  }, [session === undefined, uid, loadProfile]);

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    ready,
    refreshProfile: () => (uid ? loadProfile(uid) : null),
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signUp: (email, password, full_name, class_code) =>
      supabase.auth.signUp({ email, password, options: { data: { full_name, class_code } } }),
    signOut: () => supabase.auth.signOut()
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
