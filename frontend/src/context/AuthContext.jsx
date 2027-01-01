import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, toEmail } from '../lib/supabase';
import { me } from '../utils/api';

export const AuthContext = createContext({});
const home = { admin: '/admin', driver: '/driver', student: '/student' };

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session) { setToken(session.access_token); setUser(await me()); }
    }).catch(() => supabase.auth.signOut()).finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setToken(session?.access_token ?? null);
      if (!session) setUser(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const login = useCallback(async ({ username, password }) => {
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(username), password });
    if (error) throw Object.assign(error, { response: { data: { message: error.message } } });
    const profile = await me();
    setUser(profile);
    navigate(profile.firstLogin ? '/profile' : home[profile.role], { replace: true });
    return profile;
  }, [navigate]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  }, [navigate]);

  const value = useMemo(() => ({ user, token, loading, login, logout, setUser }), [user, token, loading, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
