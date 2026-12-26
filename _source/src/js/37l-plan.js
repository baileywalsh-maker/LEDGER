// ============================================================
// v82: Plan. What's coming, and whether it fits.
//   - the next 60 days as a line: bills on their day, pay on payday, and your
//     usual spending in between, with the lowest point called out
//   - "Can I afford it?" against that line
//   - budgets with pace, bills with their yearly cost, savings pots
// Nothing here is saved except budgets, bills and pots, edited in their own sheets.
// ============================================================

// ---------- one chart for every line in Ledger 3 ----------
// o: {pts:[{x:label, v}], h, fmt, zero, dash (index the dashed part starts), marks:[{i, colour}], area}
function lineChart(el, o){
  const pts = o.pts, n = pts.length, W = Math.max(240, el.clientWidth || 340), H = o.h || 180, L = 52, R = 8, T = 10, B = 24;
  if(n < 2){ el.innerHTML = '<p class="note">Not enough days yet to draw this.</p>'; return; }
  let lo = Math.min(...pts.map(p=>p.v)), hi = Math.max(...pts.map(p=>p.v));
  if(o.zero){ lo = Math.min(0, lo); hi = Math.max(0, hi); }
  const step = (()=>{ const raw = (hi - lo || 1) / 3, p = Math.pow(10, Math.floor(Math.log10(raw))), k = raw / p; return (k > 5 ? 10 : k > 2 ? 5 : k > 1 ? 2 : 1) * p; })();
  lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step; if(hi === lo) hi = lo + step;
  const x = i => L + i / (n - 1) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const path = (a, b)=>{ let d = ''; for(let i = a; i <= b; i++) d += (i === a ? 'M' : 'L') + x(i).toFixed(1) + ',' + y(pts[i].v).toFixed(1); return d; };
  const cut = o.dash === undefined ? n - 1 : o.dash;
  let g = '';
  for(let v = lo; v <= hi + step / 2; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v).toFixed(1) + '" y2="' + y(v).toFixed(1) + '" class="' + (Math.abs(v) < 1e-9 && lo < 0 ? 'zero' : '') + '"/><text x="' + (L - 9) + '" y="' + (y(v) + 3.5).toFixed(1) + '" text-anchor="end">' + o.fmt(v) + '</text>';
  const want = W > 620 ? 6 : 4, ticks = [...Array(want)].map((_, k)=> Math.round(k * (n - 1) / (want - 1)));
  const gid = 'lg' + Math.random().toString(36).slice(2, 8);
  el.innerHTML = '<div class="lc"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Chart') + '">' +
    '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b44a" stop-opacity=".22"/><stop offset="1" stop-color="#d9b44a" stop-opacity="0"/></linearGradient></defs>' +
    '<g class="grid">' + g + '</g>' +
    (o.area === false ? '' : '<path d="' + path(0, n - 1) + 'L' + x(n-1).toFixed(1) + ',' + (H - B) + 'L' + x(0) + ',' + (H - B) + 'Z" fill="url(#' + gid + ')"/>') +
    (cut > 0 ? '<path class="ln" d="' + path(0, cut) + '"/>' : '') + (cut < n - 1 ? '<path class="ln fut" d="' + path(cut, n - 1) + '"/>' : '') +
    (o.marks || []).map(m=> '<circle cx="' + x(m.i).toFixed(1) + '" cy="' + y(pts[m.i].v).toFixed(1) + '" r="5" fill="' + m.colour + '" class="mk"/>').join('') +
    '<g class="xt">' + ticks.map((i, k)=> '<text x="' + x(i).toFixed(1) + '" y="' + (H - 5) + '" text-anchor="' + (k === 0 ? 'start' : k === want - 1 ? 'end' : 'middle') + '">' + esc(pts[i].x) + '</text>').join('') + '</g>' +
    '<g class="cur" visibility="hidden"><line y1="' + T + '" y2="' + (H - B) + '"/><circle r="5"/></g></svg><div class="lc-tip" hidden></div></div>';
  const box = el.firstChild, svg = box.firstChild, cur = svg.querySelector('.cur'), tip = box.lastChild;
  const move = e=>{
    const r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - L) / (W - L - R) * (n - 1))));
    cur.setAttribute('visibility', 'visible');
    cur.firstChild.setAttribute('x1', x(i)); cur.firstChild.setAttribute('x2', x(i));
    cur.lastChild.setAttribute('cx', x(i)); cur.lastChild.setAttribute('cy', y(pts[i].v));
    tip.hidden = false; tip.innerHTML = '<small>' + esc(pts[i].tx || pts[i].x) + '</small><b class="fig">' + o.fmt(pts[i].v) + '</b>' + (pts[i].note ? '<em>' + esc(pts[i].note) + '</em>' : '');
    const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, x(i) - w / 2)) + 'px';
  };
  const off = ()=>{ cur.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', off);
}

