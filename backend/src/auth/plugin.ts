import fp from 'fastify-plugin';
import type { FastifyRequest } from 'fastify';
import { AuthUser, Role, verifyAccess } from './tokens';
import { HttpError } from '../errors';

declare module 'fastify' {
  interface FastifyRequest { user: AuthUser }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest) => Promise<void>;
    requireRole: (...roles: Role[]) => (req: FastifyRequest) => Promise<void>;
  }
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest('user', undefined as unknown as AuthUser);
  app.decorate('authenticate', async (req: FastifyRequest) => {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw new HttpError(401, 'unauthorized');
    try { req.user = verifyAccess(h.slice(7)); } catch { throw new HttpError(401, 'invalid_token'); }
  });
  app.decorate('requireRole', (...roles: Role[]) => async (req: FastifyRequest) => {
    await app.authenticate(req);
    if (!roles.includes(req.user.role)) throw new HttpError(403, 'forbidden');
  });
});
