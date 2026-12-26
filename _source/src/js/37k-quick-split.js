// ============================================================
// v82: add a payment in one line, and split one across categories.
// ============================================================
const Q_DAYS = ['sun','mon','tue','wed','thu','fri','sat'], Q_MONTHS = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
// "12.50 tesco yesterday", "+420 payday fri", "$20 claude 12 dec #subs @cash"
function parseQuick(text){
  let s = ' ' + String(text || '').trim() + ' ';
  const out = {dir: 'out', date: todayYMD(), amount: 0, desc: '', cat: null, acct: null, memo: ''};
  const today = parseYMD(todayYMD());
  const cut = m=>{ s = s.replace(m[0], ' '); };
  let m;
  if((m = s.match(/\s#([\w&-]+)/))){ const k = m[1].toLowerCase(); const c = cats.find(c=> !c.hidden && c.name.toLowerCase().replace(/\s+/g,'').startsWith(k)); if(c){ out.cat = c.id; cut(m); } }
  if((m = s.match(/\s@([\w-]+)/))){ const k = m[1].toLowerCase(); const a = accts.find(a=> a.name.toLowerCase().replace(/\s+/g,'').includes(k)); if(a){ out.acct = a.id; cut(m); } }
  if((m = s.match(/\s(today|yesterday)(?=\s)/i))){ if(/yest/i.test(m[1])) out.date = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)); cut(m); }
  else if((m = s.match(/\s(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?=\s)/i)) || (m = s.match(/\s(?:on\s+)?(\d{1,2})\/(\d{1,2})(?=\s)/))){
    const mo = isNaN(m[2]) ? Q_MONTHS.indexOf(m[2].toLowerCase().slice(0,3)) : Number(m[2]) - 1, d = Number(m[1]);
    if(mo >= 0 && mo < 12 && d >= 1 && d <= 31){ let dt = new Date(today.getFullYear(), mo, d); if(dt > today) dt = new Date(today.getFullYear() - 1, mo, d); out.date = ymd(dt); cut(m); }
  }
  else if((m = s.match(/\s(?:on\s+|last\s+)?(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rs|rsday|urday)?(?=\s)/i))){
    const back = (today.getDay() - Q_DAYS.indexOf(m[1].toLowerCase()) + 7) % 7;
    out.date = ymd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back)); cut(m);
  }
  if((m = s.match(/\s([+-])?\s?([£$€])?\s?(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(usd|dollars?))?(?=\s)/i))){
    let n = Number(m[3].replace(/,/g, ''));
    if(m[1] === '+') out.dir = 'in';
    if((m[2] === '$' || m[4]) && curCode() !== 'USD'){
      const c = fxCached();                       // pounds for one dollar
      if(c && curCode() === 'GBP'){ out.memo = '$' + n.toFixed(2); n = n * c.rate; } else out.dollars = true;
    }
    out.amount = Math.round(n * 100) / 100; cut(m);
  }
  if(/\s(got|received|refund|paid me)\s/i.test(s)) out.dir = 'in';
  out.desc = s.replace(/\s(got|received|spent|paid|at|for)\s/gi, ' ').replace(/\s+/g, ' ').trim();
  if(out.desc) out.desc = out.desc.charAt(0).toUpperCase() + out.desc.slice(1);
  if(!out.cat && out.desc) out.cat = guessCategory(out.desc, out.dir);
  if(out.cat && (catKind(out.cat) === 'income') !== (out.dir === 'in') && catKind(out.cat) !== 'transfer') out.cat = null;
  return out;
}
(function(){
  const q = l2$('t-quick'), wrap = l2$('t-quick-wrap');
  const fill = ()=>{
    const p = parseQuick(q.value);
    l2$('t-quick-go').hidden = !(p.amount > 0);
    if(!q.value.trim()) return;
    setDir(p.dir);
    l2$('t-amount').value = p.amount || '';
    l2$('t-desc').value = p.desc;
    l2$('t-date').value = p.date;
    if(p.acct) l2$('t-acct').value = p.acct;
    l2$('t-cat').value = p.cat && [...l2$('t-cat').options].some(o=> o.value === p.cat) ? p.cat : '';
    if(p.memo) l2$('t-memo').value = p.memo;
    updateMemoLabel();
  };
  q.addEventListener('input', fill);
  q.addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); fill(); l2$('t-save').click(); } });
  l2$('t-quick-more').innerHTML = [['l2-import','Import a statement'],['tq-recur','Bill'],['tq-acct','Account'],['tq-asset','Asset']]
    .map(([id, t])=> '<button id="' + id + '">' + t + '</button>').join('');
  const go = (id, fn)=>{ l2$(id).onclick = ()=>{ buzz(); closeSheet('txn-backdrop'); setTimeout(fn, 180); }; };
  go('l2-import', ()=> l2$('act-import').click()); go('tq-recur', ()=> openRecur(null)); go('tq-acct', ()=> openAcctEdit(null)); go('tq-asset', ()=> l2$('add-asset-btn').click());
  const base = openTxn;
  openTxn = function(id){
    if(!id && !accts.length){ openSheet('add-backdrop'); return; }
    base(id);
    wrap.hidden = !!id; q.value = ''; l2$('t-quick-go').hidden = true;
    if(!id && document.body.classList.contains('pc')) setTimeout(()=> q.focus(), 60);
    renderSplitLine(id);
    const ins = document.querySelector('#l2-txhead .l2-tx-ins, #l2-txhead .l2-tx-name'), t = id && txns.find(x=> x.id === id);
    if(ins && t && t.dir !== 'transfer' && shopKey(t)){
      const b = document.createElement('button'); b.className = 'l2-tx-shop'; b.textContent = 'Everything at ' + l2Short(t) + ' →';
      b.onclick = ()=>{ closeSheet('txn-backdrop'); setTimeout(()=> openShop(shopKey(t)), 180); };
      l2$('l2-txhead').appendChild(b);
    }
  };
})();

