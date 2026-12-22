import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool, audit } from '../db';
import { decrypt, encrypt } from '../crypto';
import { HttpError } from '../errors';
import { TRIP_COLS } from '../trips/service';

export async function driverRoutes(app: FastifyInstance) {
  app.get('/me', { preHandler: app.authenticate }, async (req) => {
    const { rows: [u] } = await pool.query('SELECT id, role, region_id, display_name, locale FROM users WHERE id=$1', [req.user.id]);
    if (!u) throw new HttpError(401, 'unauthorized');
    let driver = null;
    if (u.role === 'driver') {
      const p = await pool.query('SELECT verification_status FROM driver_profiles WHERE user_id=$1', [u.id]);
      const v = await pool.query('SELECT truck_type_id, status FROM vehicles WHERE driver_id=$1', [u.id]);
      driver = { onboarded: !!p.rowCount, verification: p.rows[0]?.verification_status ?? null, vehicles: v.rows };
    }
    return { id: u.id, role: u.role, regionId: u.region_id, displayName: u.display_name, locale: u.locale, driver };
  });

  app.patch('/me', { preHandler: app.authenticate }, async (req) => {
    const b = z.object({ displayName: z.string().min(1).max(60).optional(), locale: z.enum(['uz-Latn', 'uz-Cyrl', 'ru', 'en']).optional() }).parse(req.body);
    await pool.query('UPDATE users SET display_name=COALESCE($2,display_name), locale=COALESCE($3,locale) WHERE id=$1', [req.user.id, b.displayName ?? null, b.locale ?? null]);
    return { ok: true };
  });

  app.post('/driver/onboard', { preHandler: app.requireRole('driver') }, async (req, reply) => {
    const b = z.object({ truckTypeId: z.string().uuid(), plate: z.string().min(5).max(12) }).parse(req.body);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('INSERT INTO driver_profiles(user_id,region_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.user.regionId]);
      await c.query('INSERT INTO vehicles(driver_id,truck_type_id,plate_enc) VALUES($1,$2,$3)', [req.user.id, b.truckTypeId, encrypt(b.plate.toUpperCase())]);
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    reply.code(201); return { verification: 'pending' };
  });

  app.get('/admin/drivers', { preHandler: app.requireRole('admin') }, async (req) => {
    const status = z.enum(['pending', 'approved', 'rejected']).default('pending').parse((req.query as any)?.status);
    const { rows } = await pool.query(
      `SELECT dp.user_id, dp.verification_status, u.phone_enc, u.display_name, v.plate_enc, tt.code AS truck_code
       FROM driver_profiles dp JOIN users u ON u.id=dp.user_id
       LEFT JOIN vehicles v ON v.driver_id=dp.user_id LEFT JOIN truck_types tt ON tt.id=v.truck_type_id
       WHERE dp.verification_status=$1 AND dp.region_id=$2 ORDER BY dp.user_id LIMIT 100`, [status, req.user.regionId]);
    return { drivers: rows.map((r) => ({ id: r.user_id, status: r.verification_status, name: r.display_name, phone: decrypt(r.phone_enc), plate: r.plate_enc ? decrypt(r.plate_enc) : null, truck: r.truck_code })) };
  });

  app.post('/admin/drivers/:id/verification', { preHandler: app.requireRole('admin') }, async (req) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params);
    const { status } = z.object({ status: z.enum(['approved', 'rejected']) }).parse(req.body);
    const r = await pool.query(
      `UPDATE driver_profiles SET verification_status=$2, verified_by=$3, verified_at=now()
       WHERE user_id=$1 AND region_id=$4`, [id, status, req.user.id, req.user.regionId]);
    if (!r.rowCount) throw new HttpError(404, 'not_found');
    await pool.query(`UPDATE vehicles SET status=$2 WHERE driver_id=$1`, [id, status === 'approved' ? 'active' : 'suspended']);
    await audit(pool, req.user.id, `driver.${status}`, 'driver', id);
    return { ok: true };
  });

  app.get('/admin/trips', { preHandler: app.requireRole('admin') }, async (req) => {
    const { rows } = await pool.query(
      `SELECT ${TRIP_COLS} FROM trips t WHERE t.region_id=$1 AND t.status NOT IN ('completed','cancelled')
       ORDER BY t.created_at DESC LIMIT 100`, [req.user.regionId]);
    return { trips: rows };
  });
}
