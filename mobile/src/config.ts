export const API_HOST = process.env.EXPO_PUBLIC_API_HOST ?? 'localhost:8080';
export const SECURE = !/^(localhost|127\.|10\.|192\.168\.)/.test(API_HOST);
export const BASE = `${SECURE ? 'https' : 'http'}://${API_HOST}/v1`;
export const WS_URL = `${SECURE ? 'wss' : 'ws'}://${API_HOST}/v1/ws`;
export const PINS = (process.env.EXPO_PUBLIC_SPKI_PINS ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
export const FALLBACK_CENTER = { latitude: 41.0011, longitude: 71.6726 }; // only until the catalog (region) loads
