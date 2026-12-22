import crypto from 'node:crypto';
import { redis } from '../db';
import { hmac, safeEqual } from '../crypto';
import { HttpError } from '../errors';
import { sms } from './sms';
import { config } from '../config';

const bypass = (phone: string) => config.OTP_BYPASS_PHONES.includes(phone);

const k = (phone: string) => `otp:${phone}`;
const mac = (phone: string, code: string) => hmac(`otp:${phone}:${code}`);

export async function issueOtp(phone: string, ip: string) {
  if (bypass(phone)) return; // pilot tester: no SMS
  // Throttle per phone and per IP to limit SMS-pumping and brute force.
  for (const [key, max, ttl] of [[`otp:rl:p:${phone}`, 3, 600], [`otp:rl:ip:${ip}`, 20, 600]] as const) {
    const n = await redis.incr(key);
    if (n === 1) await redis.expire(key, ttl);
    if (n > max) throw new HttpError(429, 'too_many_requests');
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await redis.multi().hset(k(phone), { h: mac(phone, code), n: 0 }).expire(k(phone), 300).exec();
  await sms.send(phone, `Cargo: tasdiqlash kodi / код подтверждения: ${code}`);
}

export async function checkOtp(phone: string, code: string): Promise<boolean> {
  if (bypass(phone)) return safeEqual(code, config.OTP_BYPASS_CODE!);
  if (!(await redis.exists(k(phone)))) return false;
  if ((await redis.hincrby(k(phone), 'n', 1)) > 5) { await redis.del(k(phone)); return false; }
  const h = await redis.hget(k(phone), 'h');
  if (!h || !safeEqual(h, mac(phone, code))) return false;
  await redis.del(k(phone));
  return true;
}
