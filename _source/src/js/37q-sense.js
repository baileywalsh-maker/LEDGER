// ============================================================
// v87: Sense. One answer to "what kind of payment is this?", used everywhere
// Ledger says what is normal: the forecast, the Accountant, the safety net,
// Freedom's runway, and every "a day" figure.
//   day    everyday spending
//   bill   something on your bills list
//   trip   Travel, or a note or shop that is clearly a trip
//   once   a big payment that isn't a habit
//   moved  investments and your own accounts (never spending)
// Totals still count every pound you spent. Only "normal" leaves trips and one-offs out.
// Saved: txn.sense 'day' | 'once' when you overrule it; settings.senseSkip {id: 1} for
// matches you said no to. Both sync.
// ============================================================
const AVG_M = 30.4375;

// ---------- does this payment belong to this bill? ----------
// "TRW Trading" is charged as "Unitrw.co", "Trading view" as "TradingView": compare names
// with the spaces out, skip words that say nothing, and make sure the amount is in range.
const BILL_VAGUE = /^(gym|phone|mobile|data|trading|charting|software|membership|subscription|view|plan|monthly|yearly|annual|app|the|and|pro|plus|premium|account|bill|payment|service|online|internet|music|cloud|storage|insurance|car|house|home|rent)$/;
const squash = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function billWords(r){
  const src = [r.name, r.match].filter(Boolean), out = new Set();
  src.forEach(s=>{
    String(s).toLowerCase().split(/[^a-z0-9]+/).forEach(w=>{ if(w.length >= 3 && !BILL_VAGUE.test(w)) out.add(w); });
    const j = squash(s); if(j.length >= 5 && !BILL_VAGUE.test(j)) out.add(j);
  });
  return [...out];
}
function billMatch(r, t){
  if(t.dir !== 'out') return false;
  if(t.recurId) return t.recurId === r.id;
  const amt = Number(r.amount) || 0, gap = amt > 0 ? t.amount / amt : 1, hay = squash(String(t.desc || '').split(' · ')[0]);
  if(!(gap > .5 && gap < 2)) return false;
  if(billWords(r).some(w=> hay.includes(w) && (w.length > 3 || (gap > .65 && gap < 1.35)))) return true;
  // A bill named only by what it is ("Gym"): same category, same money, right day.
  // Named like that and charged to the penny is enough, whoever takes the payment.
  const vague = !String(r.name + ' ' + (r.match || '')).toLowerCase().split(/[^a-z0-9]+/).some(w=> w.length >= 3 && !BILL_VAGUE.test(w));
  const exact = vague && Math.abs(t.amount - amt) < .005;
  if((exact || (r.cat && t.cat === r.cat && Math.abs(gap - 1) < .02)) && r.nextDue && r.cadence === 'monthly'){
    const a = parseYMD(r.nextDue).getDate(), b = parseYMD(t.date).getDate(), d = Math.abs(a - b); return Math.min(d, 30 - d) <= 3;
  }
  return false;
}

