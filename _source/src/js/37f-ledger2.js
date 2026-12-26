// ============================================================
// v76: Ledger 2. The look and feel of COACH 2, laid over the app that was
// already here. Nothing underneath changes: every id, sheet and number the
// rest of Ledger (and the tests) rely on is still there; this part adds the
// new pieces around them and the styles in css "Ledger 2".
//   - big title that folds into a glass bar; floating tab bar with a gold +
//   - Home: net position with its 60-day line, In/Out/Kept, this week
//     (Sun -> Sat), one "Up next" card, bills you can swipe, shop icons
//   - Spending: where it went as a ring, and the pace against last month
//   - Assets: the goal as a ring, and where your money is
//   - the check-in ends on "Week wrapped"; a new top to every transaction
//   - nothing pops up by itself; press and hold a row for a quick category
// ============================================================
const L2 = {on: true};
const L2_ICON = {
  home:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  spend:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/></svg>',
  assets:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20h18"/><path d="M4 16l5-6 4 3 7-8"/></svg>',
  imp:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 20h16"/></svg>',
  plus:'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1a1406" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};
const l2$ = id => document.getElementById(id);
const l2Short = t => String(t && t.desc || 'Untitled').split(' · ')[0];
// A shop or account icon: its first letter, in its category colour.
function l2Mono(name, colour, size){
  const c = colour || '#8a919c';
  const ch = (String(name||'').replace(/[^A-Za-z0-9]/g,'').charAt(0) || '£').toUpperCase();
  return '<span class="l2-mono'+(size ? ' '+size : '')+'" style="background:'+c+'24;color:'+c+'" aria-hidden="true">'+esc(ch)+'</span>';
}
function l2TxnColour(t){ return t.dir === 'in' ? '#7fe0b0' : t.dir === 'transfer' ? '#8fb4ff' : (t.cat ? (catById(t.cat).colour || '#8a919c') : '#8a919c'); }

// ---------- the frame: big title, glass bar, floating tabs ----------
function l2Frame(){
  document.body.classList.add('l2');
  const hdr = document.querySelector('header.topbar');
  if(hdr && !l2$('l2-head')){
    hdr.insertAdjacentHTML('beforeend', '<div class="l2-mini" id="l2-mini"></div>');
    hdr.insertAdjacentHTML('afterend', '<div class="l2-head" id="l2-head"><small id="l2-kick"></small><h1 id="l2-title"></h1></div>');
  }
  if(!l2$('l2-tabs')){
    const nav = document.createElement('nav');
    nav.id = 'l2-tabs'; nav.className = 'l2-tabs'; nav.setAttribute('aria-label', 'Ledger');
    nav.innerHTML =
      '<button class="l2-tab" data-l2v="home">'+L2_ICON.home+'<span>Home</span></button>'+
      '<button class="l2-tab" data-l2v="spend">'+L2_ICON.spend+'<span>Spending</span></button>'+
      '<button class="l2-plus" id="l2-add" aria-label="Add a transaction">'+L2_ICON.plus+'</button>'+
      '<button class="l2-tab" data-l2v="assets">'+L2_ICON.assets+'<span>Assets</span></button>'+
      '<button class="l2-tab" id="l2-import">'+L2_ICON.imp+'<span>Import</span></button>';
    document.body.appendChild(nav);
    nav.querySelectorAll('[data-l2v]').forEach(b=> b.onclick = ()=>{ buzz(); switchView(b.dataset.l2v); });
    l2$('l2-add').onclick = ()=>{ buzz(); l2$('fab').click(); };
    l2$('l2-import').onclick = ()=>{ buzz(); l2$('act-import').click(); };
  }
  // The bar turns to glass and shows the title once the big one scrolls away.
  let ticking = false;
  window.addEventListener('scroll', ()=>{
    if(ticking) return; ticking = true;
    requestAnimationFrame(()=>{ ticking = false; document.body.classList.toggle('l2-scrolled', (window.scrollY || 0) > 46); });
  }, {passive: true});
}
function l2Head(){
  const k = l2$('l2-kick'), h = l2$('l2-title'), mini = l2$('l2-mini');
  if(!k) return;
  const v = currentView;
  const mName = mk => { const [y,m] = mk.split('-').map(Number); const d = new Date(y, m-1, 1); return d.toLocaleDateString('en-GB', {month:'long'}) + (y !== new Date().getFullYear() ? ' ' + y : ''); };
  const T = {
    home:   [new Date().toLocaleDateString('en-GB',{weekday:'long', day:'numeric', month:'long'}), 'Your money'],
    spend:  ['Spending', mName(spendMonth)],
    assets: ['Assets', 'Net worth'],
    more:   ['Settings', 'Your Ledger']
  }[v] || ['', ''];
  k.textContent = T[0]; h.textContent = T[1]; if(mini) mini.textContent = T[1];
  document.querySelectorAll('#l2-tabs [data-l2v]').forEach(b=> b.classList.toggle('on', b.dataset.l2v === v));
  const nav = l2$('l2-tabs'); if(nav) nav.hidden = v === 'more';
}

// ---------- Home ----------
let l2NwCache = null;
function l2HomeSeries(){
  const rev = window.__ledgerRev || 0, day = todayYMD();
  if(l2NwCache && l2NwCache.rev === rev && l2NwCache.day === day && l2NwCache.n === txns.length) return l2NwCache;
  const at = d => netWorthAt(d);
  const pts = [];
  const t0 = parseYMD(day);
  for(let i = 60; i >= 0; i -= 2) pts.push(at(ymd(new Date(t0.getTime() - i*864e5))));
  const monthEnd = at(ymd(new Date(t0.getFullYear(), t0.getMonth(), 0)));
  l2NwCache = {rev, day, n: txns.length, pts, monthEnd};
  return l2NwCache;
}
function l2Path(pts, w, h){
  const lo = Math.min(...pts), hi = Math.max(...pts), r = (hi - lo) || 1;
  const xs = pts.map((_, i)=> i * w / (pts.length - 1)), ys = pts.map(v=> h - 6 - (v - lo) / r * (h - 16));
  let d = 'M' + xs[0].toFixed(1) + ',' + ys[0].toFixed(1);
  for(let i = 1; i < xs.length; i++){ const cx = ((xs[i-1] + xs[i]) / 2).toFixed(1); d += ' C' + cx + ',' + ys[i-1].toFixed(1) + ' ' + cx + ',' + ys[i].toFixed(1) + ' ' + xs[i].toFixed(1) + ',' + ys[i].toFixed(1); }
  return d;
}
function l2Home(){
  const hero = document.querySelector('#view-home .hero');
  if(!hero) return;
  // the 60-day line and this month's change
  if(!l2$('l2-spark')){
    hero.insertAdjacentHTML('afterbegin', '<svg class="l2-spark" id="l2-spark" viewBox="0 0 240 86" preserveAspectRatio="none" aria-hidden="true"></svg>');
    l2$('net-amt').insertAdjacentHTML('afterend', '<div class="l2-chip" id="l2-delta"></div>');
  }
  const S = l2HomeSeries();
  if(S.pts.length > 2 && accts.length){
    const d = l2Path(S.pts, 240, 86);
    l2$('l2-spark').innerHTML = '<defs><linearGradient id="l2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b44a" stop-opacity=".22"/><stop offset="1" stop-color="#d9b44a" stop-opacity="0"/></linearGradient></defs>'+
      '<path d="'+d+' L240,86 L0,86Z" fill="url(#l2g)"/><path d="'+d+'" fill="none" stroke="#d9b44a" stroke-opacity=".6" stroke-width="1.6" vector-effect="non-scaling-stroke"/>';
    const ch = S.pts[S.pts.length-1] - S.monthEnd;
    const el = l2$('l2-delta');
    el.className = 'l2-chip ' + (ch >= 0 ? 'up' : 'dn');
    el.textContent = (ch >= 0 ? '▲ ' : '▼ ') + money0(Math.abs(ch)) + ' this month';
  } else { l2$('l2-spark').innerHTML = ''; l2$('l2-delta').textContent = ''; }
  // Kept, beside In and Out
  const split = hero.querySelector('.hero-split');
  if(split && !l2$('l2-kept')) split.insertAdjacentHTML('beforeend', '<div class="tile" id="l2-kept-tile"><div class="tlab"><span>Kept</span></div><div class="tval fig" id="l2-kept">£0</div></div>');
  const mt = monthTotals(monthKey(new Date())), kept = mt.inn - mt.out;
  if(l2$('l2-kept')){ l2$('l2-kept').textContent = (kept < 0 ? '−' : '') + money0(Math.abs(kept)); l2$('l2-kept').style.color = kept < 0 ? 'var(--out)' : 'var(--in)'; }

  // This week, Sunday to Saturday
  const pd = l2$('payday');
  if(pd && !l2$('l2-week')) pd.insertAdjacentHTML('afterend', '<div class="l2-sec" id="l2-week-sec"><div class="l2-sh"><h2 id="l2-week-h">This week</h2><span id="l2-week-r">Sun → Sat</span></div><div class="l2-week" id="l2-week"></div></div>');
  const today = parseYMD(todayYMD()), sunday = today.getDay() === 0;
  // v79: on a Sunday (check-in day) Sun->Sat would be six empty days, so show the last seven.
  const ws = sunday ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6) : weekStart(today);
  l2$('l2-week-h').textContent = sunday ? 'Last 7 days' : 'This week';
  l2$('l2-week-r').textContent = sunday ? 'Mon → today' : 'Sun → Sat';
  const typical = Math.max(1, mt.out / Math.max(1, today.getDate()));
  const cells = [];
  for(let i = 0; i < 7; i++){
    const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i);
    const fut = d > today, out = fut ? 0 : periodTotals(d, d).out;
    const tone = fut ? 'fut' : out <= 0.5 ? 'zero' : out < typical * 1.3 ? 'mid' : 'high';
    cells.push('<button class="l2-day '+tone+(+d === +today ? ' today' : '')+'" data-l2day="'+ymd(d)+'"'+(fut ? ' disabled' : '')+'>'+
      '<small>'+'SMTWTFS'[d.getDay()]+'</small><b>'+d.getDate()+'</b><em>'+(fut ? '' : out <= 0.5 ? '£0' : money0(out))+'</em></button>');
  }
  l2$('l2-week').innerHTML = cells.join('');
  l2$('l2-week').querySelectorAll('[data-l2day]').forEach(b=> b.onclick = ()=>{
    buzz(); spendMonth = b.dataset.l2day.slice(0,7); dayFilter = b.dataset.l2day; txnPageSize = TXN_FIRST; switchView('spend');
  });

  // Up next replaces these; the old side-by-side layout rules are very specific, so hide inline.
  const wc = l2$('week-chip'); if(wc) wc.style.setProperty('display', 'none', 'important');
  const hw = l2$('home-warn'); if(hw){ hw.style.setProperty('display', 'block', 'important'); hw.style.setProperty('width', 'auto', 'important'); hw.style.setProperty('margin-left', '0', 'important'); }
  l2UpNext();
  l2Coming();
  // shop icons on account rows
  document.querySelectorAll('#acct-list .lrow').forEach(r=>{
    if(r.querySelector('.l2-mono')) return;
    const nm = (r.querySelector('.d1') || r).textContent.trim();
    const trading = /trading/i.test(r.textContent);
    r.insertAdjacentHTML('afterbegin', l2Mono(nm, trading ? '#8fb4ff' : '#d9b44a'));
  });
}

