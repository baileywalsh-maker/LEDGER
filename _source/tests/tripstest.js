// v88: trips: grouping, net cost, days away, and "what's normal" while travelling.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const html = fs.readFileSync(path.join(process.cwd(), '..', 'app', 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort(); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ status: 404, body: '' }); });
  const at = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  await pg.goto('http://localhost/'); await pg.evaluate(D => {
    localStorage.clear(); const T = [], add = (id, n, dir, amount, desc, cat, o) => T.push(Object.assign({ id, date: D[n], dir, amount, desc, cat, acct: 'a1', imported: true }, o));
    for (let i = 1; i < 100; i++) add('d' + i, i, 'out', i >= 10 && i <= 14 ? 60 : 10, 'Testmart ' + (i % 5) + ' TOWN · CARD', 'groceries');
    add('f', 40, 'out', 800, 'Sam Tester · TRANSFER', 'travel', { note: 'Payment Reference: NZ Flights · x' }); add('s', 38, 'out', 400, 'Expedia TOWN · CARD', 'travel', { memo: 'New Zealand hostel' }); add('b', 37, 'in', 200, 'SAM TESTER · DEPOSIT', 'refunds', { backFor: 's' });
    add('l', 50, 'out', 90, 'Sam Tester · TRANSFER', 'travel', { memo: 'Leeds flight' }); add('w', 3, 'in', 900, 'TEST EMPLOYER', 'income');
    const s = (k, v) => localStorage.setItem('ledger:' + k, JSON.stringify(v)); s('accounts', [{ id: 'a1', name: 'Test bank', type: 'current', opening: 6000 }]); s('txns', T); s('settings', { travelAsked: true }); s('recurring', [{ id: 'r1', name: 'Testphone', amount: 12, cadence: 'monthly', nextDue: D[0], cat: 'subs', acct: 'a1' }]);
  }, [...Array(101)].map((_, i) => at(i)));
  await pg.reload(); await pg.waitForTimeout(2600); const q = (f, a) => pg.evaluate(f, a);
  await q(() => switchView('plan')); await pg.waitForTimeout(300);
  ok(await q(() => /1,?090/.test(document.querySelector('.tr-loose').textContent) && [...document.querySelectorAll('[data-trn]')].map(x => x.textContent).join() === 'New Zealand,Leeds'), 'Loose trip payments are offered, with names taken from the notes');
  const before = await q(() => ({ d: everyday().perDay, out: totalsOf(txns, '', '').out, bal: acctBalance('a1') }));
  await pg.click('[data-trn="New Zealand"]'); await pg.waitForTimeout(500);
  ok(await q(() => trRows.filter(r => r.on).map(r => r.x.t.id).sort().join() === 'f,s' && l2$('tr-amt').textContent === '£1,000'), 'It ticks what matches, even "NZ", net of what came back');
  await pg.click('#tr-save'); await pg.waitForTimeout(400);
  ok(await q(() => tripsAll().length === 1 && tripSum(tripsAll()[0]).cost === 1000 && tripSum(tripsAll()[0]).back === 200), 'Saved, with the true cost');
  await pg.click('[data-trip]'); await pg.waitForTimeout(400); await pg.fill('#tr-s', at(14)); await pg.click('#tr-save'); ok(await pg.isVisible('#tr-err'), 'One date on its own is refused');
  ok(await q(() => { const e = document.querySelector('#trip-backdrop .sheet'); return e.scrollWidth <= e.clientWidth; }), 'The sheet does not slide sideways');
  await pg.fill('#tr-e', at(10)); await pg.click('#tr-save'); await pg.waitForTimeout(400);
  const A = await q(() => ({ d: everyday().perDay, away: everyday().away, days: everyday().days, cost: tripSum(tripsAll()[0]).cost, out: totalsOf(txns, '', '').out, bal: acctBalance('a1') }));
  ok(A.cost === 1300 && A.away === 5 && A.days === 51, 'Spending while away joins the trip'); ok(before.d > 14 && Math.abs(A.d - 10) < .01, 'A normal day ignores the days away: ' + before.d.toFixed(2) + ' to ' + A.d.toFixed(2));
  ok(A.out === before.out && A.bal === before.bal, 'Totals and balance have not moved');
  await pg.locator('#pl-trips').scrollIntoViewIfNeeded(); await pg.screenshot({ path: path.join('..', 'shots', 'trips.png') });
  ok(await q(() => { const r = acAsk('how much has new zealand cost me'); return r.id === 'tripcost' && /1,300/.test(r.t); }), 'The Accountant can answer for a trip'); ok(await q(() => acAsk('can i afford 400 for new zealand').id === 'afford'), 'A price still gets the afford answer');
  ok(await q(() => { const p = syncPackLocal(); return p.prefs.trips.length === 1 && p.txns.find(t => t.id === 'f').trip === p.prefs.trips[0].id; }), 'Trips go to the other device');
  await q(() => openTrip(tripsAll()[0].id)); await pg.waitForTimeout(300); await pg.click('#tr-del'); await pg.waitForTimeout(300); ok(await q(() => !tripsAll().length && !txns.some(t => t.trip) && txns.some(t => t.id === 'f')), 'Removing a trip keeps its payments');
  await pg.click('#toast-undo'); await pg.waitForTimeout(300); ok(await q(() => tripsAll().length === 1 && txns.find(t => t.id === 'f').trip === tripsAll()[0].id), 'Undo brings it back');
  ok(!errs.length, 'No errors ' + errs.join('|')); console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
