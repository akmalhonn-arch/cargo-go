import pg from 'pg';
import Redis from 'ioredis';
import { config } from './config';

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 20 });
export const redis = new Redis(config.REDIS_URL);

export async function audit(
  db: pg.Pool | pg.PoolClient, actorId: string | null, action: string, entity: string, entityId: string, meta: object = {},
) {
  await db.query('INSERT INTO audit_log(actor_id,action,entity,entity_id,meta) VALUES($1,$2,$3,$4,$5)', [actorId, action, entity, entityId, meta]);
}
