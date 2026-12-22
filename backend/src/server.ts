import Fastify from 'fastify';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { config } from './config';
import { pool, redis } from './db';
import { HttpError } from './errors';
import { authPlugin } from './auth/plugin';
import { authRoutes } from './auth/routes';
import { catalogRoutes } from './catalog/routes';
import { tripRoutes } from './trips/routes';
import { driverRoutes } from './drivers/routes';
import { wsRoutes } from './realtime/ws';

// Staging convenience: create schema + Namangan seed on an empty database (AUTO_INIT_DB=true). Skipped if tables exist.
async function initDbIfEmpty() {
  if (config.AUTO_INIT_DB !== 'true') return;
  const { rows: [r] } = await pool.query("SELECT to_regclass('public.regions') AS t");
  if (r.t) return;
  console.log('Empty database: applying schema.sql + seed.sql');
  for (const f of ['schema.sql', 'seed.sql']) await pool.query(readFileSync(path.join(process.cwd(), 'db', f), 'utf8'));
}

const pub = (f: string) => path.join(process.cwd(), 'public', f);

export async function build() {
  const app = Fastify({
    trustProxy: true, bodyLimit: 256 * 1024,
    logger: { redact: ['req.headers.authorization', 'req.body.code', 'req.body.refreshToken', 'req.body.phone'] },
  });
  await app.register(helmet);
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute', redis });
  await app.register(websocket, { options: { maxPayload: 4096 } });
  await app.register(authPlugin);

  // Mobile clients send POST /accept, /cancel ... with a JSON content-type but no body: treat that as {}.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    if (!body) return done(null, {});
    try { done(null, JSON.parse(body as string)); } catch (e: any) { e.statusCode = 400; done(e, undefined); }
  });

  app.setErrorHandler((err: any, req, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: { code: err.code, message: err.message } });
    if (err instanceof ZodError) return reply.status(400).send({ error: { code: 'validation', issues: err.issues } });
    if (err.statusCode && err.statusCode < 500) return reply.status(err.statusCode).send({ error: { code: err.code ?? 'bad_request' } });
    req.log.error(err);
    return reply.status(500).send({ error: { code: 'internal' } });
  });

  app.get('/healthz', async () => ({ ok: true }));
  app.get('/readyz', async (_req, reply) => {
    try { await Promise.all([pool.query('SELECT 1'), redis.ping()]); return { ok: true }; }
    catch { return reply.status(503).send({ ok: false }); }
  });

  // Minimal admin panel (same origin, CSP-safe: external script only).
  const html = readFileSync(pub('admin.html')), js = readFileSync(pub('admin.js'));
  app.get('/admin', async (_r, reply) => reply.type('text/html').send(html));
  app.get('/admin/app.js', async (_r, reply) => reply.type('application/javascript').send(js));

  await app.register(authRoutes, { prefix: '/v1/auth' });
  await app.register(catalogRoutes, { prefix: '/v1/catalog' });
  await app.register(tripRoutes, { prefix: '/v1/trips' });
  await app.register(driverRoutes, { prefix: '/v1' });
  await app.register(wsRoutes, { prefix: '/v1' });
  return app;
}

if (require.main === module) {
  build().then(async (app) => {
    await initDbIfEmpty();
    await app.listen({ port: config.PORT, host: '0.0.0.0' });
    const stop = async () => { await app.close(); await pool.end(); redis.disconnect(); process.exit(0); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  }).catch((e) => { console.error(e); process.exit(1); });
}
