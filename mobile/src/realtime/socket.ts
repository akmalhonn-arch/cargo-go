import { WS_URL } from '../config';
import { api } from '../api/client';
import { loadTokens } from '../lib/secure';

type Fn = (d: any) => void;
class Socket {
  private ws?: WebSocket; private subs = new Map<string, Set<Fn>>(); private retry = 0; private stopped = true; private timer?: ReturnType<typeof setTimeout>;
  start() { if (!this.stopped) return; this.stopped = false; this.open(); }
  stop() { this.stopped = true; clearTimeout(this.timer); this.ws?.close(); this.ws = undefined; }
  private async open() {
    try { await api('/me'); } catch {}                   // refreshes an expired access token before the upgrade
    const { at } = await loadTokens();
    if (!at || this.stopped) return;
    const ws = new (WebSocket as any)(WS_URL, undefined, { headers: { authorization: `Bearer ${at}` } }) as WebSocket;
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.emit('_open', null); };
    ws.onmessage = (e) => { try { const m = JSON.parse(String(e.data)); this.emit(m.type, m.data); } catch {} };
    ws.onclose = () => { if (this.stopped) return; const d = Math.min(30000, 1000 * 2 ** this.retry++) + Math.random() * 500; this.timer = setTimeout(() => this.open(), d); };
    ws.onerror = () => {};
  }
  send(type: string, data: unknown) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ type, data })); }
  on(type: string, fn: Fn) { (this.subs.get(type) ?? this.subs.set(type, new Set()).get(type)!).add(fn); return () => { this.subs.get(type)?.delete(fn); }; }
  private emit(type: string, d: unknown) { this.subs.get(type)?.forEach((f) => f(d)); }
}
export const socket = new Socket();
