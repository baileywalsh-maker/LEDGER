// ============================================================
// v73: money back, and the Sunday-to-Sunday check-in window.
//
// Money back: a friend sends you their half of dinner, a shop refunds part of
// an order. Link that money in to the purchase (`backFor` on the money in) and
// the purchase only counts what it really cost you. The maths lives in
// pairing() (13-periods): your links first, capped at what the purchase cost,
// anything extra still counts as money in. Nothing is ever counted twice.
//
// Check-in window: each check-in covers everything since the last one, so a
// purchase made late on a Sunday, after that Sunday's check-in, is picked up by
// the next one. Every transaction lands in exactly one check-in.
// ============================================================

// ---------- the check-in window ----------
const CI_LATE_DAYS = 14;   // how far back a late-arriving row is still caught
function ciWindow(){
  const today = todayYMD();
  const last = settings.ciLast && settings.ciLast.day ? settings.ciLast : null;
  let start, list;
  if(last && last.day <= today){
    const seen = new Set(Array.isArray(last.ids) ? last.ids : []);
    const floor = ymd(new Date(parseYMD(last.day).getTime() - CI_LATE_DAYS*86400000));
    start = last.day;
    list = txns.filter(t=> t.date && t.date <= today &&
      (t.date > last.day || (t.date >= floor && !seen.has(t.id))));
  } else {
    // First check-in: last Sunday through today, both Sundays included.
    const ws = weekStart(new Date());
    start = ymd(parseYMD(today) > ws ? ws : new Date(ws.getTime() - 7*86400000));
    list = txns.filter(t=> t.date && t.date >= start && t.date <= today);
  }
  const late = list.filter(t=> t.date < start || (last && t.date === last.day)).length;
  let tot = null;
  return {start, end: today, list, late, get totals(){ return tot || (tot = totalsOf(list, start, today)); }};
}
// Called once a check-in is closed: everything up to today is now counted.
function ciRecordClose(){
  const today = todayYMD();
  const floor = ymd(new Date(parseYMD(today).getTime() - CI_LATE_DAYS*86400000));
  settings.ciLast = {day: today, ids: txns.filter(t=> t.date >= floor && t.date <= today).map(t=>t.id)};
  save(K.settings, settings);
}
function ciRangeLabel(a, b){
  const f = ds => parseYMD(ds).toLocaleDateString('en-GB',{weekday:'short', day:'numeric', month:'short'});
  return a === b ? f(a) : f(a) + ' → ' + f(b);
}

