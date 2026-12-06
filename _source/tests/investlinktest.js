// v74: money tagged Investing shows in Assets: matched to a real entry, covered
// by a holdings check, or waiting (counted at cost). Never counted twice.
// Run from tests/ in the usual layout (../app/index.html is the build under test).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app');
const SHOTS = path.resolve(process.cwd(), '..', 'shots');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const near = (a, b) => Math.abs(a - b) < 0.02;

(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url());
    // Coinbase daily candles: [time, low, high, open, close, volume]. BTC was 60k-64k, closed 62k.
    if (u.hostname === 'api.exchange.coinbase.com' && /BTC-GBP\/candles/.test(u.pathname)) {
      const day = u.searchParams.get('start').slice(0, 10); const t = Date.parse(day + 'T00:00:00Z') / 1000;
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([[t, 60000, 64000, 61000, 62000, 10]]) });
    }
    if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/');
  await pg.evaluate(s => {
    localStorage.clear(); eval(s);
    const p = n => String(n).padStart(2, '0'), ymd = d => d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    const back = n => { const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate() - n); return ymd(d); };
    const tx = JSON.parse(localStorage.getItem('ledger:txns') || '[]');
    const add = o => tx.push(Object.assign({ acct: 'wgbp', dir: 'out', cat: 'invested', imported: true }, o));
    add({ id: 'iv-cb', date: back(20), amount: 51.30, desc: 'Coinbase Rtl-Test1 TESTCITY · CARD' });   // a Coinbase card buy exists
    add({ id: 'iv-hand', date: back(14), amount: 60, desc: 'Coinbase Rtl-Test2 TESTCITY · CARD' });    // you added the buy by hand, 3 days later
    add({ id: 'iv-chk', date: back(9), amount: 40, desc: 'Coinbase Rtl-Test3 TESTCITY · CARD' });     // a holdings check came after
    add({ id: 'iv-wait', date: back(2), amount: 125, desc: 'Coinbase Rtl-Test4 TESTCITY · CARD' });   // nothing yet: waiting
    add({ id: 'iv-shares', date: back(3), amount: 200, desc: 'Pearler Test · TRANSFER' });             // a broker: Stocks
    localStorage.setItem('ledger:txns', JSON.stringify(tx));
    const inv = { cats: [{id:'crypto', name:'Crypto', type:'crypto'}, {id:'stocks', name:'Stocks', type:'shares'}], byValue: {}, trades: [
      { id: 'tr-old', cat: 'crypto', src: 'coinbase', date: back(60), sym: 'BTC', kind: 'buy', qty: 0.01, gbp: 300, fee: 4, price: 30000, fromBank: true },
      { id: 'tr-cb', cat: 'crypto', src: 'coinbase', date: back(20), sym: 'BTC', kind: 'buy', qty: 0.0016, gbp: 49.9, fee: 1.4, price: 31000, fromBank: true },
      { id: 'tr-hand', cat: 'crypto', src: 'manual', date: back(11), sym: 'ETH', kind: 'buy', qty: 0.03, gbp: 58, fee: 0, price: 1933 },
      { id: 'tr-val', cat: 'crypto', src: 'manual', date: back(8), sym: 'BTC', kind: 'value', qty: 0, gbp: 560, price: 0 } ] };
    localStorage.setItem('ledger:invest', JSON.stringify(inv));
    const st = JSON.parse(localStorage.getItem('ledger:settings') || '{}'); st.weekDismissed = todayYMD(); st.monthSnooze = todayYMD();
    localStorage.setItem('ledger:settings', JSON.stringify(st));
  }, seed);
  await pg.reload(); await pg.waitForTimeout(2200);
  const q = (f, a) => pg.evaluate(f, a);
  const L = await q(() => { const L = bankInvestLinks().byTxn; const o = {}; for (const id of ['iv-cb','iv-hand','iv-chk','iv-wait','iv-shares']) o[id] = {cat: L[id].cat, st: L[id].status, tr: L[id].trade && L[id].trade.id}; return o; });
  ok(L['iv-cb'].st === 'matched' && L['iv-cb'].tr === 'tr-cb', 'A card payment matches the Coinbase card buy (fee and rate differences allowed)');
  ok(L['iv-hand'].st === 'matched' && L['iv-hand'].tr === 'tr-hand', 'A buy you added by hand a few days later is matched too');
  ok(L['iv-chk'].st === 'checked', 'A payment before your holdings check counts as already in that check');
  ok(L['iv-wait'].st === 'waiting' && L['iv-wait'].cat === 'crypto', 'A payment with nothing to match waits in Crypto');
  ok(L['iv-shares'].cat === 'stocks', 'A broker payment (Pearler) goes to Stocks');

  const S = await q(() => { const S = invCategory('crypto'); return {w: S.waiting, value: S.value, putIn: S.putIn, total: S.total}; });
  ok(near(S.w, 125), 'Only the waiting payment is added: 125, nothing doubled');
  const noW = await q(() => { const keep = txns; txns = txns.filter(t => t.id !== 'iv-wait'); window.__ledgerRev++; const S = invCategory('crypto'); const r = {value: S.value, putIn: S.putIn, total: S.total}; txns = keep; window.__ledgerRev++; return r; });
  ok(near(S.value - noW.value, 125) && near(S.putIn - noW.putIn, 125), 'Crypto worth and "put in" both rise by 125');
  ok(near(S.total, noW.total), 'and the all-time result does not move (money in is not profit)');
  const nw = await q(() => ({today: netWorthAt(todayYMD()), before: netWorthAt(ymd(new Date(Date.now() - 3*864e5)))}));
  const nwNo = await q(() => { const keep = txns; txns = txns.filter(t => t.id !== 'iv-wait'); window.__ledgerRev++; const r = {today: netWorthAt(todayYMD()), before: netWorthAt(ymd(new Date(Date.now() - 3*864e5)))}; txns = keep; window.__ledgerRev++; return r; });
  ok(near(nw.today, nwNo.today), 'Net worth today is unchanged by the payment: bank down 125, Assets up 125');
  ok(near(nw.before, nwNo.before), 'and before the day it left, nothing is counted');

  // A Coinbase import later brings the buy: waiting becomes matched, never both.
  await q(() => { invest.trades.push({ id: 'tr-new', cat: 'crypto', src: 'coinbase', date: txns.find(t=>t.id==='iv-wait').date, sym: 'SOL', kind: 'buy', qty: 1, gbp: 121.8, fee: 3.1, price: 121.8, fromBank: true }); saveInvest(); });
  const after = await q(() => ({st: bankInvestLinks().byTxn['iv-wait'].status, w: invCategory('crypto').waiting}));
  ok(after.st === 'matched' && near(after.w, 0), 'Once the Coinbase buy arrives it is matched and nothing waits');
  await q(() => { invest.trades = invest.trades.filter(t => t.id !== 'tr-new'); saveInvest(); });

  // Your choice of category wins.
  await q(() => { txns = txns.map(t => t.id === 'iv-wait' ? {...t, investCat: 'stocks'} : t); save(K.txns, txns); });
  const mv = await q(() => ({cat: bankInvestLinks().byTxn['iv-wait'].cat, w: invCategory('stocks').waiting}));
  ok(mv.cat === 'stocks' && near(mv.w, 325), 'Picking a different category moves it there');
  await q(() => { txns = txns.map(t => t.id === 'iv-wait' ? (n => { delete n.investCat; return n; })({...t}) : t); save(K.txns, txns); render(); });

  // ---------- screens ----------
  const shot = async name => { await q(() => hideToast()); await pg.waitForTimeout(250); await pg.screenshot({ path: path.join(SHOTS, name) }); };
  await q(() => openTxn('iv-wait')); await pg.waitForTimeout(500);
  ok(await q(() => !document.getElementById('t-inv').hidden && /Goes to Crypto/.test(document.getElementById('t-inv').textContent) && /What did you buy/.test(document.getElementById('t-inv').textContent)), 'An Investing payment asks "What did you buy?" in Crypto');
  ok(await q(() => !!document.querySelector('#t-inv [data-ibsym="BTC"]') && !!document.querySelector('#t-inv [data-ibsym="ETH"]')), 'It offers your coins (BTC, ETH) and Other');
  await q(() => document.querySelector('#t-inv [data-ibcat="stocks"]').click()); await pg.waitForTimeout(300);
  ok(await q(() => txns.find(t => t.id === 'iv-wait').investCat === 'stocks' && /Goes to Stocks/.test(document.getElementById('t-inv').textContent)), 'Tapping a category chip moves it');
  await q(() => document.querySelector('#t-inv [data-ibcat="crypto"]').click()); await pg.waitForTimeout(300);
  const before = await q(() => { const p = invCategory('crypto').P.BTC; return {qty: p.qty, cost: p.cost}; });
  await q(() => document.querySelector('#t-inv [data-ibsym="BTC"]').click()); await pg.waitForTimeout(900);
  const qv = await q(() => Number(document.getElementById('ib-qty').value));
  ok(Math.abs(qv - 125 / 62000) < 1e-6, 'It finds BTC\'s Coinbase price that day (£62,000) and works out the amount: 125 ÷ 62,000');
  ok(await q(() => /BTC was £62,000/.test(document.getElementById('t-inv').textContent)), 'and says the price it used');
  await shot('v75-pick.png');
  await q(() => document.getElementById('ib-add').click()); await pg.waitForTimeout(500);
  const made = await q(() => { const tr = invest.trades.find(x => x.bankTxn === 'iv-wait'); const t = txns.find(x => x.id === 'iv-wait');
    return tr && {kind: tr.kind, sym: tr.sym, qty: tr.qty, gbp: tr.gbp, src: tr.src, linked: t.investTrade === tr.id, st: bankInvestLinks().byTxn['iv-wait'].status}; });
  ok(made && made.kind === 'buy' && made.sym === 'BTC' && made.src === 'bank' && near(made.gbp, 125) && made.linked, 'It adds an "I bought more" BTC entry for £125, linked to the payment');
  const wNow = await q(() => invCategory('crypto').waiting);
  ok(made && made.st === 'matched' && near(wNow, 0), 'Nothing is waiting any more');
  const afterB = await q(() => { const p = invCategory('crypto').P.BTC; return {qty: p.qty, cost: p.cost}; });
  ok(Math.abs(afterB.qty - before.qty - 125/62000) < 1e-9 && near(afterB.cost - before.cost, 125), 'Your BTC holding and cost both grow, so the average buy price updates');
  ok(await q(() => /Bought 0\.002016 BTC at £62,000/.test(document.getElementById('t-inv').textContent)), 'The payment now says "Bought 0.002016 BTC at £62,000 each"');
  await shot('v75-bought.png');
  // Change puts it back.
  await q(() => document.getElementById('ib-change').click()); await pg.waitForTimeout(300);
  ok(await q(() => !invest.trades.some(x => x.bankTxn === 'iv-wait') && bankInvestLinks().byTxn['iv-wait'].status === 'waiting'), '"Change" removes the buy and asks again');
  await q(() => ibAddBuy(txns.find(x => x.id === 'iv-wait'), 'crypto', 'BTC', 125/62000, 62000, false));
  // A Coinbase file later brings the exact buy: it replaces ours, never both.
  const sw = await q(() => { const d = txns.find(x => x.id === 'iv-wait').date;
    const c = {id: 'tr-exact', ext: 'cb:exact', src: 'coinbase', cat: 'crypto', date: d, sym: 'BTC', kind: 'buy', qty: 0.00195, gbp: 120.4, fee: 4.6, price: 61744, fromBank: true};
    invest.trades.push(c); const n = absorbBankBuys([c]); saveInvest();
    return {n, left: invest.trades.some(x => x.bankTxn === 'iv-wait'), link: txns.find(x => x.id === 'iv-wait').investTrade, st: bankInvestLinks().byTxn['iv-wait'].status}; });
  ok(sw.n === 1 && !sw.left && sw.link === 'tr-exact' && sw.st === 'matched', 'A Coinbase import swaps the bank buy for the exact one, and the payment points at it');
  // Deleting the payment takes a bank buy with it.
  await q(() => { invest.trades = invest.trades.filter(x => x.id !== 'tr-exact'); saveInvest(); txns = txns.map(t => t.id === 'iv-wait' ? (n => { delete n.investTrade; return n; })({...t}) : t); save(K.txns, txns);
    ibAddBuy(txns.find(x => x.id === 'iv-chk'), 'crypto', 'ETH', 0.02, 2000, false); });
  await q(() => { document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open')); openTxn('iv-chk'); document.getElementById('t-delete').click(); });
  ok(await q(() => !invest.trades.some(x => x.bankTxn === 'iv-chk')), 'Deleting the payment removes the buy made from it');
  await q(() => { document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open')); hideToast(); openTxn('iv-wait'); }); await pg.waitForTimeout(400);
  await q(() => document.getElementById('t-inv-open').click()); await pg.waitForTimeout(1200);
  ok(await q(() => invOpen && /From your bank/.test(document.getElementById('inv-body').textContent)), '"Open" goes to the Crypto page, which lists "From your bank"');
  ok(await q(() => /waiting to be matched/.test(document.getElementById('inv-body').textContent)), 'The page says how much is waiting');
  ok(await q(() => document.querySelectorAll('#inv-body [data-ibtxn]').length === 3), 'Every Crypto payment is listed with its state');
  await q(() => document.querySelector('#inv-body [data-ibtxn]').scrollIntoView({block:'center'})); await shot('v74-assets.png');
  await q(() => { document.querySelector('#inv-body [data-ibtxn="iv-cb"]').click(); }); await pg.waitForTimeout(500);
  ok(await q(() => document.getElementById('txn-backdrop').classList.contains('open') && /Matched: BTC buy/.test(document.getElementById('t-inv').textContent)), 'Tapping one opens it: "Matched: BTC buy"');
  await q(() => { document.querySelectorAll('.backdrop').forEach(b => b.classList.remove('open')); invBack(); });

  await q(() => { spendMonth = monthKey(parseYMD(txns.find(t => t.id === 'iv-wait').date)); document.querySelector('[data-view=spend]').click(); });
  await pg.waitForTimeout(900); await q(() => { const m = document.getElementById('txn-more'); if (m) m.click(); }); await pg.waitForTimeout(300);
  ok(await q(() => { const r = document.querySelector('[data-txn="iv-wait"]'); return !!r && /Investing → Crypto/.test(r.textContent); }), 'The list row says "Investing → Crypto"');

  ok(await q(() => (syncPackLocal().txns || []).length > 0), 'Sync still packs transactions (investCat is a plain field on them)');
  ok(errs.length === 0, 'No page errors ' + (errs.length ? JSON.stringify(errs.slice(0, 3)) : ''));
  console.log(pass + ' passed, ' + fail + ' failed');
  await b.close();
})();
