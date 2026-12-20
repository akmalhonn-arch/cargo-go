import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { API_HOST, BASE, PINS, SECURE } from '../config';
import { clearTokens, loadTokens, saveTokens } from '../lib/secure';

let deviceId: string | null = null;
export async function getDeviceId() {
  if (deviceId) return deviceId;
  deviceId = await SecureStore.getItemAsync('did');
  if (!deviceId) { deviceId = Crypto.randomUUID(); await SecureStore.setItemAsync('did', deviceId); }
  return deviceId;
}

/** Certificate pinning is optional until you have two SPKI pins; it needs a dev/production build (not Expo Go). */
export async function initPinning() {
  if (!SECURE || PINS.length < 2) return;
  try {
    const m = require('react-native-ssl-public-key-pinning');
    await m.initializeSslPinning({ [API_HOST]: { includeSubdomains: true, publicKeyHashes: PINS } });
  } catch (e) { console.warn('SSL pinning unavailable', e); }
}

let refreshing: Promise<boolean> | null = null; // single-flight: parallel 401s must not burn the rotating token twice
async function refresh(): Promise<boolean> {
  const { rt } = await loadTokens();
  if (!rt) return false;
  const r = await fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt, deviceId: await getDeviceId() }) });
  if (!r.ok) { if (r.status === 401) await clearTokens(); return false; }
  const j = await r.json(); await saveTokens(j.accessToken, j.refreshToken); return true;
}

export class ApiError extends Error { constructor(public status: number, public code: string) { super(code); } }

export async function api<T = any>(path: string, init: RequestInit & { idempotencyKey?: string } = {}, retry = true): Promise<T> {
  const { at } = await loadTokens();
  const headers: Record<string, string> = { 'content-type': 'application/json', ...(init.headers as any) };
  if (at) headers.authorization = `Bearer ${at}`;
  if (init.idempotencyKey) headers['idempotency-key'] = init.idempotencyKey;
  const r = await fetch(`${BASE}${path}`, { ...init, headers });
  if (r.status === 401 && retry && !path.startsWith('/auth/')) {
    refreshing ??= refresh().finally(() => { refreshing = null; });
    if (await refreshing) return api<T>(path, init, false);
  }
  if (!r.ok) { const b = await r.json().catch(() => null); throw new ApiError(r.status, b?.error?.code ?? 'error'); }
  return r.json();
}
export const post = <T = any>(path: string, body?: unknown, idempotencyKey?: string) => api<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined, idempotencyKey });
export const newKey = () => Crypto.randomUUID();

export async function requestOtp(phone: string) { return post('/auth/otp/request', { phone, deviceId: await getDeviceId() }); }
export async function verifyOtp(phone: string, code: string, role: 'shipper' | 'driver') {
  return post<{ accessToken: string; refreshToken: string }>('/auth/otp/verify', { phone, code, role, deviceId: await getDeviceId() });
}
