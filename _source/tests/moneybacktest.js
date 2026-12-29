// v73: money back (links + refunds across week edges), the Sunday-to-Sunday
// check-in window and the bank-id duplicate check.
// Run from tests/ in the usual layout (../app/index.html is the build under test).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app');
const SHOTS = path.resolve(process.cwd(), '..', 'shots');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const near = (a, b) => Math.abs(a - b) < 0.006;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/');
  // The seed, plus a fortnight of made-up money-back cases. A week means
  // Sunday to Sunday, so dates are placed against the last two Sundays.
  await pg.evaluate(s => {
    localStorage.clear(); eval(s);
    const p = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    const t0 = new Date(); t0.setHours(0, 0, 0, 0);
    const sun = new Date(t0); sun.setDate(sun.getDate() - sun.getDay());          // this week's Sunday
    const at = n => { const d = new Date(sun); d.setDate(d.getDate() + n); return ymd(d); };
    const tx = JSON.parse(localStorage.getItem('ledger:transactions') || localStorage.getItem('ledger:txns') || '[]');
    const key = localStorage.getItem('ledger:transactions') ? 'ledger:transactions' : 'ledger:txns';
    const add = o => tx.push(Object.assign({ acct: 'wgbp', imported: true }, o));
    // Pump hold on the Saturday before last Sunday, part refund on the Monday after.
    add({ id: 'mb-pump', date: at(-8), dir: 'out', amount: 99, desc: 'Fuel Pump 12 TESTTOWN · CARD', cat: 'transport', note: 'TransferWise ID: CARD-900001' });
    add({ id: 'mb-pumpback', date: at(-6), dir: 'in', amount: 61.5, desc: 'Fuel Pump 12 TESTTOWN · CARD', cat: 'transport', note: 'TransferWise ID: CARD-900002' });
    // A money in under a spending category with nothing to pair with.
    add({ id: 'mb-stray', date: at(-5), dir: 'in', amount: 7.25, desc: 'Corner Kiosk · CARD', cat: 'groceries', note: 'TransferWise ID: CARD-900003' });
    // A bedding shop, and a friend paying part of it back the same day.
    add({ id: 'mb-shop', date: at(-4), dir: 'out', amount: 25, desc: 'Bedding Barn F01 · CARD', cat: 'shopping', note: 'TransferWise ID: CARD-900004' });
    add({ id: 'mb-friend', date: at(-4), dir: 'in', amount: 15, desc: 'TEST PERSON · DEPOSIT', cat: 'transfers', memo: 'Pillows', note: 'Payment Reference: PILLOWS · TransferWise ID: TRANSFER-900005' });
    // Dinner for two, half sent back two days later.
    add({ id: 'mb-dinner', date: at(-3), dir: 'out', amount: 46, desc: 'Harbour Grill · CARD', cat: 'eatingout', note: 'TransferWise ID: CARD-900006' });
    add({ id: 'mb-half', date: at(-1), dir: 'in', amount: 23, desc: 'SAM TESTER · DEPOSIT', cat: 'otherin', note: 'Payment Reference: DINNER · TransferWise ID: TRANSFER-900007' });
    localStorage.setItem(key, JSON.stringify(tx));
    const st = JSON.parse(localStorage.getItem('ledger:settings') || '{}');
    st.weekDismissed = todayYMD(); st.monthSnooze = todayYMD();
    // Last check-in: last Sunday, and the dinner row already counted then is not.
    localStorage.setItem('ledger:settings', JSON.stringify(st));
  }, seed);
  await pg.reload(); await pg.waitForTimeout(2200);
  const q = (f, a) => pg.evaluate(f, a);
  const at = n => q(n => { const s = weekStart(new Date()); return ymd(new Date(s.getFullYear(), s.getMonth(), s.getDate() + n)); }, n);

  // ---------- maths: refunds across a week edge ----------
  const wk1 = await q(() => { const s = weekStart(new Date()); const a = new Date(s.getTime() - 7 * 864e5), e = new Date(s.getTime() - 864e5); return periodTotals(a, e); });
  const pumpSat = await q(() => { const t = txns.find(t => t.id === 'mb-pump'); return totalsOf([t], t.date, t.date); });
  ok(near(pumpSat.byCat.transport || 0, 37.5), 'Pump hold on Saturday counts only what was kept (99 − 61.50 = 37.50), though the refund came in a different week');
  const pumpMon = await q(() => { const t = txns.find(t => t.id === 'mb-pumpback'); return totalsOf([t], t.date, t.date); });
  ok(near(pumpMon.inn, 0) && near(pumpMon.out, 0), 'The refund week shows no fake income and no spending');
  const stray = await q(() => { const t = txns.find(t => t.id === 'mb-stray'); return totalsOf([t], t.date, t.date); });
  ok(near(stray.inn, 0) && near(stray.refundsBack, 7.25), 'Money in under a spending category is never income: it comes off spending');

  // ---------- maths: links ----------
  const balBefore = await q(() => JSON.stringify(allBalances()));
  // Just these two rows, so whatever else the made-up data has on that day can't blur it.
  const two = () => { const a = txns.find(t => t.id === 'mb-shop'), b = txns.find(t => t.id === 'mb-friend'); const p = totalsOf([a, b], a.date, a.date); return {out: p.out, inn: p.inn, shop: p.byCat.shopping || 0, back: p.backLinked}; };
  const day = await q(two);
  await q(() => mbLink('mb-friend', 'mb-shop'));
  const dayL = await q(two);
  ok(near(dayL.shop, 10) && near(dayL.inn, day.inn - 15), 'Linked: the shop costs 10 (25 − 15), and the 15 is no longer income');
  ok(near(dayL.back, 15), 'The 15 shows as paid back');
  ok(await q(() => JSON.stringify(allBalances())) === balBefore, 'Account balances are untouched by a link');
  ok(await q(() => { const t = txns.find(t => t.id === 'mb-friend'); return t.backFor === 'mb-shop' && !needsMemo(t) && t.cat === 'transfers'; }), 'The money in is marked, keeps its category and needs no note');
  const mt = await q(() => { const m = monthTotals(monthKey(parseYMD(txns.find(t=>t.id==='mb-shop').date))); return m.byCat.shopping || 0; });
  const dayOnly = await q(() => txns.filter(t => t.dir === 'out' && t.cat === 'shopping' && t.date.slice(0,7) === txns.find(x=>x.id==='mb-shop').date.slice(0,7) && t.id !== 'mb-shop').reduce((s,t)=>s+t.amount - (pairing().off[t.id]||0),0));
  ok(near(mt, dayOnly + 10), 'The month total agrees with the day: nothing doubled');

  // More back than it cost: the extra is ordinary money in.
  await q(() => { txns.push({ id: 'mb-over', date: txns.find(t => t.id === 'mb-dinner').date, dir: 'in', amount: 60, desc: 'OVER PAYER', cat: 'otherin', acct: 'wgbp' }); save(K.txns, txns); mbLink('mb-over', 'mb-dinner'); });
  const over = await q(() => { const d = parseYMD(txns.find(t => t.id === 'mb-dinner').date); const p = periodTotals(d, d); const others = txns.filter(t => t.dir === 'out' && t.cat === 'eatingout' && t.date === txns.find(x => x.id === 'mb-dinner').date && t.id !== 'mb-dinner').reduce((s, t) => s + t.amount - (pairing().off[t.id] || 0), 0); return {eat: (p.byCat.eatingout || 0) - others, used: pairing().used['mb-over']}; });
  ok(near(over.eat, 0) && near(over.used, 46), 'Paid back more than it cost: only 46 is taken off, never below zero');
  const overIn = await q(() => { const d = parseYMD(txns.find(t => t.id === 'mb-over').date); return totalsOf([txns.find(t => t.id === 'mb-over')], ymd(d), ymd(d)).inn; });
  ok(near(overIn, 14), 'and the extra 14 counts as money in');
  await q(() => { txns = txns.filter(t => t.id !== 'mb-over'); save(K.txns, txns); });

  // Unlink puts it back.
  await q(() => mbUnlink('mb-friend'));
  ok(await q(() => !txns.find(t => t.id === 'mb-friend').backFor), 'Unlink removes the link');
  ok(await q(() => !pairing().used['mb-friend']), 'An unlinked transfer from a person is never auto-matched to a purchase');
  await q(() => mbLink('mb-friend', 'mb-shop'));

  // ---------- suggestions ----------
  const sug = await q(() => { const s = mbSuggestions(txns.find(t => t.id === 'mb-half'))[0]; return s && {id: s.p.id, why: s.why}; });
  ok(sug && sug.id === 'mb-dinner' && sug.why.includes('Exactly half'), 'Half of a dinner is suggested first, tagged "Exactly half"');
  const sug2 = await q(() => { const s = mbSuggestions(txns.find(t => t.id === 'mb-friend'))[0]; return s && s.p.id; });
  ok(sug2 === 'mb-shop', 'A linked money in lists its own purchase first');

  // ---------- the Sunday-to-Sunday window ----------
  const w0 = await q(() => { const W = ciWindow(); return {start: W.start, end: W.end, n: W.list.length, ids: W.list.map(t => t.id)}; });
  const expStart = await q(() => new Date().getDay() === 0) ? await at(-7) : await at(0);
  ok(w0.start === expStart && w0.end === await q(() => todayYMD()), 'First check-in: last Sunday to today, both Sundays included');
  // Close a check-in "last Sunday", then a purchase dated that Sunday turns up late.
  const lastSun = await at(-7);
  await q(d => { settings.ciLast = {day: d, ids: txns.filter(t => t.date <= d && t.date >= ymd(new Date(parseYMD(d).getTime() - 14*864e5))).map(t => t.id)}; save(K.settings, settings);
    txns.push({ id: 'mb-late', date: d, dir: 'out', amount: 4.2, desc: 'Late Sunday Coffee', cat: 'eatingout', acct: 'wgbp' }); save(K.txns, txns); }, lastSun);
  const w1 = await q(() => { const W = ciWindow(); return {start: W.start, ids: W.list.map(t => t.id), late: W.late}; });
  ok(w1.ids.includes('mb-late') && w1.late === 1, 'A late-Sunday purchase missed last week is caught this week');
  const already = await q(d => txns.filter(t => t.date === d && t.id !== 'mb-late').map(t => t.id), lastSun);
  ok(already.every(id => !w1.ids.includes(id)), 'Rows already counted last Sunday are not counted again');
  await q(() => ciRecordClose());
  ok(await q(() => ciWindow().list.length === 0), 'After closing, the next check-in starts empty');
  await q(d => { txns.push({ id: 'mb-after', date: todayYMD(), dir: 'out', amount: 3, desc: 'After Check-in Snack', cat: 'eatingout', acct: 'wgbp' }); save(K.txns, txns); });
  ok(await q(() => ciWindow().list.some(t => t.id === 'mb-after')), 'Something bought later today goes into the next check-in');
  await q(() => { txns = txns.filter(t => t.id !== 'mb-after' && t.id !== 'mb-late'); delete settings.ciLast; save(K.txns, txns); save(K.settings, settings); });

  // ---------- import start and duplicates ----------
  ok(await q(() => nextImportFrom(null) === lastStatementDate(null)), 'The import starts ON the last imported day, not the day after');
  ok(await q(() => /Overlap is fine/.test(importRangeLine(null).text)), 'and says overlap is fine');
  const dd = await q(() => {
    const isDupe = makeDupeCheck();
    const base = txns.find(t => t.id === 'mb-shop');
    const sameIdNewDesc = {...base, id: 'x1', desc: 'Bedding Barn F01'};                    // same bank id, description reworded
    const newId = {...base, id: 'x2', note: 'TransferWise ID: CARD-999999'};                // different id, everything else equal
    const twinA = {id: 'x3', date: todayYMD(), amount: 3.1, dir: 'out', desc: 'Twin Coffee', acct: 'wgbp'};
    const twinB = {...twinA, id: 'x4'};
    // v78: a pump hold and its refund share one Wise id: both must import
    const hold = {...base, id: 'x5', dir: 'out', amount: 99, note: 'TransferWise ID: CARD-777001'};
    const back = {...base, id: 'x6', dir: 'in', amount: 54.37, note: 'TransferWise ID: CARD-777001'};
    return [isDupe(sameIdNewDesc), isDupe(newId), isDupe(twinA), isDupe(twinB), isDupe(hold), isDupe(back), isDupe({...hold, id:'x7'})];
  });
  ok(dd[0] === true, 'Same bank id with a reworded description is a duplicate');
  ok(dd[1] === false, 'A different bank id is a new payment even when everything else matches');
  ok(dd[2] === false && dd[3] === false, 'Two identical coffees on one day in a file both import');
  ok(dd[4] === false && dd[5] === false, 'v78: a pump hold and its refund share a Wise id and both import');
  ok(dd[6] === false, 'and a file holding the same hold twice still adds it once per row');

  const kiosk = await q(() => { const s = mbBest(txns.find(t => t.id === 'mb-stray')); return s ? s.why.join('/') : ''; });
  ok(!/Same amount/.test(kiosk), 'A near-miss amount (pennies off) is never called "Same amount"');
  const old = await q(() => { const s = mbSuggestions(txns.find(t => t.id === 'mb-friend'))[0]; return s && daysApart(s.p.date, txns.find(t => t.id === 'mb-friend').date); });
  ok(old !== undefined && Math.abs(old) <= 14, 'Recent purchases outrank old ones');

  // ---------- screens ----------
  const shot = async name => { await q(() => hideToast()); await pg.waitForTimeout(250); await pg.screenshot({ path: path.join(SHOTS, name) }); };
  await q(() => { txns = txns.map(t => t.id === 'mb-half' ? (n => { delete n.backFor; delete n.backNo; return n; })({...t}) : t); save(K.txns, txns); render(); });
  await q(() => openTxn('mb-half')); await pg.waitForTimeout(500);
  ok(await q(() => !document.getElementById('t-back').hidden && /Money back for a purchase/.test(document.getElementById('t-back').textContent)), 'A money in offers "Money back for a purchase?"');
  ok(await q(() => /Harbour Grill/.test(document.getElementById('t-back').textContent)), 'and names its best guess');
  await shot('v73-txn-offer.png');
  await q(() => document.getElementById('t-back-link').click()); await pg.waitForTimeout(700);
  ok(await q(() => document.getElementById('mb-backdrop').classList.contains('open') && document.querySelectorAll('#mb-list [data-mbp]').length > 0), 'Tapping it opens the picker with purchases');
  await shot('v73-picker.png');
  await q(() => document.querySelector('#mb-list [data-mbp="mb-dinner"]').click()); await pg.waitForTimeout(900);
  ok(await q(() => txns.find(t => t.id === 'mb-half').backFor === 'mb-dinner'), 'Picking a purchase links it');
  ok(await q(() => document.getElementById('txn-backdrop').classList.contains('open') && /Pays back/.test(document.getElementById('t-back').textContent)), 'The transaction reopens showing "Pays back"');
  await shot('v73-txn-linked.png');
  await q(() => { document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open')); openTxn('mb-dinner'); }); await pg.waitForTimeout(500);
  ok(await q(() => /You paid/.test(document.getElementById('t-back').textContent)), 'The purchase shows what came back and what you paid');
  await shot('v73-purchase.png');
  await q(() => document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open')));

  // List rows say it too.
  await q(() => { spendMonth = monthKey(parseYMD(txns.find(t => t.id === 'mb-dinner').date)); document.querySelector('[data-view=spend]').click(); });
  await pg.waitForTimeout(900);
  await q(() => { const m = document.getElementById('txn-more'); if (m) m.click(); }); await pg.waitForTimeout(400);
  ok(await q(() => { const r = document.querySelector('[data-txn="mb-dinner"]'); return !!r && /you paid/.test(r.textContent); }), 'The purchase row shows "you paid …"');
  ok(await q(() => { const r = document.querySelector('[data-txn="mb-half"]'); return !!r && /Pays back Harbour Grill/.test(r.textContent); }), 'The money-in row says what it pays back');
  await q(() => document.querySelector('[data-txn="mb-dinner"]').scrollIntoView({block: 'center'})); await pg.waitForTimeout(300);
  await shot('v73-rows.png');
  await q(() => document.querySelector('[data-view=home]').click());

  // Check-in step: unlink the friend so there is something to ask about.
  await q(() => { mbUnlink('mb-friend'); settings.weekDismissed = null; save(K.settings, settings); });
  // the window has to reach back to the made-up money-ins, whatever day this runs on
  await q(() => { settings.ciLast = {day: ymd(new Date(Date.now() - 12 * 864e5)), ids: []}; save(K.settings, settings); openCheckin(); ciCur = 'back'; ciRender(false); }); await pg.waitForTimeout(600);
  ok(await q(() => /Money back\?/.test(document.getElementById('ci-body').textContent) && document.querySelectorAll('#ci-body .mb-card').length >= 1), 'Check-in has a "Money back?" step listing money in');
  await shot('v73-checkin-back.png');
  await q(() => { const p = document.querySelector('#ci-body [data-mbpick="mb-friend"]'); p.click(); }); await pg.waitForTimeout(700);
  await q(() => document.querySelector('#mb-list [data-mbp="mb-shop"]').click()); await pg.waitForTimeout(700);
  ok(await q(() => txns.find(t => t.id === 'mb-friend').backFor === 'mb-shop' && !document.querySelector('#ci-body [data-mbpick="mb-friend"]')), 'Linking from the check-in clears it from the list');
  await q(() => { const n = document.querySelector('#ci-body [data-mbno]'); if (n) n.click(); }); await pg.waitForTimeout(400);
  await q(() => { ciCur = 'done'; ciRender(false); }); await pg.waitForTimeout(700);
  ok(await q(() => /Week closed/.test(document.getElementById('ci-body').textContent) && /→/.test(document.querySelector('#ci-body .ci-hero p').textContent)), 'Week closed shows the Sunday → Sunday range');
  ok(await q(() => !!settings.ciLast && settings.ciLast.day === todayYMD()), 'Closing records where the next check-in starts');
  await shot('v73-week-closed.png');
  await q(() => closeCheckin());

  // Deleting a purchase frees the money in again.
  await q(() => { openTxn('mb-shop'); document.getElementById('t-delete').click(); });
  ok(await q(() => !txns.find(t => t.id === 'mb-friend').backFor), 'Deleting a purchase removes links to it');
  // Sync and backups carry the link (it is a plain field on the transaction).
  await q(() => { txns = txns.map(t => t.id === 'mb-half' ? {...t, backFor: 'mb-dinner'} : t); save(K.txns, txns); });
  ok(await q(() => { const p = syncPackLocal(); return (p.txns || []).some(t => t.id === 'mb-half' && t.backFor === 'mb-dinner'); }), 'The link travels to Muse in the sync file');
  ok(await q(() => JSON.parse(backupPayloadText(false)).txns.some(t => t.id === 'mb-half' && t.backFor === 'mb-dinner')), 'and is in backups');

  ok(errs.length === 0, 'No page errors ' + (errs.length ? JSON.stringify(errs.slice(0, 3)) : ''));
  console.log(pass + ' passed, ' + fail + ' failed');
  await b.close();
})();