// ---------- what kind of payment ----------
function senseKinds(){
  const P = pairing(); if(P.kinds && P.kindsRecur === recur && P.kindsTrips === settings.trips) return P.kinds;
  const K2 = Object.create(null), tv = travelCat(), net = t=> Math.max(0, t.amount - (P.off[t.id] || 0)), loose = [];
  txns.forEach(t=>{
    if(t.dir !== 'out') return;
    const amt = net(t), put = (k, why)=>{ K2[t.id] = {t, k, amt, why}; };
    if(isMoved(t.cat)) return put('moved', catById(t.cat).name);
    if(t.sense === 'day' || t.sense === 'once') return put(t.sense, 'You set this');
    const tr = tripBy(t.trip), on = tripOn(t.date);
    if(tr) return put('trip', tr.name);
    if(t.cat === tv) return put('trip', 'Travel');
    if(TRAVEL_NOTE.test(t.memo || '') || TRAVEL_SHOP.test(l2Short(t))) return put('trip', 'Looks like a trip');
    if(recur.some(r=> billMatch(r, t))) return put('bill', 'On your bills list');
    if(on) return put('trip', 'During ' + on.name);
    put('day', ''); loose.push(K2[t.id]);
  });
  // Big for you, and not a habit. Big: well above what you normally pay in one go.
  const s = loose.map(x=> x.amt).filter(v=> v > .5).sort((a,b)=> a - b), med = s.length ? s[s.length >> 1] : 0, big = Math.max(75, Math.min(200, med * 6)), by = {};
  loose.forEach(x=>{ const k = shopKey(x.t); (by[k] = by[k] || []).push(x); });
  loose.forEach(x=>{
    if(x.amt < big) return;
    const days = new Set(by[shopKey(x.t)].filter(y=> y !== x && y.t.date !== x.t.date && y.amt > x.amt / 2 && y.amt < x.amt * 2 && Math.abs(daysApart(y.t.date, x.t.date)) <= 120).map(y=> y.t.date));
    if(days.size < 2){ x.k = 'once'; x.why = 'Big, and not a habit'; }
  });
  P.kinds = K2; P.kindsRecur = recur; P.kindsTrips = settings.trips; P.every = null; return K2;
}
// The last 8 weeks you have payments for. It stops at your last import, so days Ledger
// hasn't seen yet never make you look cheaper than you are.
function everyday(){
  const P = pairing(); if(P.every && P.everyDay === todayYMD() && P.kindsRecur === recur && P.kindsTrips === settings.trips) return P.every;
  const today = todayYMD(), seen = txns.filter(t=> t.date <= today && !t.auto && !t.live).map(t=> t.date).sort(), kinds = senseKinds();
  const E = {perDay: 0, days: 0, to: today, sum: {day: 0, bill: 0, trip: 0, once: 0}, list: {day: [], bill: [], trip: [], once: []}};
  if(seen.length){
    E.to = seen[seen.length - 1]; const e = parseYMD(E.to), s = ymd(new Date(e.getFullYear(), e.getMonth(), e.getDate() - 55)); E.from = seen[0] > s ? seen[0] : s;
    let away = 0; for(let d = parseYMD(E.from); ymd(d) <= E.to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) if(tripOn(ymd(d))) away++;
    E.days = Math.max(7, daysApart(E.from, E.to) + 1 - away); E.away = away;
    Object.values(kinds).forEach(x=>{ if(x.k === 'moved' || x.amt < .005 || x.t.date < E.from || x.t.date > E.to) return; E.sum[x.k] += x.amt; E.list[x.k].push(x); });
    // Money a shop gave back that Ledger couldn't tie to one purchase still comes off.
    E.perDay = Math.max(0, E.sum.day - shopBack(txns.filter(t=> t.date >= E.from && t.date <= E.to))) / E.days;
  }
  E.month = E.perDay * AVG_M + committedMonthly();
  Object.values(E.list).forEach(l=> l.sort((a,b)=> b.amt - a.amt));
  P.every = E; P.everyDay = today; return E;
}
const shopBack = list => totalsOf(list.filter(t=> t.dir === 'in' && !fromAPerson(t)), '', '').refundsBack || 0;
// Everyday spending and bills inside a set of payments.
function normalIn(list){ const k = senseKinds(); return Math.max(0, list.reduce((s,t)=> s + (k[t.id] && (k[t.id].k === 'day' || k[t.id].k === 'bill') ? k[t.id].amt : 0), 0) - shopBack(list)); }
// Trips and one-offs inside a set of payments.
function lumpsIn(list){ const k = senseKinds(); return list.reduce((s,t)=> s + (k[t.id] && (k[t.id].k === 'trip' || k[t.id].k === 'once') ? k[t.id].amt : 0), 0); }
usualDay = ()=> everyday().perDay;
function senseSet(id, v){
  const was = (txns.find(t=> t.id === id) || {}).sense, put = x=>{ txns = txns.map(t=>{ if(t.id !== id) return t; const n = {...t}; if(x) n.sense = x; else delete n.sense; return n; }); save(K.txns, txns); render(); };
  put(v); buzz(); sfx('pencil'); showToast(v === 'day' ? 'Counts as normal spending now' : v === 'once' ? 'Counts as a one-off now' : 'Back to Ledger\'s own reading', ()=> put(was));
}