// One card for what needs you, instead of three gold alerts.
function l2MonthToClose(){
  const mk = prevMonthKey(monthKey(new Date()));
  if(!accts.length || !txns.length) return null;
  if(isMonthComplete(mk) || settings.monthDismissed === mk) return null;
  return mk;
}
function l2UpNext(){
  const chip = l2$('week-chip');
  if(chip && !l2$('l2-next')) chip.insertAdjacentHTML('beforebegin', '<div class="l2-sec" id="l2-next-sec"><div class="l2-sh"><h2>Up next</h2></div><div id="l2-next"></div></div>');
  const box = l2$('l2-next');
  if(!box) return;
  const ciDue = chip && chip.classList.contains('on');
  const tasks = weekTasks(), done = tasks.filter(t=>t.done).length;
  const sortN = txns.filter(needsCat).length + txns.filter(needsMemo).length;
  const mk = l2MonthToClose();
  const findings = (l2$('due-x') && l2$('due-x').classList.contains('gold')) ? 1 : 0;
  const mini = [];
  if(sortN) mini.push('<button class="l2-mini-chip" id="l2-next-sort">'+sortN+' to sort</button>');
  if(mk) mini.push('<button class="l2-mini-chip" id="l2-next-month">Close off '+new Date(mk+'-01T12:00:00').toLocaleDateString('en-GB',{month:'long'})+'</button>');
  if(findings) mini.push('<button class="l2-mini-chip" id="l2-next-bills">A bill to check</button>');
  let html;
  if(ciDue){
    const sun = new Date().getDay() === 0;
    html = '<div class="l2-next"><div class="l2-k">Sunday check-in'+(sun ? ' · today' : '')+'</div>'+
      '<h3>'+done+' of '+tasks.length+' done</h3><p>'+(sortN ? sortN+' to sort first. About '+Math.max(3, Math.min(9, 3 + Math.round(sortN/10)))+' minutes.' : 'About 3 minutes.')+'</p>'+
      '<div class="l2-steps">'+tasks.map(t=>'<i class="'+(t.done ? 'on' : '')+'"></i>').join('')+'</div>'+
      '<div class="l2-go"><div class="l2-minis">'+mini.join('')+'</div><button class="l2-btn" id="l2-next-go">'+(done ? 'Carry on' : 'Start')+' →</button></div></div>';
  } else if(mini.length){
    html = '<div class="l2-next calm"><div class="l2-k">Waiting for you</div><div class="l2-minis">'+mini.join('')+'</div></div>';
  } else {
    html = '<div class="l2-next calm"><div class="l2-k">All caught up</div><p>Nothing needs you. Next check-in on Sunday.</p></div>';
  }
  box.innerHTML = html;
  const g = l2$('l2-next-go'); if(g) g.onclick = ()=>{ buzz(); openCheckin(); };
  const s = l2$('l2-next-sort'); if(s) s.onclick = ()=>{ buzz(); openSort(); };
  const m = l2$('l2-next-month'); if(m) m.onclick = ()=>{ buzz(); reviewMonth = mk; renderMonthSheet(); openSheet('month-backdrop'); };
  const f = l2$('l2-next-bills'); if(f) f.onclick = ()=>{ buzz(); l2$('due-x').click(); };
}
// Bills as a row of cards, soonest first.
function l2Coming(){
  const cb = l2$('committed-block');
  if(!cb) return;
  if(!l2$('l2-coming')) cb.insertAdjacentHTML('beforebegin', '<div class="l2-coming" id="l2-coming"></div>');
  const box = l2$('l2-coming');
  if(!recur.length){ box.innerHTML = ''; return; }
  const mid = parseYMD(todayYMD());
  const list = recur.map(r=>({r, d: nextDueDate(r)})).filter(x=>x.d).sort((a,b)=> a.d - b.d).slice(0, 8);
  box.innerHTML = list.map(({r, d})=>{
    const days = Math.round((d - mid) / 864e5);
    const when = days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : 'In ' + days + ' days';
    return '<button class="l2-bill'+(days <= 1 ? ' now' : days <= 7 ? ' soon' : '')+'" data-l2recur="'+esc(r.id)+'"><span class="w">'+when+'</span><b>'+esc(r.name)+'</b><span class="fig">'+money(r.amount)+'</span></button>';
  }).join('');
  box.querySelectorAll('[data-l2recur]').forEach(b=> b.onclick = ()=> openRecur(b.dataset.l2recur));
}

