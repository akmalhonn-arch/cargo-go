import { FastifyInstance } from 'fastify';
import { pool } from '../db';

export async function catalogRoutes(app: FastifyInstance) {
  // Everything (trucks, tariffs, districts) is data driven by the user's region.
  app.get('/', { preHandler: app.authenticate }, async (req) => {
    const rid = req.user.regionId;
    const [region, cargo, trucks, districts] = await Promise.all([
      pool.query('SELECT id, code, name, currency, default_locale, ST_Y(center::geometry) lat, ST_X(center::geometry) lng, service_radius_m FROM regions WHERE id=$1', [rid]),
      pool.query('SELECT id, code, name FROM cargo_types ORDER BY code'),
      pool.query(
        `SELECT tt.id, tt.code, tt.name, tt.max_weight_kg, tt.max_volume_m3, t.base_uzs, t.per_km_uzs, t.min_fare_uzs,
                COALESCE((SELECT array_agg(ct.code) FROM cargo_truck_compat c JOIN cargo_types ct ON ct.id=c.cargo_type_id
                          WHERE c.truck_type_id=tt.id), '{}') AS compatible_cargo
         FROM region_truck_types rt
         JOIN truck_types tt ON tt.id=rt.truck_type_id
         JOIN tariffs t ON t.region_id=rt.region_id AND t.truck_type_id=tt.id
         WHERE rt.region_id=$1 AND rt.enabled ORDER BY tt.sort`, [rid]),
      pool.query('SELECT id, name, ST_Y(center::geometry) lat, ST_X(center::geometry) lng FROM districts WHERE region_id=$1', [rid]),
    ]);
    return { region: region.rows[0], cargoTypes: cargo.rows, truckTypes: trucks.rows, districts: districts.rows };
  });
}