// ---------- the forecast ----------
const FORE_DAYS = 60;
// What an ordinary day costs, bills aside: the last 8 weeks (or what there is).
function usualDay(){
  const today = parseYMD(todayYMD()), from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 56);
  const first = txns.reduce((a,t)=> !a || t.date < a ? t.date : a, '');
  if(!first) return 0;
  const start = parseYMD(first) > from ? parseYMD(first) : from;
  const days = Math.max(7, Math.round((today - start) / 864e5));
  const names = recur.map(r=> merchantKey(r.match || r.name)).filter(k=> k && k.length > 2);
  const a = ymd(start), b = ymd(today);
  const rows = txns.filter(t=> t.dir === 'out' && t.date > a && t.date <= b && !t.recurId && !names.some(k=> merchantAgrees(k, t)));
  return Math.max(0, totalsOf(rows, a, b).out / days);
}
function forecast(){
  const on = accts.filter(a=> a.type === 'current' || a.type === 'cash');
  if(!on.length || !txns.length) return null;
  const today = parseYMD(todayYMD()), end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + FORE_DAYS);
  const skip = new Set(accts.filter(a=> a.type === 'savings' || a.type === 'trading').map(a=>a.id));
  const ev = {}; const put = (d, name, amt)=>{ const k = ymd(d); (ev[k] = ev[k] || []).push({name, amt}); };
  recur.forEach(r=>{
    if(!r || !(r.amount > 0) || (r.acct && skip.has(r.acct))) return;
    let d = nextDueDate(r), g = 0;
    while(d && d <= end && g++ < 70){ if(d > today) put(d, r.name, -r.amount); d = stepCadence(d, r.cadence, r.everyDays); }
  });
  paydayPayers().forEach(p=>{
    let d = p.next, g = 0;
    while(d <= end && g++ < 20){ put(d, l2Short({desc: p.name}), p.typical); d = p.cad.monthly ? new Date(d.getFullYear(), d.getMonth() + 1, d.getDate()) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + p.cad.days); }
  });
  const daily = usualDay();
  let bal = on.reduce((s,a)=> s + acctBalance(a.id), 0);
  const have = bal, pts = []; let low = null, bills = 0, pay = 0;
  for(let i = 0; i <= FORE_DAYS; i++){
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i), k = ymd(d);
    if(i){ bal -= daily; (ev[k] || []).forEach(e=>{ bal += e.amt; if(e.amt < 0) bills -= e.amt; else pay += e.amt; }); }
    pts.push({d: k, v: bal, x: d.toLocaleDateString('en-GB', {day:'numeric', month:'short'}), tx: d.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'}),
      note: (ev[k] || []).map(e=> (e.amt > 0 ? '+' : '−') + money0(Math.abs(e.amt)) + ' ' + e.name).join(', '), ev: ev[k] || []});
    if(!low || bal < low.v) low = {v: bal, i, d};
  }
  return {pts, low, have, daily, bills, pay, end: pts[pts.length - 1].v, on};
}
const foreDay = d => d.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'});
function foreSay(f){
  if(f.low.v < 0){ const i = f.pts.findIndex(p=> p.v < 0); return {tone: 'bad', t: 'Runs out around ' + foreDay(parseYMD(f.pts[i].d)), s: 'At your usual spending, before the next money lands.'}; }
  if(f.low.i === 0) return {tone: 'ok', t: 'Only grows from here', s: 'Pay covers your bills and usual spending.'};
  return {tone: 'ok', t: 'Lowest: ' + money0(f.low.v) + ' on ' + foreDay(f.low.d), s: 'After bills, pay and about ' + money0(f.daily) + ' a day.'};
}
function foreChart(el, h){
  const f = forecast(); if(!f || !el) return f;
  lineChart(el, {pts: f.pts, h, fmt: money0, dash: 0, zero: f.low.v < 0, label: 'Money in your accounts over the next 60 days', marks: [{i: f.low.i, colour: f.low.v < 0 ? '#f0897c' : '#d9b44a'}]});
  return f;
}

