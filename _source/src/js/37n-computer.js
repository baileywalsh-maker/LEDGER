// ============================================================
// v82: the computer layout, and the frame both layouts share.
// 1000px and wider gets a sidebar, two-column pages, a full transactions table,
// Ctrl+K, keyboard shortcuts, and drop-a-file import. Nothing is built twice:
// the phone's own cards are placed in two columns and put back when it narrows.
// ============================================================
const PC_MQ = window.matchMedia ? window.matchMedia('(min-width: 1000px)') : {matches: false, addEventListener(){}};
const isPC = ()=> document.body.classList.contains('pc');
const PC_IC = {
  txns:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  plan:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 15l2.500 2.500L16 13"/></svg>',
  year:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 20v-7M12 20V5M19 20v-10"/></svg>',
  more:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  find:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.800-3.800"/></svg>'
};
const PC_NAV = [['home','Home',L2_ICON.home],['txns','Transactions',PC_IC.txns],['spend','Spending',L2_ICON.spend],['plan','Plan',PC_IC.plan],['advisor','Accountant',AC_ICON],['assets','Assets',L2_ICON.assets],['year','Year',PC_IC.year]];
const MODKEY = /Mac|iPhone|iPad/.test(navigator.platform || '') ? '⌘' : 'Ctrl ';

// ---------- the frame ----------
(function(){
  // phone: Plan takes the last tab; Import now lives behind the gold +
  const imp = document.querySelector('#l2-tabs #l2-import');
  if(imp) imp.outerHTML = '<button class="l2-tab" data-l2v="plan">' + PC_IC.plan + '<span>Plan</span></button>';
  const pl = document.querySelector('#l2-tabs [data-l2v="plan"]'), as = document.querySelector('#l2-tabs [data-l2v="assets"]');
  if(pl){ pl.onclick = ()=>{ buzz(); switchView('plan'); }; as.parentNode.insertBefore(pl, as); }
  l2$('l2-add').onclick = ()=>{ buzz(); openTxn(null); };

  const side = document.createElement('aside'); side.id = 'pc-side'; side.className = 'pc-side';
  side.innerHTML = '<div class="pc-brand"><svg width="30" height="30" viewBox="300 230 420 580" aria-hidden="true"><path d="M372 270h96v330h196v88H372z" fill="#eef0f3"/><rect x="372" y="742" width="292" height="26" rx="13" fill="#d9b44a"/></svg><b>Ledger</b></div>' +
    '<button class="pc-find" id="pc-find">' + PC_IC.find + '<span>Find or add</span><kbd>' + MODKEY + 'K</kbd></button>' +
    '<nav>' + PC_NAV.map(([v, t, ic])=> '<button data-pcv="' + v + '">' + ic + '<span>' + t + '</span></button>').join('') + '</nav>' +
    '<button class="pc-add" id="pc-add">' + L2_ICON.plus + '<span>Add</span><kbd>N</kbd></button><button class="pc-imp" id="pc-imp">' + L2_ICON.imp + '<span>Import</span></button>' +
    '<div class="pc-foot"><button data-pcv="more">' + PC_IC.more + '<span>Settings</span></button><button class="pc-link" id="pc-link"></button></div>';
  document.body.insertBefore(side, document.body.firstChild);
  side.querySelectorAll('[data-pcv]').forEach(b=> b.onclick = ()=>{ if(b.dataset.pcv === 'spend') dayFilter = null; switchView(b.dataset.pcv); });
  l2$('pc-find').onclick = ()=> openPal(''); l2$('pc-add').onclick = ()=> openTxn(null); l2$('pc-imp').onclick = ()=> l2$('act-import').click();
  l2$('pc-link').onclick = ()=>{ if(linkReady()) syncNow({manual: true}); else openSheet('set-data-backdrop'); };
  // Year from Spending on the phone
  l2$('month-seg').insertAdjacentHTML('beforeend', '<button id="m-year">Year</button>');
  l2$('m-year').onclick = ()=>{ yearShown = Number(spendMonth.slice(0,4)); switchView('year'); };
})();

