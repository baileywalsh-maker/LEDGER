// v79: trading left out of net worth, the typed figure becomes the balance,
// the $/£ converter, hide-my-figures and the Spent card extras.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app'), SHOTS = path.resolve(process.cwd(), '..', 'shots');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url());
    if (u.hostname === 'api.coinbase.com' && /exchange-rates/.test(u.pathname)) return r.fulfill({ contentType: 'application/json', headers: {'access-control-allow-origin':'*'}, body: JSON.stringify({data:{rates:{GBP:'0.8'}}}) });
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/'); await pg.evaluate(s => { localStorage.clear(); eval(s); }, seed);
  await pg.reload(); await pg.waitForTimeout(2600);
  const q = (f, a) => pg.evaluate(f, a);
  const shot = async n => { await q(() => { try{ hideToast(); }catch(e){} }); await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(SHOTS, n) }); };
  // trading out of net worth
  ok(await q(() => tradingTotal() > 0 && Math.abs(netWorthAt(todayYMD()) - (liquidTotal() + assetsValue())) < 0.01), 'Net worth leaves the trading balance out, and matches Home');
  await q(() => switchView('assets')); await pg.waitForTimeout(600);
  ok(await q(() => !/Trading/.test(document.getElementById('l2-where').textContent) && /not counted/.test(document.getElementById('nw-incl').textContent)), 'Assets: no trading slice, and says it is not counted');
  await shot('v79-assets.png');
  await q(() => switchView('home')); await pg.waitForTimeout(600);
  await shot('v79-home.png');
  // spent card
  await q(() => switchView('spend')); await pg.waitForTimeout(600);
  ok(await q(() => /a day/.test(document.getElementById('l2-spentsub').textContent) && /no-spend/.test(document.getElementById('l2-spentsub').textContent)), 'Spent card: per day and no-spend days');
  await shot('v79-spend.png');
  // balance check: bank = correction, cash short = spending, cash over = correction
  await q(() => { accts.push({id:'wallet', name:'Wallet', type:'cash', opening:100, openingDate:'2026-01-01'}); save(K.accts, accts); switchView('home'); });
  const before = await q(() => { const m = monthTotals(monthKey(new Date())); return {n: txns.length, inn: m.inn, out: m.out, gbp: acctBalance('wgbp'), aud: acctBalance('waud')}; });
  await q(() => { openCheckin(); ciCur = 'lastCheck'; ciRender(false); }); await pg.waitForTimeout(600);
  await pg.fill('#ci-bal-wgbp', (before.gbp + 25).toFixed(2));
  await pg.fill('#ci-bal-wallet', '70');
  await pg.fill('#ci-bal-waud', (before.aud - 5).toFixed(2));
  ok(await q(() => /new balance/.test(document.getElementById('ci-balr-wgbp').textContent) && /cash spent/.test(document.getElementById('ci-balr-wallet').textContent)), 'It says what will happen before it happens');
  await shot('v79-balance.png');
  await pg.click('[data-leave="waud"]'); await pg.click('#ci-main'); await pg.waitForTimeout(600);
  ok(await q(v => Math.abs(acctBalance('wgbp') - v.gbp - 25) < 0.005, before), 'Bank: typed figure is now the balance');
  ok(await q(v => { const m = monthTotals(monthKey(new Date())); return Math.abs(m.inn - v.inn) < 0.005 && Math.abs(m.out - v.out - 30) < 0.005; }, before), 'Bank correction moves no income or spending; cash gap is spending');
  ok(await q(v => txns.length === v.n + 1 && acctBalance('wallet') === 70 && txns.some(t => t.desc === 'Cash spent' && t.amount === 30 && t.cat === 'other' && t.memo), before), 'Cash shortfall logged once, with a note');
  ok(await q(v => Math.abs(acctBalance('waud') - v.aud) < 0.005, before), '"Don\'t change it" leaves that account alone');
  ok(await q(() => applyBalance('wgbp', acctBalance('wgbp')) === null), 'A matching figure changes nothing');
  await q(() => closeCheckin());
  // the sheet version
  await q(() => { document.getElementById('open-check').click(); document.getElementById('c-acct').value = 'wallet'; document.getElementById('c-actual').value = '90'; document.getElementById('c-compare').click(); });
  await pg.waitForTimeout(400);
  ok(await q(() => /Make £90\.00 the balance/.test(document.getElementById('c-fix').textContent)), 'Balance sheet offers your figure');
  const n2 = await q(() => txns.length);
  await q(() => document.getElementById('c-fix').click()); await pg.waitForTimeout(400);
  ok(await q(n => acctBalance('wallet') === 90 && txns.length === n, n2), 'Cash found: corrected, no made-up income');
  // v80: typing over a balance in the account screen follows the same rules
  const before80 = await q(() => ({n: txns.length, out: monthTotals(monthKey(new Date())).out}));
  await q(() => openAcctEdit('wallet')); await pg.waitForTimeout(500);
  await pg.fill('#ae-now-fig', '60'); await q(() => document.getElementById('ae-now-set').click()); await pg.waitForTimeout(400);
  ok(await q(v => acctBalance('wallet') === 60 && txns.length === v.n + 1 && Math.abs(monthTotals(monthKey(new Date())).out - v.out - 30) < 0.005, before80), 'Account screen: cash short is logged as spent');
  await q(() => document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open', 'closing')));
  // v80: a long undo history is packed small and every kept step still restores
  const u = await q(() => {
    const big = Array.from({length: 600}, (_, i) => ({id: 'x' + i, date: '2026-01-01', kind: 'buy', sym: 'BTC', qty: 1, gbp: 1, note: 'made up test entry for size'.repeat(6)}));
    const keep = invest.trades; invest.trades = big;
    localStorage.removeItem(K_ROLLBACK);
    for (let i = 0; i < 10; i++) { settings.testStep = i; snapshot('Step ' + i); }
    const raw = localStorage.getItem(K_ROLLBACK), st = loadUndoStack();
    invest.trades = keep; delete settings.testStep;
    const old = JSON.stringify(st).length;
    const good = st.every(s => s.invest.trades.length === 600 && Array.isArray(s.txns) && s.txns.length === txns.length && Array.isArray(s.accts)) && st.every((s, i) => s.settings.testStep === 10 - st.length + i);
    localStorage.removeItem(K_ROLLBACK);
    return {len: raw.length, steps: st.length, old, good};
  });
  ok(u.good && u.steps >= 3 && u.len <= 700000 && u.len < u.old / 2, 'Undo history packed: ' + u.steps + ' steps, ' + Math.round(u.len/1000) + 'k instead of ' + Math.round(u.old/1000) + 'k');
  // converter
  await pg.click('#tb-fx'); await pg.waitForTimeout(700);
  ok(await q(() => /0\.8000/.test(document.getElementById('fx-rate').textContent) && /live/.test(document.getElementById('fx-note').textContent)), 'Converter shows the live rate');
  await pg.fill('#fx-usd', '1000');
  ok(await q(() => document.getElementById('fx-gbp').value === '800.00'), '$1,000 is £800');
  await pg.fill('#fx-gbp', '400');
  ok(await q(() => document.getElementById('fx-usd').value === '500.00'), 'and the other way round');
  await shot('v79-fx.png');
  await pg.click('#fx-under'); await pg.waitForTimeout(400);
  ok(await q(() => secOn() && secCode() === 'USD' && secAmount(80, true) === '$100'), 'Dollars under every figure');
  await pg.click('#fx-under'); await pg.waitForTimeout(400);
  ok(await q(() => !secOn()), 'and off again');
  await q(() => closeSheet('fx-backdrop')); await pg.waitForTimeout(400);
  // hide figures
  const data = await q(() => JSON.stringify([txns, accts]));
  await pg.click('#tb-eye'); await pg.waitForTimeout(500);
  for (const v of ['home', 'spend', 'assets']) {
    await q(v => switchView(v), v); await pg.waitForTimeout(900);
    ok(await q(v => { const el = [...document.querySelectorAll('#view-' + v + ' *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && /[£$€]\s?\d/.test(n.nodeValue)));
      return el.length > 0 && el.every(e => e.closest('.amt-x')); }, v), 'Figures hidden on ' + v);
    if (v === 'home') await shot('v79-hidden.png');
  }
  ok(await q(d => JSON.stringify([txns, accts]) === d, data), 'Hiding changes no data');
  await pg.reload(); await pg.waitForTimeout(2600);
  ok(await q(() => document.body.classList.contains('hide-fig')), 'Stays hidden after reopening');
  await pg.click('#tb-eye'); await pg.waitForTimeout(300);
  ok(await q(() => !document.body.classList.contains('hide-fig')), 'Tap the eye to show again');
  ok(errs.length === 0, 'No page errors ' + (errs.length ? JSON.stringify(errs.slice(0, 3)) : ''));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
