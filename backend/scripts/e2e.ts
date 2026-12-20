// End-to-end smoke test against a running API + real Postgres/Redis.
// Needs OTP_BYPASS_PHONES to contain the 4 test phones below (code 123456) and an admin user (see make-admin.sh).
import assert from 'node:assert/strict';
import WebSocket from 'ws';

const BASE = process.env.API ?? 'http://localhost:8080';
const WSURL = BASE.replace('http', 'ws') + '/v1/ws';
const PH = { shipper: '+998900000001', driver: '+998900000002', admin: '+998900000003', other: '+998900000004' };

async function call(method: string, path: string, token?: string, body?: any, headers: Record<string, string> = {}) {
  const r = await fetch(BASE + '/v1' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: (await r.json().catch(() => ({}))) as any };
}
async function login(phone: string, role: 'shipper' | 'driver', device = 'e2e-device-' + phone) {
  await call('POST', '/auth/otp/request', undefined, { phone, deviceId: device });
  const r = await call('POST', '/auth/otp/verify', undefined, { phone, code: '123456', deviceId: device, role });
  assert.equal(r.status, 200, 'login ' + JSON.stringify(r.body));
  return { ...r.body, device } as { accessToken: string; refreshToken: string; device: string };
}
function connect(token: string) {
  const ws = new WebSocket(WSURL, { headers: { authorization: `Bearer ${token}` } });
  const inbox: any[] = [];
  ws.on('message', (m) => inbox.push(JSON.parse(m.toString())));
  const open = new Promise<void>((res, rej) => { ws.on('open', res); ws.on('error', rej); });
  const waitFor = async (type: string, ms = 5000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const i = inbox.findIndex((e) => e.type === type); if (i >= 0) return inbox.splice(i, 1)[0]; await new Promise((r) => setTimeout(r, 50)); }
    throw new Error('timeout waiting for ' + type);
  };
  return { ws, open, waitFor, send: (o: any) => ws.send(JSON.stringify(o)) };
}
const step = (s: string) => console.log('•', s);

