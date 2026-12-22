const $ = (s) => document.querySelector(s);
const dev = localStorage.d || (localStorage.d = 'admin-web-' + crypto.randomUUID());
let at = sessionStorage.at || '', rt = sessionStorage.rt || '';
const J = { 'content-type': 'application/json' };
const say = (t) => ($('#msg').textContent = t);
function cell(tr, v, tag = 'td') { const e = document.createElement(tag); e.textContent = v ?? ''; tr.append(e); return e; }

async function raw(path, opts = {}, auth = true) {
  const headers = { ...J, ...(auth && at ? { authorization: 'Bearer ' + at } : {}) };
  return fetch('/v1' + path, { ...opts, headers });
}
async function api(path, opts) {
  let r = await raw(path, opts);
  if (r.status === 401 && rt) {
    const f = await raw('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: rt, deviceId: dev }) }, false);
    if (f.ok) { const j = await f.json(); at = sessionStorage.at = j.accessToken; rt = sessionStorage.rt = j.refreshToken; r = await raw(path, opts); }
  }
  if (!r.ok) { if (r.status === 401) logout(); throw new Error(r.status); }
  return r.json();
}
function logout() { at = rt = ''; sessionStorage.clear(); show(false); }
function show(on) { $('#login').hidden = on; $('#app').hidden = !on; if (on) load(); }

async function load() {
  try {
    const d = await api('/admin/drivers?status=pending');
    const t = $('#drivers'); t.replaceChildren();
    const h = t.insertRow(); ['Telefon', 'Mashina', 'Raqam', ''].forEach((x) => cell(h, x, 'th'));
    for (const x of d.drivers) {
      const tr = t.insertRow(); cell(tr, x.phone); cell(tr, x.truck); cell(tr, x.plate);
      const td = cell(tr, '');
      for (const [s, label] of [['approved', 'Tasdiqlash'], ['rejected', 'Rad etish']]) {
        const b = document.createElement('button'); b.textContent = label;
        b.onclick = async () => { await api(`/admin/drivers/${x.id}/verification`, { method: 'POST', body: JSON.stringify({ status: s }) }); load(); };
        td.append(b);
      }
    }
    const r = await api('/admin/trips');
    const u = $('#trips'); u.replaceChildren();
    const h2 = u.insertRow(); ['Holat', 'Masofa km', 'Narx so‘m', 'Qayerdan', 'Qayerga'].forEach((x) => cell(h2, x, 'th'));
    for (const x of r.trips) { const tr = u.insertRow(); cell(tr, x.status); cell(tr, x.distance_km); cell(tr, x.fare_uzs); cell(tr, x.pickup_address); cell(tr, x.dropoff_address); }
  } catch (e) { console.error(e); }
}

$('#send').onclick = async () => { const r = await raw('/auth/otp/request', { method: 'POST', body: JSON.stringify({ phone: $('#phone').value.trim(), deviceId: dev }) }, false); say(r.ok ? 'Kod yuborildi' : 'Xato ' + r.status); };
$('#enter').onclick = async () => {
  const r = await raw('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ phone: $('#phone').value.trim(), code: $('#code').value.trim(), deviceId: dev }) }, false);
  if (!r.ok) return say('Kod noto‘g‘ri');
  const j = await r.json(); at = sessionStorage.at = j.accessToken; rt = sessionStorage.rt = j.refreshToken;
  try { await api('/admin/trips'); show(true); } catch { say('Bu akkaunt admin emas'); logout(); }
};
$('#out').onclick = logout; $('#reload').onclick = load;
show(!!at);
setInterval(() => { if (!$('#app').hidden) load(); }, 15000);
