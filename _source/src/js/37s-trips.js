// ============================================================
// v88: trips. What each one really costs: flights, stays, visas, money sent to whoever
// booked it, less what came back, plus everything spent while you are away.
// Saved: settings.trips [{id, name, start, end}] and txn.trip (both synced). Dates are
// optional. With them, spending on those days belongs to the trip by itself, and days away
// never count towards a normal day.
// ============================================================
const tripsAll = ()=> Array.isArray(settings.trips) ? settings.trips : [];
const tripBy = id => id && tripsAll().find(x=> x.id === id);
const tripOn = d => tripsAll().find(x=> x.start && x.end && d >= x.start && d <= x.end);
const tripFor = t => tripBy(t.trip) || (!t.trip && tripOn(t.date)) || null;
const tripItems = tr => Object.values(senseKinds()).filter(x=> x.k === 'trip' && tripFor(x.t) === tr).sort((a,b)=> a.t.date < b.t.date ? -1 : 1);
const tripLoose = ()=> Object.values(senseKinds()).filter(x=> x.k === 'trip' && !tripFor(x.t) && x.t.amount > .5).sort((a,b)=> a.t.date < b.t.date ? 1 : -1);
function tripSum(tr){ const L = tripItems(tr), P = pairing(); return {L, cost: L.reduce((s,x)=> s + x.amt, 0), back: L.reduce((s,x)=> s + (P.off[x.t.id] || 0), 0)}; }
const tripRef = t => ((String(t.note || '').match(/Payment Reference:\s*([^·]+)/i) || [])[1] || '').trim();   // as typed: capitals matter for "SA"
const tripText = t => [t.memo, tripRef(t), String(t.desc || '').split(' · ')[0]].filter(Boolean).join(' ');
// "South America" also means "SA flights".
function tripMatch(name, t){
  const n = String(name || '').trim().toLowerCase(); if(n.length < 3) return false;
  const s = tripText(t), w = n.split(/\s+/); if(s.toLowerCase().includes(n)) return true;
  return w.length > 1 && new RegExp('\\b' + w.map(x=> x[0]).join('').toUpperCase().replace(/[^A-Z]/g, '') + '\\b').test(s);
}
const TRIP_SKIP = /^(the|a|an|for|to|from|and|my|our|half|second|first|flight|flights|hotel|hostel|trip|holiday|payment|paid|booking|travel|accom\w*|train|bus|visa|insurance|home|alone|play)$/i;
function tripNames(){
  const n = {}; tripLoose().forEach(x=>{ (String(x.t.memo || '').match(/[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})*/g) || []).forEach(p=>{ const k = p.split(' ').filter(w=> !TRIP_SKIP.test(w)).join(' '); if(k.length > 3) n[k] = (n[k] || 0) + x.amt; }); });
  return Object.keys(n).sort((a,b)=> n[b] - n[a]).slice(0, 3);
}
const tripDay = d => parseYMD(d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
function tripWhen(tr){
  if(!tr.start || !tr.end) return 'No dates yet'; const today = todayYMD(), left = daysApart(today, tr.start);
  return left > 0 ? (left === 1 ? 'Tomorrow' : 'In ' + left + ' days') + ' · ' + tripDay(tr.start) + ' to ' + tripDay(tr.end) : today <= tr.end ? 'Day ' + (1 - left) + ' of ' + (daysApart(tr.start, tr.end) + 1) : tripDay(tr.start) + ' to ' + tripDay(tr.end);
}
function renderTrips(){
  const pots2 = l2$('pl-pots'); if(!pots2) return;
  let el = l2$('pl-trips'); if(!el){ el = document.createElement('section'); el.id = 'pl-trips'; pots2.insertAdjacentElement('beforebegin', el); }
  const loose = tripLoose(), sum = loose.reduce((s,x)=> s + x.amt, 0), names = tripNames().filter(n=> !tripsAll().some(t=> t.name.toLowerCase() === n.toLowerCase())), today = todayYMD();
  const list = tripsAll().slice().sort((a,b)=> { const p = x=> x.end && x.end < today ? 1 : 0; return p(a) - p(b) || String(a.start || '9').localeCompare(String(b.start || '9')); });
  el.innerHTML = '<div class="rule">Trips <button class="rule-link" id="tr-add">Add</button></div><div class="card pad">' + list.map(tr=>{ const S = tripSum(tr), away = S.L.filter(x=> tr.start && x.t.date >= tr.start && x.t.date <= tr.end), days = tr.start && today >= tr.start ? Math.max(1, daysApart(tr.start, today < tr.end ? today : tr.end) + 1) : 0;
      return '<button class="tr-card" data-trip="' + esc(tr.id) + '"><span><b>' + esc(tr.name) + '</b><small>' + esc(tripWhen(tr)) + '</small><small>' + plural(S.L.length, 'payment') + (S.back > .5 ? ' · ' + money0(S.back) + ' came back' : '') + (days && away.length ? ' · ' + money0(away.reduce((s,x)=> s + x.amt, 0) / days) + ' a day while away' : '') + '</small></span><b class="fig">' + money0(S.cost) + '</b></button>'; }).join('') +
    (sum > 1 ? '<div class="tr-loose"><p><b class="fig">' + money0(sum) + '</b> of trip payments ' + (list.length ? 'not in a trip yet.' : 'so far. Group them to see what each trip really costs.') + '</p><div>' + names.map(n=> '<button data-trn="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div></div>' : list.length ? '' : '<p class="note" style="margin:0;">Add a trip and Ledger totals everything it costs, before and while you\'re away.</p>') + '</div>';
  l2$('tr-add').onclick = ()=>{ buzz(); openTrip(null); };
  el.querySelectorAll('[data-trip]').forEach(b=> b.onclick = ()=>{ buzz(); openTrip(b.dataset.trip); });
  el.querySelectorAll('[data-trn]').forEach(b=> b.onclick = ()=>{ buzz(); openTrip(null, b.dataset.trn); });
}
const tripsPlan = renderPlan;
renderPlan = function(){ tripsPlan(); renderTrips(); };
let trRows = [];
function openTrip(id, name){
  const tr = tripBy(id), mine = tr ? tripItems(tr) : [];
  trRows = mine.map(x=> ({x, on: true, auto: !x.t.trip})).concat(tripLoose().map(x=> ({x, on: false})));
  l2$('trip-body').innerHTML = '<h2>' + (tr ? 'Edit trip' : 'New trip') + '</h2><label class="tr-l" for="tr-name">Where</label><input class="field" id="tr-name" maxlength="40" placeholder="e.g. South America" autocomplete="off" value="' + esc(tr ? tr.name : name || '') + '">' +
    '<div class="tr-dates"><div><label class="tr-l" for="tr-s">Leaving</label><input class="field" type="date" id="tr-s" value="' + esc((tr && tr.start) || '') + '"></div><div><label class="tr-l" for="tr-e">Back</label><input class="field" type="date" id="tr-e" value="' + esc((tr && tr.end) || '') + '"></div></div><p class="note" style="margin:8px 0 0;">With dates, everything you spend while away joins the trip and stays out of your normal day.</p>' +
    '<div class="tv-sum" style="margin-top:16px;"><b class="fig" id="tr-amt"></b><span id="tr-n"></span></div><div id="tr-list"></div><p class="note" id="tr-err" role="alert" style="color:var(--out);" hidden></p><button class="btn" id="tr-save" style="margin-top:16px;">Save trip</button>' + (tr ? '<button class="btn ghost" id="tr-del">Remove trip</button>' : '');
  const sum = ()=>{ const on = trRows.filter(r=> r.on); l2$('tr-amt').textContent = money0(on.reduce((s,r)=> s + r.x.amt, 0)); l2$('tr-n').textContent = 'from ' + plural(on.length, 'payment'); };
  const paint = ()=>{ l2$('tr-list').innerHTML = trRows.map((r, i)=>{ const t = r.x.t, back = pairing().off[t.id] || 0; return '<label class="tv-row"><input type="checkbox" data-tr="' + i + '"' + (r.on ? ' checked' : '') + (r.auto ? ' disabled' : '') + '><span><b>' + esc(t.memo || [niceName(l2Short(t).replace(/\s*\d{6,}/g, '')), mbRef(t)].filter(Boolean).join(', ')) + '</b><small>' + esc(tripDay(t.date) + (r.auto ? ' · while away' : '') + (back > .5 ? ' · ' + money0(back) + ' came back' : '')) + '</small></span><em class="fig">' + money(r.x.amt) + '</em></label>'; }).join(''); sum(); };
  const tick = ()=>{ if(tr) return; const n = l2$('tr-name').value; trRows.forEach(r=>{ if(!r.hand) r.on = tripMatch(n, r.x.t); }); paint(); };
  l2$('tr-list').onchange = e=>{ const r = trRows[e.target.dataset.tr]; r.on = e.target.checked; r.hand = 1; sum(); };
  l2$('tr-name').oninput = tick; l2$('tr-save').onclick = ()=> tripSave(tr);
  if(tr) l2$('tr-del').onclick = ()=> tripWrite(tripsAll().filter(x=> x.id !== tr.id), t=> t.trip === tr.id ? null : t.trip, '<b>' + esc(tr.name) + '</b> removed. Its payments are still here');
  if(tr) paint(); else tick(); openSheet('trip-backdrop');
}
function tripWrite(list, of, say){
  const old = settings.trips, was = new Map(); 
  txns = txns.map(t=>{ const v = of(t) || undefined; if((t.trip || undefined) === v) return t; was.set(t.id, t.trip); const n = {...t}; if(v) n.trip = v; else delete n.trip; return n; });
  settings.trips = list; save(K.txns, txns); save(K.settings, settings); sfx('pencil'); buzz(); closeSheet('trip-backdrop'); render();
  showToast(say, ()=>{ settings.trips = old || []; txns = txns.map(t=>{ if(!was.has(t.id)) return t; const n = {...t}, v = was.get(t.id); if(v) n.trip = v; else delete n.trip; return n; }); save(K.txns, txns); save(K.settings, settings); render(); });
}
function tripSave(tr){
  const name = l2$('tr-name').value.trim(), s = l2$('tr-s').value, e = l2$('tr-e').value, err = l2$('tr-err');
  const clash = s && e && tripsAll().find(x=> (!tr || x.id !== tr.id) && x.start && x.end && s <= x.end && e >= x.start);
  const bad = !name ? 'Give it a name first.' : !!s !== !!e ? 'Add both dates, or neither.' : s && e < s ? 'You can\'t be back before you leave.' : clash ? 'Those dates overlap ' + clash.name + '.' : '';
  err.hidden = !bad; err.textContent = bad; if(bad) return;
  const id = tr ? tr.id : uid(), one = {id, name, start: s || undefined, end: e || undefined}, on = new Set(trRows.filter(r=> r.on && !r.auto).map(r=> r.x.t.id)), shown = new Set(trRows.filter(r=> !r.auto).map(r=> r.x.t.id));
  tripWrite(tr ? tripsAll().map(x=> x.id === id ? one : x) : tripsAll().concat(one), t=> on.has(t.id) ? id : shown.has(t.id) && t.trip === id ? null : t.trip, '<b>' + esc(name) + '</b> saved');
}
AC_ASK.unshift(['tripcost', {test: s=> !/\d/.test(s) && tripsAll().some(t=> s.includes(t.name.toLowerCase()))}, (A, q)=>{ const tr = tripsAll().find(t=> q.includes(t.name.toLowerCase())), S = tripSum(tr); return {t: tr.name + ' has cost you ' + money0(S.cost), rows: S.L.slice().sort((a,b)=> b.amt - a.amt).slice(0, 5).map(x=> [x.t.memo || niceName(l2Short(x.t).replace(/\s*\d{6,}/g, '')), x.amt]), p: [S.back > .5 ? money0(S.back) + ' came back, already taken off.' : '', tripWhen(tr) + '.', A.kept + A.lumps > 0 ? 'That\'s ' + acMon(S.cost / (A.kept + A.lumps)) + ' months of what you\'d keep without trips.' : '']}; }]);