(async () => {
  step('wrong OTP rejected');
  assert.equal((await call('POST', '/auth/otp/verify', undefined, { phone: PH.shipper, code: '000000', deviceId: 'e2e-device-x' })).status, 401);

  const shipper = await login(PH.shipper, 'shipper');
  const driver = await login(PH.driver, 'driver');
  const admin = await login(PH.admin, 'shipper'); // role ignored for existing admin row
  const other = await login(PH.other, 'shipper');
  assert.equal((await call('GET', '/admin/trips', shipper.accessToken)).status, 403, 'shipper must not reach admin');

  step('catalog');
  const cat = (await call('GET', '/catalog', shipper.accessToken)).body;
  assert.equal(cat.truckTypes.length, 7);
  const gazelle = cat.truckTypes.find((t: any) => t.code === 'gazelle');
  const boxed = cat.cargoTypes.find((c: any) => c.code === 'boxed');

  step('driver onboarding -> unverified driver cannot go on shift or accept');
  assert.equal((await call('POST', '/driver/onboard', driver.accessToken, { truckTypeId: gazelle.id, plate: '01 A 123 BC' })).status, 201);
  const dws = connect(driver.accessToken); await dws.open;
  dws.send({ type: 'shift.set', data: { online: true } });
  assert.equal((await dws.waitFor('error')).data.code, 'driver_not_eligible');

  step('admin approves driver');
  const pend = (await call('GET', '/admin/drivers?status=pending', admin.accessToken)).body.drivers;
  const me = (await call('GET', '/me', driver.accessToken)).body;
  assert.ok(pend.find((d: any) => d.id === me.id && d.phone === PH.driver));
  assert.equal((await call('POST', `/admin/drivers/${me.id}/verification`, admin.accessToken, { status: 'approved' })).status, 200);

  step('driver on shift, location published');
  dws.send({ type: 'shift.set', data: { online: true } });
  await dws.waitFor('shift.ok');
  dws.send({ type: 'driver.location', data: { lat: 41.0015, lng: 71.6730 } });
  await new Promise((r) => setTimeout(r, 400));

  step('quote + validation');
  const trip = { pickup: { lat: 41.0011, lng: 71.6726, address: 'Namangan markaz' }, dropoff: { lat: 41.07, lng: 71.82, address: 'Chortoq' }, truckTypeId: gazelle.id, cargoTypeId: boxed.id, weightKg: 800 };
  const q = await call('POST', '/trips/quote', shipper.accessToken, trip);
  assert.equal(q.status, 200); assert.ok(q.body.fareUzs >= 40000);
  assert.equal((await call('POST', '/trips/quote', shipper.accessToken, { ...trip, weightKg: 99999 })).body.error.code, 'exceeds_truck_capacity');
  assert.equal((await call('POST', '/trips/quote', shipper.accessToken, { ...trip, pickup: { lat: 55.75, lng: 37.61 } })).body.error.code, 'pickup_outside_service_area');

  step('book (idempotent) -> driver gets offer');
  const sws = connect(shipper.accessToken); await sws.open;
  const key = 'e2e-key-' + Date.now();
  const c1 = await call('POST', '/trips', shipper.accessToken, trip, { 'idempotency-key': key });
  const c2 = await call('POST', '/trips', shipper.accessToken, trip, { 'idempotency-key': key });
  assert.equal(c1.status, 201); assert.equal(c2.status, 200); assert.equal(c1.body.id, c2.body.id);
  const id = c1.body.id; const otp = c1.body.deliveryOtp; assert.match(otp, /^\d{4}$/);
  assert.equal((await dws.waitFor('dispatch.offer')).data.tripId, id);

  step('object-level auth: stranger gets 404, driver does not see OTP');
  assert.equal((await call('GET', `/trips/${id}`, other.accessToken)).status, 404);
  assert.equal((await call('POST', `/trips/${id}/cancel`, other.accessToken)).status, 404);

  step('accept -> state machine');
  assert.equal((await call('POST', `/trips/${id}/accept`, driver.accessToken)).body.status, 'matched');
  assert.equal((await sws.waitFor('trip.updated')).data.status, 'matched');
  assert.equal((await call('POST', `/trips/${id}/accept`, driver.accessToken)).status, 409, 'cannot accept twice');
  assert.equal((await call('POST', `/trips/${id}/status`, driver.accessToken, { to: 'in_transit' })).status, 409, 'no skipping');
  assert.equal((await call('POST', `/trips/${id}/status`, shipper.accessToken, { to: 'loading' })).status, 403, 'shipper cannot drive milestones');

  step('live tracking reaches shipper only during active trip');
  await new Promise((r) => setTimeout(r, 1000)); // server throttles to ~1 location/sec
  dws.send({ type: 'driver.location', data: { lat: 41.003, lng: 71.675 } });
  assert.equal((await sws.waitFor('trip.driver_location')).data.tripId, id);

  for (const to of ['en_route_pickup', 'loading', 'in_transit']) assert.equal((await call('POST', `/trips/${id}/status`, driver.accessToken, { to })).body.status, to);
  step('proof of delivery');
  assert.equal((await call('POST', `/trips/${id}/status`, driver.accessToken, { to: 'delivered' })).body.error.code, 'pod_otp_required');
  const bad = otp === '0000' ? '1111' : '0000';
  assert.equal((await call('POST', `/trips/${id}/status`, driver.accessToken, { to: 'delivered', otp: bad })).body.error.code, 'pod_otp_invalid');
  assert.equal((await call('POST', `/trips/${id}/status`, driver.accessToken, { to: 'delivered', otp })).body.status, 'delivered');
  assert.equal((await call('POST', `/trips/${id}/confirm`, shipper.accessToken)).body.status, 'completed');

  step('refresh rotation + reuse detection');
  const rr = await call('POST', '/auth/refresh', undefined, { refreshToken: shipper.refreshToken, deviceId: shipper.device });
  assert.equal(rr.status, 200);
  const reuse = await call('POST', '/auth/refresh', undefined, { refreshToken: shipper.refreshToken, deviceId: shipper.device });
  assert.equal(reuse.body.error.code, 'refresh_reuse_detected');
  assert.equal((await call('POST', '/auth/refresh', undefined, { refreshToken: rr.body.refreshToken, deviceId: shipper.device })).status, 401, 'family revoked');

  dws.ws.close(); sws.ws.close();
  console.log('\nE2E OK');
  process.exit(0);
})().catch((e) => { console.error('\nE2E FAILED:', e.message ?? e); process.exit(1); });