// ---------- money back: who, what, suggestions ----------
const MB_SKIP_CATS = {income:1, gift:1, trading:1, invested:1, own:1, taxrebate:1};
// "TEST PERSON · DEPOSIT" -> "Test Person"
function mbWho(t){
  let s = String(t.desc||'').split(' · ')[0].trim() || 'Money in';
  if(s === s.toUpperCase()) s = s.toLowerCase().replace(/\b[a-z]/g, c=>c.toUpperCase());
  return s;
}
// The reference they typed, if the statement kept one.
function mbRef(t){
  const m = String(t.note||'').match(/Payment Reference:\s*([^·]+)/i);
  const r = (m ? m[1] : '').trim();
  return t.memo || (r && r.toLowerCase() !== 'deposit' ? r.charAt(0) + r.slice(1).toLowerCase() : '');
}
// A money in worth asking about: not pay, not already explained.
function mbAskable(t){
  if(!t || t.dir !== 'in' || t.backFor || t.backNo) return false;
  if(MB_SKIP_CATS[t.cat || '']) return false;
  if(t.cat && catKind(t.cat) === 'income' && t.cat !== 'otherin') return false;
  return !pairing().used[t.id];
}
function mbRoom(p, forIn){
  const P = pairing();
  let off = P.off[p.id] || 0;
  if(forIn && forIn.backFor === p.id) off -= (P.used[forIn.id] || 0);
  return Math.max(0, p.amount - off);
}
const MB_WORDS_SKIP = /^(from|with|reference|deposit|transfer|payment|money|sent|card|thanks|cheers|back)$/;
function mbWords(t){
  return (mbRef(t) + ' ' + String(t.memo||'')).toLowerCase().split(/[^a-z]+/).filter(w=> w.length >= 4 && !MB_WORDS_SKIP.test(w));
}
// Purchases this money in could be paying back, best first, each with a reason.
function mbSuggestions(inT, query){
  const from = ymd(new Date(parseYMD(inT.date).getTime() - 75*86400000));
  const to   = ymd(new Date(parseYMD(inT.date).getTime() + 10*86400000));
  const words = mbWords(inT);
  // A shop refund names the shop: same shop is the strongest clue there is.
  const shop = fromAPerson(inT) ? '' : merchantKey(inT.desc || '');
  const q = String(query||'').trim().toLowerCase();
  const out = [];
  for(const p of txns){
    if(p.dir !== 'out' || p.auto) continue;
    if(isMoved(p.cat) || p.cat === 'trading') continue;
    if(!q && (p.date < from || p.date > to)) continue;
    const hay = (String(p.desc||'') + ' ' + String(p.memo||'') + ' ' + (p.cat ? catById(p.cat).name : '')).toLowerCase();
    if(q && hay.indexOf(q) < 0) continue;
    const room = mbRoom(p, inT);
    if(room <= 0.005 && inT.backFor !== p.id) continue;
    let score = 0; const why = [];
    // To the penny (a split can round by a penny either way).
    const near = x => Math.abs(inT.amount - p.amount * x) < 0.015 || (x < 1 && Math.abs(inT.amount - p.amount * x) <= 0.011);
    if(near(1)){ score += 60; why.push('Same amount'); }
    else if(near(0.5)){ score += 55; why.push('Exactly half'); }
    else if(near(1/3)){ score += 40; why.push('A third'); }
    else if(near(0.25)){ score += 35; why.push('A quarter'); }
    // v87: people round. 285 back on a 563.89 booking is still their half.
    else if(p.amount >= 20 && Math.abs(inT.amount - p.amount / 2) <= p.amount * .02){ score += 42; why.push('About half'); }
    else if(inT.amount <= room + 0.005){ score += 10; }
    if(shop && shop.length >= 3 && merchantAgrees(shop, p)){ score += 45; why.unshift('Same shop'); }
    const hit = words.find(w=> hay.indexOf(w) >= 0);
    if(hit){ score += 35; why.push('Matches “' + hit + '”'); }
    const gap = Math.abs(daysApart(p.date, inT.date));
    if(gap === 0){ score += 12; why.push('Same day'); }
    else if(gap <= 3) score += 8;
    score -= gap * 0.35 + Math.max(0, gap - 14) * 1.0;   // older than a fortnight fades fast
    if(p.date > inT.date) score -= 6;              // usually you pay first, then get paid back
    if(inT.amount > room + 0.005) score -= 15;     // would only part-cover it
    if(inT.backFor === p.id){ score += 1000; why.unshift('Linked now'); }
    out.push({p, score, why, room});
  }
  out.sort((a,b)=> b.score - a.score || (a.p.date < b.p.date ? 1 : -1));
  return out.slice(0, q ? 40 : 12);
}
function mbBest(inT){
  const s = mbSuggestions(inT)[0];
  return s && s.score >= 30 ? s : null;
}