// ---------- matches worth checking ----------
// Your own name, as your bank writes it on a card payment.
function ownerNames(){
  const n = {}; txns.forEach(t=>{ const m = String(t.note || '').match(/Card Holder Full Name:\s*([^·]+)/i); if(m) n[squash(m[1])] = 1; });
  return Object.keys(n).filter(x=> x.length > 5);
}
function senseFind(){
  const skip = settings.senseSkip || {}, out = [], me = ownerNames(), name = t=> squash(String(t.desc || '').split(' · ')[0]);
  const open = {transfers: 1, otherin: 1, '': 1};
  if(cats.some(c=> c.id === 'own')) txns.forEach(t=>{
    if(skip[t.id] || t.backFor || isMoved(t.cat) || t.dir === 'transfer') return;
    const swap = /^conversion$/.test(name(t));
    if(!swap && !me.includes(name(t))) return;
    if(t.dir === 'out' && t.cat && t.cat !== 'transfers') return;   // you said what it paid for
    out.push({g: 'own', t, on: t.dir === 'in' && !!open[t.cat || ''], why: swap ? 'Changed from another currency' : t.dir === 'in' ? 'From you, to you' : 'Sent to yourself. Leave it if you then spent it'});
  });
  const taken = new Set(out.map(x=> x.t.id)), used = pairing().used;
  txns.forEach(t=>{
    if(t.dir !== 'in' || taken.has(t.id) || skip[t.id] || t.backFor || t.backNo || used[t.id] || isMoved(t.cat) || ['income','gift','trading','taxrebate'].includes(t.cat) || /^balance ?(adjustment|correction)/i.test(t.desc || '')) return;
    const s = mbSuggestions(t); if(!s.length || s[0].score < 40) return;
    out.push({g: 'back', t, p: s[0].p, on: s[0].score >= 45 && (!s[1] || s[0].score - s[1].score >= 20), why: s[0].why.join(', ')});
  });
  if(settings.travelAsked) travelFind().forEach(r=>{ if(!skip[r.t.id] && !taken.has(r.t.id)) out.push({g: 'trip', t: r.t, on: r.on, why: 'In ' + catById(r.t.cat).name}); });
  tapLost().forEach(t=>{ if(!skip[t.id]) out.push({g: 'tap', t, on: false, why: 'Tapped on your phone, not on your statement'}); });
  return out.sort((a,b)=> b.t.date < a.t.date ? -1 : 1);
}
const SENSE_G = {
  back: ['Money back', 'Comes off what you bought, so it isn\'t counted twice.'],
  own: ['Your own money', 'Moved between your accounts. Not income, not spending.'],
  trip: ['Trips', 'Goes to Travel.'],
  tap: ['Never reached your bank', 'Declined or cancelled? Tick to remove it.']
};
let snRows = [];
function openSense(){
  snRows = senseFind(); if(!snRows.length){ showToast('Everything is matched'); return; }
  const day = t=> parseYMD(t.date).toLocaleDateString('en-GB', {day:'numeric', month:'short'}), nm = t=> niceName(String(t.desc || 'Payment').split(' · ')[0].replace(/\s*\d{6,}/g, ''));
  l2$('sense-body').innerHTML = '<h2>Check these matches</h2><p class="note" style="margin:0 0 4px;">Tick what\'s right. Anything left unticked stays as it is and isn\'t asked again.</p>' +
    Object.keys(SENSE_G).map(g=>{ const L = snRows.map((r, i)=> [r, i]).filter(([r])=> r.g === g); return !L.length ? '' : '<div class="sn-g"><b>' + SENSE_G[g][0] + '</b><small>' + SENSE_G[g][1] + '</small></div>' +
      L.map(([r, i])=> '<label class="tv-row"><input type="checkbox" data-sn="' + i + '"' + (r.on ? ' checked' : '') + '><span><b>' + esc(nm(r.t) + (mbRef(r.t) && squash(mbRef(r.t)) !== squash(nm(r.t)) ? ', ' + mbRef(r.t) : '')) + '</b><small>' + (r.p ? 'For ' + esc(nm(r.p)) + ', ' + money(r.p.amount) + '<br>' : '') + esc(day(r.t) + ' · ' + r.why) + '</small></span><em class="fig">' + (r.t.dir === 'in' ? '+' : '') + money(r.t.amount) + '</em></label>').join(''); }).join('') +
    '<button class="btn" id="sn-go" style="margin-top:16px;">Save</button>';
  l2$('sense-body').onchange = e=>{ const i = e.target.dataset.sn; if(i !== undefined) snRows[i].on = e.target.checked; };
  l2$('sn-go').onclick = senseApply; openSheet('sense-backdrop');
}
function senseApply(){
  const old = txns, oldSkip = settings.senseSkip, did = snRows.filter(r=> r.on), act = new Map(did.map(r=> [r.t.id, r])), skip = Object.assign({}, oldSkip);
  snRows.filter(r=> !r.on).forEach(r=>{ skip[r.t.id] = 1; });
  if(did.length) snapshot('Match ' + plural(did.length, 'payment'));
  const drop = new Set(did.filter(r=> r.g === 'tap').map(r=> r.t.id)); if(drop.size) txns = txns.filter(t=> !drop.has(t.id) && !drop.has(t.splitOf));
  txns = txns.map(t=>{ const r = act.get(t.id); return !r ? t : r.g === 'back' ? {...t, backFor: r.p.id} : {...t, cat: r.g === 'own' ? 'own' : travelCat()}; });
  settings.senseSkip = skip; save(K.txns, txns); save(K.settings, settings); sfx('pencil'); buzz(); closeSheet('sense-backdrop'); render();
  const prev = new Map(old.filter(t=> act.has(t.id)).map(t=> [t.id, t]));
  showToast(did.length ? '<b>' + did.length + '</b> matched. Your figures are updated' : 'Left as they were', ()=>{ const cut = old.filter(t=> (drop.has(t.id) || drop.has(t.splitOf)) && !txns.some(x=> x.id === t.id)); txns = txns.map(t=> prev.get(t.id) || t).concat(cut); settings.senseSkip = oldSkip || {}; save(K.txns, txns); save(K.settings, settings); render(); });
}
const senseUpNext = l2UpNext;
l2UpNext = function(){
  senseUpNext();
  const box = l2$('l2-next'); if(!box) return; const n = senseFind().length; if(!n) return;
  let m = box.querySelector('.l2-minis');
  if(!m){ const c = box.querySelector('.l2-next'), p = c.querySelector('p'), k = c.querySelector('.l2-k'); if(p) p.remove(); if(k) k.textContent = 'Waiting for you'; m = document.createElement('div'); m.className = 'l2-minis'; c.appendChild(m); }
  const b = document.createElement('button'); b.className = 'l2-mini-chip near'; b.id = 'l2-next-sense'; b.textContent = n + (n === 1 ? ' match' : ' matches') + ' to check';
  b.onclick = ()=>{ buzz(); openSense(); }; m.insertBefore(b, m.firstChild);
};

