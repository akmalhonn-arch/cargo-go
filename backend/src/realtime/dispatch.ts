import { pool, redis } from '../db';
import { hub } from './hub';

const RADII_KM = [3, 6, 12];
const STEP_MS = 15_000;

// Offer a requested trip to nearby, live, on-shift drivers with the right truck type; widen the ring over time.
// NOTE: setTimeout is in-process; move to a durable queue (BullMQ/pg-boss) before running multiple instances.
export async function offerTrip(tripId: string, round = 0): Promise<void> {
  const { rows: [t] } = await pool.query(
    `SELECT id, region_id, truck_type_id, status, fare_uzs, distance_km, pickup_address, dropoff_address,
            ST_Y(pickup::geometry) lat, ST_X(pickup::geometry) lng FROM trips WHERE id=$1`, [tripId]);
  if (!t || t.status !== 'requested') return;
  const ids = (await redis.geosearch(`drv:${t.region_id}:${t.truck_type_id}`, 'FROMLONLAT', t.lng, t.lat, 'BYRADIUS', RADII_KM[round], 'km', 'ASC', 'COUNT', 20)) as string[];
  if (ids.length) {
    const alive = await redis.mget(ids.map((i) => `drv:alive:${i}`));
    for (const id of ids.filter((_, i) => alive[i])) {
      hub.send(id, { type: 'dispatch.offer', data: { tripId: t.id, fareUzs: t.fare_uzs, distanceKm: Number(t.distance_km), pickupAddress: t.pickup_address, dropoffAddress: t.dropoff_address, expiresInS: 30 } });
    }
  }
  if (round < RADII_KM.length - 1) setTimeout(() => offerTrip(tripId, round + 1).catch(() => {}), STEP_MS).unref();
}