// ---------- linking ----------
function mbSet(inId, fields, undoMsg){
  const before = txns.find(t=>t.id===inId);
  if(!before) return;
  const prev = {backFor: before.backFor, backNo: before.backNo, cat: before.cat};
  txns = txns.map(t=>{
    if(t.id !== inId) return t;
    const n = {...t, ...fields};
    if(!n.backFor) delete n.backFor;
    if(!n.backNo) delete n.backNo;
    return n;
  });
  save(K.txns, txns);
  render();
  return ()=>{ mbSet(inId, prev); if(ciOpen) ciRender(false); };
}
function mbLink(inId, purchaseId){
  const inT = txns.find(t=>t.id===inId), p = txns.find(t=>t.id===purchaseId);
  if(!inT || !p) return;
  // A link explains the money, so it no longer needs a category or a note to say
  // so. Your category is left exactly as it was, so unlinking puts it all back.
  const undo = mbSet(inId, {backFor: purchaseId, backNo: false});
  sfx('pencil'); buzz();
  const left = Math.max(0, p.amount - (pairing().off[p.id] || 0));
  const extra = inT.amount - (pairing().used[inId] || 0);
  showToast('Linked. <b>' + esc(p.desc ? p.desc.split(' · ')[0] : 'It') + '</b> now costs you ' + money(left) +
    (extra > 0.005 ? ' · ' + money(extra) + ' extra counts as money in' : ''), undo);
}
function mbUnlink(inId){
  const undo = mbSet(inId, {backFor: false});
  showToast('Unlinked. It counts as money in again', undo);
}
function mbNotBack(inId){
  const undo = mbSet(inId, {backNo: true, backFor: false});
  showToast('Got it. Not money back', undo);
}

// ---------- the picker ----------
let mbInId = null, mbAfter = null;
function openMoneyBack(inId, after){
  const inT = txns.find(t=>t.id===inId);
  if(!inT) return;
  mbInId = inId; mbAfter = after || null;
  document.getElementById('mb-head').innerHTML =
    '<div class="mb-in"><div><div class="mb-who">' + esc(mbWho(inT)) + '</div>' +
    '<div class="mb-sub">' + esc(fmtDay(inT.date) + (mbRef(inT) ? ' · ' + mbRef(inT) : '')) + '</div></div>' +
    '<div class="mb-amt in">+' + money(inT.amount) + '</div></div>';
  const s = document.getElementById('mb-search');
  s.value = '';
  mbPaint();
  openSheet('mb-backdrop');
}
function mbPaint(){
  const inT = txns.find(t=>t.id===mbInId);
  if(!inT) return;
  const q = document.getElementById('mb-search').value;
  const list = mbSuggestions(inT, q);
  const el = document.getElementById('mb-list');
  if(!list.length){
    el.innerHTML = '<div class="note" style="padding:18px 4px;">' + (q ? 'No purchase matches “' + esc(q) + '”.' : 'No purchases near that date. Search to look further back.') + '</div>';
    return;
  }
  el.innerHTML = (q ? '' : '<div class="rule" style="margin-top:6px;">Most likely first</div>') + list.map(({p, why, room})=>{
    const col = p.cat ? (catById(p.cat).colour || 'var(--text3)') : 'var(--text3)';
    const after = Math.max(0, room - inT.amount);
    return '<button class="mb-row' + (inT.backFor === p.id ? ' on' : '') + '" data-mbp="' + esc(p.id) + '">' +
      '<span class="cdot" style="background:' + esc(col) + '"></span>' +
      '<span class="mb-txt"><span class="mb-nm">' + esc((p.desc||'Untitled').split(' · ')[0]) + '</span>' +
      '<span class="mb-sub">' + esc(fmtDay(p.date) + (p.memo ? ' · ' + p.memo : '')) + '</span>' +
      (why.length ? '<span class="mb-why">' + why.map(w=>'<i>' + esc(w) + '</i>').join('') + '</span>' : '') + '</span>' +
      '<span class="mb-r"><b>' + money(p.amount) + '</b><small>you pay ' + money(after) + '</small></span></button>';
  }).join('');
  el.querySelectorAll('[data-mbp]').forEach(b=> b.onclick = ()=>{
    const id = mbInId;
    mbLink(id, b.dataset.mbp);
    closeSheet('mb-backdrop');
    if(mbAfter) setTimeout(mbAfter, 120);
  });
}
document.getElementById('mb-search').addEventListener('input', mbPaint);