// ---------- splitting ----------
// Each part is a real transaction, so every total, budget and balance is right
// with no special cases. The first part keeps the original id and remembers the
// full amount (splitTotal); the others point back at it (splitOf).
const splitRoot = t => t && (t.splitOf ? txns.find(x=> x.id === t.splitOf) : t.splitTotal ? t : null);
const splitParts = r => r ? txns.filter(x=> x.id === r.id || x.splitOf === r.id) : [];
let spId = null, spRows = [];
function renderSplitLine(id){
  const box = l2$('t-split'), t = id && txns.find(x=> x.id === id);
  const root = splitRoot(t);
  const can = t && t.dir === 'out' && t.cat !== 'invested' && !t.auto && !(pairing().off[t.id] > 0);
  box.hidden = !(root || can);
  if(box.hidden){ box.innerHTML = ''; return; }
  if(root){
    const ps = splitParts(root);
    box.innerHTML = '<div class="sp-line"><div><b>Part of ' + money(root.splitTotal) + '</b><span>' + ps.map(p=> esc(catById(p.cat).name) + ' ' + money(p.amount)).join(' · ') + '</span></div><button id="sp-join">Join back</button></div>';
    l2$('sp-join').onclick = ()=>{
      snapshot('Join a split payment');
      const sum = Math.round(ps.reduce((s,p)=> s + p.amount, 0) * 100) / 100;
      txns = txns.filter(x=> x.splitOf !== root.id).map(x=>{ if(x.id !== root.id) return x; const n = {...x, amount: sum}; delete n.splitTotal; return n; });
      save(K.txns, txns); closeSheet('txn-backdrop'); render(); showToast('Back to one payment of <b>' + money(sum) + '</b>');
    };
  } else {
    box.innerHTML = '<button class="sp-open" id="sp-open"><b>Split this payment</b><span>Part groceries, part something else</span></button>';
    l2$('sp-open').onclick = ()=>{ closeSheet('txn-backdrop'); setTimeout(()=> openSplit(t.id), 180); };
  }
}
function openSplit(id){
  const t = txns.find(x=> x.id === id); if(!t) return;
  spId = id;
  spRows = [{amount: t.amount, cat: t.cat || '', memo: t.memo || ''}, {amount: '', cat: '', memo: ''}];
  l2$('sp-note').textContent = l2Short(t) + ', ' + money(t.amount);
  paintSplit(); openSheet('split-backdrop');
}
function paintSplit(){
  const list = cats.filter(c=> !c.hidden && c.kind === 'spend');
  l2$('sp-rows').innerHTML = spRows.map((r, i)=>
    '<div class="sp-row"><label class="sp-amt"><i>' + esc(curSym()) + '</i><input type="number" inputmode="decimal" step="0.01" data-spa="' + i + '" value="' + r.amount + '" aria-label="Amount of part ' + (i+1) + '"' + (i === 0 ? ' readonly' : '') + '></label>' +
    '<select data-spc="' + i + '" aria-label="Category of part ' + (i+1) + '"><option value="">Category</option>' + list.map(c=> '<option value="' + esc(c.id) + '"' + (c.id === r.cat ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' +
    '<input type="text" data-spm="' + i + '" value="' + esc(r.memo) + '" placeholder="Note" maxlength="80" aria-label="Note for part ' + (i+1) + '"></div>').join('');
  l2$('sp-rows').querySelectorAll('[data-spa]').forEach(el=> el.oninput = ()=>{ spRows[el.dataset.spa].amount = el.value; sumSplit(); });
  l2$('sp-rows').querySelectorAll('[data-spc]').forEach(el=> el.onchange = ()=>{ spRows[el.dataset.spc].cat = el.value; });
  l2$('sp-rows').querySelectorAll('[data-spm]').forEach(el=> el.oninput = ()=>{ spRows[el.dataset.spm].memo = el.value; });
  sumSplit();
}
// The first part is always whatever is left, so the parts can't miss the total.
function sumSplit(){
  const t = txns.find(x=> x.id === spId); if(!t) return 0;
  const rest = Math.round((t.amount - spRows.slice(1).reduce((s,r)=> s + Math.abs(Number(r.amount) || 0), 0)) * 100) / 100;
  spRows[0].amount = rest;
  const el = l2$('sp-rows').querySelector('[data-spa="0"]'); if(el) el.value = rest.toFixed(2);
  const ok = rest > 0 && spRows.slice(1).some(r=> Number(r.amount) > 0);
  l2$('sp-left').textContent = rest <= 0 ? 'The parts add up to more than ' + money(t.amount) : 'Adds up to ' + money(t.amount);
  l2$('sp-left').classList.toggle('bad', rest <= 0);
  l2$('sp-save').disabled = !ok;
  return ok;
}
l2$('sp-add').onclick = ()=>{ spRows.push({amount: '', cat: '', memo: ''}); paintSplit(); };
l2$('sp-save').onclick = ()=>{
  const t = txns.find(x=> x.id === spId); if(!t || !sumSplit()) return;
  const rows = spRows.filter((r, i)=> i === 0 || Number(r.amount) > 0);
  const vague = rows.find(r=> noteCat(r.cat) && !String(r.memo).trim());
  if(vague){ l2$('sp-left').textContent = catById(vague.cat).name + ' needs a short note'; l2$('sp-left').classList.add('bad'); return; }
  snapshot('Split ' + l2Short(t));
  const part = r => ({amount: Math.round(Math.abs(Number(r.amount)) * 100) / 100, cat: r.cat || null, memo: String(r.memo).trim() || undefined});
  const extra = rows.slice(1).map(r=>{ const n = {...t, ...part(r), id: uid(), splitOf: t.id}; delete n.splitTotal; return n; });
  txns = txns.map(x=> x.id === t.id ? {...x, ...part(rows[0]), splitTotal: t.splitTotal || t.amount} : x).concat(extra);
  save(K.txns, txns); sfx('pencil'); buzz(); closeSheet('split-backdrop'); render();
  showToast('Split into <b>' + rows.length + ' parts</b>');
};