// ---------- Spending: ring and pace ----------
function l2Spend(){
  const tot = l2$('s-total');
  if(!tot) return;
  const card = tot.parentElement;
  if(!l2$('l2-ring')){ card.classList.add('l2-spendcard'); card.insertAdjacentHTML('beforeend', '<div class="l2-ring" id="l2-ring"></div>'); }
  const mt = monthTotals(spendMonth);
  const cats = Object.entries(mt.byCat).filter(([,v])=> v > 0.5).sort((a,b)=> b[1] - a[1]);
  const sum = cats.reduce((s,[,v])=> s + v, 0);
  const R = 46, C = 56;
  let a0 = -Math.PI / 2, arcs = '';
  if(sum > 0){
    for(const [c, v] of cats){
      const a1 = a0 + v / sum * 2 * Math.PI, gap = cats.length > 1 ? 0.05 : 0;
      const s = a0 + gap / 2, e = Math.max(s + 0.012, a1 - gap / 2);
      const p = a => [(C + R * Math.cos(a)).toFixed(2), (C + R * Math.sin(a)).toFixed(2)];
      const [x1, y1] = p(s), [x2, y2] = p(e);
      const col = c === '__none' ? '#5b616b' : (catById(c).colour || '#8a919c');
      arcs += '<path d="M'+x1+','+y1+' A'+R+','+R+' 0 '+(e - s > Math.PI ? 1 : 0)+' 1 '+x2+','+y2+'" stroke="'+col+'" stroke-width="11" fill="none" stroke-linecap="round"/>';
      a0 = a1;
    }
  }
  const top = cats[0];
  l2$('l2-ring').innerHTML = '<svg viewBox="0 0 112 112" width="112" height="112" aria-hidden="true"><circle cx="56" cy="56" r="46" stroke="rgba(255,255,255,.06)" stroke-width="11" fill="none"/>'+arcs+'</svg>'+
    (top ? '<div class="l2-ring-c"><b class="fig">'+Math.round(top[1] / sum * 100)+'%</b><small>'+esc(top[0] === '__none' ? 'unsorted' : catById(top[0]).name)+'</small></div>' : '');

  // Pace: how this month's spending built up, against the month before.
  const cmp = l2$('s-cmp');
  if(cmp && !l2$('l2-pace')) cmp.insertAdjacentHTML('afterend', '<div class="l2-sec" id="l2-pace-sec"><div class="l2-sh"><h2>Pace</h2><span id="l2-pace-vs"></span></div><div class="card pad l2-pace" id="l2-pace"></div></div>');
  const [y, m] = spendMonth.split('-').map(Number);
  const prev = new Date(y, m - 2, 1);
  const dim = new Date(y, m, 0).getDate(), pdim = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
  const isNow = spendMonth === monthKey(new Date());
  const upto = isNow ? new Date().getDate() : dim;
  const cum = (yy, mm, n)=>{ const out = []; let s = 0; for(let d = 1; d <= n; d++){ const dt = new Date(yy, mm, d); s += periodTotals(dt, dt).out; out.push(s); } return out; };
  const A = cum(y, m - 1, upto), B = cum(prev.getFullYear(), prev.getMonth(), pdim);
  const hi = Math.max(1, ...A, ...B), W = 300, H = 110, span = Math.max(dim, pdim) - 1 || 1;
  const pl = arr => arr.map((v, i)=> (i ? 'L' : 'M') + (i / span * W).toFixed(1) + ',' + (H - 6 - v / hi * (H - 14)).toFixed(1)).join(' ');
  const prevName = prev.toLocaleDateString('en-GB', {month:'long'});
  const diff = A[A.length - 1] - (B[Math.min(A.length, B.length) - 1] || 0);
  l2$('l2-pace-vs').textContent = 'vs ' + prevName;
  l2$('l2-pace').innerHTML = (A.length ? '<p class="l2-pace-say">'+(Math.abs(diff) < 1 ? 'Level with '+prevName+' at this point.' : '<b>'+money0(Math.abs(diff))+(diff < 0 ? ' less' : ' more')+'</b> than '+prevName+' by day '+A.length+'.')+'</p>' : '')+
    '<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+H+'" preserveAspectRatio="none" aria-hidden="true">'+
    '<path d="'+pl(B)+'" stroke="#646b76" stroke-width="2" fill="none" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>'+
    (A.length ? '<path d="'+pl(A)+'" stroke="#d9b44a" stroke-width="2.6" fill="none" vector-effect="non-scaling-stroke"/>' : '')+'</svg>'+
    '<div class="l2-key"><span><i class="g"></i>'+esc(new Date(y, m - 1, 1).toLocaleDateString('en-GB',{month:'long'}))+'</span><span><i class="d"></i>'+esc(prevName)+'</span></div>';
}

