// ============================================================
// v82: Year (the whole picture) and Shop (one place, everything you spent there).
// ============================================================
let yearShown = new Date().getFullYear();
const shopKey = t => merchantKey(t.desc || '') || String(t.desc || '').toLowerCase().trim();
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// Banks shout. "TEST SHOP LTD" reads better as "Test Shop Ltd".
const niceName = s => /[a-z]/.test(s) || s.length < 5 ? s : s.toLowerCase().replace(/(^|[\s-])\w/g, c=> c.toUpperCase());
function yearData(y){
  const rows = txns.filter(t=> t.date.slice(0,4) === String(y)), days = {}, months = [];
  rows.forEach(t=>{ (days[t.date] = days[t.date] || []).push(t); });
  const dayOut = {}; Object.keys(days).forEach(d=>{ dayOut[d] = totalsOf(days[d], d, d).out; });
  for(let m = 0; m < 12; m++){ const mk = y + '-' + String(m + 1).padStart(2, '0'); months.push(Object.assign({mk, m}, totalsOf(rows.filter(t=> t.date.slice(0,7) === mk), mk, mk))); }
  const tot = totalsOf(rows, y + '-01-01', y + '-12-31'), off = pairing().off, shops = {};
  rows.forEach(t=>{ if(t.dir !== 'out' || isMoved(t.cat)) return; const amt = t.amount - (off[t.id] || 0); if(amt <= .005) return;
    const k = shopKey(t); if(!k) return; const s = shops[k] = shops[k] || {k, name: niceName(l2Short(t)), n: 0, sum: 0, colour: l2TxnColour(t)}; s.n++; s.sum += amt; });
  const income = {}, used = pairing().used;
  rows.forEach(t=>{ if(t.dir !== 'in' || isMoved(t.cat) || t.cat === 'refunds' || isSpendCat(t.cat)) return; const a = t.amount - (used[t.id] || 0); if(a <= .005) return; const n = t.cat === 'income' ? niceName(l2Short(t)) : catById(t.cat).name; income[n] = (income[n] || 0) + a; });
  return {y, rows, dayOut, months, tot, shops: Object.values(shops).sort((a,b)=> b.sum - a.sum), income,
    big: rows.filter(t=> t.dir === 'out' && !isMoved(t.cat)).map(t=>({t, a: t.amount - (off[t.id] || 0)})).sort((a,b)=> b.a - a.a).slice(0, 6)};
}
function renderYear(){
  const box = l2$('view-year'), pc = document.body.classList.contains('pc');
  const ys = [...new Set(txns.map(t=> Number(t.date.slice(0,4))))].filter(Boolean).sort();
  const nowY = new Date().getFullYear(); if(!ys.includes(nowY)) ys.push(nowY);
  if(!ys.includes(yearShown)) yearShown = nowY;
  const D = yearData(yearShown), T = D.tot, kept = T.inn - T.out, rate = T.inn > 0 ? kept / T.inn : 0;
  const live = D.months.filter(m=> m.count), hi = Math.max(1, ...D.months.map(m=> Math.max(m.inn, m.out)));
  const cats12 = {}; D.months.forEach((m, i)=> Object.entries(m.byCat).forEach(([c, v])=>{ (cats12[c] = cats12[c] || Array(12).fill(0))[i] = v; }));
  const catList = Object.entries(cats12).map(([c, a])=>({c, a, sum: a.reduce((x,y)=> x + y, 0)})).filter(c=> c.sum > .5).sort((a,b)=> b.sum - a.sum);
  const nm = c => c === '__none' ? 'Unsorted' : catById(c).name, col = c => c === '__none' ? '#5b616b' : catById(c).colour || '#8a919c';
  const stat = (k, v, s, cls)=> '<div class="yr-st"><small>' + k + '</small><b class="fig ' + (cls || '') + '">' + v + '</b><em>' + s + '</em></div>';
  const daysSoFar = Object.keys(D.dayOut).length ? (()=>{ const a = parseYMD(D.rows.reduce((x,t)=> !x || t.date < x ? t.date : x, '')), b = D.y === nowY ? parseYMD(todayYMD()) : new Date(D.y, 11, 31); return Math.round((b - a) / 864e5) + 1; })() : 0;
  const free = Math.max(0, daysSoFar - Object.values(D.dayOut).filter(v=> v > .5).length);
  box.innerHTML = '<div class="yr-nav"' + (pc && ys.length < 2 ? ' hidden' : ys.length < 2 ? ' data-one' : '') + '>' + ys.map(y=> '<button class="' + (y === yearShown ? 'on' : '') + '" data-yr="' + y + '">' + y + '</button>').join('') + (pc ? '' : '<button class="yr-back" id="yr-back">Back to months</button>') + '</div>' +
    (D.rows.length ?
    '<section class="yr-stats">' + stat('Came in', money0(T.inn), live.length + ' month' + (live.length === 1 ? '' : 's')) + stat('Spent', money0(T.out), money0(normalIn(D.rows) / Math.max(1, daysSoFar)) + ' on a normal day') +
      stat('Kept', money0(kept), T.inn <= 0 ? '' : kept < 0 ? 'more went out than came in' : Math.round(rate * 100) + '% of what came in', kept < 0 ? 'out' : 'in') + stat('No-spend days', free, 'of ' + daysSoFar) + '</section>' +
    '<section class="card pad yr-bars"><div class="yr-h"><b>In and out</b><span><i class="i"></i>In <i class="o"></i>Out</span></div><div class="yr-b">' +
      D.months.map(m=> '<button data-yrm="' + m.mk + '"' + (m.count ? '' : ' disabled') + ' aria-label="' + MON[m.m] + ': in ' + money0(m.inn) + ', out ' + money0(m.out) + '"><span class="yr-tip"><small>' + MON[m.m] + '</small>In ' + money0(m.inn) + '<br>Out ' + money0(m.out) + '<br><b>Kept ' + money0(m.net) + '</b></span><span class="yr-p"><i class="i" style="height:' + (m.inn / hi * 100).toFixed(1) + '%"></i><i class="o" style="height:' + (Math.max(0, m.out) / hi * 100).toFixed(1) + '%"></i></span><small>' + (pc ? MON[m.m] : MON[m.m][0]) + '</small></button>').join('') + '</div></section>' +
    '<section class="card pad yr-flow"><div class="yr-h"><b>Where it went</b></div><div id="yr-flow"></div></section>' +
    '<section class="card pad yr-heat"><div class="yr-h"><b>Every day</b><span>brighter means more spent</span></div>' + yearHeat(D) + '</section>' +
    '<section class="card pad yr-cats"><div class="yr-h"><b>Categories by month</b></div>' + (pc
      ? '<div class="yr-tw"><table class="yr-t"><thead><tr><th>Category</th>' + MON.map(m=> '<th>' + m + '</th>').join('') + '<th>Year</th></tr></thead><tbody>' + catList.map(c=>{ const mx = Math.max(1, ...c.a); return '<tr><th><i style="background:' + esc(col(c.c)) + '"></i>' + esc(nm(c.c)) + '</th>' + c.a.map((v, i)=> '<td class="fig"' + (v > .5 ? ' data-yrc="' + esc(c.c) + '|' + D.months[i].mk + '" style="background:rgba(217,180,74,' + (v / mx * .3).toFixed(3) + ')"' : '') + '>' + (v > .5 ? money0(v) : '') + '</td>').join('') + '<td class="fig yr-tt">' + money0(c.sum) + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : catList.slice(0, 10).map(c=>{ const mx = Math.max(1, ...c.a); return '<div class="yr-cr"><span><b>' + esc(nm(c.c)) + '</b><small>' + money0(c.sum / Math.max(1, live.length)) + ' a month</small></span><span class="yr-mini">' + c.a.map(v=> '<i style="height:' + Math.max(v > .5 ? 8 : 3, v / mx * 100).toFixed(0) + '%;background:' + (v > .5 ? esc(col(c.c)) : 'rgba(255,255,255,.1)') + '"></i>').join('') + '</span><b class="fig">' + money0(c.sum) + '</b></div>'; }).join('')) + '</section>' +
    '<section class="card pad yr-shops"><div class="yr-h"><b>Top places</b></div>' + D.shops.slice(0, 8).map((s, i)=> '<button class="yr-s" data-shop="' + esc(s.k) + '">' + l2Mono(s.name, s.colour) + '<span><b>' + esc(s.name) + '</b><small>' + s.n + ' time' + (s.n === 1 ? '' : 's') + ', about ' + money0(s.sum / s.n) + ' each</small></span><b class="fig">' + money0(s.sum) + '</b></button>').join('') + '</section>' +
    '<section class="card pad yr-big"><div class="yr-h"><b>Biggest payments</b></div>' + D.big.map(b=> '<button class="yr-s" data-yrt="' + esc(b.t.id) + '">' + l2Mono(l2Short(b.t), l2TxnColour(b.t)) + '<span><b>' + esc(l2Short(b.t)) + '</b><small>' + parseYMD(b.t.date).toLocaleDateString('en-GB', {day:'numeric', month:'long'}) + '</small></span><b class="fig">' + money0(b.a) + '</b></button>').join('') + '</section>'
    : '<div class="card pad"><p class="note" style="margin:0;">Nothing recorded in ' + yearShown + '.</p></div>');
  box.querySelectorAll('[data-yr]').forEach(b=> b.onclick = ()=>{ yearShown = Number(b.dataset.yr); render(); });
  const bk = l2$('yr-back'); if(bk) bk.onclick = ()=> switchView('spend');
  box.querySelectorAll('[data-yrm]').forEach(b=> b.onclick = ()=>{ spendMonth = b.dataset.yrm; dayFilter = null; switchView('spend'); });
  box.querySelectorAll('[data-shop]').forEach(b=> b.onclick = ()=> openShop(b.dataset.shop));
  box.querySelectorAll('[data-yrt]').forEach(b=> b.onclick = ()=> openTxn(b.dataset.yrt));
  box.querySelectorAll('[data-yrd]').forEach(b=> b.onclick = ()=>{ spendMonth = b.dataset.yrd.slice(0,7); dayFilter = b.dataset.yrd; switchView('spend'); });
  box.querySelectorAll('[data-yrc]').forEach(b=> b.onclick = ()=>{ const [c, mk] = b.dataset.yrc.split('|'); openCategory(c, monthTotals(mk), mk); });
  if(D.rows.length) drawFlow(l2$('yr-flow'), D, catList.map(c=>({name: nm(c.c), v: c.sum, colour: col(c.c)})));
}
// Every day of the year, one square each, weeks as columns.
function yearHeat(D){
  const vals = Object.values(D.dayOut).filter(v=> v > .5).sort((a,b)=> a - b), q = f => vals[Math.min(vals.length - 1, Math.floor(vals.length * f))] || 0;
  const cut = [q(.3), q(.6), q(.85)], lead = (new Date(D.y, 0, 1).getDay() + 6) % 7, today = todayYMD(), start = D.rows.reduce((x,t)=> !x || t.date < x ? t.date : x, '');
  let c = '', labs = '';
  for(let d = new Date(D.y, 0, 1), i = 0; d.getFullYear() === D.y; d = new Date(D.y, 0, ++i + 1)){
    const k = ymd(d), v = D.dayOut[k] || 0, col = Math.floor((i + lead) / 7) + 1, row = (i + lead) % 7 + 1;
    if(d.getDate() === 1) labs += '<small style="grid-column:' + col + '">' + MON[d.getMonth()] + '</small>';
    const cls = k > today || k < start ? 'x' : v <= .5 ? 'l0' : v <= cut[0] ? 'l1' : v <= cut[1] ? 'l2' : v <= cut[2] ? 'l3' : 'l4';
    const t = d.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'}) + (cls === 'x' ? '' : v > .5 ? ' · ' + money0(v) : ' · nothing spent');
    c += cls === 'x' ? '<i class="x" style="grid-area:' + row + '/' + col + '"></i>' : '<button class="' + cls + '" data-yrd="' + k + '" style="grid-area:' + row + '/' + col + '" title="' + esc(t) + '" aria-label="' + esc(t) + '"></button>';
  }
  return '<div class="yr-hs"><div class="yr-hl">' + labs + '</div><div class="yr-hg">' + c + '</div></div>';
}
// Money in on the left, where it ended up on the right, ribbons as wide as the money.
function drawFlow(el, D, cl){
  const W = Math.max(300, el.clientWidth || 340), big = W > 620, T = D.tot;
  const top = cl.slice(0, 7), rest = cl.slice(7).reduce((s,c)=> s + c.v, 0); if(rest > .5) top.push({name: 'Everything else', v: rest, colour: '#6b7280'});
  const invested = Math.max(0, T.movedOut - T.movedIn), sumCat = top.reduce((s,c)=> s + c.v, 0);
  const right = top.slice(); if(invested > .5) right.push({name: 'Investments', v: invested, colour: '#7fe0b0'});
  const inc = Object.entries(D.income).map(([name, v])=>({name, v})).sort((a,b)=> b.v - a.v), left = inc.slice(0, 4), more = inc.slice(4).reduce((s,c)=> s + c.v, 0);
  if(more > .5) left.push({name: 'Other', v: more});
  if(T.refundsBack > .5) left.push({name: 'Refunds', v: T.refundsBack, dim: 1});
  const inn = left.reduce((s,c)=> s + c.v, 0), gap = inn - sumCat - invested;
  if(gap > .5) right.push({name: invested > .5 ? 'Kept as cash' : 'Kept', v: gap, colour: '#d9b44a'}); else if(gap < -.5) left.push({name: 'From what you had', v: -gap, dim: 1});
  const total = Math.max(1, left.reduce((s,c)=> s + c.v, 0)), pad = 10, minH = 22;
  const H = Math.max(big ? 340 : 380, right.length * (minH + pad));
  const lay = list=>{ const free = H - pad * (list.length - 1); let hs = list.map(c=> Math.max(3, c.v / total * free)), slot = hs.map(h=> Math.max(minH, h)); const over = slot.reduce((a,b)=> a + b, 0) - free;
    if(over > 0){ const flex = slot.map((s, i)=> Math.max(0, s - minH)), f = flex.reduce((a,b)=> a + b, 0) || 1; slot = slot.map((s, i)=> s - over * flex[i] / f); hs = hs.map((h, i)=> Math.min(h, slot[i])); }
    let y = 0; return list.map((c, i)=>{ const o = {...c, y: y + (slot[i] - hs[i]) / 2, h: hs[i]}; y += slot[i] + pad; return o; }); };
  const L = lay(left), R = lay(right), nw = 9, x1 = big ? W * .24 : 0, xm = big ? W * .47 : W * .2, x2 = big ? W * .76 : W * .52;
  const mh = Math.min(H * .86, R.reduce((s,c)=> s + c.h, 0)), my = (H - mh) / 2, sumR = R.reduce((s,c)=> s + c.h, 0) || 1, sumL = L.reduce((s,c)=> s + c.h, 0) || 1;
  const rib = (xa, ya, ha, xb, yb, hb, c, o)=>{ const m = (xa + xb) / 2; return '<path d="M' + [xa, ya].join() + 'C' + [m, ya, m, yb, xb, yb].join() + 'L' + [xb, yb + hb].join() + 'C' + [m, yb + hb, m, ya + ha, xa, ya + ha].join() + 'Z" fill="' + c + '" fill-opacity="' + o + '"/>'; };
  let s = '', at = my;
  if(big) L.forEach(c=>{ const h = c.h / sumL * mh; s += rib(x1 + nw, c.y, c.h, xm, at, h, c.dim ? '#6b7280' : '#d9b44a', .22) + '<rect x="' + x1 + '" y="' + c.y + '" width="' + nw + '" height="' + c.h + '" rx="3" fill="' + (c.dim ? '#6b7280' : '#d9b44a') + '"/><text x="' + (x1 - 10) + '" y="' + (c.y + c.h / 2 - 1) + '" text-anchor="end" class="n">' + esc(c.name.slice(0, 22)) + '</text><text x="' + (x1 - 10) + '" y="' + (c.y + c.h / 2 + 14) + '" text-anchor="end" class="v">' + money0(c.v) + '</text>'; at += h; });
  at = my;
  R.forEach(c=>{ const h = c.h / sumR * mh; s += '<g class="fl">' + rib(xm + nw, at, h, x2, c.y, c.h, esc(c.colour), .28) + '<rect x="' + x2 + '" y="' + c.y + '" width="' + nw + '" height="' + c.h + '" rx="3" fill="' + esc(c.colour) + '"/><text x="' + (x2 + nw + 10) + '" y="' + (c.y + c.h / 2 + 4.5) + '" class="n">' + esc(c.name.slice(0, big ? 24 : 15)) + '</text><text x="' + W + '" y="' + (c.y + c.h / 2 + 4.5) + '" text-anchor="end" class="v">' + money0(c.v) + '</text></g>'; at += h; });
  s += '<rect x="' + xm + '" y="' + my + '" width="' + nw + '" height="' + mh + '" rx="3" fill="#eef0f3"/>' + (big ? '' : '<text x="' + (xm - 10) + '" y="' + (H / 2 - 2) + '" text-anchor="end" class="n">Money in</text><text x="' + (xm - 10) + '" y="' + (H / 2 + 14) + '" text-anchor="end" class="v">' + money0(inn) + '</text>');
  el.innerHTML = '<svg class="yr-fs" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Where the money went: ' + esc(right.map(r=> r.name + ' ' + money0(r.v)).join(', ')) + '">' + s + '</svg>';
}

// ---------- one shop ----------
function openShop(key){
  const list = txns.filter(t=> t.dir !== 'transfer' && shopKey(t) === key).sort((a,b)=> b.date.localeCompare(a.date));
  if(!list.length) return;
  const outs = list.filter(t=> t.dir === 'out'), off = pairing().off, sum = outs.reduce((s,t)=> s + t.amount - (off[t.id] || 0), 0), name = niceName(l2Short(list[0]));
  const now = new Date(), ms = [];
  for(let i = 11; i >= 0; i--){ const d = new Date(now.getFullYear(), now.getMonth() - i, 1), mk = monthKey(d); ms.push({mk, l: MON[d.getMonth()][0], v: outs.filter(t=> t.date.slice(0,7) === mk).reduce((s,t)=> s + t.amount - (off[t.id] || 0), 0)}); }
  const hi = Math.max(1, ...ms.map(m=> m.v)), rule = rules.find(r=> key.includes(String(r.match).toLowerCase()) || String(r.match).toLowerCase() === key);
  const wks = Math.max(1, (new Date() - parseYMD(list[list.length-1].date)) / 6048e5);
  l2$('shop-body').innerHTML = '<div class="sh-top">' + l2Mono(name, l2TxnColour(list[0]), 'big') + '<h2>' + esc(name) + '</h2><div class="sh-sum fig">' + money0(outs.length ? sum : list.reduce((s,t)=> s + t.amount, 0)) + '</div><p>' + (outs.length ? outs.length + ' payment' + (outs.length === 1 ? '' : 's') + ', about ' + money(sum / outs.length) + ' each' + (outs.length > 3 ? ', ' + (outs.length / wks >= .95 ? Math.round(outs.length / wks) + ' a week' : Math.max(1, Math.round(outs.length / wks * 4.3)) + ' a month') : '') : list.length + ' payments in') + '</p></div>' +
    (outs.length ? '<div class="sh-bars">' + ms.map(m=> '<span title="' + esc(money0(m.v)) + '"><i style="height:' + (m.v > .5 ? Math.max(4, m.v / hi * 100) : 1.5).toFixed(0) + '%"></i><small>' + m.l + '</small></span>').join('') + '</div>' : '') +
    (rule ? '<p class="note">Always filed under ' + esc(catById(rule.cat).name) + '.</p>' : '') +
    '<div class="card" id="sh-list">' + list.slice(0, 40).map(t=> '<button class="yr-s" data-sht="' + esc(t.id) + '"><span><b>' + parseYMD(t.date).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', year: t.date.slice(0,4) === String(now.getFullYear()) ? undefined : 'numeric'}) + '</b><small>' + esc(catById(t.cat).name + (t.memo ? ' · ' + t.memo : '')) + '</small></span><b class="fig">' + (t.dir === 'in' ? '+' : '') + money(t.amount) + '</b></button>').join('') + '</div>' + (list.length > 40 ? '<p class="note">The latest 40 of ' + list.length + '.</p>' : '');
  l2$('shop-body').querySelectorAll('[data-sht]').forEach(b=> b.onclick = ()=>{ closeSheet('shop-backdrop'); setTimeout(()=> openTxn(b.dataset.sht), 180); });
  openSheet('shop-backdrop'); l2$('shop-body').parentElement.scrollTop = 0;
}
