// v77: bulletproof behind the scenes - self-check and repair on open, spare copies, verified
// saves with a banner, the error catcher, Health check and its fixes, sync (settings, guard,
// retries, small copies, plain wording) and speed with 10,000 transactions.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app'), SHOTS = path.resolve(process.cwd(), '..', 'shots');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function open(b, prep, opts){
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = [], alerts = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { alerts.push(d.message()); d.dismiss(); });
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/');
  await pg.evaluate(([s, p]) => { localStorage.clear(); eval(s); const st = JSON.parse(localStorage.getItem('ledger:settings') || '{}'); st.weekDismissed = '2099-01-01'; localStorage.setItem('ledger:settings', JSON.stringify(st)); if (p) eval('(' + p + ')()'); }, [seed, prep ? prep.toString() : null]);
  await pg.reload(); await pg.waitForTimeout((opts && opts.wait) || 2600);
  return { pg, ctx, errs, alerts, q: (f, a) => pg.evaluate(f, a) };
}
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

  // ---------- 1. a damaged save is repaired from the spare copy ----------
  let o = await open(b, () => {
    const good = localStorage.getItem('ledger:txns');
    localStorage.setItem('ledger:lastgood', JSON.stringify({ day: '2026-01-01', keys: { 'ledger:txns': good } }));
    localStorage.setItem('ledger:txns', '[{"id":"x","date":"2026');   // cut short, as a crash mid-save would leave it
    window.__n = JSON.parse(good).length; localStorage.setItem('__n', String(JSON.parse(good).length));
  });
  ok(await o.q(() => txns.length === Number(localStorage.getItem('__n')) && txns.length > 10), 'A damaged save is put back from the spare copy');
  ok(await o.q(() => localStorage.getItem('ledger:damaged:txns') === '[{"id":"x","date":"2026'), 'and the damaged text is kept aside, never deleted');
  ok(await o.q(() => { const bn = document.getElementById('l2-healed'); return !!bn && !bn.hidden && /fixed it/.test(bn.textContent); }), 'A banner says what happened');
  await o.pg.screenshot({ path: path.join(SHOTS, 'v77-healed.png') });
  ok(await o.q(() => ledgerErrors().some(e => /Repaired ledger:txns/.test(e.msg))), 'and it is noted in the log');
  await o.ctx.close();

  // ---------- 2. damaged with no spare: nothing overwritten ----------
  o = await open(b, () => { localStorage.setItem('ledger:recurring', '{not json'); });
  ok(await o.q(() => localStorage.getItem('ledger:damaged:recurring') === '{not json'), 'With no spare copy, the damaged save is still kept aside');
  ok(await o.q(() => { const bn = document.getElementById('l2-lost'); return !!bn && !bn.hidden && /cloud backup/.test(bn.textContent); }), 'and the banner points to the cloud backup');
  await o.ctx.close();

  // ---------- 3. spare copies ----------
  o = await open(b, null, { wait: 5200 });
  ok(await o.q(() => { const g = JSON.parse(localStorage.getItem('ledger:lastgood') || 'null'); return g && g.day === todayYMD() && JSON.parse(g.keys['ledger:txns']).length === txns.length; }), 'A spare copy of everything is made a few seconds after opening');
  ok(await o.q(() => { const g = JSON.parse(localStorage.getItem('ledger:lastgood')); g.day = '2026-01-01'; localStorage.setItem('ledger:lastgood', JSON.stringify(g)); return ledgerKeepGood(false) === 'kept' && JSON.parse(localStorage.getItem('ledger:lastgood2')).day === '2026-01-01'; }), 'Next day the old copy becomes the second one');
  ok(await o.q(() => { const g = JSON.parse(localStorage.getItem('ledger:lastgood')); g.day = '2026-01-02'; localStorage.setItem('ledger:lastgood', JSON.stringify(g)); const keep = txns; txns = txns.slice(0, 3); save(K.txns, txns); const r = ledgerKeepGood(false); txns = keep; save(K.txns, txns); return r === 'shrunk'; }), 'A copy that lost most transactions never replaces a good one');

  // ---------- 4. saves are checked ----------
  ok(await o.q(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'ledger:txns') throw new Error('QuotaExceededError'); return real.call(this, k, v); };
    let r; try { r = save(K.txns, txns); } finally { Storage.prototype.setItem = real; }
    const bn = document.getElementById('l2-savefail');
    return r === false && !!bn && !bn.hidden && /could not be saved/.test(bn.textContent);
  }), 'A failed save shows a banner, never a silent loss');
  ok((o.alerts || []).length === 0, 'and no alert box');
  await o.pg.screenshot({ path: path.join(SHOTS, 'v77-savefail.png') });
  ok(await o.q(() => { localStorage.setItem('ledger:lastgood2', 'x'.repeat(1000)); const real = Storage.prototype.setItem; let first = true;
    Storage.prototype.setItem = function (k, v) { if (k === 'ledger:txns' && first && localStorage.getItem('ledger:lastgood2')) { first = false; throw new Error('QuotaExceededError'); } return real.call(this, k, v); };
    let r; try { r = save(K.txns, txns); } finally { Storage.prototype.setItem = real; }
    return r === true && !localStorage.getItem('ledger:lastgood2'); }), 'When space runs out, the spare copy makes room first');

  // ---------- 5. the error catcher ----------
  await o.q(() => { setTimeout(() => { throw new Error('Test boom'); }, 0); }); await o.pg.waitForTimeout(200);
  ok(await o.q(() => ledgerErrors().some(e => /Test boom/.test(e.msg))), 'An error anywhere is caught and logged');
  ok(await o.q(() => { const keep = renderSpend; renderSpend = () => { throw new Error('draw fail'); }; switchView('spend'); renderSpend = keep; return currentView === 'spend' && ledgerErrors().some(e => /draw fail/.test(e.msg)); }), 'A screen that fails to draw is logged and the app carries on');
  await o.q(() => switchView('home'));

  // ---------- 6. Health check ----------
  ok(await o.q(() => ledgerHealth().length >= 10), 'Health check covers at least 10 things');
  await o.q(() => { const t = txns.find(x => /TransferWise ID/.test(x.note || '')) || txns[0]; if (!/TransferWise ID/.test(t.note || '')) { t.note = 'TransferWise ID: CARD-555'; } const d = { ...t, id: 'dupe1' }; txns.push(d);
    txns.push({ id: 'lk1', date: todayYMD(), dir: 'in', amount: 5, desc: 'Test Person', acct: txns[0].acct, backFor: 'gone' }); save(K.txns, txns); });
  const h = await o.q(() => Object.fromEntries(ledgerHealth().map(x => [x.id, x.ok])));
  ok(h.dupes === false && h.links === false, 'It finds a payment counted twice and a link to something deleted');
  await o.q(() => { document.getElementById('tb-more').click(); }); await o.pg.waitForTimeout(300);
  await o.q(() => openHealth()); await o.pg.waitForTimeout(600);
  ok(await o.q(() => document.getElementById('hc-backdrop').classList.contains('open') && document.querySelectorAll('#hc-list .hc-row').length >= 10), 'Health check opens with every check listed');
  await o.pg.screenshot({ path: path.join(SHOTS, 'v77-health.png') });
  await o.q(() => document.querySelector('[data-hcfix="' + ledgerHealth().findIndex(x => x.id === 'dupes') + '"]').click()); await o.pg.waitForTimeout(300);
  await o.q(() => document.querySelector('[data-hcfix="' + ledgerHealth().findIndex(x => x.id === 'links') + '"]').click()); await o.pg.waitForTimeout(300);
  const h2 = await o.q(() => Object.fromEntries(ledgerHealth().map(x => [x.id, x.ok])));
  ok(h2.dupes && h2.links && await o.q(() => !txns.some(t => t.id === 'dupe1') && !txns.find(t => t.id === 'lk1').backFor), 'One tap fixes them');
  ok(await o.q(() => !!document.getElementById('open-health')), 'Health check is in Settings → Fix things');
  await o.q(() => closeSheet('hc-backdrop'));

  // ---------- 7. sync ----------
  ok(await o.q(() => { paintSync(); const row = document.getElementById('t-sync').closest('.lrow').textContent; return /^\s*Sync(?!\s*with)/.test(row) && !/Muse/.test(row + syncStatusText() + (document.getElementById('cloud-sub') || {}).textContent); }), 'Settings just says Sync, never Muse');
  ok(await o.q(() => { settings.freedom = 300000; save(K.settings, settings); const p = syncPackLocal(); return p.prefs && p.prefs.freedom === 300000 && p.prefs.upd > 0; }), 'Your settings (goal, targets, currency) travel in the sync file');
  ok(await o.q(() => { const m = syncMerge({ ...syncPackLocal(), prefs: { freedom: 1, upd: 5 } }, { ...syncPackLocal(), prefs: { freedom: 2, upd: 9 } }, null); return m.pack.prefs.freedom === 2; }), 'The newer settings win');
  ok(await o.q(() => { syncApply({ ...syncPackLocal(), prefs: { freedom: 123456, upd: Date.now() + 5000 } }); return settings.freedom === 123456; }), 'and come into Ledger');
  ok(await o.q(async () => { const st = syncState(); st.snapshot = st.snapshot || {}; st.snapshot.txns = {}; for (let i = 0; i < 100; i++) st.snapshot.txns['s' + i] = 'h'; syncSaveState(st);
    try { await syncPut('tok', { ...syncPackLocal(), txns: txns.slice(0, 5) }, null); return false; } catch (e) { return e.code === 'shrink'; } }), 'A sync that would remove most of your transactions is stopped');
  // small copies, against a pretend GitHub
  const put = await o.q(async () => {
    settings.syncEnabled = true; localStorage.setItem('ledger:sync-token', JSON.stringify('tok')); localStorage.removeItem('ledger:sync-mirror');
    const calls = []; const real = window.fetch;
    window.fetch = async (u, opt) => { calls.push((opt && opt.method || 'GET') + ' ' + String(u).split('/contents/')[1]); return new Response(JSON.stringify({ content: { sha: 'sha1' } }), { status: 200 }); };
    const n1 = await syncMirror(); const n2 = await syncMirror(); window.fetch = real; settings.syncEnabled = false;
    return { n1, n2, calls };
  });
  ok(put.n1 > 1 && put.calls.some(c => c === 'PUT ledger/summary.json') && put.calls.some(c => /^PUT ledger\/txns-\d{4}-\d{2}\.json$/.test(c)), 'Small readable copies are written: a summary and one file a month');
  ok(put.n2 === 0, 'Unchanged copies are not written again');
  ok(await o.q(async () => { settings.syncEnabled = true; const real = window.fetch; window.fetch = () => Promise.reject(new Error('net'));
    const r = await syncNow({ quiet: true }); window.fetch = real; settings.syncEnabled = false; clearTimeout(syncRetryT); return r.reason === 'offline' && syncRetryN === 1; }), 'An offline sync quietly tries again later');

  // ---------- 8. speed with 10,000 transactions ----------
  const sp = await o.q(() => {
    const base = txns.slice(), acct = accts[0].id, cs = ['groceries', 'eatingout', 'shopping', 'transport'];
    const big = [];
    for (let i = 0; i < 10000; i++) { const d = new Date(Date.now() - (i % 400) * 864e5); big.push({ id: 'p' + i, date: ymd(d), dir: i % 9 ? 'out' : 'in', amount: 3 + (i % 50), desc: 'Test Shop ' + (i % 70), cat: cs[i % 4], acct }); }
    txns = base.concat(big); window.__ledgerRev++;
    const time = v => { const t = performance.now(); switchView(v); return Math.round(performance.now() - t); };
    const r = { home: time('home'), spend: time('spend'), assets: time('assets'), home2: time('home') };
    txns = base; window.__ledgerRev++; switchView('home');
    return r;
  });
  console.log('  10k transactions (ms):', JSON.stringify(sp));
  ok(sp.home2 < 1500 && sp.spend < 4000 && sp.assets < 4000, 'Fast with 10,000 transactions (Home redraw ' + sp.home2 + 'ms)');

  ok(o.errs.filter(e => !/Test boom/.test(e)).length === 0, 'No unexpected page errors ' + JSON.stringify(o.errs.filter(e => !/Test boom/.test(e)).slice(0, 3)));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