// ---------- "What's normal", on the Accountant ----------
const SENSE_K = [['day', 'Everyday', '#b8911f'], ['bill', 'Bills', '#5b8dd6'], ['trip', 'Trips', '#2fa38a'], ['once', 'One-offs', '#b86fd0']];
let snOpen = '';
function senseCard(){
  const box = l2$('view-advisor'); let el = l2$('ac-sense');
  if(!el){ el = document.createElement('section'); el.id = 'ac-sense'; l2$('ac-moves').insertAdjacentElement('afterend', el); }
  const E = everyday(), tot = SENSE_K.reduce((s,[k])=> s + E.sum[k], 0); if(!E.days || tot < 1){ el.innerHTML = ''; return; }
  const n = senseFind().length, day = d=> parseYMD(d).toLocaleDateString('en-GB', {day:'numeric', month:'short'});
  el.innerHTML = '<div class="rule">What\'s normal for you</div><div class="card pad sn-card"><div class="sn-top"><b class="fig">' + money0(E.perDay) + '</b><span>on a normal day<br><small>' + money0(E.month) + ' a month with your bills</small></span></div>' +
    '<div class="sn-bar" role="img" aria-label="' + SENSE_K.map(([k, l])=> l + ' ' + money0(E.sum[k])).join(', ') + '">' + SENSE_K.filter(([k])=> E.sum[k] > .5).map(([k,, c])=> '<i style="flex:' + E.sum[k].toFixed(0) + ';background:' + c + '"></i>').join('') + '</div>' +
    SENSE_K.map(([k, l, c])=> '<button class="sn-k" data-snk="' + k + '" aria-expanded="' + (snOpen === k) + '"' + (E.list[k].length ? '' : ' disabled') + '><i style="background:' + c + '"></i><span>' + l + '</span><small>' + (k === 'trip' || k === 'once' ? 'left out' : 'counted') + '</small><b class="fig">' + money0(E.sum[k]) + '</b></button>' +
      (snOpen !== k ? '' : '<div class="sn-l">' + E.list[k].slice(0, 12).map(x=> '<div><span><b>' + esc(x.t.memo || niceName(l2Short(x.t).replace(/\s*\d{6,}/g, ''))) + '</b><small>' + esc(day(x.t.date) + (x.why ? ' · ' + x.why : '')) + '</small></span><em class="fig">' + money(x.amt) + '</em>' + (k === 'bill' ? '' : '<button data-sns="' + esc(x.t.id) + '|' + (k === 'day' ? 'once' : 'day') + '">' + (k === 'day' ? 'One-off' : 'Normal') + '</button>') + '</div>').join('') + (E.list[k].length > 12 ? '<p class="note">and ' + (E.list[k].length - 12) + ' smaller ones</p>' : '') + '</div>')).join('') +
    '<p class="note" style="margin:12px 0 0;">' + day(E.from) + ' to ' + day(E.to) + '. Trips and one-offs still count in your totals. They\'re only left out of what\'s normal.</p>' + (n ? '<button class="btn ghost" id="sn-open" style="margin-top:14px;">' + n + (n === 1 ? ' match' : ' matches') + ' to check</button>' : '') + '</div>';
  el.querySelectorAll('[data-snk]').forEach(b=> b.onclick = ()=>{ buzz(); snOpen = snOpen === b.dataset.snk ? '' : b.dataset.snk; senseCard(); });
  el.querySelectorAll('[data-sns]').forEach(b=> b.onclick = ()=>{ const [id, v] = b.dataset.sns.split('|'); senseSet(id, v); });
  const o = l2$('sn-open'); if(o) o.onclick = ()=>{ buzz(); openSense(); };
}
const senseAdvisor = renderAccountant;
renderAccountant = function(){ senseAdvisor(); senseCard(); };
AC_ASK.unshift(['normal', /\b(normal|usual|typical|average)\b.*\b(day|week|month|spend\w*)\b|\bspend\w* (a|per|each|every) (day|week)\b/, ()=>{ const E = everyday(); return {t: money0(E.perDay) + ' on a normal day', rows: [['A week', E.perDay * 7], ['A month, with bills', E.month]], p: ['From ' + E.days + ' days of payments. Left out: ' + money0(E.sum.trip) + ' of trips and ' + money0(E.sum.once) + ' of one-offs.', 'If something is on the wrong side, change it under "What\'s normal for you" below.']}; }]);
