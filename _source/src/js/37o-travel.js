// ============================================================
// v83: Travel. Trips paid for before the category existed are sitting in other
// ones. This finds them, shows the list, and files only what is ticked.
// Only the category changes: no amount, date, note or balance is touched.
// ============================================================
const TRAVEL_NOTE = /\b(trip|flights?|holiday|hotel|hostel|accomm?odation|airbnb|travel)\b/i;
const TRAVEL_SHOP = /\b(hotel|hostel|airbnb|booking\.com|airlines?|airways|ryanair|easyjet|loganair|safetywing|marriott|hilton|travelodge|premier inn|expedia|skyscanner)\b/i;
const travelCat = ()=> (cats.find(c=> c.id === 'travel') || cats.find(c=> c.kind === 'spend' && /^travel/i.test(String(c.name || '').trim())) || {}).id;
function travelFind(){
  const to = travelCat(); if(!to) return [];
  const pool = txns.filter(t=> t.dir === 'out' && t.cat && t.cat !== to && t.cat !== 'invested');
  const sure = pool.filter(t=> TRAVEL_NOTE.test(t.memo || '') || TRAVEL_SHOP.test(l2Short(t))), ids = new Set(sure.map(t=> t.id));
  // "South America trip" also means the payment noted "second half of South America"
  const places = sure.map(t=> (String(t.memo || '').match(/([a-z]{4,} [a-z]{4,}) (?:trip|holiday)\b/i) || [])[1]).filter(Boolean).map(s=> s.toLowerCase());
  pool.forEach(t=>{ if(!ids.has(t.id) && places.some(p=> String(t.memo || '').toLowerCase().includes(p))){ sure.push(t); ids.add(t.id); } });
  // Two or more words in common with a travel note: shown, but left for you to tick
  const words = s => new Set(String(s || '').toLowerCase().match(/[a-z]{4,}/g) || []), known = sure.map(t=> words(t.memo));
  const maybe = pool.filter(t=> !ids.has(t.id) && t.memo && known.some(k=> [...words(t.memo)].filter(w=> k.has(w)).length >= 2));
  return sure.map(t=> ({t, on: true})).concat(maybe.map(t=> ({t, on: false}))).sort((a,b)=> b.t.amount - a.t.amount);
}
let tvRows = [];
function openTravel(){
  tvRows = travelFind();
  if(!tvRows.length){ showToast('Nothing else looks like travel'); return; }
  l2$('travel-body').innerHTML = '<h2>Move to Travel</h2><div class="tv-sum"><b class="fig" id="tv-amt"></b><span id="tv-n"></span></div><div id="tv-list">' +
    tvRows.map((r, i)=> '<label class="tv-row"><input type="checkbox" data-tv="' + i + '"' + (r.on ? ' checked' : '') + '><span><b>' + esc(r.t.memo || l2Short(r.t)) + '</b><small>' + esc((r.t.memo ? niceName(l2Short(r.t)) + ' · ' : '') + parseYMD(r.t.date).toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ' · in ' + catById(r.t.cat).name) + '</small></span><em class="fig">' + money(r.t.amount) + '</em></label>').join('') +
    '</div><button class="btn" id="tv-go" style="margin-top:16px;">Move to Travel</button><button class="btn ghost" id="tv-no">Leave them where they are</button>';
  const sum = ()=>{ const on = tvRows.filter(r=> r.on); l2$('tv-amt').textContent = money0(on.reduce((s,r)=> s + r.t.amount, 0)); l2$('tv-n').textContent = 'from ' + on.length + ' payment' + (on.length === 1 ? '' : 's'); l2$('tv-go').disabled = !on.length; };
  l2$('tv-list').onchange = e=>{ tvRows[e.target.dataset.tv].on = e.target.checked; sum(); }; sum();
  l2$('tv-go').onclick = travelMove;
  l2$('tv-no').onclick = ()=>{ settings.travelAsked = true; save(K.settings, settings); closeSheet('travel-backdrop'); render(); };
  openSheet('travel-backdrop');
}
function travelMove(){
  const to = travelCat(), on = tvRows.filter(r=> r.on).map(r=> r.t), ids = new Set(on.map(t=> t.id)); if(!to || !on.length) return;
  snapshot('Move ' + on.length + ' to Travel');
  const was = new Map(txns.filter(t=> ids.has(t.id)).map(t=> [t.id, t.cat])), oldRules = rules.map(r=> ({...r}));
  txns = txns.map(t=> ids.has(t.id) ? {...t, cat: to} : t);
  // A hotel or airline you had filed elsewhere goes to Travel next time too. People never do.
  const shops = on.filter(t=> TRAVEL_SHOP.test(l2Short(t))).map(t=> String(t.desc || '').toLowerCase());
  rules = rules.map(r=> r.cat !== to && r.match && shops.some(d=> d.includes(String(r.match).toLowerCase())) ? {...r, cat: to} : r);
  settings.travelAsked = true;
  save(K.txns, txns); save(K.rules, rules); save(K.settings, settings); sfx('pencil'); buzz(); closeSheet('travel-backdrop'); render();
  showToast('<b>' + on.length + '</b> moved to <b>Travel</b>', ()=>{ txns = txns.map(t=> was.has(t.id) ? {...t, cat: was.get(t.id)} : t); rules = oldRules; save(K.txns, txns); save(K.rules, rules); render(); });
}
const travelUpNext = l2UpNext;
l2UpNext = function(){
  travelUpNext();
  const box = l2$('l2-next'); if(!box || settings.travelAsked) return;
  const n = travelFind().filter(r=> r.on).length; if(!n) return;
  let m = box.querySelector('.l2-minis');
  if(!m){ const c = box.querySelector('.l2-next'), p = c.querySelector('p'), k = c.querySelector('.l2-k'); if(p) p.remove(); if(k) k.textContent = 'Waiting for you'; m = document.createElement('div'); m.className = 'l2-minis'; c.appendChild(m); }
  const b = document.createElement('button'); b.className = 'l2-mini-chip near'; b.id = 'l2-next-travel'; b.textContent = n + ' look' + (n === 1 ? 's' : '') + ' like travel';
  b.onclick = ()=>{ buzz(); openTravel(); }; m.insertBefore(b, m.firstChild);
};
