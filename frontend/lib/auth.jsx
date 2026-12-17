'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, isDemoMode } from './supabase.js';

const AuthContext = createContext(null);
const DEMO_KEY = 'innohome-ais-demo-user';

function readDemoUser() {
  try {
    const raw = sessionStorage.getItem(DEMO_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearDemoUser() {
  try {
    sessionStorage.removeItem(DEMO_KEY);
  } catch {
    /* ignore */
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (isDemoMode) {
      setUser(readDemoUser());
      setReady(true);
      return undefined;
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        clearDemoUser();
        setUser(data.session.user);
      } else {
        setUser(readDemoUser());
      }
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        clearDemoUser();
        setUser(session.user);
      } else {
        setUser(readDemoUser());
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signIn = useCallback(async (email, password) => {
    if (isDemoMode) throw new Error('ยังไม่ได้ต่อ Supabase กรุณากด "เข้าสู่โหมดเดโม"');
    clearDemoUser();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(error.message === 'Invalid login credentials' ? 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' : error.message);
    }
  }, []);

  const enterDemo = useCallback(() => {
    const demo = {
      id: 'demo-innohome',
      isDemo: true,
      email: 'chayapha@inno-brand.com',
      user_metadata: { name: 'คุณชญาภา วิมลเศรษฐ · InnoHome' },
    };
    try {
      sessionStorage.setItem(DEMO_KEY, JSON.stringify(demo));
    } catch {
      /* ignore */
    }
    setUser(demo);
  }, []);

  const signOut = useCallback(async () => {
    const wasDemo = Boolean(user?.isDemo || user?.id === 'demo-innohome');
    clearDemoUser();
    setUser(null);
    if (!isDemoMode && !wasDemo) {
      await supabase.auth.signOut();
    }
  }, [user]);

  const isDemoSession = isDemoMode || Boolean(user?.isDemo || user?.id === 'demo-innohome');

  const value = useMemo(
    () => ({ user, ready, isDemoSession, signIn, signOut, enterDemo }),
    [user, ready, isDemoSession, signIn, signOut, enterDemo],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function displayName(user) {
  return user?.user_metadata?.name || user?.email?.split('@')[0] || 'ผู้ใช้งาน';
}