// ---------- Assets: goal ring and where it is ----------
function l2Assets(){
  const card = l2$('nw-card');
  if(!card) return;
  const now = accts.length || hasAssets() ? netWorthAt(todayYMD()) : 0;
  const target = freedomTarget();
  const pct = target > 0 ? Math.max(0, Math.min(1, now / target)) : 0;
  if(!l2$('l2-goal')) l2$('nw-amt').insertAdjacentHTML('beforebegin', '<div class="l2-goal" id="l2-goal"></div>');
  const r = 30, c = 2 * Math.PI * r;
  l2$('l2-goal').innerHTML = '<svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true"><circle cx="36" cy="36" r="'+r+'" stroke="rgba(255,255,255,.08)" stroke-width="6" fill="none"/>'+
    '<circle cx="36" cy="36" r="'+r+'" stroke="#d9b44a" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="'+(c * Math.max(0.015, pct)).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 36 36)"/></svg>'+
    '<div class="l2-goal-c"><b class="fig">'+Math.round(pct * 100)+'%</b><small>of '+money0(target).replace(/,000$/,'k')+'</small></div>';
  // where it is
  if(!l2$('l2-where')) card.insertAdjacentHTML('afterend', '<div class="l2-sec"><div class="l2-sh"><h2>Where it is</h2></div><div class="card pad" id="l2-where"></div></div>');
  const cash = accts.filter(a=> a.type !== 'trading' && !a.archived).reduce((s,a)=> s + acctBalance(a.id), 0);
  const inv = invTotals().value;
  const other = now - cash - inv;
  const parts = [['Cash and bank', cash, '#d9b44a'], ['Investments', inv, '#7fe0b0'], ['Other things you own', other, '#c59bff']].filter(p=> p[1] > 0.5);
  const pos = parts.reduce((s,p)=> s + p[1], 0) || 1;
  l2$('l2-where').innerHTML = parts.length ?
    '<div class="l2-alloc">'+parts.map(p=>'<i style="flex:'+p[1].toFixed(2)+';background:'+p[2]+'"></i>').join('')+'</div>'+
    parts.map(p=>'<div class="l2-lg"><i style="background:'+p[2]+'"></i><span>'+p[0]+'</span><em>'+Math.round(p[1] / pos * 100)+'%</em><b class="fig">'+money0(p[1])+'</b></div>').join('')
    : '<p class="note">Add an account or something you own to see where your money is.</p>';
}

