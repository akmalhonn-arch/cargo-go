import type { WebSocket } from 'ws';

export type ServerEvent = { type: string; data: unknown };
class Hub {
  private m = new Map<string, Set<WebSocket>>();
  add(userId: string, s: WebSocket) { (this.m.get(userId) ?? this.m.set(userId, new Set()).get(userId)!).add(s); }
  remove(userId: string, s: WebSocket) { const set = this.m.get(userId); set?.delete(s); if (set && !set.size) this.m.delete(userId); }
  send(userId: string, evt: ServerEvent) {
    for (const s of this.m.get(userId) ?? []) if (s.readyState === 1) s.send(JSON.stringify(evt));
  }
}
// Single-node hub. For multiple instances, fan out through Redis pub/sub (channel per user) behind this same interface.
export const hub = new Hub();
