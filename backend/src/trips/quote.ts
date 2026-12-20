import { z } from 'zod';
import { pool } from '../db';
import { HttpError } from '../errors';

export const Point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), address: z.string().max(300).optional() });
export const QuoteInput = z.object({
  pickup: Point, dropoff: Point,
  truckTypeId: z.string().uuid(), cargoTypeId: z.string().uuid(),
  weightKg: z.number().int().positive().max(100000), volumeM3: z.number().positive().max(200).optional(),
});
export type QuoteInput = z.infer<typeof QuoteInput>;

const ROAD_FACTOR = 1.3; // straight-line -> road estimate; replace with OSRM/Valhalla/Google routing in production
const AVG_KMH = 35;

export const computeFare = (t: { base_uzs: number; per_km_uzs: number; min_fare_uzs: number }, km: number) =>
  Math.max(Math.round((t.base_uzs + Math.ceil(km) * t.per_km_uzs) / 500) * 500, t.min_fare_uzs);

export async function buildQuote(i: QuoteInput) {
  // Region is resolved from the pickup location — no city is hardcoded anywhere.
  const { rows: [r] } = await pool.query(
    `WITH p AS (SELECT ST_SetSRID(ST_MakePoint($1,$2),4326)::geography g),
          d AS (SELECT ST_SetSRID(ST_MakePoint($3,$4),4326)::geography g)
     SELECT r.id, ST_Distance(p.g, d.g)/1000.0 AS km, ST_DWithin(r.center, d.g, r.service_radius_m) AS drop_ok
     FROM regions r, p, d
     WHERE r.is_active AND ST_DWithin(r.center, p.g, r.service_radius_m)
     ORDER BY ST_Distance(r.center, p.g) LIMIT 1`,
    [i.pickup.lng, i.pickup.lat, i.dropoff.lng, i.dropoff.lat]);
  if (!r) throw new HttpError(422, 'pickup_outside_service_area');
  if (!r.drop_ok) throw new HttpError(422, 'dropoff_outside_service_area');

  const { rows: [t] } = await pool.query(
    `SELECT tt.max_weight_kg, tt.max_volume_m3, t.base_uzs, t.per_km_uzs, t.min_fare_uzs, t.commission_bps
     FROM region_truck_types rt JOIN truck_types tt ON tt.id=rt.truck_type_id
     JOIN tariffs t ON t.region_id=rt.region_id AND t.truck_type_id=rt.truck_type_id
     WHERE rt.region_id=$1 AND rt.truck_type_id=$2 AND rt.enabled`, [r.id, i.truckTypeId]);
  if (!t) throw new HttpError(422, 'truck_type_unavailable');
  if (i.weightKg > t.max_weight_kg || (i.volumeM3 && i.volumeM3 > Number(t.max_volume_m3))) throw new HttpError(422, 'exceeds_truck_capacity');
  const ok = await pool.query('SELECT 1 FROM cargo_truck_compat WHERE cargo_type_id=$1 AND truck_type_id=$2', [i.cargoTypeId, i.truckTypeId]);
  if (!ok.rowCount) throw new HttpError(422, 'cargo_truck_incompatible');

  const km = Math.round(Number(r.km) * ROAD_FACTOR * 10) / 10;
  return { regionId: r.id as string, distanceKm: km, etaMin: Math.ceil((km / AVG_KMH) * 60) + 10, fareUzs: computeFare(t, km), commissionBps: t.commission_bps as number };
}