// ---------- shop icons in transaction lists ----------
const l2RowInner = txnRowInner;
txnRowInner = function(t){
  const html = l2RowInner(t);
  // v79: unsorted rows get the same icon, dashed, so every list lines up.
  return html.replace(/<span class="cdot( hollow| none)?"[^>]*><\/span>/, (m, k)=> k
    ? l2Mono(l2Short(t), '#8a919c').replace('l2-mono', 'l2-mono unsorted')
    : l2Mono(l2Short(t), l2TxnColour(t)));
};

// ---------- the top of a transaction ----------
const l2OpenTxn = openTxn;
openTxn = function(id){
  l2OpenTxn(id);
  const sheet = document.querySelector('#txn-backdrop .sheet');
  if(!sheet) return;
  if(!l2$('l2-txhead')) l2$('txn-sheet-title').insertAdjacentHTML('afterend', '<div class="l2-txhead" id="l2-txhead"></div>');
  const box = l2$('l2-txhead');
  const t = id ? txns.find(x=>x.id === id) : null;
  sheet.classList.toggle('l2-has-head', !!t);
  if(!t){ box.innerHTML = ''; return; }
  const name = l2Short(t);
  const key = (typeof merchantKey === 'function') ? merchantKey(t.desc || '') : name.toLowerCase();
  const mk = t.date.slice(0, 7);
  const same = key ? txns.filter(x=> x.dir === t.dir && x.date.slice(0,7) === mk && merchantKey(x.desc || '') === key) : [];
  const sameSum = same.reduce((s,x)=> s + x.amount, 0);
  const acc = accts.find(a=> a.id === t.acct);
  box.innerHTML = l2Mono(name, l2TxnColour(t), 'big') +
    '<div class="l2-tx-name">'+esc(name)+'</div>'+
    '<div class="l2-tx-amt fig '+(t.dir === 'in' ? 'in' : '')+'">'+(t.dir === 'in' ? '+' : t.dir === 'out' ? '−' : '')+money(t.amount)+'</div>'+
    '<div class="l2-tx-sub">'+esc(parseYMD(t.date).toLocaleDateString('en-GB',{weekday:'long', day:'numeric', month:'long'}) + (acc ? ' · ' + acc.name : ''))+'</div>'+
    (same.length > 1 ? '<div class="l2-tx-ins">'+same.length+' times at '+esc(name)+(mk === monthKey(new Date()) ? ' this month · ' : ' in '+parseYMD(t.date).toLocaleDateString('en-GB',{month:'long'})+' · ')+money0(sameSum)+'</div>' : '');
};