// ---------- budgets with pace ----------
function budgetRows(){
  const now = new Date(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), day = now.getDate(), left = dim - day + 1;
  const by = monthTotals(monthKey(now)).byCat;
  return Object.keys(budgets).filter(c=> Number(budgets[c]) > 0 && cats.some(x=> x.id === c)).map(c=>{
    const bud = Number(budgets[c]), used = by[c] || 0;
    return {c, name: catById(c).name, colour: catById(c).colour || '#8a919c', bud, used, pct: used / bud, pace: day / dim, left: bud - used, perDay: Math.max(0, bud - used) / left, days: left,
      tone: used > bud ? 'over' : used / bud >= .8 ? 'near' : used / bud > day / dim + .12 ? 'fast' : 'ok'};
  }).sort((a,b)=> b.pct - a.pct);
}
function budgetSay(b){
  return b.tone === 'over' ? money0(-b.left) + ' over' : b.tone === 'near' ? money0(b.left) + ' left for ' + b.days + ' day' + (b.days === 1 ? '' : 's')
    : b.tone === 'fast' ? 'Going faster than the month' : money0(b.perDay) + ' a day left';
}
const BAR_COL = {over: 'var(--out)', near: 'var(--brass)', fast: 'var(--brass)'};
function budgetHTML(rows){
  return rows.map(b=> '<button class="bg-row ' + b.tone + '" data-bgcat="' + esc(b.c) + '"><span class="bg-top"><b>' + esc(b.name) + '</b><span class="fig">' + money0(b.used) + ' <i>of ' + money0(b.bud) + '</i></span></span>' +
    '<span class="bg-bar"><i style="width:' + Math.min(100, b.pct * 100).toFixed(1) + '%;background:' + (BAR_COL[b.tone] || esc(b.colour)) + '"></i><u style="left:' + (b.pace * 100).toFixed(1) + '%"></u></span>' +
    '<span class="bg-say">' + budgetSay(b) + '</span></button>').join('');
}
function wireBudgets(box){ box.querySelectorAll('[data-bgcat]').forEach(b=> b.onclick = ()=>{ const mk = monthKey(new Date()); openCategory(b.dataset.bgcat, monthTotals(mk), mk); }); }

// ---------- bills ----------
const billYear = r => recurMonthly(r) * 12;
function billChange(r){
  try{ const a = recurActual(r); const v = a && (a.last !== undefined ? a.last : a.amount); if(v > 0 && Math.abs(v - r.amount) > Math.max(0.5, r.amount * .02)) return v; }catch(e){}
  return null;
}

