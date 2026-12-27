// v88: Apple Pay taps through a pretend GitHub, then the statement that confirms them.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const html = fs.readFileSync(path.join(process.cwd(), '..', 'app', 'index.html'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const files = {}, sha = s => crypto.createHash('sha1').update(s).digest('hex'), put = (p, s) => { files[p] = Buffer.from(s).toString('base64'); }; let down = false, calls = 0;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' })).newPage();
  const errs = [], asked = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { asked.push(d.message()); d.accept(); });
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'ETag' };
  await pg.route('**/*', r => {
    const q = r.request(), u = new URL(q.url()), j = (o, s = 200, h = {}) => r.fulfill({ status: s, body: JSON.stringify(o), headers: { ...cors, ...h }, contentType: 'application/json' });
    if (u.hostname === 'localhost') return u.pathname === '/' ? r.fulfill({ body: html, contentType: 'text/html' }) : r.fulfill({ status: 404, body: '' });
    if (u.hostname === 'api.coinbase.com' && u.searchParams.get('currency') === 'BRL') return j({ data: { rates: { GBP: '0.14' } } });
    if (u.hostname !== 'api.github.com') return r.abort(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); if (down) return r.abort();
    const p = (u.pathname.split('/contents/')[1] || ''); if (p.startsWith('taps')) calls++;
    if (q.method() === 'PUT') { files[p] = JSON.parse(q.postData()).content; return j({ content: { sha: sha(files[p]) } }); }
    if (q.method() === 'DELETE') { if (JSON.parse(q.postData()).sha !== sha(files[p] || '')) return j({}, 409); delete files[p]; return j({}); }
    if (p === 'taps') { const L = Object.keys(files).filter(k => k.startsWith('taps/')); return L.length ? j(L.map(k => ({ type: 'file', name: k.slice(5), sha: sha(files[k]) }))) : j({}, 404); }
    return files[p] ? j({ content: files[p], sha: sha(files[p]) }) : j({}, 404);
  });
  const at = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, tap = (n, s, t) => put('taps/' + at(n).replace(/-/g, '') + t + '.json', s);
  await pg.goto('http://localhost/'); await pg.evaluate(D => {
    localStorage.clear(); const s = (k, v) => localStorage.setItem('ledger:' + k, JSON.stringify(v));
    s('accounts', [{ id: 'a1', name: 'Testbank', type: 'current', opening: 500 }, { id: 'a2', name: 'Otherbank', type: 'current', opening: 100 }]); s('txns', [{ id: 'o1', date: D, dir: 'out', amount: 5, desc: 'Testmart TOWN · CARD', cat: 'groceries', acct: 'a1', imported: true }]); s('settings', { travelAsked: true });
  }, at(20));
  await pg.reload(); await pg.waitForTimeout(2200); const q = (f, a) => pg.evaluate(f, a);
  ok(calls === 0, 'Nothing is asked for until it is switched on');
  await q(() => { settings.syncEnabled = true; save(K.settings, settings); localStorage.setItem(SYNC_TOKEN_KEY, JSON.stringify('made-up')); }); await pg.reload(); await pg.waitForTimeout(2500);
  await q(() => { openTaps(); }); await pg.waitForTimeout(400); await pg.click('#tp-on'); await pg.waitForTimeout(500); ok(await pg.locator('.tp-s').count() === 6 && await q(() => tapOn()), 'Switched on, with the steps to follow');
  await pg.screenshot({ path: path.join('..', 'shots', 'taps.png') }); await pg.click('#tp-done');
  tap(3, '£4.20 | Test Coffee Co | Testbank Debit', '081500'); tap(3, '£60.00 | Testmart | Otherbank Visa', '090000'); tap(2, 'R$ 100,00 | Praia Kiosk | Testbank Debit', '120000'); tap(2, ' | | ', '130000'); tap(1, '£1,204.50 | Test Sofas | Testbank Debit', '140000');
  const bal = await q(() => acctBalance('a1')); let n = await q(() => tapPull(true)); await pg.waitForTimeout(600);
  const T = await q(() => txns.filter(t => t.live)); const g = d => T.find(t => t.desc === d);
  ok(n === 4 && T.length === 4 && g('Test Coffee Co').amount === 4.2 && g('Test Sofas').amount === 1204.5 && g('Test Coffee Co').date === at(3), 'Taps become payments, right amount and day; a blank one is dropped');
  ok(g('Testmart').acct === 'a2', 'The card picks the account'); ok(g('Praia Kiosk').amount === 14 && g('Praia Kiosk').srcCur === 'BRL' && g('Praia Kiosk').srcAmount === 100, 'A tap abroad is converted, the original kept');
  ok(await q(x => Math.abs(acctBalance('a1') - (x - 4.2 - 14 - 1204.5)) < .01, bal), 'The balance follows at once'); ok(!Object.keys(files).some(k => k.startsWith('taps/')), 'The files are gone once synced');
  ok(JSON.parse(Buffer.from(files['ledger-sync.json'], 'base64').toString()).txns.filter(t => t.live).length === 4, 'The other device gets them');
  tap(0, '£3.00 | Test Kiosk | Testbank Debit', '070000'); const keep = { ...files }; await q(() => tapPull(true)); await pg.waitForTimeout(300); Object.assign(files, Object.fromEntries(Object.entries(keep).filter(([k]) => k.startsWith('taps/')))); await q(() => tapPull(true)); await pg.waitForTimeout(300);
  ok(await q(() => txns.filter(t => t.desc === 'Test Kiosk').length === 1), 'The same tap seen twice is added once');
  down = true; await q(() => tapPull(true)); ok(await q(() => tapErr !== '' && txns.length === 6), 'No connection: nothing lost, it says so'); down = false;
  await q(() => { const c = txns.find(t => t.desc === 'Test Coffee Co'), s = txns.find(t => t.desc === 'Test Sofas'); c.cat = 'fun'; c.memo = 'With Sam'; txns = txns.map(t => t.id === s.id ? { ...t, amount: 1000, splitTotal: 1204.5, cat: 'shopping' } : t).concat({ ...s, id: 'part2', amount: 204.5, splitOf: s.id, cat: 'other', memo: 'Delivery' }); save(K.txns, txns); });
  const left = await q(D => { const row = (id, date, amount, desc, acct) => ({ id, date, amount, dir: 'out', desc, acct: acct || 'a1', note: 'TransferWise ID: CARD-' + id, cat: 'eatingout', imported: true });
    const L = tapSettle([row('1', D[2], 4.2, 'Test Coffee Co TOWN · CARD'), row('2', D[1], 14.31, 'Praia Kiosk RIO · CARD'), row('3', D[0], 1204.5, 'Test Sofas TOWN · CARD'), row('4', D[2], 4.2, 'Unrelated Shop · CARD')]); return L.map(x => x.id); }, [at(0), at(1), at(2)]);
  ok(left.join() === '4', 'The statement takes over its own taps and leaves the rest to import');
  ok(await q(() => { const c = txns.find(t => /Coffee/.test(t.desc)); return c.id.startsWith('tap-') && c.cat === 'fun' && c.memo === 'With Sam' && !c.live && c.imported && /CARD-1/.test(c.note); }), 'Your category and note stay, the bank\'s details come in');
  ok(await q(() => Math.abs(txns.find(t => /Praia/.test(t.desc)).amount - 14.31) < .001 && txns.filter(t => /Sofas/.test(t.desc) && !t.live).reduce((s, t) => s + t.amount, 0) === 1204.5), 'The bank\'s exact figure wins, and a split stays split');
  ok(await q(() => tapLost().length === 0), 'A recent tap is given time to appear'); ok(await q(D => { txns.push({ id: 'late', date: D, dir: 'out', amount: 1, desc: 'Later', acct: 'a2', cat: 'other', memo: 'x', imported: true }); txns.find(t => t.desc === 'Testmart' && t.live).date = '2026-01-01'; save(K.txns, txns); return senseFind().some(r => r.g === 'tap' && !r.on); }, at(0)), 'One the statement passed by is flagged, never removed by itself');
  ok(await q(() => ['£4.20', '12,40 €', 'US$1,204.50', 'CLP 5.000', '$7'].map(x => { const m = tapMoney(x); return m.n + m.cur; }).join() === '4.2GBP,12.4EUR,1204.5USD,5000CLP,7USD'), 'Reads the ways phones write money');
  ok(!errs.length, 'No errors ' + errs.join('|')); console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