// ---------- Week wrapped: how the check-in ends ----------
const l2DoneHTML = CI_VIEWS.done.html;
CI_VIEWS.done.html = function(){
  const html = l2DoneHTML.apply(this, arguments);
  try{
    const W = ciMeta.win;
    if(!W) return html;
    const byDay = {};
    W.list.forEach(t=>{ if(t.dir === 'out' && t.cat !== 'invested') byDay[t.date] = (byDay[t.date]||0) + t.amount; });
    let bigD = null, bigV = 0;
    Object.entries(byDay).forEach(([d,v])=>{ if(v > bigV){ bigV = v; bigD = d; } });
    let days = 0, zero = 0;
    for(let d = parseYMD(W.start); d <= parseYMD(W.end); d = new Date(d.getTime() + 864e5)){ days++; if(!(byDay[ymd(d)] > 0.5)) zero++; }
    const topc = Object.entries(W.totals.byCat).sort((a,b)=> b[1] - a[1])[0];
    const g = (k, v, s)=> '<div class="l2-wg"><small>'+k+'</small><b class="fig">'+v+'</b><em>'+s+'</em></div>';
    const grid = '<div class="l2-wgrid">'+
      g('Spent', money0(W.totals.out), W.list.length+' transaction'+(W.list.length === 1 ? '' : 's'))+
      g('Biggest day', money0(bigV), bigD ? parseYMD(bigD).toLocaleDateString('en-GB',{weekday:'long'}) : 'None')+
      g('Top category', topc ? esc(topc[0] === '__none' ? 'Unsorted' : catById(topc[0]).name) : 'None', topc ? money0(topc[1]) : '')+
      g('No-spend days', String(zero), 'out of '+days)+'</div>';
    // after the hero's last line (what it covered), so the title leads
    const out = /<p class="ci-cover">[\s\S]*?<\/p><\/div>/.test(html) ? html.replace(/(<p class="ci-cover">[\s\S]*?<\/p><\/div>)/, '$1' + grid) : html + grid;
    return '<div class="l2-wrapped">' + out + '</div>';
  }catch(e){ return html; }
};

