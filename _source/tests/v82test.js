// v82: one-line add, splits, forecast, Plan, Year, Shop, and the computer layout.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app');
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const pg = await (await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && /Ledger/.test(m.text())) errs.push(m.text()); }); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort(); if (u.pathname === '/') return r.fulfill({ body: html, contentType: 'text/html' }); const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/'); await pg.evaluate(s => { localStorage.clear(); eval(s); }, seed); await pg.reload(); await pg.waitForTimeout(2600);
  const q = (f, a) => pg.evaluate(f, a);
  const order = () => q(() => ['home', 'spend', 'assets'].map(v => { switchView(v); return [...document.getElementById('view-' + v).children].map(c => c.id || c.className || c.tagName).join('|'); }));
  const phoneOrder = await order(); await q(() => switchView('home'));
  // ---- one line
  const P = await q(() => { localStorage.setItem('ledger:fxusd', JSON.stringify({ rate: 0.8, at: Date.now(), src: 'live', date: todayYMD() }));
    const y = ymd(new Date(Date.now() - 864e5)); return { y, a: parseQuick('12.50 tesco yesterday'), b: parseQuick('+420 acme payroll'), c: parseQuick('$20 claude'), d: parseQuick('spent 8 at nandos 3 jan'), e: parseQuick('£1,250.99 laptop #shop'), f: parseQuick('7 eleven coffee 2') }; });
  ok(P.a.amount === 12.5 && P.a.desc === 'Tesco' && P.a.cat === 'groceries' && P.a.date === P.y, '"12.50 tesco yesterday"');
  ok(P.b.dir === 'in' && P.b.amount === 420, '"+420 acme payroll" is money in');
  ok(P.c.amount === 16 && P.c.memo === '$20.00', 'Dollars become pounds at the live rate, with the dollars noted');
  ok(/-01-03$/.test(P.d.date) && P.d.amount === 8 && P.d.desc === 'Nandos', '"spent 8 at nandos 3 jan"');
  ok(P.e.amount === 1250.99 && P.e.cat === 'shopping', 'Commas and #category');
  const n0 = await q(() => txns.length); await pg.click('#l2-add'); await pg.waitForTimeout(500); await pg.fill('#t-quick', '4.20 pret today'); await pg.press('#t-quick', 'Enter'); await pg.waitForTimeout(400);
  ok(await q(n => txns.length === n + 1 && txns[txns.length - 1].amount === 4.2 && txns[txns.length - 1].cat === 'eatingout', n0), 'Typed and Enter: saved and sorted');
  ok(await q(() => { openTxn(null); const r = !!document.getElementById('l2-import'); closeSheet('txn-backdrop'); return r; }), 'Import, Bill, Account and Asset are behind +');
  // ---- split
  const S = await q(() => { const t = txns.find(t => t.desc === 'Tesco'); const mk = t.date.slice(0, 7), before = { out: monthTotals(mk).out, bal: acctBalance(t.acct), n: txns.length, net: netWorthAt(todayYMD()), g: monthTotals(mk).byCat.groceries, amt: t.amount, id: t.id };
    window.__h = { ...t }; openSplit(t.id); spRows[1] = { amount: '5', cat: 'health', memo: '' }; paintSplit(); document.getElementById('sp-save').click();
    const m = monthTotals(mk); return { before, out: m.out, bal: acctBalance(t.acct), n: txns.length, net: netWorthAt(todayYMD()), g: m.byCat.groceries, dupe: (() => { const c = makeDupeCheck(); return c(window.__h); })() }; });
  ok(S.n === S.before.n + 1 && Math.abs(S.out - S.before.out) < .005 && Math.abs(S.bal - S.before.bal) < .005 && Math.abs(S.net - S.before.net) < .005, 'Splitting changes no total, balance or net worth');
  ok(Math.abs(S.before.g - S.g - 5) < .005, 'The £5 part moved to its own category');
  ok(S.dupe === true, 'Importing that statement again still recognises the split payment');
  ok(await q(id => { openTxn(id); document.getElementById('sp-join').click(); const t = txns.find(t => t.id === id); return !t.splitTotal && !txns.some(x => x.splitOf === id) && Math.abs(t.amount - window.__h.amount) < .005; }, S.before.id), 'Join back puts it as it was');
  // ---- forecast
  const F = await q(() => { const f = forecast(); const f0 = f.have, ev = f.pts.reduce((s, p) => s + p.ev.reduce((a, e) => a + e.amt, 0), 0); return { n: f.pts.length, ok: Math.abs(f0 + ev - f.daily * 60 - f.end) < .01, have: Math.abs(f0 - acctBalance('wgbp')) < .005, bills: f.pts.flatMap(p => p.ev).filter(e => e.name === 'Spotify').length, daily: f.daily }; });
  ok(F.n === 61 && F.ok && F.have, 'Forecast adds up: accounts + pay − bills − usual spending');
  ok(F.bills === 2 || F.bills === 3, 'A monthly bill lands twice in 60 days: ' + F.bills);
  ok(await q(() => { const f = forecast(); accts.find(a => a.id === 'wgbp').opening += 5000; const y = affordCheck(100), n = affordCheck(99999); accts.find(a => a.id === 'wgbp').opening -= 5000; return /^Yes/.test(y.t) && n.t === 'Not yet'; }), 'Can I afford it: yes and not yet');
  await q(() => switchView('plan')); await pg.waitForTimeout(300);
  ok(await q(() => document.querySelectorAll('.bg-row').length === budgetRows().length && document.querySelectorAll('.pl-bill').length === recur.length && !!document.querySelector('#pl-chart svg')), 'Plan shows the line, budgets and every bill');
  // ---- year
  const Y = await q(() => { yearShown = new Date().getFullYear(); const D = yearData(yearShown); const m = D.months.reduce((s, x) => ({ i: s.i + x.inn, o: s.o + x.out }), { i: 0, o: 0 }); const t = D.months.map(x => monthTotals(x.mk)); const el = document.createElement('div'); drawFlow(el, D, Object.entries(D.tot.byCat).map(([c, v]) => ({ name: c, v, colour: '#fff' }))); return { flow: !!el.querySelector('path'), d: Math.abs(m.o - D.tot.out) < .01 && Math.abs(m.i - D.tot.inn) < .01, same: t.every((x, i) => Math.abs(x.out - D.months[i].out) < .005 && Math.abs(x.inn - D.months[i].inn) < .005), days: Math.abs(Object.values(D.dayOut).reduce((a, b) => a + b, 0) - D.tot.out) < .01 }; });
  ok(Y.d && Y.same && Y.days && Y.flow, 'Year = its months = its days, and every month matches Spending');
  await q(() => switchView('year')); await pg.waitForTimeout(300);
  ok(await q(() => !!document.querySelector('.yr-fs path') && document.querySelectorAll('.yr-hg > *').length >= 365 && document.querySelectorAll('.yr-shops .yr-s').length > 3), 'Money flow, every day and top places are drawn');
  await pg.click('.yr-shops .yr-s'); await pg.waitForTimeout(500);
  ok(await q(() => document.getElementById('shop-backdrop').classList.contains('open') && document.querySelectorAll('#sh-list button').length > 0), 'A shop opens with its history'); await q(() => closeSheet('shop-backdrop'));
  const wide = () => q(() => document.documentElement.scrollWidth - window.innerWidth);
  let over = 0; for (const v of ['home', 'spend', 'plan', 'assets', 'year', 'more']) { await q(v => switchView(v), v); await pg.waitForTimeout(120); if (await wide() > 1) { over++; console.log('   too wide on phone: ' + v); } }
  ok(!over, 'Nothing spills off the side of the phone');
  // ---- the computer
  await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(500); await q(() => switchView('home')); await pg.waitForTimeout(400);
  ok(await q(() => document.body.classList.contains('pc') && !!document.querySelector('#view-home > .pc-main') && document.querySelector('#view-home > .pc-main').children.length > 3 && document.querySelector('#view-home > .pc-col').children.length > 5 && getComputedStyle(document.getElementById('l2-tabs')).display === 'none'), 'Wide screen: sidebar and two columns, no phone tab bar');
  await pg.keyboard.press('2'); await pg.waitForTimeout(300);
  ok(await q(() => currentView === 'txns' && document.querySelectorAll('#tx-body tr').length === Math.min(150, txns.length)), 'Key 2 opens the transactions table');
  await pg.fill('#tx-q', 'tesco'); await pg.waitForTimeout(300);
  ok(await q(() => [...document.querySelectorAll('#tx-body .desc b')].every(x => x.textContent === 'Tesco')), 'Typing filters it');
  await pg.fill('#tx-q', '>100'); await pg.waitForTimeout(300); ok(await q(() => txRows().length > 0 && txRows().every(t => t.amount > 100)), '">100" finds big ones'); await pg.click('#tx-clear'); await pg.waitForTimeout(200);
  await q(() => { TX.per = 'unsorted'; renderTxns(); }); const un = await q(() => txRows().length);
  await pg.click('#tx-all'); await pg.waitForTimeout(200); await pg.selectOption('#tb-cat', 'transport'); await pg.waitForTimeout(400);
  ok(un > 0 && await q(() => txRows().length === 0 && loadUndoStack().slice(-1)[0].label.startsWith('File')), un + ' sorted in one go, with undo');
  await pg.click('#toast-undo'); await pg.waitForTimeout(300); ok(await q(n => txRows().length === n, un), 'Undo puts them back'); await q(() => { TX.per = 'all'; renderTxns(); });
  await pg.locator('#tx-body .tx-c').nth(3).click(); await pg.waitForTimeout(300); ok(await q(() => { const p = document.getElementById('l2-qc'); const r = p.getBoundingClientRect(); return !p.hidden && r.width < 360 && r.bottom <= innerHeight && r.right <= innerWidth; }), 'Clicking a category opens the picker beside it'); await pg.mouse.click(700, 60); await pg.waitForTimeout(300);
  await pg.keyboard.press('Control+k'); await pg.waitForTimeout(200); await pg.keyboard.type('nandos'); await pg.waitForTimeout(200);
  ok(await q(() => /Nandos/.test(document.getElementById('pal-list').textContent)), 'Ctrl+K finds a shop'); await pg.keyboard.press('Escape');
  await pg.keyboard.press('Control+k'); await pg.keyboard.type('6 lidl'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(500);
  ok(await q(() => document.getElementById('txn-backdrop').classList.contains('open') && document.getElementById('t-desc').value === 'Lidl' && Number(document.getElementById('t-amount').value) === 6), 'Ctrl+K also adds: "6 lidl"'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  ok(await q(() => !document.querySelector('.backdrop.open')), 'Esc closes it');
  await q(() => { const dt = new DataTransfer(); dt.items.add(new File(['Date,Description,Amount\n01/12/2026,Test Shop,-5.55\n'], 's.csv', { type: 'text/csv' })); window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }); await pg.waitForTimeout(900);
  ok(await q(() => document.getElementById('import-backdrop').classList.contains('open') && document.getElementById('imp-step2').style.display !== 'none'), 'A statement dropped on the page opens the import'); await q(() => closeSheet('import-backdrop')); await pg.waitForTimeout(400);
  over = 0; for (const w of [1000, 1180, 1440, 1920]) { await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(350); for (const v of ['home', 'txns', 'spend', 'plan', 'assets', 'year', 'more']) { await q(v => switchView(v), v); await pg.waitForTimeout(80); if (await wide() > 1) { over++; console.log('   too wide at ' + w + ': ' + v); } } }
  ok(!over, 'Nothing spills at any computer size');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(500);
  const back = await order(); const strip = s => s.replace(/\|?(pc-bud|pc-only|hm-fore)(?=\||$)/g, '');
  ok(back.every((s, i) => strip(s) === strip(phoneOrder[i])), 'Back to phone width: every card is where it was'); if (back.some((s, i) => strip(s) !== strip(phoneOrder[i]))) console.log(phoneOrder, back);
  await q(() => { document.getElementById('tb-eye').click(); switchView('plan'); }); await pg.waitForTimeout(400); ok(await q(() => document.querySelectorAll('#view-plan .amt-x').length > 5), 'Hide figures covers the new pages');
  ok(errs.length === 0, 'No errors ' + errs.join(' | '));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
