// v83: the Travel category and gathering past trips into it.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app'); const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort(); return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/'); await pg.evaluate(s => { localStorage.clear(); eval(s);
    const g = k => JSON.parse(localStorage.getItem(k) || 'null'), t = g('ledger:txns'), d = t[t.length - 1].date, add = (id, amount, desc, cat, memo) => t.push({ id, date: d, dir: 'out', amount, desc, cat, memo, acct: 'wgbp' });
    add('v1', 640, 'Test Person · TRANSFER', 'transfers', 'Half of South Island trip'); add('v2', 620, 'Test Person · TRANSFER', 'other', 'Second half of the South Island payment'); add('v3', 90, 'Test Person · TRANSFER', 'transfers', 'Theatre night Testville show'); add('v4', 55, 'Test Person · TRANSFER', 'transfers', 'Flight to Testville for theatre'); add('v5', 47.5, 'Hotel At Booking.com Amsterdam · CARD', 'transport'); add('v6', 12, 'Test Person · TRANSFER', 'transfers', 'Birthday present');
    localStorage.setItem('ledger:txns', JSON.stringify(t)); localStorage.setItem('ledger:rules', JSON.stringify([{ match: 'hotel booking', cat: 'transport' }, { match: 'booking.com', cat: 'transport' }, { match: 'test person', cat: 'transfers' }]));
    localStorage.setItem('ledger:cats', JSON.stringify([{ id: 'transport', name: 'My transport', kind: 'spend', colour: '#5b8dd6' }, { id: 'transfers', name: 'Transfers', kind: 'transfer', colour: '#8a94a6' }, { id: 'other', name: 'Other', kind: 'spend', colour: '#6b7684' }])); }, seed);
  await pg.reload(); await pg.waitForTimeout(2600); const q = (f, a) => pg.evaluate(f, a);
  ok(await q(() => { const i = cats.findIndex(c => c.id === 'travel'); return i > 0 && cats[i].kind === 'spend' && cats[i - 1].id === 'transport' && cats[i - 1].name === 'My transport'; }), 'Travel is added beside Transport, your own names kept');
  const B = await q(() => ({ bal: acctBalance('wgbp'), out: monthTotals(monthKey(new Date())).out, year: yearData(new Date().getFullYear()).tot.out, n: txns.length }));
  await pg.click('#l2-next-travel'); await pg.waitForTimeout(600); await pg.screenshot({ path: path.join('..', 'shots', 'travel.png') });
  ok(await q(() => { const r = id => tvRows.find(x => x.t.id === id); return r('v1').on && r('v2').on && r('v4').on && r('v5').on && r('v3') && !r('v3').on && !r('v6'); }), 'Finds trips, the other half, flights and hotels; unsure ones unticked; a present is left out');
  await pg.click('#tv-go'); await pg.waitForTimeout(500);
  const A = await q(() => ({ bal: acctBalance('wgbp'), out: monthTotals(monthKey(new Date())).out, year: yearData(new Date().getFullYear()).tot.out, n: txns.length }));
  ok(JSON.stringify(A) === JSON.stringify(B), 'No balance or total changes, only where it is filed');
  ok(await q(() => ['v1', 'v2', 'v4', 'v5'].every(i => txns.find(t => t.id === i).cat === 'travel') && txns.find(t => t.id === 'v3').cat === 'transfers' && txns.find(t => t.id === 'v1').memo === 'Half of South Island trip'), 'Ticked ones moved with their notes, the rest stayed');
  ok(await q(() => rules.find(r => r.match === 'booking.com').cat === 'travel' && rules.find(r => r.match === 'test person').cat === 'transfers'), 'That hotel site goes to Travel from now on; the person does not');
  ok(await q(() => !document.getElementById('l2-next-travel') && guessCategory('EASYJET 123', 'out') === 'travel' && guessCategory('Stagecoach', 'out') === 'transport'), 'Not asked twice; airlines sort to Travel, buses to Transport');
  await pg.click('#toast-undo'); await pg.waitForTimeout(300); ok(await q(() => txns.find(t => t.id === 'v2').cat === 'other' && rules.find(r => r.match === 'booking.com').cat === 'transport'), 'Undo puts everything back');
  ok(!errs.length, 'No errors ' + errs.join('|')); console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
