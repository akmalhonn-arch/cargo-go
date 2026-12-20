import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { randomInt } from 'node:crypto';
import { pool } from '../db';
import { encrypt } from '../crypto';
import { HttpError } from '../errors';
import { buildQuote, QuoteInput } from './quote';
import { getTripFor, transitionTrip, TRIP_COLS } from './service';
import { offerTrip } from '../realtime/dispatch';

const Uuid = z.object({ id: z.string().uuid() });

export async function tripRoutes(app: FastifyInstance) {
  app.post('/quote', { preHandler: app.requireRole('shipper') }, async (req) => {
    const { regionId, ...q } = await buildQuote(QuoteInput.parse(req.body));
    return q;
  });

  app.post('/', { preHandler: app.requireRole('shipper') }, async (req, reply) => {
    const key = z.string().min(8).max(100).parse(req.headers['idempotency-key']); // required: safe retries on flaky mobile networks
    const b = QuoteInput.extend({ note: z.string().max(500).optional() }).parse(req.body);
    const q = await buildQuote(b);
    const otp = String(randomInt(0, 10000)).padStart(4, '0');
    const { rows } = await pool.query(
      `INSERT INTO trips(region_id,shipper_id,cargo_type_id,truck_type_id,weight_kg,volume_m3,note,
         pickup,pickup_address,pickup_geohash,dropoff,dropoff_address,distance_km,eta_min,fare_uzs,commission_bps,delivery_otp_enc,idempotency_key)
       VALUES($1,$2,$3,$4,$5,$6,$7,
         ST_SetSRID(ST_MakePoint($8,$9),4326)::geography,$10,ST_GeoHash(ST_SetSRID(ST_MakePoint($8,$9),4326),6),
         ST_SetSRID(ST_MakePoint($11,$12),4326)::geography,$13,$14,$15,$16,$17,$18,$19)
       ON CONFLICT (shipper_id, idempotency_key) DO NOTHING RETURNING id`,
      [q.regionId, req.user.id, b.cargoTypeId, b.truckTypeId, b.weightKg, b.volumeM3 ?? null, b.note ?? null,
       b.pickup.lng, b.pickup.lat, b.pickup.address ?? null, b.dropoff.lng, b.dropoff.lat, b.dropoff.address ?? null,
       q.distanceKm, q.etaMin, q.fareUzs, q.commissionBps, encrypt(otp), key]);
    let id = rows[0]?.id;
    if (id) offerTrip(id).catch(() => {});
    else id = (await pool.query('SELECT id FROM trips WHERE shipper_id=$1 AND idempotency_key=$2', [req.user.id, key])).rows[0].id; // replay
    reply.code(rows[0] ? 201 : 200);
    return getTripFor(req.user, id);
  });

  app.get('/', { preHandler: app.authenticate }, async (req) => {
    const col = req.user.role === 'driver' ? 'driver_id' : req.user.role === 'shipper' ? 'shipper_id' : null;
    if (!col) throw new HttpError(400, 'use_admin_endpoints');
    const { rows } = await pool.query(`SELECT ${TRIP_COLS} FROM trips t WHERE t.${col}=$1 ORDER BY t.created_at DESC LIMIT 50`, [req.user.id]);
    return { trips: rows };
  });

  // Polling fallback for open jobs near the driver (WebSocket offers are the primary channel).
  app.get('/nearby', { preHandler: app.requireRole('driver') }, async (req) => {
    const q = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), radiusKm: z.coerce.number().min(1).max(50).default(10) }).parse(req.query);
    const { rows } = await pool.query(
      `SELECT ${TRIP_COLS} FROM trips t
       WHERE t.status='requested' AND t.region_id=$1
         AND t.truck_type_id IN (SELECT truck_type_id FROM vehicles WHERE driver_id=$2 AND status='active')
         AND ST_DWithin(t.pickup, ST_SetSRID(ST_MakePoint($3,$4),4326)::geography, $5)
       ORDER BY t.pickup <-> ST_SetSRID(ST_MakePoint($3,$4),4326)::geography LIMIT 20`,
      [req.user.regionId, req.user.id, q.lng, q.lat, q.radiusKm * 1000]);
    return { trips: rows };
  });

  app.get('/:id', { preHandler: app.authenticate }, async (req) => getTripFor(req.user, Uuid.parse(req.params).id));

  app.post('/:id/accept', { preHandler: app.requireRole('driver') }, async (req) =>
    transitionTrip(req.user, Uuid.parse(req.params).id, 'matched'));
  app.post('/:id/release', { preHandler: app.requireRole('driver') }, async (req) =>
    transitionTrip(req.user, Uuid.parse(req.params).id, 'requested'));
  app.post('/:id/cancel', { preHandler: app.authenticate }, async (req) =>
    transitionTrip(req.user, Uuid.parse(req.params).id, 'cancelled'));
  app.post('/:id/confirm', { preHandler: app.requireRole('shipper') }, async (req) =>
    transitionTrip(req.user, Uuid.parse(req.params).id, 'completed'));

  // Driver milestones. `delivered` requires the shipper-held OTP (proof of delivery).
  app.post('/:id/status', { preHandler: app.requireRole('driver') }, async (req) => {
    const b = z.object({ to: z.enum(['en_route_pickup', 'loading', 'in_transit', 'delivered']), otp: z.string().regex(/^\d{4}$/).optional() }).parse(req.body);
    return transitionTrip(req.user, Uuid.parse(req.params).id, b.to, { otp: b.otp });
  });
}
