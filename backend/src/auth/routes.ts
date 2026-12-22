import { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { pool } from '../db';
import { config } from '../config';
import { encrypt, hmac, randomToken, sha256 } from '../crypto';
import { HttpError } from '../errors';
import { checkOtp, issueOtp } from './otp';
import { signAccess, Role } from './tokens';

const phone = z.string().regex(/^\+998\d{9}$/, 'phone must be +998XXXXXXXXX');
const deviceId = z.string().min(8).max(128);

async function createSession(user: { id: string; role: Role; region_id: string }, device: string, familyId = randomUUID()) {
  const refreshToken = randomToken();
  await pool.query(
    `INSERT INTO refresh_tokens(user_id,family_id,token_hash,device_id,expires_at)
     VALUES($1,$2,$3,$4, now() + make_interval(secs => $5))`,
    [user.id, familyId, sha256(refreshToken), device, config.REFRESH_TTL_S],
  );
  return {
    accessToken: signAccess({ id: user.id, role: user.role, regionId: user.region_id, sid: familyId }),
    refreshToken, expiresIn: config.ACCESS_TTL_S,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/otp/request', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ phone, deviceId }).parse(req.body);
    await issueOtp(b.phone, req.ip);
    return { sent: true }; // same response whether or not the account exists
  });

  app.post('/otp/verify', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ phone, code: z.string().regex(/^\d{6}$/), deviceId, role: z.enum(['shipper', 'driver']).default('shipper') }).parse(req.body);
    if (!(await checkOtp(b.phone, b.code))) throw new HttpError(401, 'invalid_code');
    const isAdmin = config.ADMIN_PHONES.includes(b.phone); // operator-configured list only; never from the request
    // Role is only honoured at first signup; admins are provisioned out-of-band, never via this endpoint.
    const { rows: [u] } = await pool.query(
      `INSERT INTO users(phone_hash,phone_enc,role,region_id)
       VALUES($1,$2,$3,(SELECT id FROM regions WHERE code=$4))
       ON CONFLICT (phone_hash) DO UPDATE SET last_login_at = now(), role = CASE WHEN $5::boolean THEN 'admin'::user_role ELSE users.role END
       RETURNING id, role, region_id, status`,
      [hmac(`phone:${b.phone}`), encrypt(b.phone), isAdmin ? 'admin' : b.role, config.DEFAULT_REGION, isAdmin],
    );
    if (u.status !== 'active') throw new HttpError(403, 'account_blocked');
    return createSession(u, b.deviceId);
  });

  // Rotating refresh tokens with reuse detection: replaying a used token kills the whole family.
  app.post('/refresh', async (req) => {
    const b = z.object({ refreshToken: z.string().min(20), deviceId }).parse(req.body);
    const { rows: [t] } = await pool.query('SELECT * FROM refresh_tokens WHERE token_hash=$1', [sha256(b.refreshToken)]);
    if (!t || t.device_id !== b.deviceId) throw new HttpError(401, 'invalid_refresh');
    const revokeFamily = () => pool.query('UPDATE refresh_tokens SET revoked_at=now() WHERE family_id=$1 AND revoked_at IS NULL', [t.family_id]);
    if (t.used_at || t.revoked_at) { await revokeFamily(); throw new HttpError(401, 'refresh_reuse_detected'); }
    if (new Date(t.expires_at) < new Date()) throw new HttpError(401, 'refresh_expired');
    const { rowCount } = await pool.query('UPDATE refresh_tokens SET used_at=now() WHERE id=$1 AND used_at IS NULL', [t.id]);
    if (!rowCount) { await revokeFamily(); throw new HttpError(401, 'refresh_reuse_detected'); }
    const { rows: [u] } = await pool.query('SELECT id, role, region_id, status FROM users WHERE id=$1', [t.user_id]);
    if (!u || u.status !== 'active') throw new HttpError(403, 'account_blocked');
    return createSession(u, b.deviceId, t.family_id);
  });

  app.post('/logout', { preHandler: (app as any).authenticate }, async (req) => {
    await pool.query('UPDATE refresh_tokens SET revoked_at=now() WHERE family_id=$1 AND revoked_at IS NULL', [req.user.sid]);
    return { ok: true };
  });
}
