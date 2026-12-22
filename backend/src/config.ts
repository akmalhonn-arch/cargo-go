import { z } from 'zod';
const list = z.string().default('').transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string(),
  REDIS_URL: z.string(),
  JWT_SECRET: z.string().min(32),
  HMAC_KEY: z.string().min(16),
  PII_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, 'PII_KEY must be 32 bytes base64'),
  ACCESS_TTL_S: z.coerce.number().default(900),
  REFRESH_TTL_S: z.coerce.number().default(60 * 60 * 24 * 30),
  DEFAULT_REGION: z.string().default('namangan'),
  SMS_PROVIDER: z.enum(['console', 'eskiz', 'none']).default('console'),
  ESKIZ_EMAIL: z.string().optional(),
  ESKIZ_PASSWORD: z.string().optional(),
  ESKIZ_FROM: z.string().default('4546'),
  // Pilot helper: listed tester phones log in with a fixed code and no SMS. Keep the list tiny; empty = disabled.
  OTP_BYPASS_PHONES: list,
  // Staging convenience: these phones become admin after a successful OTP login (no shell needed). Empty = off.
  ADMIN_PHONES: list,
  AUTO_INIT_DB: z.enum(['true', 'false']).default('false'),
  OTP_BYPASS_CODE: z.string().regex(/^\d{6}$/).optional(),
});
export const config = schema.parse(process.env);
if (config.NODE_ENV === 'production' && config.SMS_PROVIDER === 'console') throw new Error('SMS_PROVIDER=console is not allowed in production');
if (config.SMS_PROVIDER === 'eskiz' && !(config.ESKIZ_EMAIL && config.ESKIZ_PASSWORD)) throw new Error('ESKIZ_EMAIL/ESKIZ_PASSWORD required');
if (config.OTP_BYPASS_PHONES.length && !config.OTP_BYPASS_CODE) throw new Error('OTP_BYPASS_CODE required when OTP_BYPASS_PHONES is set');
