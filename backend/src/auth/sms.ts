import { config } from '../config';
import { HttpError } from '../errors';
export interface SmsProvider { send(phone: string, text: string): Promise<void>; }

const consoleSms: SmsProvider = { async send(phone, text) { console.log(`[DEV SMS] ${phone}: ${text}`); } };

// Eskiz.uz (notify.eskiz.uz). Verify endpoints/fields against their current docs when you get your account;
// Eskiz moderates sender names and message templates, so register the OTP text template first.
let eskizToken: string | null = null;
async function eskizLogin() {
  const f = new FormData(); f.set('email', config.ESKIZ_EMAIL!); f.set('password', config.ESKIZ_PASSWORD!);
  const r = await fetch('https://notify.eskiz.uz/api/auth/login', { method: 'POST', body: f });
  if (!r.ok) throw new Error(`eskiz login ${r.status}`);
  eskizToken = ((await r.json()) as any).data.token;
}
const eskiz: SmsProvider = {
  async send(phone, text) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!eskizToken) await eskizLogin();
      const f = new FormData(); f.set('mobile_phone', phone.replace('+', '')); f.set('message', text); f.set('from', config.ESKIZ_FROM);
      const r = await fetch('https://notify.eskiz.uz/api/message/sms/send', { method: 'POST', headers: { authorization: `Bearer ${eskizToken}` }, body: f });
      if (r.status === 401) { eskizToken = null; continue; }
      if (!r.ok) throw new Error(`eskiz send ${r.status}`);
      return;
    }
    throw new Error('eskiz auth failed');
  },
};
// 'none': SMS disabled (staging with OTP_BYPASS_PHONES only). Real phones get a clear 503.
const none: SmsProvider = { async send() { throw new HttpError(503, 'sms_unavailable'); } };
export const sms: SmsProvider = config.SMS_PROVIDER === 'eskiz' ? eskiz : config.SMS_PROVIDER === 'none' ? none : consoleSms;
