// v81: the Sunday alert. A pretend reminder helper and a pretend phone push service.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  const calls = []; let mode = 'ok';
  await pg.addInitScript(() => {
    Notification.requestPermission = async () => window.__perm || 'granted';
    const pm = { getSubscription: async () => window.__sub || null,
      subscribe: async () => { window.__sub = { toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => { window.__sub = null; return true; } }; return window.__sub; } };
    Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve({ pushManager: pm }) });
  });
  await pg.route('**/*', r => { const u = new URL(r.request().url());
    if (u.hostname === 'jot-push.bailey-walsh.workers.dev') {
      const p = u.pathname.replace(/\//g, ''); let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
      calls.push({ p, body });
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      if (p === 'key') return r.fulfill({ contentType: 'application/json', headers: h, body: JSON.stringify({ key: 'BAAA', ok: true }) });
      if (p === 'sync' && mode === '404') return r.fulfill({ status: 404, headers: h, body: '{}' });
      return r.fulfill({ contentType: 'application/json', headers: h, body: '{"ok":true}' });
    }
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/'); await pg.evaluate(s => { localStorage.clear(); eval(s); }, seed);
  await pg.reload(); await pg.waitForTimeout(2600);
  const q = (f, a) => pg.evaluate(f, a);
  ok(await q(() => !!document.getElementById('push-on') && /Off/.test(document.getElementById('push-rows').textContent)), 'Settings → Every week has the Sunday alert, off by default');
  ok(!calls.length, 'Nothing is sent to the helper while it is off');
  const L = await q(() => pushRemList());
  ok(L.length === 8 || L.length === 7, 'Up to 8 coming Sundays: ' + L.length);
  ok(L.every(r => { const d = new Date(r.at); return d.getDay() === 0 && d.getHours() === 18 && r.at > Date.now() && r.id === 'w-' + r.ds; }), 'Every one is a Sunday at 6 pm, in the future');
  await q(() => document.getElementById('push-on').click()); await pg.waitForTimeout(800);
  const sub = calls.find(c => c.p === 'subscribe');
  ok(sub && /^[a-f0-9]{32}$/.test(sub.body.device) && sub.body.subscription.endpoint && sub.body.reminders.length === L.length, 'Turning on signs this phone up with the helper and sends the Sundays');
  ok(await q(() => pushOnNow() && /On · 6 pm/.test(document.getElementById('push-rows').textContent)), 'It says On · 6 pm');
  ok(sub && sub.body.reminders.every(r => Object.keys(r).sort().join() === 'at,id'), 'The helper only gets an id and a time, never words');
  const cached = await q(async () => { const c = await caches.open('ledger-rem'); const ks = await c.keys(); const r = await c.match(ks[0]); return {n: ks.length, m: await r.json()}; });
  ok(cached.n === L.length && /Sunday check-in/.test(cached.m.title) && cached.m.body.length > 10, 'The words are kept on the phone (ledger-rem), one per Sunday');
  ok(await q(() => !Object.keys(localStorage).some(k => /^ledger:push/.test(k) && /BAAA|https:/.test(localStorage.getItem(k)))), 'Only the phone id, on and hour are stored');
  // change the hour
  calls.length = 0; await q(() => document.getElementById('push-hr').click()); await pg.waitForTimeout(800);
  const s2 = calls.find(c => c.p === 'sync');
  ok(s2 && s2.body.reminders.every(r => new Date(r.at).getHours() === 20) && /8 pm/.test(await q(() => document.getElementById('push-rows').textContent)), 'Changing the time re-sends the Sundays at the new hour');
  // a closed Sunday is dropped
  const nextDs = L[0].ds; calls.length = 0;
  await q(d => { settings.ciLast = {day: d, ids: []}; save(K.settings, settings); }, nextDs); await q(() => pushSync(true)); await pg.waitForTimeout(500);
  const s3 = calls.find(c => c.p === 'sync');
  ok(s3 && !s3.body.reminders.some(r => r.id === 'w-' + nextDs), 'A Sunday you already closed gets no alert');
  // helper forgot us (404): sign up again by itself
  mode = '404'; calls.length = 0; await q(() => pushSync(true)); await pg.waitForTimeout(600); mode = 'ok';
  ok(calls.some(c => c.p === 'subscribe'), 'If the helper forgot this phone, it signs up again');
  // test alert
  calls.length = 0; await q(() => document.getElementById('push-test').click()); await pg.waitForTimeout(500);
  ok(calls.some(c => c.p === 'test') && /Sent/.test(await q(() => document.getElementById('push-msg').textContent)), 'Test alert asks the helper to buzz now');
  // tapping the alert opens the check-in
  await q(() => switchView('spend')); await q(() => pushOpenCheckin()); await pg.waitForTimeout(500);
  ok(await q(() => ciOpen === true && !document.getElementById('ci').hidden), 'Opening from the alert starts the check-in');
  await q(() => closeCheckin());
  // off
  calls.length = 0; await q(() => document.getElementById('push-on').click()); await pg.waitForTimeout(600);
  ok(calls.some(c => c.p === 'unsubscribe') && await q(() => !pushOnNow() && /Off/.test(document.getElementById('push-rows').textContent)), 'Turning off tells the helper and forgets the phone');
  // refused permission
  await q(() => { window.__perm = 'denied'; }); calls.length = 0; await q(() => document.getElementById('push-on').click()); await pg.waitForTimeout(500);
  ok(/iPhone Settings/.test(await q(() => document.getElementById('push-msg').textContent)) && !(await q(() => pushOnNow())), 'If notifications are refused it says where to turn them on');
  // the service worker
  const sw = fs.readFileSync(path.join(APP, 'sw.js'), 'utf8');
  ok(/ledger-rem/.test(sw) && /addEventListener\('push'/.test(sw) && /notificationclick/.test(sw) && /k!=='ledger-rem'/.test(sw), 'sw.js shows the alert, opens the check-in, and keeps its cache on updates');
  ok(errs.length === 0, 'No page errors ' + errs.join('|'));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
