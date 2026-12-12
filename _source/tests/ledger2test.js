// v76: Ledger 2 - the new frame, Home, Spending, Assets, a transaction, Week wrapped,
// no surprise pop-ups and press-and-hold quick category. Saves screenshots for the designs page.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = path.resolve(process.cwd(), '..', 'app'), SHOTS = path.resolve(process.cwd(), '..', 'shots');
const html0 = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname !== 'localhost') return r.abort();
    if (u.pathname === '/') return r.fulfill({ body: html0, contentType: 'text/html' });
    const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await pg.goto('http://localhost/'); await pg.evaluate(s => { localStorage.clear(); eval(s); }, seed);
  await pg.reload(); await pg.waitForTimeout(2600);
  const q = (f, a) => pg.evaluate(f, a);
  const shot = async n => { await q(() => { try{ hideToast(); }catch(e){} }); await pg.waitForTimeout(350); await pg.screenshot({ path: path.join(SHOTS, n) }); };
  // nothing pops up
  ok(await q(() => !ciOpen && !document.querySelector('.backdrop.open')), 'Nothing pops up by itself on open');
  // frame
  ok(await q(() => document.body.classList.contains('l2') && !!document.getElementById('l2-tabs') && getComputedStyle(document.getElementById('actbar')).display === 'none'), 'Floating tab bar replaces the old buttons');
  ok(await q(() => document.getElementById('l2-title').textContent === 'Your money' && /\d/.test(document.getElementById('l2-kick').textContent)), 'Big title: date and "Your money"');
  // home
  ok(await q(() => document.getElementById('l2-spark').querySelectorAll('path').length === 2), 'Net position has its 60-day line');
  ok(await q(() => /this month/.test(document.getElementById('l2-delta').textContent)), 'and this month\'s change');
  ok(await q(() => !!document.getElementById('l2-kept') && /\d/.test(document.getElementById('l2-kept').textContent)), 'Kept sits beside In and Out');
  ok(await q(() => document.querySelectorAll('#l2-week .l2-day').length === 7 && document.querySelectorAll('#l2-week .l2-day.today').length === 1), 'This week shows Sun to Sat with today marked');
  ok(await q(() => { const k = monthTotals(monthKey(new Date())); return document.getElementById('l2-kept').textContent.replace(/[^\d]/g,'') === String(Math.round(Math.abs(k.inn - k.out))); }), 'Kept matches In minus Out');
  ok(await q(() => !!document.getElementById('l2-next-go') && getComputedStyle(document.getElementById('week-chip')).display === 'none'), 'One Up next card with Start');
  ok(await q(() => document.querySelectorAll('#l2-coming .l2-bill').length === Math.min(8, recur.length)), 'Bills as a swipeable Coming up row');
  ok(await q(() => document.querySelectorAll('#recent-list .l2-mono').length > 0 && document.querySelectorAll('#acct-list .l2-mono').length > 0), 'Shop and account icons');
  await shot('v76-home.png');
  await q(() => window.scrollTo(0, 700)); await pg.waitForTimeout(400);
  ok(await q(() => document.body.classList.contains('l2-scrolled') && document.getElementById('l2-mini').textContent === 'Your money'), 'Scrolling folds the title into the glass bar');
  await shot('v76-home2.png');
  await q(() => window.scrollTo(0, 0));
  // tapping a day goes to that day's spending
  await q(() => { const d = [...document.querySelectorAll('#l2-week .l2-day:not([disabled])')].pop(); d.click(); });
  await pg.waitForTimeout(500);
  ok(await q(() => currentView === 'spend' && !!dayFilter), 'Tapping a day opens that day on Spending');
  await q(() => { dayFilter = null; render(); });
  // spending
  ok(await q(() => document.getElementById('l2-title').textContent.length > 2 && document.querySelectorAll('#l2-ring path').length > 0), 'Spending: ring of where it went');
  ok(await q(() => document.querySelectorAll('#l2-pace path').length >= 1 && /vs /.test(document.getElementById('l2-pace-vs').textContent)), 'Pace line against last month');
  await shot('v76-spend.png');
  // assets
  await pg.click('#l2-tabs [data-l2v="assets"]'); await pg.waitForTimeout(600);
  ok(await q(() => /%/.test(document.getElementById('l2-goal').textContent) && document.querySelectorAll('#l2-where .l2-lg').length >= 2), 'Assets: goal ring and Where it is');
  ok(await q(() => { const sum = [...document.querySelectorAll('#l2-where .l2-lg b')].reduce((s, e) => s + Number(e.textContent.replace(/[^\d.-]/g, '')), 0); return Math.abs(sum - Math.round(netWorthAt(todayYMD()))) <= 4; }), 'Where it is adds up to net worth');
  await shot('v76-assets.png');
  // a transaction
  await pg.click('#l2-tabs [data-l2v="home"]'); await pg.waitForTimeout(400);
  await q(() => { const t = txns.filter(x => x.dir === 'out' && x.cat).sort((a, b) => a.date < b.date ? 1 : -1)[0]; openTxn(t.id); }); await pg.waitForTimeout(500);
  ok(await q(() => !!document.querySelector('#l2-txhead .l2-mono.big') && /−£/.test(document.querySelector('#l2-txhead .l2-tx-amt').textContent)), 'A transaction opens with its icon and big amount');
  await shot('v76-txn.png');
  await q(() => closeSheet('txn-backdrop')); await pg.waitForTimeout(300);
  // press and hold
  await q(() => switchView('spend')); await pg.waitForTimeout(400);
  const row = await pg.$('#txn-list [data-txn]'); await row.evaluate(e=>e.scrollIntoView({block:'center'})); await pg.waitForTimeout(300); const bx = await row.boundingBox();
  await pg.mouse.move(bx.x + 60, bx.y + bx.height / 2); await pg.mouse.down(); await pg.waitForTimeout(650); await pg.mouse.up(); await pg.waitForTimeout(300);
  ok(await q(() => { const p = document.getElementById('l2-qc'); return p && !p.hidden && p.querySelectorAll('[data-qc]').length > 2; }), 'Press and hold a row: quick categories');
  await shot('v76-quick.png');
  const id = await row.getAttribute('data-txn');
  const pick = await q(() => document.querySelector('#l2-qc [data-qc]:not(.on)').dataset.qc);
  await q(() => document.querySelector('#l2-qc [data-qc]:not(.on)').click()); await pg.waitForTimeout(300);
  ok(await q(([i, c]) => txns.find(t => t.id === i).cat === c, [id, pick]), 'Picking one files it');
  ok(await q(() => !document.getElementById('txn-backdrop').classList.contains('open')), 'and the press did not also open the row');
  // week wrapped
  await q(() => switchView('home')); await q(() => { openCheckin(); ciCur = 'done'; ciRender(false); }); await pg.waitForTimeout(700);
  ok(await q(() => !!document.querySelector('#ci-body .l2-wrapped') && document.querySelectorAll('#ci-body .l2-wg').length === 4 && /Week closed/.test(document.getElementById('ci-body').textContent)), 'The check-in ends on Week wrapped');
  await shot('v76-wrapped.png');
  await q(() => closeCheckin());
  ok(errs.length === 0, 'No page errors ' + (errs.length ? JSON.stringify(errs.slice(0, 3)) : ''));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