// ---------- the page ----------
let afford = '';
function renderPlan(){
  const box = l2$('view-plan'), f = forecast();
  if(!l2$('pl-fore')){
    box.innerHTML =
      '<section class="pl-hero" id="pl-fore"></section>' +
      '<section class="card pad pl-afford" id="pl-afford"><label for="pl-aff-in">Can I afford it?</label><div class="pl-aff-r"><i>' + esc(curSym()) + '</i><input id="pl-aff-in" type="number" inputmode="decimal" placeholder="250"></div><div id="pl-aff-say" role="status"></div></section>' +
      '<section id="pl-bud"></section><section id="pl-bills"></section><section id="pl-pots"></section>';
    l2$('pl-aff-in').oninput = e=>{ afford = e.target.value; paintAfford(); };
  }
  l2$('pl-fore').innerHTML = f ? (()=>{ const s = foreSay(f); return '<div class="pl-k">Next 60 days</div><h2 class="' + s.tone + '">' + s.t + '</h2><p>' + s.s + '</p><div id="pl-chart"></div>' +
      '<div class="pl-sum"><div><small>In your accounts</small><b class="fig">' + money0(f.have) + '</b></div><div><small>Pay due in</small><b class="fig in">+' + money0(f.pay) + '</b></div><div><small>Bills due out</small><b class="fig">−' + money0(f.bills) + '</b></div><div><small>In 60 days</small><b class="fig">' + money0(f.end) + '</b></div></div>'; })()
    : '<div class="pl-k">Next 60 days</div><h2>Your forecast starts here</h2><p>Add an account and import a statement, and Ledger draws what\'s ahead.</p>';
  if(f) foreChart(l2$('pl-chart'), document.body.classList.contains('pc') ? 260 : 190);
  l2$('pl-afford').hidden = !f;
  paintAfford();

  const rows = budgetRows(), tot = rows.reduce((a,b)=>({u: a.u + b.used, b: a.b + b.bud}), {u:0, b:0});
  l2$('pl-bud').innerHTML = '<div class="rule">Budgets ' + (rows.length ? '<b>' + money0(tot.u) + ' of ' + money0(tot.b) + '</b>' : '') + '<button class="rule-link" id="pl-bud-edit">' + (rows.length ? 'Edit' : 'Set') + '</button></div>' +
    (rows.length ? '<div class="card pad bg-list">' + budgetHTML(rows) + '<div class="bg-key"><u></u> where the month is today</div></div>'
      : '<div class="card pad"><p class="note" style="margin:0;">Pick a limit for the categories you want to hold down. Ledger shows what is left per day and warns you at 80%.</p></div>');
  l2$('pl-bud-edit').onclick = openBudgets; wireBudgets(l2$('pl-bud'));

  const bills = recur.map(r=>({r, d: nextDueDate(r), y: billYear(r), ch: billChange(r)})).sort((a,b)=> (a.d||0) - (b.d||0));
  const yr = bills.reduce((s,b)=> s + b.y, 0), top = Math.max(1, ...bills.map(b=> b.y));
  l2$('pl-bills').innerHTML = '<div class="rule">Bills and subscriptions <button class="rule-link" id="pl-bill-add">Add</button></div>' + (bills.length ?
    '<div class="card pad"><div class="pl-year"><b class="fig">' + money0(yr) + '</b><span>a year, ' + money0(yr / 12) + ' a month</span></div>' +
    bills.map(b=> '<button class="pl-bill" data-plbill="' + esc(b.r.id) + '">' + l2Mono(b.r.name, (catById(b.r.cat).colour) || '#d9b44a') +
      '<span class="pl-bn"><b>' + esc(b.r.name) + '</b><small>' + (b.d ? foreDay(b.d) : '') + (b.ch ? ' · <em>last charged ' + money(b.ch) + '</em>' : '') + '</small><span class="pl-bb"><i style="width:' + (b.y / top * 100).toFixed(1) + '%"></i></span></span>' +
      '<span class="pl-ba"><b class="fig">' + money(b.r.amount) + '</b><small>' + money0(b.y) + ' a year</small></span></button>').join('') + '</div>'
    : '<div class="card pad"><p class="note" style="margin:0;">Add what leaves on a schedule and it appears on the line above.</p></div>');
  l2$('pl-bill-add').onclick = ()=> openRecur(null);
  box.querySelectorAll('[data-plbill]').forEach(b=> b.onclick = ()=> openRecur(b.dataset.plbill));

  l2$('pl-pots').innerHTML = '<div class="rule">Saving for <button class="rule-link" id="pl-pot-add">Add</button></div><div class="card pad">' + (pots.length ?
    pots.map(p=>{ const h = potHave(p), t = Number(p.target) || 0, st = potStatus(p); return '<div class="pot" role="button" tabindex="0" data-plpot="' + esc(p.id) + '"><div class="pot-top"><span class="pot-name">' + esc(p.name) + '</span><span class="fig">' + money0(h) + ' <small>of ' + money0(t) + '</small></span></div><div class="pot-bar"><i style="width:' + Math.min(100, t ? h / t * 100 : 0).toFixed(1) + '%"></i></div>' + (st && st.line ? '<div class="pot-line ' + (st.tone || '') + '">' + esc(st.line) + '</div>' : '') + '</div>'; }).join('')
    : '<p class="note" style="margin:0;">A trip, a deposit, a buffer. Give it a target and a date and Ledger tells you what to put aside.</p>') + '</div>';
  l2$('pl-pot-add').onclick = ()=> openPot(null);
  box.querySelectorAll('[data-plpot]').forEach(b=> b.onclick = ()=> openPot(b.dataset.plpot));
}
function affordCheck(n){
  const f = forecast(); if(!f || !(n > 0)) return null;
  const pay = f.pts.findIndex((p, i)=> i && p.ev.some(e=> e.amt > 0)), low = f.low.v - n;
  if(low < 0){
    // the first day it would fit and stay fitting
    let day = -1; for(let i = f.pts.length - 1; i >= 0 && f.pts[i].v - n >= 0; i--) day = i;
    return {tone: 'bad', t: 'Not yet', s: 'It would leave you ' + money0(-low) + ' short on ' + foreDay(f.low.d) + '.' + (day > 0 ? ' It fits from ' + foreDay(parseYMD(f.pts[day].d)) + '.' : '')};
  }
  const tight = low < f.daily * 7;
  return {tone: tight ? 'mid' : 'ok', t: tight ? 'Yes, but it\'s tight' : 'Yes', s: 'Your lowest point becomes ' + money0(low) + ' on ' + foreDay(f.low.d) + (f.daily > 1 ? ', about ' + Math.max(1, Math.round(n / f.daily)) + ' days of usual spending.' : '.')};
}
function paintAfford(){
  const el = l2$('pl-aff-say'); if(!el) return;
  const r = affordCheck(Number(afford));
  el.className = r ? r.tone : ''; el.innerHTML = r ? '<b>' + r.t + '</b><span>' + r.s + '</span>' : '<span>Type a price and Ledger checks it against your bills and payday.</span>';
}