const pcHead = l2Head;
l2Head = function(){
  pcHead();
  const v = currentView, T = {plan: ['What\'s ahead', 'Plan'], year: ['The whole picture', String(yearShown)], advisor: ['Your money, straight', 'Accountant'], txns: ['Everything', 'Transactions']}[v];
  if(T){ l2$('l2-kick').textContent = T[0]; l2$('l2-title').textContent = T[1]; if(l2$('l2-mini')) l2$('l2-mini').textContent = T[1]; }
  document.querySelectorAll('#l2-tabs [data-l2v]').forEach(b=> b.classList.toggle('on', b.dataset.l2v === v || (v === 'year' && b.dataset.l2v === 'spend') || (v === 'advisor' && b.dataset.l2v === 'home')));
  document.querySelectorAll('[data-pcv]').forEach(b=>{ const on = b.dataset.pcv === v; b.classList.toggle('on', on); if(on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.body.dataset.view = v;
};

// ---------- two columns ----------
const PC_SIDE = {
  home: ['#l2-next-sec', '#ac-card', '#payday', '#freedom', '#pots-sec', '[data-foldh="accts"]', '[data-fold="accts"]', '[data-foldh="due"]', '[data-fold="due"]', '#pc-bud'],
  spend: ['#s-uncat', '#s-cmp', '#s-cal', '#spend-cats-rule', '#cat-breakdown'],
  assets: ['#l2-where-sec', '#hv-rule', '#hv-head', '#hv-split'],
  plan: ['#pl-afford', '#pl-trips', '#pl-bud', '#pl-pots'],
  advisor: ['#ac-sense', '#ac-steps', '#ac-me']
};
const PC_MAIN = {   // what leads the wide column, in order; the rest follows as on the phone
  home: ['.hero', '#l2-week-sec', '#hm-fore'], spend: ['#month-seg', '.l2-spendcard', '#l2-pace-sec']
};
function pcTagNodes(){
  const cr = l2$('spend-cats-edit'); if(cr) cr.parentElement.id = 'spend-cats-rule';
  const wh = l2$('l2-where'); if(wh) wh.parentElement.id = 'l2-where-sec';
  const av = l2$('a-value'); if(av && !l2$('hv-head')){ const h = av.parentElement; h.id = 'hv-head'; h.previousElementSibling.id = 'hv-rule'; h.nextElementSibling.id = 'hv-split'; }
}
function pcArrange(){
  pcTagNodes();
  Object.keys(PC_SIDE).forEach(v=>{
    const box = l2$('view-' + v); if(!box) return;
    let main = box.querySelector(':scope > .pc-main'), side = box.querySelector(':scope > .pc-col');
    if(isPC()){
      if(!main){ main = document.createElement('div'); main.className = 'pc-main'; side = document.createElement('div'); side.className = 'pc-col';
        [...box.children].forEach((c, i)=>{ c.__o = i; }); box.appendChild(main); box.appendChild(side); }
      [...box.children].forEach(c=>{ if(c === main || c === side) return; if(c.__o === undefined) c.__o = 900; main.appendChild(c); });
      const want = PC_SIDE[v].map(s=> box.querySelector(s)).filter(Boolean);
      want.forEach((c, i)=>{ if(c.__o === undefined){ const p = c.previousElementSibling; c.__o = p && p.__o !== undefined ? p.__o + .5 : 900; } });
      // anything drawn next to a card that lives on the right belongs in the main column
      [...side.children].filter(c=> !want.includes(c)).reverse().forEach(c=>{ if(c.__o === undefined || c.__o === 900) c.__o = .5; main.insertBefore(c, main.children[1] || null); });
      if(want.some((c, i)=> side.children[i] !== c)) want.forEach(c=> side.appendChild(c));
      const lead = (PC_MAIN[v] || []).map(s=> box.querySelector(s)).filter(Boolean);
      if(lead.some((c, i)=> main.children[i] !== c)) lead.reverse().forEach(c=> main.insertBefore(c, main.firstChild));
    } else if(main){
      const all = [main, side].flatMap(w=>{ let last = -1; return [...w.children].map(c=>{ if(c.__o === undefined) c.__o = last + .5; last = c.__o; return c; }); });
      all.sort((a,b)=> a.__o - b.__o).forEach(c=> box.appendChild(c)); main.remove(); side.remove();
    }
  });
}

// ---------- Home on the computer: the line, the forecast, budgets ----------
let nwRange = 90;
function pcHome(){
  const hero = document.querySelector('#view-home .hero'); if(!hero) return;
  if(!l2$('pc-nw')){
    hero.insertAdjacentHTML('beforeend', '<div class="pc-only pc-nw"><div class="pc-rng" id="pc-rng" role="group" aria-label="Range">' + [[30,'1M'],[90,'3M'],[365,'1Y'],[0,'All']].map(([n, t])=> '<button data-rng="' + n + '">' + t + '</button>').join('') + '</div><div id="pc-nw"></div></div>');
    l2$('pc-rng').onclick = e=>{ e.stopPropagation(); const b = e.target.closest('[data-rng]'); if(b){ nwRange = Number(b.dataset.rng); render(); } };
    l2$('pc-nw').onclick = e=> e.stopPropagation();
    l2$('freedom').insertAdjacentHTML('afterend', '<div class="l2-sec" id="hm-fore"><div class="l2-sh"><h2>Next 60 days</h2><button class="rule-link" id="hm-fore-go">Open plan</button></div><div class="card pad"><p class="hm-say" id="hm-say"></p><div id="hm-chart"></div></div></div>');
    l2$('hm-fore-go').onclick = ()=> switchView('plan');
    l2$('freedom').insertAdjacentHTML('beforebegin', '<div class="pc-only" id="pc-bud"></div>');
  }
  const f = forecast(); l2$('hm-fore').hidden = !f;
  if(f){ const s = foreSay(f); l2$('hm-say').className = 'hm-say ' + s.tone; l2$('hm-say').innerHTML = '<b>' + s.t + '</b> ' + s.s; foreChart(l2$('hm-chart'), isPC() ? 190 : 130); }
  if(!isPC()) return;
  l2$('pc-rng').querySelectorAll('button').forEach(b=> b.classList.toggle('on', Number(b.dataset.rng) === nwRange));
  const t0 = parseYMD(todayYMD()), first = netWorthStart(), all = first ? Math.max(14, Math.round((t0 - parseYMD(typeof first === 'string' ? first : ymd(first))) / 864e5)) : 90, span = Math.min(nwRange || all, Math.max(all, 14)), n = Math.min(60, span);
  const pts = []; for(let i = n; i >= 0; i--){ const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - Math.round(i * span / n)); pts.push({v: netWorthAt(ymd(d)), x: d.toLocaleDateString('en-GB', span > 300 ? {month:'short', year:'2-digit'} : {day:'numeric', month:'short'}), tx: d.toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'})}); }
  lineChart(l2$('pc-nw'), {pts, h: 230, fmt: money0, label: 'Net position over time'});
  const rows = budgetRows().slice(0, 4), b = l2$('pc-bud');
  b.innerHTML = rows.length ? '<div class="rule">Budgets <button class="rule-link" id="pc-bud-go">All</button></div><div class="card pad bg-list">' + budgetHTML(rows) + '</div>' : '';
  if(rows.length){ wireBudgets(b); l2$('pc-bud-go').onclick = ()=> switchView('plan'); }
}

// ---------- the transactions table ----------
const TX = {q: '', per: 'all', cat: '', acct: '', dir: '', sort: 'date', desc: true, n: 150, sel: new Set(), anchor: null};
const TX_PER = [['all','All time'],['month','This month'],['last','Last month'],['90','Last 3 months'],['year','This year'],['unsorted','To sort']];
function txRows(){
  const now = new Date(), mk = monthKey(now), lm = prevMonthKey(mk), d90 = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90)), q = TX.q.trim().toLowerCase();
  const num = /^[<>]?\d+(\.\d+)?$/.test(q) ? q : '';
  const r = txns.filter(t=>{
    if(TX.per === 'month' && t.date.slice(0,7) !== mk) return false;
    if(TX.per === 'last' && t.date.slice(0,7) !== lm) return false;
    if(TX.per === '90' && t.date < d90) return false;
    if(TX.per === 'year' && t.date.slice(0,4) !== mk.slice(0,4)) return false;
    if(TX.per === 'unsorted' && !needsAttention(t)) return false;
    if(TX.cat && (t.cat || '__none') !== TX.cat) return false;
    if(TX.acct && t.acct !== TX.acct && t.toAcct !== TX.acct) return false;
    if(TX.dir && t.dir !== TX.dir) return false;
    if(!q) return true;
    if(num[0] === '>') return t.amount > Number(num.slice(1)); if(num[0] === '<') return t.amount < Number(num.slice(1));
    return matchTxn(t, q, !!num);
  });
  const key = {date: t=> t.date + (t.id || ''), desc: t=> l2Short(t).toLowerCase(), cat: t=> t.cat ? catById(t.cat).name : '~', acct: t=> acctById(t.acct).name, amount: t=> t.dir === 'in' ? t.amount : -t.amount}[TX.sort];
  return r.sort((a,b)=>{ const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (TX.desc ? -1 : 1); });
}
function renderTxns(){
  const box = l2$('view-txns');
  if(!l2$('tx-table')){
    box.innerHTML = '<div class="tx-bar"><label class="tx-q">' + PC_IC.find + '<input id="tx-q" type="search" placeholder="Shop, note, amount, or >50" autocomplete="off" spellcheck="false" aria-label="Search transactions"></label><select id="tx-per" aria-label="When"></select><select id="tx-cat" aria-label="Category"></select><select id="tx-acct" aria-label="Account"></select><select id="tx-dir" aria-label="Type"><option value="">In and out</option><option value="out">Spent</option><option value="in">Came in</option><option value="transfer">Moved</option></select></div>' +
      '<div class="tx-sum" id="tx-sum"></div><div class="card tx-card"><table class="tx-table" id="tx-table"><thead><tr><th class="ck"><input type="checkbox" id="tx-all" aria-label="Select all shown"></th>' + [['date','Date'],['desc','What'],['cat','Category'],['acct','Account'],['amount','Amount']].map(([k, t])=> '<th data-sort="' + k + '" class="' + k + '"><button>' + t + '<i></i></button></th>').join('') + '</tr></thead><tbody id="tx-body"></tbody></table></div>' +
      '<div class="tx-bulk" id="tx-bulk" hidden></div>';
    let tm; l2$('tx-q').oninput = e=>{ clearTimeout(tm); const v = e.target.value; tm = setTimeout(()=>{ TX.q = v; TX.n = 150; TX.sel.clear(); paintTx(); }, 120); };
    [['tx-per','per'],['tx-cat','cat'],['tx-acct','acct'],['tx-dir','dir']].forEach(([id, k])=> l2$(id).onchange = e=>{ TX[k] = e.target.value; TX.n = 150; TX.sel.clear(); paintTx(); });
    box.querySelectorAll('[data-sort]').forEach(h=> h.querySelector('button').onclick = ()=>{ const k = h.dataset.sort; if(TX.sort === k) TX.desc = !TX.desc; else { TX.sort = k; TX.desc = k === 'date'; } paintTx(); });
    l2$('tx-all').onchange = e=>{ const r = txRows().slice(0, TX.n); TX.sel = new Set(e.target.checked ? r.map(t=> t.id) : []); paintTx(); };
    l2$('tx-body').addEventListener('click', e=>{
      const tr = e.target.closest('[data-tx]'); if(!tr) return; const id = tr.dataset.tx;
      const cb = e.target.closest('.ck');
      if(cb){ const ids = [...l2$('tx-body').querySelectorAll('[data-tx]')].map(x=> x.dataset.tx), on = !TX.sel.has(id);
        if(e.shiftKey && TX.anchor && ids.includes(TX.anchor)){ const [a, b] = [ids.indexOf(TX.anchor), ids.indexOf(id)].sort((x,y)=> x - y); ids.slice(a, b + 1).forEach(x=> on ? TX.sel.add(x) : TX.sel.delete(x)); }
        else if(on) TX.sel.add(id); else TX.sel.delete(id);
        TX.anchor = id; paintTx(); return; }
      if(e.target.closest('.tx-c')){ const r = e.target.closest('.tx-c').getBoundingClientRect(); l2QuickCat(id, r.left, r.bottom); const pop = l2$('l2-qc'); if(pop && !pop.hidden) pcPlace(pop, r); return; }
      openTxn(id);
    });
    window.addEventListener('scroll', ()=>{ if(currentView === 'txns' && window.innerHeight + window.scrollY > document.body.scrollHeight - 700 && TX.n < txRows().length){ TX.n += 200; paintTx(); } }, {passive: true});
  }
  const opt = (v, t, s)=> '<option value="' + esc(v) + '"' + (v === s ? ' selected' : '') + '>' + esc(t) + '</option>';
  l2$('tx-per').innerHTML = TX_PER.map(([v, t])=> opt(v, t, TX.per)).join('');
  l2$('tx-cat').innerHTML = opt('', 'Every category', TX.cat) + opt('__none', 'Unsorted', TX.cat) + cats.map(c=> opt(c.id, c.name, TX.cat)).join('');
  l2$('tx-acct').innerHTML = opt('', 'Every account', TX.acct) + accts.map(a=> opt(a.id, a.name, TX.acct)).join('');
  l2$('tx-dir').value = TX.dir;
  if(l2$('tx-q').value !== TX.q && document.activeElement !== l2$('tx-q')) l2$('tx-q').value = TX.q;
  paintTx();
}
function paintTx(){
  const r = txRows(), T = totalsOf(r, '', ''), have = new Set(txns.map(t=> t.id)); TX.sel.forEach(id=>{ if(!have.has(id)) TX.sel.delete(id); });
  const yr = todayYMD().slice(0,4);
  l2$('tx-sum').innerHTML = '<span><b class="fig">' + r.length.toLocaleString('en-GB') + '</b> transaction' + (r.length === 1 ? '' : 's') + '</span><span>Out <b class="fig">' + money(T.out) + '</b></span><span>In <b class="fig">' + money(T.inn) + '</b></span>' + (TX.q || TX.cat || TX.acct || TX.dir || TX.per !== 'all' ? '<button class="rule-link" id="tx-clear">Clear filters</button>' : '');
  const cl = l2$('tx-clear'); if(cl) cl.onclick = ()=>{ Object.assign(TX, {q: '', per: 'all', cat: '', acct: '', dir: ''}); l2$('tx-q').value = ''; renderTxns(); };
  document.querySelectorAll('#tx-table [data-sort]').forEach(h=>{ const on = h.dataset.sort === TX.sort; h.classList.toggle('on', on); h.setAttribute('aria-sort', on ? (TX.desc ? 'descending' : 'ascending') : 'none'); h.querySelector('i').textContent = on ? (TX.desc ? '↓' : '↑') : ''; });
  l2$('tx-body').innerHTML = r.slice(0, TX.n).map(t=>{
    const c = t.cat ? catById(t.cat) : null, bad = needsAttention(t), back = pairing().off[t.id] || 0;
    return '<tr data-tx="' + esc(t.id) + '" class="' + (TX.sel.has(t.id) ? 'sel' : '') + '"><td class="ck"><input type="checkbox" tabindex="-1"' + (TX.sel.has(t.id) ? ' checked' : '') + ' aria-label="Select ' + esc(l2Short(t)) + '"></td><td class="date">' + parseYMD(t.date).toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short', year: t.date.slice(0,4) === yr ? undefined : '2-digit'}) + '</td>' +
      '<td class="desc"><div>' + l2Mono(l2Short(t), l2TxnColour(t)) + '<span><b>' + esc(l2Short(t)) + '</b>' + (t.memo || t.splitOf || t.splitTotal ? '<small>' + esc([t.memo, t.splitOf || t.splitTotal ? 'split' : ''].filter(Boolean).join(' · ')) + '</small>' : '') + '</span></div></td>' +
      '<td class="cat">' + (t.dir === 'transfer' ? '<span class="tx-mv">Moved</span>' : '<button class="tx-c' + (bad ? ' bad' : '') + '"><i style="background:' + esc(c ? c.colour || '#8a919c' : 'transparent') + '"></i>' + esc(c ? c.name : 'Sort') + '</button>') + '</td>' +
      '<td class="acct">' + esc(acctById(t.acct).name + (t.toAcct ? ' → ' + acctById(t.toAcct).name : '')) + '</td><td class="amount fig ' + t.dir + '">' + (t.dir === 'in' ? '+' : t.dir === 'out' ? '−' : '') + money(t.amount) + (back > .005 ? '<small>you paid ' + money(Math.max(0, t.amount - back)) + '</small>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="6" class="tx-none">Nothing matches. Try a shorter word or clear the filters.</td></tr>';
  const shown = r.slice(0, TX.n), all = l2$('tx-all'); all.checked = shown.length > 0 && shown.every(t=> TX.sel.has(t.id)); all.indeterminate = !all.checked && TX.sel.size > 0;
  paintBulk();
}
function paintBulk(){
  const b = l2$('tx-bulk'), L = txns.filter(t=> TX.sel.has(t.id)); b.hidden = !L.length; if(!L.length) return;
  const out = L.filter(t=> t.dir === 'out').reduce((s,t)=> s + t.amount, 0), inn = L.filter(t=> t.dir === 'in').reduce((s,t)=> s + t.amount, 0);
  b.innerHTML = '<b>' + L.length + ' picked</b><span class="fig">' + [out ? '−' + money(out) : '', inn ? '+' + money(inn) : ''].filter(Boolean).join('  ') + '</span><select id="tb-cat" aria-label="Category for the picked ones"><option value="">File under…</option>' + cats.filter(c=> !noteCat(c.id) && c.id !== 'invested').map(c=> '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('') + '</select><button id="tb-del" class="d">Delete</button><button id="tb-x">Done</button>';
  l2$('tb-x').onclick = ()=>{ TX.sel.clear(); paintTx(); };
  const back = before => ()=>{ const m = new Map(before.map(t=> [t.id, t])); txns = txns.map(t=> m.has(t.id) ? m.get(t.id) : t); before.forEach(t=>{ if(!txns.some(x=> x.id === t.id)) txns.push(t); }); save(K.txns, txns); render(); };
  l2$('tb-cat').onchange = e=>{
    const c = e.target.value; if(!c) return; const inc = catKind(c) === 'income';
    const ok = L.filter(t=> t.dir !== 'transfer' && !isMoved(t.cat) && (catKind(c) === 'transfer' || (t.dir === 'in') === inc)), ids = new Set(ok.map(t=> t.id)), before = ok.map(t=> ({...t}));
    if(!ok.length){ showToast('Those are the other way round: pick a category for ' + (inc ? 'money out' : 'money in')); e.target.value = ''; return; }
    snapshot('File ' + ok.length + ' under ' + catById(c).name); txns = txns.map(t=> ids.has(t.id) ? {...t, cat: c} : t); save(K.txns, txns); sfx('pencil'); TX.sel.clear(); render();
    showToast('<b>' + ok.length + '</b> filed under <b>' + esc(catById(c).name) + '</b>' + (ok.length < L.length ? ', ' + (L.length - ok.length) + ' left as they were' : ''), back(before));
  };
  l2$('tb-del').onclick = ()=>{
    if(!confirm('Delete ' + L.length + ' transaction' + (L.length === 1 ? '' : 's') + '? You can undo this from Settings.')) return;
    snapshot('Delete ' + L.length + ' transactions');
    L.forEach(t=>{ try{ ibForget(t.id); }catch(e){} txns = mbForget(txns.filter(x=> x.id !== t.id), t.id); }); save(K.txns, txns); TX.sel.clear(); render();
    showToast('Deleted <b>' + L.length + '</b>. Undo is in Settings');
  };
}
// Popovers open beside what you clicked, not along the bottom.
function pcPlace(pop, r){ if(!isPC()) return; const w = 340; pop.style.left = Math.min(window.innerWidth - w - 16, Math.max(16, r.left)) + 'px'; pop.style.right = 'auto'; pop.style.width = w + 'px'; const h = pop.offsetHeight; pop.style.bottom = 'auto'; pop.style.top = (r.bottom + h + 12 > window.innerHeight ? Math.max(12, r.top - h - 8) : r.bottom + 8) + 'px'; }

// ---------- find anything ----------
let palAt = 0, palList = [];
function palItems(q){
  const s = q.trim().toLowerCase(), out = [], hit = t => !s || t.toLowerCase().includes(s);
  const p = s ? parseQuick(q) : null;
  if(p && p.amount > 0 && p.desc && accts.length) out.push({k: 'Add', t: (p.dir === 'in' ? '+' : '−') + money(p.amount) + '  ' + p.desc, s: foreDay(parseYMD(p.date)) + (p.cat ? ' · ' + catById(p.cat).name : ''), ic: L2_ICON.plus, go: ()=>{ openTxn(null); l2$('t-quick').value = q; l2$('t-quick').dispatchEvent(new Event('input')); }});
  PC_NAV.concat([['more','Settings',PC_IC.more]]).forEach(([v, t, ic])=>{ if(hit(t)) out.push({k: 'Go to', t, ic, go: ()=> switchView(v)}); });
  [['Add a transaction', ()=> openTxn(null)], ['Import a statement', ()=> l2$('act-import').click()], ['Sunday check-in', ()=> openCheckin()], ['Sort transactions', ()=> openSort()], ['Balance check', ()=> l2$('open-check') && l2$('open-check').click()], ['Budgets', openBudgets], ['Find travel payments', openTravel], ['Add a bill', ()=> openRecur(null)], ['Dollar converter', openConverter], ['Hide or show figures', ()=> l2$('tb-eye').click()], ['Sync now', ()=> syncNow({manual: true})], ['Health check', openHealth], ['Keyboard shortcuts', palKeys]]
    .forEach(([t, go])=>{ if(s && hit(t)) out.push({k: 'Do', t, go}); });
  if(s.length > 3 && /\s/.test(s) && AC_ASK.some(([, re])=> re.test(' ' + s + ' '))) out.push({k: 'Ask', t: q.trim(), s: 'Ask the Accountant', ic: AC_ICON, go: ()=>{ switchView('advisor'); acRun(q.trim()); }});
  if(s.length > 1){
    cats.filter(c=> hit(c.name)).slice(0, 4).forEach(c=> out.push({k: 'Category', t: c.name, dot: c.colour, go: ()=>{ Object.assign(TX, {q: '', per: 'all', cat: c.id, acct: '', dir: ''}); switchView('txns'); }}));
    const seen = {}; (searchTxns(q) || []).forEach(t=>{ const k = shopKey(t); if(!k || seen[k] || t.dir === 'transfer') { if(seen[k]) seen[k].n++; return; } seen[k] = {k: 'Shop', t: l2Short(t), n: 1, mono: l2Mono(l2Short(t), l2TxnColour(t)), go: ()=> openShop(k)}; });
    Object.values(seen).slice(0, 5).forEach(x=> out.push(Object.assign(x, {s: x.n + ' payment' + (x.n === 1 ? '' : 's')})));
    if(Object.keys(seen).length) out.push({k: 'Search', t: 'Every transaction with “' + q.trim() + '”', ic: PC_IC.txns, go: ()=>{ Object.assign(TX, {q: q.trim(), per: 'all', cat: '', acct: '', dir: ''}); if(isPC()) switchView('txns'); else { txnQuery = q.trim(); l2$('txn-search').value = txnQuery; switchView('spend'); } }});
  }
  return out.slice(0, 14);
}
function openPal(q){ const el = l2$('pal'); el.hidden = false; l2$('pal-q').value = q || ''; palAt = 0; paintPal(); l2$('pal-q').focus(); }
function closePal(){ l2$('pal').hidden = true; }
function paintPal(){
  palList = palItems(l2$('pal-q').value); palAt = Math.max(0, Math.min(palAt, palList.length - 1));
  l2$('pal-list').innerHTML = palList.map((x, i)=> '<button class="' + (i === palAt ? 'on' : '') + '" data-pal="' + i + '">' + (x.mono || '<span class="pal-ic">' + (x.dot ? '<i style="background:' + esc(x.dot) + '"></i>' : x.ic || '<i></i>') + '</span>') + '<span><b>' + esc(x.t) + '</b>' + (x.s ? '<small>' + esc(x.s) + '</small>' : '') + '</span><em>' + x.k + '</em></button>').join('') || '<p>Nothing found.</p>';
  l2$('pal-list').querySelectorAll('[data-pal]').forEach(b=> b.onclick = ()=> runPal(Number(b.dataset.pal)));
  const on = l2$('pal-list').querySelector('.on'); if(on && on.scrollIntoView) on.scrollIntoView({block: 'nearest'});
}
function runPal(i){ const x = palList[i]; if(!x) return; closePal(); x.go(); }
function palKeys(){ alert('N  add a payment\n' + MODKEY + 'K or /  find anything\n1 to 7  pages\nI  import\nH  hide figures\nEsc  close\n\nDrop a statement anywhere to import it.'); }
l2$('pal-q').oninput = ()=>{ palAt = 0; paintPal(); };
l2$('pal').onclick = e=>{ if(e.target.id === 'pal') closePal(); };

// ---------- keys ----------
const topSheet = ()=>{ const o = [...document.querySelectorAll('.backdrop.open')]; return o[o.length - 1]; };
document.addEventListener('keydown', e=>{
  const pal = !l2$('pal').hidden;
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k'){ e.preventDefault(); pal ? closePal() : openPal(''); return; }
  if(pal){
    if(e.key === 'Escape'){ e.preventDefault(); closePal(); }
    if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); palAt += e.key === 'ArrowDown' ? 1 : -1; paintPal(); }
    if(e.key === 'Enter'){ e.preventDefault(); runPal(palAt); }
    return;
  }
  if(e.key === 'Escape'){ const s = topSheet(); if(s) closeSheet(s.id); else if(ciOpen) closeCheckin(); else if(TX.sel.size && currentView === 'txns'){ TX.sel.clear(); paintTx(); } return; }
  if(e.ctrlKey || e.metaKey || e.altKey || !isPC() || topSheet() || ciOpen || l2$('link-new')) return;
  if(/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName) && document.activeElement.type !== 'checkbox') return;
  const k = e.key.toLowerCase();
  if(k === 'n'){ e.preventDefault(); openTxn(null); } else if(k === '/'){ e.preventDefault(); openPal(''); } else if(k === 'i') l2$('act-import').click(); else if(k === 'h') l2$('tb-eye').click(); else if(k === '?') palKeys();
  else if(k >= '1' && k <= '7') switchView(PC_NAV[k - 1][0]);
});

// ---------- drop a statement anywhere ----------
(function(){
  let depth = 0; const hint = l2$('drop-hint'), files = e=> e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  window.addEventListener('dragenter', e=>{ if(files(e)){ depth++; hint.hidden = false; } });
  window.addEventListener('dragleave', e=>{ if(files(e) && --depth <= 0){ depth = 0; hint.hidden = true; } });
  window.addEventListener('dragover', e=>{ if(files(e)) e.preventDefault(); });
  window.addEventListener('drop', e=>{
    if(!files(e)) return; e.preventDefault(); depth = 0; hint.hidden = true;
    const f = e.dataTransfer.files[0]; if(!f) return;
    if(!/\.csv$/i.test(f.name) && f.type !== 'text/csv'){ showToast('That isn\'t a CSV. Download the statement as CSV and drop it here'); return; }
    if(!l2$('import-backdrop').classList.contains('open')) l2$('open-import').click();
    if(!accts.length) return;
    const dt = new DataTransfer(); dt.items.add(f); const inp = l2$('imp-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', {bubbles: true}));
  });
})();

// ---------- putting it together ----------
const pcRenderNow = renderNow;
renderNow = function(){
  if(currentView === 'txns' && !isPC()) currentView = 'spend', l2$('view-txns').style.display = 'none', l2$('view-spend').style.display = 'block';
  try{ linkWelcome(); }catch(e){ console.error('Link', e); }
  pcRenderNow();
  try{
    if(currentView === 'plan') renderPlan();
    if(currentView === 'advisor') renderAccountant();
    if(currentView === 'year') renderYear();
    if(currentView === 'txns') renderTxns();
    pcArrange();
    if(currentView === 'home') pcHome(), pcArrange();
    if(currentView === 'plan' && isPC()) foreChart(l2$('pl-chart'), 260);
    linkPaint();
  }catch(e){ console.error('Ledger 3', e); if(typeof ledgerLog === 'function') ledgerLog('Drawing ' + currentView + ': ' + e.message, 'draw'); }
};
HIDE_ROOTS.push('view-advisor', 'view-plan', 'view-year', 'view-txns');
['view-advisor', 'view-plan', 'view-year', 'view-txns'].forEach(id=> hideWatch.observe(l2$(id), {childList: true, subtree: true, characterData: true}));
function pcMode(){ const on = PC_MQ.matches; if(document.body.classList.contains('pc') === on) return; document.body.classList.toggle('pc', on); if(typeof appBooted !== 'undefined' && appBooted) render(); else pcArrange(); }
PC_MQ.addEventListener('change', pcMode); pcMode();
let pcRz = null, pcW = window.innerWidth;
window.addEventListener('resize', ()=>{ if(window.innerWidth === pcW) return; pcW = window.innerWidth; clearTimeout(pcRz); pcRz = setTimeout(()=>{ if(!ciOpen) render(); }, 160); });
if(location.hash === '#add' || location.hash === '#plan'){ const h = location.hash; try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(()=> h === '#add' ? openTxn(null) : switchView('plan'), 1200); }
