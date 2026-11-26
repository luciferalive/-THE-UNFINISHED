'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { isConfigured, supabase } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';

type Ctx = { user: User | null; profile: Profile | null; loading: boolean; configured: boolean; refreshProfile: () => Promise<void>; signOut: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ user: null, profile: null, loading: true, configured: false, refreshProfile: async () => {}, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(configured);

  const loadProfile = useCallback(async (u: User | null) => {
    if (!u) { setProfile(null); return; }
    const r = await supabase().from('profiles').select('*').eq('id', u.id).maybeSingle();
    setProfile((r.data as Profile) ?? null);
  }, []);

  useEffect(() => {
    if (!configured) return;
    const sb = supabase();
    sb.auth.getUser().then(async ({ data }) => { setUser(data.user); await loadProfile(data.user); setLoading(false); });
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => { setUser(session?.user ?? null); loadProfile(session?.user ?? null); });
    return () => sub.subscription.unsubscribe();
  }, [configured, loadProfile]);

  const value = useMemo<Ctx>(() => ({
    user, profile, loading, configured,
    refreshProfile: () => loadProfile(user),
    signOut: async () => { await supabase().auth.signOut(); setUser(null); setProfile(null); },
  }), [user, profile, loading, configured, loadProfile]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
