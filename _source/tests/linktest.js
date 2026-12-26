// v82: two devices, one Ledger. A pretend GitHub, a phone and a computer.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const APP = path.resolve(process.cwd(), '..', 'app');
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), seed = fs.readFileSync(path.join(__dirname, 'seed.js'), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const files = {}; let puts = 0, putDelay = 0, badKey = 0, readOnly = false;
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
const KEY = 'github_pat' + '_' + 'TESTONLYnotarealkey0000'.repeat(2);
async function gh(r) {
  const q = r.request(), u = new URL(q.url()), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'ETag' };
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  if ((q.headers().authorization || '') !== 'Bearer ' + KEY) { badKey++; return r.fulfill({ status: 404, headers: h, body: '{}' }); }
  if (readOnly && q.method() === 'PUT') return r.fulfill({ status: 403, headers: h, body: '{}' });
  const p = u.pathname.split('/contents/')[1];
  if (!p) return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '[]' });
  if (q.method() === 'GET') {
    if (!files[p]) return r.fulfill({ status: 404, headers: h, body: '{}' });
    const et = '"' + files[p].sha + '"'; if (q.headers()['if-none-match'] === et) return r.fulfill({ status: 304, headers: h });
    return r.fulfill({ status: 200, headers: { ...h, ETag: et }, contentType: 'application/json', body: JSON.stringify({ sha: files[p].sha, content: files[p].b64 }) });
  }
  const b = JSON.parse(q.postData());
  if (putDelay && p === 'ledger-sync.json') await new Promise(z => setTimeout(z, putDelay));
  if (files[p] && files[p].sha !== b.sha) return r.fulfill({ status: 409, headers: h, body: '{}' });
  files[p] = { b64: b.content, sha: sha(b.content + Math.random()) }; if (p === 'ledger-sync.json') puts++;
  return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify({ content: { sha: files[p].sha } }) });
}
const remote = () => JSON.parse(Buffer.from(files['ledger-sync.json'].b64, 'base64').toString('utf8'));
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errs = [];
  const dev = async (vp, ua) => { const ctx = await b.newContext({ viewport: vp, userAgent: ua, serviceWorkers: 'block' });
    await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.hostname === 'api.github.com') return gh(r); if (u.hostname !== 'localhost') return r.abort();
      if (u.pathname === '/') return r.fulfill({ body: html, contentType: 'text/html' }); const f = path.join(APP, u.pathname); return fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept()); return pg; };
  const ph = await dev({ width: 390, height: 844 }, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
  await ph.goto('http://localhost/'); await ph.evaluate(s => { localStorage.clear(); eval(s); }, seed); await ph.reload(); await ph.waitForTimeout(2600);
  await ph.evaluate(k => { cats.find(c => c.id === 'groceries').name = 'Food shop'; save(K.cats, cats); settings.freedom = 77000; settings.weekStreak = 5; save(K.settings, settings); syncSetToken(k); settings.syncEnabled = true; save(K.settings, settings); }, KEY);
  await ph.waitForTimeout(3500);
  ok(files['ledger-sync.json'] && remote().txns.length > 100, 'The phone puts its copy up');

  // ---- a new computer
  const pc = await dev({ width: 1440, height: 900 }, 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130');
  await pc.goto('http://localhost/'); await pc.waitForTimeout(1800);
  ok(await pc.evaluate(() => !!document.getElementById('link-new') && /Link this computer/.test(document.body.textContent)), 'An empty computer opens on "Link this computer"');
  await pc.fill('#ln-key', 'github_pat' + '_' + 'wrong'.repeat(6)); await pc.click('#ln-go'); await pc.waitForTimeout(500);
  ok(/LEDGER-sync/.test(await pc.textContent('#ln-say')) && !(await pc.evaluate(() => syncToken())), 'A key that can\'t open it says why, and is not kept');
  await pc.evaluate(k => localStorage.setItem('hq_sync_token', k), KEY); await pc.reload(); await pc.waitForTimeout(1800);
  ok(await pc.evaluate(k => !document.getElementById('link-new').innerHTML.includes(k) && !/HQ|TRADER/.test(document.getElementById('link-new').textContent) && !syncToken(), KEY), 'Another app\'s key on this computer is never touched');
  await ph.context().grantPermissions(['clipboard-read', 'clipboard-write']); const copied = await ph.evaluate(async () => { document.getElementById('sync-copy').click(); await new Promise(z => setTimeout(z, 300)); return navigator.clipboard.readText(); }); ok(copied === KEY, 'Copy key on the phone copies it');
  await pc.fill('#ln-key', copied);
  readOnly = true; await pc.click('#ln-go'); await pc.waitForTimeout(1500);
  ok(/can only read/.test(await pc.textContent('#ln-say')), 'A key that can read but not write says so, with the fix'); readOnly = false;
  await pc.evaluate(() => { localStorage.clear(); }); await pc.reload(); await pc.waitForTimeout(1800);
  await pc.fill('#ln-key', copied); await pc.click('#ln-go'); await pc.waitForTimeout(2500);
  const same = async () => { const f = () => JSON.stringify([txns.slice().sort((a, b) => a.id < b.id ? -1 : 1).map(t => [t.id, t.amount, t.cat, t.date, t.memo || '']), accts.map(a => [a.id, a.name, acctBalance(a.id).toFixed(2)]).sort(), cats.map(c => c.id + c.name).sort(), Object.entries(budgets).sort(), recur.map(r => r.id + r.name + r.amount + r.nextDue).sort(), pots.map(p => p.name + p.target).sort(), settings.freedom, settings.weekStreak, netWorthAt(todayYMD()).toFixed(2)]); return (await ph.evaluate(f)) === (await pc.evaluate(f)); };
  ok(await pc.evaluate(() => !document.getElementById('link-new') && txns.length > 100), 'Pasting the phone\'s key brings everything over');
  ok(await pc.evaluate(() => catById('groceries').name === 'Food shop' && settings.freedom === 77000 && settings.weekStreak === 5), 'Renamed categories, goal and streak come too (a blank device never wins)');
  ok(await same(), 'Phone and computer hold exactly the same Ledger');

  // ---- live, both ways
  await pc.evaluate(() => { txns.push({ id: 'pc1', date: todayYMD(), dir: 'out', amount: 9.5, desc: 'From computer', cat: 'fun', acct: 'wgbp' }); save(K.txns, txns); render(); });
  await ph.waitForTimeout(9000);
  ok(await ph.evaluate(() => txns.some(t => t.id === 'pc1')), 'Added on the computer, on the phone within seconds, untouched');
  await ph.evaluate(() => { budgets.fun = 80; save(K.budgets, budgets); txns = txns.map(t => t.id === 'pc1' ? { ...t, cat: 'subs' } : t); save(K.txns, txns); });
  await pc.waitForTimeout(9000);
  ok(await pc.evaluate(() => budgets.fun === 80 && txns.find(t => t.id === 'pc1').cat === 'subs'), 'Edited on the phone, on the computer within seconds');
  ok(await same(), 'Still identical');
  const p0 = puts; await ph.waitForTimeout(12000); ok(puts === p0, 'Nothing bounces back and forth when nobody changes anything');

  // ---- both change the same account while apart
  await ph.context().setOffline(true);
  await ph.evaluate(() => { accts = accts.map(a => a.id === 'wgbp' ? { ...a, name: 'Main account' } : a); save(K.accts, accts); });
  await pc.evaluate(() => { applyBalance('wgbp', 500); render(); }); await pc.waitForTimeout(4000);
  await ph.context().setOffline(false); await ph.evaluate(() => syncNow({ quiet: true })); await ph.waitForTimeout(1500); await pc.waitForTimeout(7000);
  ok(await pc.evaluate(() => { const a = accts.find(a => a.id === 'wgbp'); return a.name === 'Main account' && Math.abs(acctBalance('wgbp') - 500) < 0.01; }), 'Same account changed on both: the new name and the corrected balance both stay');
  ok(await same(), 'And both agree');

  // ---- an edit made while an upload is on its way
  putDelay = 2500;
  await pc.evaluate(() => { txns.push({ id: 'up1', date: todayYMD(), dir: 'out', amount: 1, desc: 'One', cat: 'fun', acct: 'wgbp' }); save(K.txns, txns); });
  await pc.waitForTimeout(2900);
  await pc.evaluate(() => { txns.push({ id: 'up2', date: todayYMD(), dir: 'out', amount: 2, desc: 'Two', cat: 'fun', acct: 'wgbp' }); save(K.txns, txns); });
  await pc.waitForTimeout(8000); putDelay = 0; await ph.waitForTimeout(7000);
  ok(await pc.evaluate(() => ['up1', 'up2'].every(i => txns.some(t => t.id === i))) && await ph.evaluate(() => ['up1', 'up2'].every(i => txns.some(t => t.id === i))), 'Something typed while uploading is kept, and sent');

  // ---- undo keeps the other device's work
  await pc.evaluate(() => { snapshot('Delete one'); txns = txns.filter(t => t.id !== 'up1'); save(K.txns, txns); }); await pc.waitForTimeout(4000);
  await ph.waitForTimeout(6000);
  await ph.evaluate(() => { txns.push({ id: 'ph9', date: todayYMD(), dir: 'out', amount: 3, desc: 'Phone later', cat: 'fun', acct: 'wgbp' }); save(K.txns, txns); }); await pc.waitForTimeout(9000);
  await pc.evaluate(() => doRollback()); await pc.waitForTimeout(500);
  ok(await pc.evaluate(() => txns.some(t => t.id === 'up1') && txns.some(t => t.id === 'ph9')), 'Undo on the computer brings its own row back and keeps what the phone added');
  await ph.waitForTimeout(9000); ok(await same(), 'And the phone agrees');

  // ---- the same bill falls due on both
  await Promise.all([ph, pc].map(p => p.evaluate(() => { const y = ymd(new Date(Date.now() - 864e5)); recur = recur.map(r => r.id === 'r1' ? { ...r, nextDue: y, autoPost: true } : r); save(K.recur, recur); runAutoPost(); })));
  await ph.waitForTimeout(9000);
  ok(await ph.evaluate(() => txns.filter(t => t.recurId === 'r1').length) === 1 && await pc.evaluate(() => txns.filter(t => t.recurId === 'r1').length) === 1, 'A bill that posts on both devices is one bill');

  // ---- two tabs
  const tab = await pc.context().newPage(); await tab.goto('http://localhost/'); await tab.waitForTimeout(3500);
  await tab.evaluate(() => { txns.push({ id: 'tab1', date: todayYMD(), dir: 'out', amount: 4, desc: 'Tab two', cat: 'fun', acct: 'wgbp' }); save(K.txns, txns); }); await pc.waitForTimeout(700);
  ok(await pc.evaluate(() => txns.some(t => t.id === 'tab1')), 'Two tabs on one computer stay the same');
  ok(await pc.evaluate(() => /Linked with your iPhone/.test(document.getElementById('pc-link').textContent)), 'The sidebar says "Linked with your iPhone"');
  const file = Buffer.from(files['ledger-sync.json'].b64, 'base64').toString();
  ok(!file.includes(KEY) && !/syncEnabled|push:/.test(file), 'The key and this device\'s own switches never leave it');
  ok(errs.length === 0, 'No page errors ' + errs.join(' | '));
  console.log(pass + ' passed, ' + fail + ' failed'); await b.close();
})();