// ---------- the panel on a transaction ----------
// Money in: what it pays back, or a way to link it. Purchase: what came back.
function renderTxnBack(t){
  const box = document.getElementById('t-back');
  if(!box) return;
  if(!t || t.dir === 'transfer'){ box.innerHTML = ''; box.hidden = true; return; }
  const P = pairing();
  let html = '';
  if(t.dir === 'in'){
    const p = linkTarget(t);
    if(p){
      const used = P.used[t.id] || 0, extra = t.amount - used;
      html = '<div class="mb-panel on"><div class="mb-ico">' + MB_ICON + '</div><div class="mb-txt">' +
        '<span class="mb-k">Pays back</span><span class="mb-nm">' + esc((p.desc||'Untitled').split(' · ')[0]) + '</span>' +
        '<span class="mb-sub">' + esc(fmtDay(p.date) + ' · ' + money(p.amount) + ' · you paid ' + money(Math.max(0, p.amount - (P.off[p.id]||0)))) +
        (extra > 0.005 ? '<br>' + esc(money(extra) + ' more than it cost, counted as money in') : '') + '</span></div>' +
        '<div class="mb-btns"><button class="chip" id="t-back-change">Change</button><button class="chip" id="t-back-un">Unlink</button></div></div>';
    } else if(P.used[t.id]){
      const back = Object.keys(P.back).find(pid=> P.back[pid].some(b=>b.id===t.id));
      const p = back ? txnById(back) : null;
      html = '<div class="mb-panel"><div class="mb-ico">' + MB_ICON + '</div><div class="mb-txt"><span class="mb-k">Refund, matched by itself</span>' +
        '<span class="mb-sub">' + esc(p ? 'Comes off ' + (p.desc||'').split(' · ')[0] + ' on ' + fmtDay(p.date) + '. Not counted as money in.' : 'Not counted as money in.') + '</span></div>' +
        '<div class="mb-btns"><button class="chip" id="t-back-link">Link elsewhere</button></div></div>';
    } else if(!MB_SKIP_CATS[t.cat||'']){
      const best = t.id ? mbBest(t) : null;
      html = '<button class="mb-panel tap" id="t-back-link"><div class="mb-ico">' + MB_ICON + '</div><div class="mb-txt">' +
        '<span class="mb-nm">Money back for a purchase?</span>' +
        '<span class="mb-sub">' + (best ? esc('Maybe ' + (best.p.desc||'').split(' · ')[0] + ', ' + fmtDay(best.p.date) + ' · ' + money(best.p.amount)) : 'A friend paying their share, or part of a refund') + '</span></div>' +
        '<i class="ti ti-chevron-right" style="color:var(--text3)"></i></button>';
    }
  } else if(t.dir === 'out' && P.back[t.id]){
    const rows = P.back[t.id].map(b=>{
      const r = txnById(b.id);
      return '<span class="mb-sub">+' + esc(money(b.amt)) + ' ' + esc(r ? (b.linked ? 'from ' + mbWho(r) : 'refund') + ' · ' + fmtDay(r.date) : '') + '</span>';
    }).join('');
    const left = Math.max(0, t.amount - (P.off[t.id]||0));
    html = '<div class="mb-panel on"><div class="mb-ico">' + MB_ICON + '</div><div class="mb-txt">' +
      '<span class="mb-k">Money back</span><span class="mb-nm">You paid ' + money(left) + '</span>' + rows + '</div></div>';
  }
  box.innerHTML = html; box.hidden = !html;
  const go = ()=>{ closeSheet('txn-backdrop'); setTimeout(()=>openMoneyBack(t.id, ()=>openTxn(t.id)), 160); };
  const a = document.getElementById('t-back-link'); if(a) a.onclick = go;
  const c = document.getElementById('t-back-change'); if(c) c.onclick = go;
  const u = document.getElementById('t-back-un'); if(u) u.onclick = ()=>{ mbUnlink(t.id); renderTxnBack(txns.find(x=>x.id===t.id)); };
}
const MB_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14l-4-4 4-4"/><path d="M5 10h10a4 4 0 0 1 0 8h-2"/></svg>';

