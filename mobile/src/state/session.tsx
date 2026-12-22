import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, initPinning, post } from '../api/client';
import { clearTokens, loadTokens, saveTokens } from '../lib/secure';
import { Locale, setLocale } from '../i18n';
import { socket } from '../realtime/socket';

export type Me = { id: string; role: 'shipper' | 'driver' | 'admin'; displayName?: string; driver?: { onboarded: boolean; verification: 'pending' | 'approved' | 'rejected' | null; vehicles: any[] } | null };
type Ctx = { me: Me | null; ready: boolean; locale: Locale; changeLocale: (l: Locale) => void; refreshMe: () => Promise<void>; signIn: (a: string, r: string) => Promise<void>; signOut: () => Promise<void> };
const C = createContext<Ctx>(null as any);
export const useSession = () => useContext(C);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [locale, setLoc] = useState<Locale>('uz-Latn');

  const refreshMe = useCallback(async () => { try { setMe(await api<Me>('/me')); } catch { setMe(null); } }, []);
  const changeLocale = useCallback((l: Locale) => { setLocale(l); setLoc(l); SecureStore.setItemAsync('loc', l); }, []);

  useEffect(() => { (async () => {
    await initPinning();
    const l = (await SecureStore.getItemAsync('loc')) as Locale | null; if (l) changeLocale(l);
    if ((await loadTokens()).at) await refreshMe();
    setReady(true);
  })(); }, []);

  useEffect(() => { if (me) socket.start(); else socket.stop(); }, [me?.id]);

  const signIn = async (a: string, r: string) => { await saveTokens(a, r); await refreshMe(); };
  const signOut = async () => { try { await post('/auth/logout'); } catch {} await clearTokens(); socket.stop(); setMe(null); };
  return <C.Provider value={{ me, ready, locale, changeLocale, refreshMe, signIn, signOut }}>{children}</C.Provider>;
}