// ---------- nothing pops up by itself ----------
// The check-in and the month close wait in "Up next" until you tap them.
maybeWeeklyCheckin = function(){};
maybeMonthlyCheckin = function(){};

// ---------- press and hold a row: quick category ----------
function l2QuickCat(id, x, y){
  const t = txns.find(z=> z.id === id);
  if(!t || t.dir === 'transfer') return;
  const list = cats.filter(c=> !c.hidden && (t.dir === 'in' ? catKind(c.id) !== 'spend' : catKind(c.id) === 'spend' || c.id === 'invested')).slice(0, 14);
  let pop = l2$('l2-qc');
  if(!pop){ pop = document.createElement('div'); pop.id = 'l2-qc'; pop.className = 'l2-qc'; document.body.appendChild(pop); }
  pop.innerHTML = '<div class="l2-qc-h">'+esc(l2Short(t))+'</div><div class="l2-qc-l">'+list.map(c=>
    '<button data-qc="'+esc(c.id)+'" class="'+(c.id === t.cat ? 'on' : '')+'"><i style="background:'+esc(c.colour || '#888')+'"></i>'+esc(c.name)+'</button>').join('')+'</div>';
  pop.hidden = false;
  requestAnimationFrame(()=> pop.classList.add('in'));
  const close = ()=>{ pop.classList.remove('in'); setTimeout(()=>{ pop.hidden = true; }, 180); document.removeEventListener('pointerdown', away, true); };
  const away = e=>{ if(!pop.contains(e.target)) close(); };
  setTimeout(()=> document.addEventListener('pointerdown', away, true), 0);
  pop.querySelectorAll('[data-qc]').forEach(b=> b.onclick = ()=>{
    const before = t.cat;
    txns = txns.map(z=> z.id === id ? {...z, cat: b.dataset.qc} : z);
    save(K.txns, txns); sfx('pencil'); buzz(); close(); render();
    showToast('Filed under <b>'+esc(catById(b.dataset.qc).name)+'</b>', ()=>{ txns = txns.map(z=> z.id === id ? {...z, cat: before} : z); save(K.txns, txns); render(); });
  });
}
(function l2LongPress(){
  let timer = null, sx = 0, sy = 0, fired = false;
  document.addEventListener('pointerdown', e=>{
    const row = e.target.closest && e.target.closest('[data-txn]');
    if(!row || e.target.closest('.swipe-del')) return;
    sx = e.clientX; sy = e.clientY; fired = false;
    clearTimeout(timer);
    timer = setTimeout(()=>{ fired = true; buzz(); l2QuickCat(row.dataset.txn, sx, sy); }, 480);
  }, true);
  const cancel = e=>{ if(timer && e && e.type === 'pointermove' && Math.hypot(e.clientX - sx, e.clientY - sy) < 8) return; clearTimeout(timer); timer = null; };
  document.addEventListener('pointermove', cancel, true);
  document.addEventListener('pointerup', cancel, true);
  document.addEventListener('pointercancel', cancel, true);
  // the tap that ends a long press must not also open the row
  document.addEventListener('click', e=>{ if(fired && e.target.closest && e.target.closest('[data-txn]')){ e.stopPropagation(); e.preventDefault(); fired = false; } }, true);
})();

// ---------- after every redraw ----------
const l2RenderNow = renderNow;
renderNow = function(){
  l2RenderNow();
  try{
    l2Head();
    if(currentView === 'home') l2Home();
    if(currentView === 'spend') l2Spend();
    if(currentView === 'assets') l2Assets();
  }catch(e){ console.error('Ledger 2', e); }
};
l2Frame();
