import jwt from 'jsonwebtoken';
import { config } from '../config';

export type Role = 'shipper' | 'driver' | 'admin';
export type AuthUser = { id: string; role: Role; regionId: string; sid: string };

export const signAccess = (u: AuthUser) =>
  jwt.sign({ role: u.role, rid: u.regionId, sid: u.sid }, config.JWT_SECRET, {
    algorithm: 'HS256', subject: u.id, expiresIn: config.ACCESS_TTL_S, issuer: 'cargo-api',
  });

export function verifyAccess(token: string): AuthUser {
  const p = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], issuer: 'cargo-api' }) as jwt.JwtPayload;
  return { id: p.sub as string, role: p.role, regionId: p.rid, sid: p.sid };
}