// ---------- budget nudge and streak on Home ----------
const planUpNext = l2UpNext;
l2UpNext = function(){
  planUpNext();
  const box = l2$('l2-next'); if(!box) return;
  const hot = budgetRows().filter(b=> b.tone === 'over' || b.tone === 'near').slice(0, 2);
  if(hot.length){
    let m = box.querySelector('.l2-minis');
    if(!m){ const c = box.querySelector('.l2-next'); m = document.createElement('div'); m.className = 'l2-minis'; c.appendChild(m); const k = c.querySelector('.l2-k'), p = c.querySelector('p'); if(k) k.textContent = 'Worth a look'; if(p) p.remove(); }
    hot.forEach(b=>{ const x = document.createElement('button'); x.className = 'l2-mini-chip ' + b.tone; x.textContent = b.name + ': ' + budgetSay(b); x.onclick = ()=>{ buzz(); switchView('plan'); }; m.appendChild(x); });
  }
  const n = weeklyStreak(), h = l2$('l2-next-sec').querySelector('.l2-sh');
  let s = l2$('l2-streak'); if(!s){ s = document.createElement('span'); s.id = 'l2-streak'; h.appendChild(s); }
  s.textContent = n > 1 ? n + ' Sundays in a row' : '';
};

// ---------- bill alerts, beside the Sunday one ----------
const PUSH_BILLS = 'ledger:push:bills';
const pushBillsOn = ()=>{ try{ return localStorage.getItem(PUSH_BILLS) === '1'; }catch(e){ return false; } };
const pushListBase = pushRemList, pushTextBase = pushText, pushRowsBase = pushRows, pushDrawBase = pushDrawRows;
pushRemList = function(){
  const out = pushListBase(); if(!pushBillsOn()) return out;
  const today = parseYMD(todayYMD()), lim = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 45), by = {};
  recur.forEach(r=>{ let d = nextDueDate(r), g = 0; while(d && d <= lim && g++ < 50){ const k = ymd(d); (by[k] = by[k] || []).push(r); d = stepCadence(d, r.cadence, r.everyDays); } });
  Object.keys(by).forEach(k=>{ const d = parseYMD(k); const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 18).getTime(); if(at > Date.now()) out.push({id: 'b-' + k, at, ds: k, bills: by[k].map(r=> r.name + ' ' + money(r.amount))}); });
  return out.sort((a,b)=> a.at - b.at);
};
pushText = r => r.bills ? {title: 'Ledger · leaving tomorrow', body: r.bills.join(', '), ds: r.ds} : pushTextBase(r);
pushRows = function(){
  if(!pushOnNow()) return pushRowsBase();
  const on = pushBillsOn(), row = '<div class="lrow pr-tap" id="push-bills" style="cursor:pointer"><div><div class="d1">Bill alerts</div><div class="d2">The evening before a bill leaves</div></div><div class="amtcol"><b style="color:' + (on ? 'var(--in)' : 'var(--text3)') + '">' + (on ? 'On' : 'Off') + '</b></div></div>';
  return pushRowsBase().replace('<div class="lrow pr-tap" id="push-test"', row + '<div class="lrow pr-tap" id="push-test"');
};
pushDrawRows = function(){
  pushDrawBase();
  const b = l2$('push-bills'); if(b) b.onclick = async ()=>{ try{ localStorage.setItem(PUSH_BILLS, pushBillsOn() ? '0' : '1'); }catch(e){} pushDrawRows(); await pushSync(true); };
};
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e=>{ if(e.data && e.data.type === 'open-plan') switchView('plan'); });
