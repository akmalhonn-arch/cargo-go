import { pool, redis, audit } from '../db';
import { AuthUser } from '../auth/tokens';
import { HttpError } from '../errors';
import { decrypt, safeEqual } from '../crypto';
import { assertTransition, InvalidTransition, TripStatus, Actor, ACTIVE } from './stateMachine';
import { hub } from '../realtime/hub';
import { offerTrip } from '../realtime/dispatch';

export const TRIP_COLS = `t.id, t.region_id, t.shipper_id, t.driver_id, t.status, t.cargo_type_id, t.truck_type_id,
  t.weight_kg, t.volume_m3, t.note, t.distance_km, t.eta_min, t.fare_uzs, t.pickup_address, t.dropoff_address,
  ST_Y(t.pickup::geometry) pickup_lat, ST_X(t.pickup::geometry) pickup_lng,
  ST_Y(t.dropoff::geometry) dropoff_lat, ST_X(t.dropoff::geometry) dropoff_lng, t.created_at`;

// Object-level authorization: you only ever see trips you own, are assigned to, or (admin) everything.
// Non-participants get 404, not 403, so ids can't be probed.
export async function getTripFor(user: AuthUser, id: string) {
  const { rows: [t] } = await pool.query(`SELECT ${TRIP_COLS}, t.delivery_otp_enc FROM trips t WHERE t.id=$1`, [id]);
  const allowed = t && (user.role === 'admin' || t.shipper_id === user.id || t.driver_id === user.id);
  if (!allowed) throw new HttpError(404, 'not_found');
  const { delivery_otp_enc, ...view } = t;
  return user.id === t.shipper_id ? { ...view, deliveryOtp: decrypt(delivery_otp_enc) } : view; // only the shipper sees the POD code
}

function resolveActor(user: AuthUser, t: any, to: TripStatus): Actor {
  if (user.role === 'admin') return 'admin';
  if (user.role === 'shipper') { if (t.shipper_id !== user.id) throw new HttpError(404, 'not_found'); return 'shipper'; }
  if (to === 'matched') return 'driver';               // accepting an open offer
  if (t.driver_id !== user.id) throw new HttpError(404, 'not_found');
  return 'driver';
}

async function assertDriverEligible(c: any, driverId: string, t: any) {
  const { rows: [d] } = await c.query(
    `SELECT 1 FROM driver_profiles dp JOIN vehicles v ON v.driver_id=dp.user_id
     WHERE dp.user_id=$1 AND dp.verification_status='approved' AND dp.region_id=$2
       AND v.status='active' AND v.truck_type_id=$3 LIMIT 1`, [driverId, t.region_id, t.truck_type_id]);
  if (!d) throw new HttpError(403, 'driver_not_eligible');
}

async function verifyPod(t: any, otp?: string) {
  if (!otp) throw new HttpError(422, 'pod_otp_required');
  const key = `pod:att:${t.id}`;
  const n = await redis.incr(key); if (n === 1) await redis.expire(key, 3600);
  if (n > 5) throw new HttpError(429, 'too_many_attempts');
  if (!safeEqual(decrypt(t.delivery_otp_enc), otp)) throw new HttpError(422, 'pod_otp_invalid');
}

export async function transitionTrip(user: AuthUser, tripId: string, to: TripStatus, opts: { otp?: string } = {}) {
  const c = await pool.connect();
  let t: any, from: TripStatus, actor: Actor;
  try {
    await c.query('BEGIN');
    ({ rows: [t] } = await c.query('SELECT * FROM trips WHERE id=$1 FOR UPDATE', [tripId])); // row lock serialises concurrent transitions
    if (!t) throw new HttpError(404, 'not_found');
    from = t.status; actor = resolveActor(user, t, to);
    try { assertTransition(from, to, actor); } catch (e) { if (e instanceof InvalidTransition) throw new HttpError(409, 'invalid_transition', e.message); throw e; }
    if (to === 'matched') await assertDriverEligible(c, user.id, t);
    if (to === 'delivered') await verifyPod(t, opts.otp);

    const sets = ['status=$2', 'updated_at=now()']; const params: any[] = [tripId, to];
    if (to === 'matched') { params.push(user.id); sets.push(`driver_id=$${params.length}`, 'matched_at=now()'); }
    if (to === 'requested') sets.push('driver_id=NULL');
    const ts: Partial<Record<TripStatus, string>> = { in_transit: 'picked_up_at', delivered: 'delivered_at', completed: 'completed_at', cancelled: 'cancelled_at' };
    if (ts[to]) sets.push(`${ts[to]}=now()`);
    await c.query(`UPDATE trips SET ${sets.join(',')} WHERE id=$1`, params);
    await c.query('INSERT INTO trip_events(trip_id,actor_id,actor_role,from_status,to_status) VALUES($1,$2,$3,$4,$5)', [tripId, user.id, actor, from, to]);
    await audit(c, user.id, `trip.${to}`, 'trip', tripId, { from, actor });
    await c.query('COMMIT');
  } catch (e: any) {
    await c.query('ROLLBACK').catch(() => {});
    if (e.code === '23505') throw new HttpError(409, 'driver_already_has_active_trip'); // one_active_trip_per_driver
    throw e;
  } finally { c.release(); }

  // ---- after commit: side effects ----
  const driverId = to === 'matched' ? user.id : to === 'requested' ? null : t.driver_id;
  if (driverId) {
    if (ACTIVE.includes(to)) await redis.set(`driver:active:${driverId}`, `${tripId}:${t.shipper_id}`, 'EX', 86400);
    else await redis.del(`driver:active:${driverId}`);
  }
  if (from === 'matched' && to === 'requested' && t.driver_id) await redis.del(`driver:active:${t.driver_id}`);
  const evt = { type: 'trip.updated', data: { tripId, status: to } };
  hub.send(t.shipper_id, evt); if (driverId) hub.send(driverId, evt); if (t.driver_id && t.driver_id !== driverId) hub.send(t.driver_id, evt);
  if (to === 'requested') offerTrip(tripId).catch(() => {});
  return getTripFor(user, tripId);
}