// ---------- the check-in step ----------
function ciBackList(){
  return ciWindow().list.filter(mbAskable)
    .sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
}
function ciBackHTML(){
  const list = ciBackList();
  const head = '<h1 id="ci-title">Money back?</h1>' +
    '<p class="ci-lede">Money that came in this week. If it pays you back for something, link it and that purchase only counts your share.</p>';
  if(!list.length) return ciBanner() + '<div class="ci-hero"><div class="ic gold" style="color:var(--in);">' + TICK_SVG + '</div><h1 id="ci-title">Nothing to link</h1><p>Every pound in is explained.</p></div>';
  return ciBanner() + head + list.map(t=>{
    const best = mbBest(t);
    return '<div class="ci-card mb-card"><div class="mb-in"><div><div class="mb-who">' + esc(mbWho(t)) + '</div>' +
      '<div class="mb-sub">' + esc(fmtDay(t.date) + (mbRef(t) ? ' · ' + mbRef(t) : '') + ' · ' + (t.cat ? catById(t.cat).name : 'No category')) + '</div></div>' +
      '<div class="mb-amt in">+' + money(t.amount) + '</div></div>' +
      (best ? '<div class="mb-guess"><span class="cdot" style="background:' + esc(best.p.cat ? catById(best.p.cat).colour || 'var(--text3)' : 'var(--text3)') + '"></span>' +
        '<span class="mb-txt"><span class="mb-q">Paying back <b>' + esc((best.p.desc||'').split(' · ')[0]) + '</b>?</span>' +
        '<span class="mb-sub">' + esc(fmtDay(best.p.date) + ' · ' + money(best.p.amount) + ' · you pay ' + money(Math.max(0, best.room - t.amount))) + '</span>' +
        (best.why.length ? '<span class="mb-why">' + best.why.map(w=>'<i>' + esc(w) + '</i>').join('') + '</span>' : '') + '</span></div>' : '') +
      '<div class="mb-acts">' +
        (best ? '<button class="chip gold" data-mby="' + esc(t.id) + '" data-mbp="' + esc(best.p.id) + '">Yes, link it</button>' : '') +
        '<button class="chip" data-mbpick="' + esc(t.id) + '">' + (best ? 'Pick another' : 'Pick the purchase') + '</button>' +
        '<button class="chip" data-mbno="' + esc(t.id) + '">Not money back</button></div></div>';
  }).join('');
}
function ciBackWire(main, skip){
  const body = document.getElementById('ci-body');
  const again = ()=>{ if(ciOpen && ciCur === 'back') ciRender(false); };
  body.querySelectorAll('[data-mby]').forEach(b=> b.onclick = ()=>{ mbLink(b.dataset.mby, b.dataset.mbp); again(); });
  body.querySelectorAll('[data-mbpick]').forEach(b=> b.onclick = ()=> openMoneyBack(b.dataset.mbpick, again));
  body.querySelectorAll('[data-mbno]').forEach(b=> b.onclick = ()=>{ mbNotBack(b.dataset.mbno); again(); });
  const left = ciBackList().length;
  main.textContent = left ? 'The rest is just money in' : 'Next';
  main.onclick = ()=>{
    // Moving on means the rest is ordinary money in: stop asking about them.
    if(left){ ciBackList().forEach(t=>{ txns = txns.map(x=> x.id === t.id ? {...x, backNo:true} : x); }); save(K.txns, txns); }
    ciNext();
  };
  ciSkipTo(skip, 'Skip this step', 'back');
}

// A deleted purchase takes its links with it, so the money in counts as money in again.
function mbForget(list, goneId){
  return list.map(t=> t.backFor === goneId ? (n=>{ delete n.backFor; return n; })({...t}) : t);
}
CI_VIEWS.back = {html: ciBackHTML, wire: ciBackWire};
