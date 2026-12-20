import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool, redis } from '../db';
import { hub } from './hub';

const Msg = z.discriminatedUnion('type', [
  z.object({ type: z.literal('shift.set'), data: z.object({ online: z.boolean(), truckTypeId: z.string().uuid().optional() }) }),
  z.object({ type: z.literal('driver.location'), data: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), heading: z.number().optional(), speed: z.number().optional() }) }),
  z.object({ type: z.literal('ping'), data: z.any().optional() }),
]);

export async function wsRoutes(app: FastifyInstance) {
  // Auth happens on the HTTP upgrade request (Authorization header) — never put tokens in the URL.
  app.get('/ws', { websocket: true, preValidation: app.authenticate }, (socket, req) => {
    const u = req.user;
    hub.add(u.id, socket);
    let lastLoc = 0;
    socket.on('close', () => hub.remove(u.id, socket));
    socket.on('message', async (raw: Buffer) => {
      try {
        if (raw.length > 2048) return socket.close(1009);
        const m = Msg.parse(JSON.parse(raw.toString()));
        if (m.type === 'ping') return socket.send(JSON.stringify({ type: 'pong' }));
        if (u.role !== 'driver') return socket.send(JSON.stringify({ type: 'error', data: { code: 'forbidden' } }));

        if (m.type === 'shift.set') {
          if (!m.data.online) {
            const s = await redis.get(`shift:${u.id}`);
            if (s) { const j = JSON.parse(s); await redis.zrem(`drv:${j.regionId}:${j.truckTypeId}`, u.id); }
            await redis.del(`shift:${u.id}`, `drv:alive:${u.id}`);
            return;
          }
          const { rows: [v] } = await pool.query(
            `SELECT v.truck_type_id FROM driver_profiles dp JOIN vehicles v ON v.driver_id=dp.user_id
             WHERE dp.user_id=$1 AND dp.verification_status='approved' AND v.status='active' AND v.truck_type_id=COALESCE($2, v.truck_type_id) LIMIT 1`,
            [u.id, m.data.truckTypeId ?? null]);
          if (!v) return socket.send(JSON.stringify({ type: 'error', data: { code: 'driver_not_eligible' } }));
          await redis.set(`shift:${u.id}`, JSON.stringify({ regionId: u.regionId, truckTypeId: v.truck_type_id }), 'EX', 43200);
          return socket.send(JSON.stringify({ type: 'shift.ok', data: { truckTypeId: v.truck_type_id } }));
        }

        // driver.location — only accepted during an active shift or trip (location privacy)
        const now = Date.now(); if (now - lastLoc < 900) return; lastLoc = now;
        const [shift, active] = await Promise.all([redis.get(`shift:${u.id}`), redis.get(`driver:active:${u.id}`)]);
        if (!shift && !active) return;
        const { lat, lng, heading, speed } = m.data;
        if (shift) {
          const j = JSON.parse(shift);
          await redis.geoadd(`drv:${j.regionId}:${j.truckTypeId}`, lng, lat, u.id);
          await redis.set(`drv:alive:${u.id}`, '1', 'EX', 45);
        }
        if (active) { // share position with the shipper of the active trip only
          const [tripId, shipperId] = active.split(':');
          hub.send(shipperId, { type: 'trip.driver_location', data: { tripId, lat, lng, heading, speed, at: now } });
        }
      } catch { socket.send(JSON.stringify({ type: 'error', data: { code: 'bad_message' } })); }
    });
  });
}
