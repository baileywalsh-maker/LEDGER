// ============================================================
// v77: bulletproof behind the scenes.
//   - asks the phone to keep Ledger's storage for good
//   - a last-good copy of everything, kept for two days (the self-check in
//     10-start puts it back if a save is ever damaged)
//   - a banner when a save fails, never a silent loss
//   - an error catcher: anything that goes wrong is logged, the app carries on
//   - Health check (Settings -> Fix things): one page that checks the lot
//   - Sync: your settings sync too, quiet retries, a guard against pushing a
//     file that has lost most of your data, and small easy-to-read copies
//     (summary + one file a month) beside the main file for any helper
// ============================================================

// ---------- keep storage ----------
(async function(){
  try{ if(navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) await navigator.storage.persist(); }catch(e){}
})();
async function ledgerPersisted(){ try{ return !!(navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()); }catch(e){ return false; } }

// ---------- last-good copies ----------
function ledgerCountTxns(raw){ try{ const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v.length : 0; }catch(e){ return 0; } }
function ledgerKeepGood(force){
  if(window.__ledgerLost && window.__ledgerLost.length) return 'lost';
  const today = todayYMD();
  let cur = null;
  try{ cur = JSON.parse(localStorage.getItem('ledger:lastgood') || 'null'); }catch(e){}
  if(cur && cur.day === today && !force) return 'same-day';
  const keys = {};
  for(const k of Object.keys(LEDGER_CORE)){
    const raw = localStorage.getItem(k);
    if(raw === null) continue;
    if(!ledgerShapeOk(raw, LEDGER_CORE[k])) return 'bad';
    keys[k] = raw;
  }
  // Never let a copy that has lost most of your transactions replace a good one.
  const was = cur ? ledgerCountTxns(cur.keys['ledger:txns']) : 0, now = ledgerCountTxns(keys['ledger:txns']);
  if(was > 20 && now < was * 0.5){ ledgerLog('Kept the older copy: today has ' + now + ' transactions, the copy had ' + was, 'guard'); return 'shrunk'; }
  try{
    if(cur && cur.day !== today) localStorage.setItem('ledger:lastgood2', JSON.stringify(cur));
    localStorage.setItem('ledger:lastgood', JSON.stringify({day: today, v: APP_VERSION, keys}));
    return 'kept';
  }catch(e){ try{ localStorage.removeItem('ledger:lastgood2'); }catch(e2){} return 'full'; }
}
setTimeout(()=>{ try{ ledgerKeepGood(false); }catch(e){} }, 4000);

// ---------- banners ----------
function ledgerBanner(id, tone, html, actions){
  let b = document.getElementById(id);
  if(!b){ b = document.createElement('div'); b.id = id; document.body.appendChild(b); }
  b.className = 'l2-banner ' + tone;
  b.innerHTML = '<div class="l2-banner-t">' + html + '</div><div class="l2-banner-a">' +
    (actions || []).map((a, i)=> '<button data-bn="' + i + '">' + esc(a[0]) + '</button>').join('') + '<button data-bn="x" aria-label="Close">✕</button></div>';
  b.hidden = false;
  b.querySelectorAll('[data-bn]').forEach(btn=> btn.onclick = ()=>{
    if(btn.dataset.bn === 'x'){ b.hidden = true; return; }
    b.hidden = true; try{ actions[Number(btn.dataset.bn)][1](); }catch(e){}
  });
  return b;
}
window.ledgerSaveFailed = function(key){
  ledgerLog('Could not save ' + key, 'save');
  ledgerBanner('l2-savefail', 'bad', '<b>Your last change could not be saved.</b> This device may be out of space. Back up now so nothing is lost.',
    [['Back up', ()=>{ try{ document.getElementById('bk-pill').click(); }catch(e){} }], ['Health check', ()=> openHealth()]]);
};
setTimeout(()=>{
  const healed = window.__ledgerHealed || [], lost = window.__ledgerLost || [];
  if(healed.length) ledgerBanner('l2-healed', 'warn', '<b>Ledger found a damaged save and fixed it.</b> It put back your copy from ' + esc(healed.map(h=> fmtDay(h.from)).filter((v,i,a)=>a.indexOf(v)===i).join(', ')) + '. The damaged one is kept aside.', [['Health check', ()=> openHealth()]]);
  if(lost.length) ledgerBanner('l2-lost', 'bad', '<b>Some saved data could not be read</b> and there was no spare copy. Restore yesterday’s cloud backup in Settings → Your data.', [['Health check', ()=> openHealth()]]);
  healed.concat(lost.map(k=>({key:k, from:null}))).forEach(h=> ledgerLog((h.from ? 'Repaired ' : 'Could not repair ') + h.key + (h.from ? ' from ' + h.from : ''), 'storage'));
}, 900);

// ---------- error catcher ----------
function ledgerLog(msg, kind){
  try{
    const log = JSON.parse(localStorage.getItem('ledger:errlog') || '[]');
    log.push({t: new Date().toISOString(), v: APP_VERSION, kind: kind || 'error', msg: String(msg || '').slice(0, 300)});
    while(log.length > 30) log.shift();
    localStorage.setItem('ledger:errlog', JSON.stringify(log));
  }catch(e){}
}
function ledgerErrors(){ try{ return JSON.parse(localStorage.getItem('ledger:errlog') || '[]'); }catch(e){ return []; } }
window.addEventListener('error', e=>{ ledgerLog((e.message || 'Error') + (e.filename ? ' @' + String(e.lineno || '') : ''), 'error'); });
window.addEventListener('unhandledrejection', e=>{ const r = e.reason; ledgerLog((r && (r.message || r.code)) || String(r), 'promise'); });
// A screen that fails to draw must never take the app down with it.
let ledgerDrawWarned = false;
const safetyRenderNow = renderNow;
renderNow = function(){
  try{ safetyRenderNow(); }
  catch(e){
    ledgerLog('Drawing ' + currentView + ': ' + (e && e.message), 'render');
    if(!ledgerDrawWarned){ ledgerDrawWarned = true; try{ showToast('Something did not draw right. Ledger kept going and noted it in Health check.'); }catch(e2){} }
  }
};

// ---------- Health check ----------
function ledgerHealth(){
  const out = [];
  const add = (id, ok, title, detail, fix)=> out.push({id, ok, title, detail, fix});
  // 1 saved data
  const healed = window.__ledgerHealed || [], lost = window.__ledgerLost || [];
  let damaged = 0; for(const k of Object.keys(LEDGER_CORE)) if(!ledgerShapeOk(localStorage.getItem(k), LEDGER_CORE[k])) damaged++;
  add('store', !damaged && !lost.length, 'Saved data reads back whole',
    lost.length ? lost.length + ' could not be repaired: restore a cloud backup' : healed.length ? 'Repaired on open from your copy of ' + fmtDay(healed[0].from) : 'Everything parses and has the right shape');
  let lg = null; try{ lg = JSON.parse(localStorage.getItem('ledger:lastgood') || 'null'); }catch(e){}
  add('spare', !!lg, 'Spare copy on this device', lg ? 'From ' + fmtDay(lg.day) + (localStorage.getItem('ledger:lastgood2') ? ', plus the day before' : '') : 'Made a few seconds after Ledger opens',
    lg ? null : {label:'Make one now', run: ()=>{ ledgerKeepGood(true); }});
  // 2 rows that make no sense
  const bad = txns.filter(t=> !t || !/^\d{4}-\d{2}-\d{2}$/.test(String(t.date||'')) || !(Number(t.amount) > 0) || !['in','out','transfer'].includes(t.dir));
  add('rows', !bad.length, 'Every transaction has a date, amount and direction', bad.length ? bad.length + ' do not: they are left out of totals' : txns.length + ' checked');
  // 3 duplicates by the bank's own id
  const seen = {}, dupes = [];
  // v78: same id + direction + amount (a pump hold and its refund share an id and are not copies)
  wholeTxns().forEach(t=>{ const id = (typeof bankKey === 'function') ? bankKey(t) : ''; if(!id) return; if(seen[id]) dupes.push(t); else seen[id] = t; });
  add('dupes', !dupes.length, 'Nothing counted twice', dupes.length ? dupes.length + ' payment' + (dupes.length === 1 ? ' appears' : 's appear') + ' twice (same bank id)' : 'No payment appears twice',
    dupes.length ? {label:'Remove the extra copies', run: ()=>{ snapshot('Removed duplicate payments'); const ids = new Set(dupes.map(t=>t.id)); txns = txns.filter(t=> !ids.has(t.id)); save(K.txns, txns); }} : null);
  // 4 accounts
  const orph = (typeof orphanTxns === 'function') ? orphanTxns() : [];
  add('orphans', !orph.length, 'Every transaction belongs to an account', orph.length ? orph.length + ' point at an account that no longer exists' : 'All accounted for');
  // 5 links
  const ids = new Set(txns.map(t=>t.id));
  const badBack = txns.filter(t=> t.backFor && !(txns.find(p=> p.id === t.backFor && p.dir === 'out')));
  const tradeIds = new Set((invest.trades || []).map(t=>t.id));
  const badInv = txns.filter(t=> t.investTrade && t.investTrade !== 'none' && !tradeIds.has(t.investTrade));
  const orphanBuys = (invest.trades || []).filter(tr=> tr.bankTxn && !ids.has(tr.bankTxn));
  const nLinks = badBack.length + badInv.length + orphanBuys.length;
  add('links', !nLinks, 'Links point somewhere real', nLinks ? nLinks + ' link' + (nLinks === 1 ? '' : 's') + ' point at something deleted' : 'Money back and investing links all check out',
    nLinks ? {label:'Tidy them', run: ()=>{ snapshot('Tidied links');
      const bb = new Set(badBack.map(t=>t.id)), bi = new Set(badInv.map(t=>t.id));
      txns = txns.map(t=>{ if(!bb.has(t.id) && !bi.has(t.id)) return t; const n = {...t}; if(bb.has(t.id)) delete n.backFor; if(bi.has(t.id)) delete n.investTrade; return n; });
      save(K.txns, txns);
      if(orphanBuys.length){ const ob = new Set(orphanBuys.map(t=>t.id)); invest.trades = invest.trades.filter(t=> !ob.has(t.id)); saveInvest(); } }} : null);
  // 6 balances
  let finite = true; try{ const b = allBalances(); finite = Object.values(b).every(Number.isFinite) && Number.isFinite(netWorthAt(todayYMD())); }catch(e){ finite = false; }
  add('sums', finite, 'Balances and net worth add up', finite ? 'Every figure is a real number' : 'A figure could not be worked out: see the errors below');
  // 7 investing payments
  try{
    const L = bankInvestLinks(); const w = Object.values(L.waiting).reduce((s, l)=> s + l.length, 0);
    add('invest', !w, 'Investing payments are in Assets', w ? w + ' still waiting for you to pick what you bought' : 'All matched or picked');
  }catch(e){}
  // 8 sync and backup
  const st = (typeof syncState === 'function') ? syncState() : {};
  add('sync', !syncEnabled() || !st.lastError, 'Sync', !syncEnabled() ? 'Off' : st.lastError ? st.lastError : st.lastSync ? 'Last synced ' + new Date(st.lastSync).toLocaleString('en-GB', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}) : 'Not synced yet',
    syncEnabled() ? {label:'Sync now', run: ()=> syncNow({}) } : null);
  const lb = localStorage.getItem('ledger:lastbackupday');
  const bDays = lb ? Math.round((parseYMD(todayYMD()) - parseYMD(lb)) / 864e5) : null;
  add('backup', bDays !== null && bDays <= 7, 'Backed up', bDays === null ? 'Never' : bDays === 0 ? 'Today' : bDays + ' day' + (bDays === 1 ? '' : 's') + ' ago');
  // 9 errors
  const errs = ledgerErrors(), week = errs.filter(e=> Date.now() - new Date(e.t).getTime() < 7 * 864e5);
  add('errors', !week.length, 'No errors this week', week.length ? week.length + ' noted. Latest: ' + week[week.length-1].msg : 'Nothing has gone wrong',
    errs.length ? {label:'Clear the list', run: ()=>{ localStorage.removeItem('ledger:errlog'); }} : null);
  // 10 storage use
  let used = 0; try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); used += (k.length + (localStorage.getItem(k) || '').length) * 2; } }catch(e){}
  add('space', used < 4.2e6, 'Room to save', Math.round(used / 1024) + ' KB used of about 5,000 KB');
  return out;
}
function openHealth(){
  let bd = document.getElementById('hc-backdrop');
  if(!bd){
    bd = document.createElement('div'); bd.className = 'backdrop'; bd.id = 'hc-backdrop';
    bd.innerHTML = '<div class="sheet"><div class="grab"></div><h2>Health check</h2><p class="note" style="margin:4px 0 14px;">Ledger checks everything it keeps. Fixes only change what is listed, and Undo is on the toast.</p><div id="hc-list"></div></div>';
    document.body.appendChild(bd);
    bd.addEventListener('click', e=>{ if(e.target === bd) closeSheet('hc-backdrop'); });
  }
  paintHealth();
  openSheet('hc-backdrop');
}
async function paintHealth(){
  const list = ledgerHealth(), box = document.getElementById('hc-list');
  if(!box) return;
  const okN = list.filter(x=>x.ok).length;
  const pers = await ledgerPersisted();
  box.innerHTML = '<div class="hc-sum '+(okN === list.length ? 'good' : 'warn')+'"><b class="fig">'+okN+' of '+list.length+'</b><span>'+(okN === list.length ? 'All healthy' : 'Need a look')+(pers ? ' · storage kept for good' : '')+'</span></div>'+
    '<div class="card">'+list.map((x, i)=>'<div class="hc-row"><span class="hc-dot '+(x.ok ? 'ok' : 'no')+'">'+(x.ok ? '✓' : '!')+'</span><div class="hc-t"><b>'+esc(x.title)+'</b><small>'+esc(x.detail || '')+'</small></div>'+
      (x.fix ? '<button class="chip" data-hcfix="'+i+'">'+esc(x.fix.label)+'</button>' : '')+'</div>').join('')+'</div>';
  box.querySelectorAll('[data-hcfix]').forEach(b=> b.onclick = async ()=>{
    const x = list[Number(b.dataset.hcfix)];
    b.disabled = true;
    try{ await x.fix.run(); render(); showToast('Done: ' + x.fix.label.toLowerCase()); }catch(e){ ledgerLog('Health fix ' + x.id + ': ' + e.message, 'health'); }
    paintHealth();
  });
}
// The way in: first row of Fix things.
(function(){
  const fixSheet = document.querySelector('#fix-backdrop .sheet') || (document.getElementById('open-fix') && document.getElementById('open-fix').parentElement);
  const host = document.querySelector('#fix-backdrop .sheet h2') || null;
  const row = '<div class="lrow tap" id="open-health"><div><div class="d1">Health check</div><div class="d2" id="health-sub">Checks everything Ledger keeps</div></div></div>';
  if(host) host.insertAdjacentHTML('afterend', '<div class="card" style="margin-bottom:12px">' + row + '</div>');
  const r = document.getElementById('open-health');
  if(r) r.onclick = ()=>{ try{ closeSheet('fix-backdrop'); }catch(e){} setTimeout(openHealth, 180); };
})();

// ---------- Sync: settings too, retries, a guard, small readable copies ----------
// v82: everything you set travels, each with its own time, so the newest choice
// wins setting by setting. Left on each device on purpose: the sync key and
// switch, alerts, sounds, haptics, hidden figures and which sections are folded.
const PREF_KEYS = ['freedom', 'freedomTargets', 'currency', 'secondary', 'secPrev', 'goals', 'nwMilestone', 'autoPost',
  'ciLast', 'ciSkip', 'ciAcct', 'weekStreak', 'weekStreakWeek', 'weekDismissed', 'weekSnooze', 'monthsComplete', 'monthDismissed', 'monthSnooze',
  'lastCheck', 'lastImport', 'lastInvImport', 'lastAssetVal', 'lastBackup', 'closeBal', 'importSigs', 'invCur', 'subDeclined', 'rateBoard', 'fxLog', 'fxFixes', 'plan', 'travelAsked', 'advisor', 'senseSkip', 'trips', 'taps'];
const PREF_BASE = 'ledger:prefs-base';
function prefsOf(s){ const p = {}; PREF_KEYS.forEach(k=>{ if(s[k] !== undefined && s[k] !== null) p[k] = s[k]; }); return p; }
function prefHashes(p){ const h = {}; PREF_KEYS.forEach(k=>{ h[k] = p[k] === undefined ? '' : syncHash(JSON.stringify(p[k])); }); return h; }
function prefsStamp(){
  let base = null; try{ base = JSON.parse(localStorage.getItem(PREF_BASE) || 'null'); }catch(e){}
  const h = prefHashes(prefsOf(settings)), at = Object.assign({}, settings.prefsAt);
  let ch = !base;
  PREF_KEYS.forEach(k=>{
    if(base ? h[k] !== (base[k] || '') : (h[k] && !at[k])){ at[k] = base ? Date.now() : (settings.prefsUpd || 1); ch = true; }
  });
  if(ch){
    settings.prefsAt = at;
    settings.prefsUpd = Math.max(settings.prefsUpd || 0, ...Object.values(at));
    localStorage.setItem(PREF_BASE, JSON.stringify(h));
    try{ localStorage.setItem(K.settings, JSON.stringify(settings)); }catch(e){}
  }
  return at;
}
function prefsMerge(a, b){
  if(!a || !b) return a || b || undefined;
  const at = {}, out = {}, A = a.at || {}, B = b.at || {};
  // A file written before v82 has one time for the lot.
  const when = (p, P, k)=> P[k] || (p[k] !== undefined ? (p.at ? 1 : p.upd || 1) : 0);
  PREF_KEYS.forEach(k=>{
    const ta = when(a, A, k), tb = when(b, B, k);
    if(!ta && !tb) return;
    const v = tb > ta ? b[k] : a[k];
    at[k] = Math.max(ta, tb);
    if(v !== undefined && v !== null) out[k] = v;
  });
  out.at = at; out.upd = Math.max(a.upd || 0, b.upd || 0);
  return out;
}
const syncPackLocalBase = syncPackLocal;
syncPackLocal = function(){
  const p = syncPackLocalBase();
  try{ const at = prefsStamp(); p.prefs = Object.assign(prefsOf(settings), {at, upd: settings.prefsUpd || 0}); }catch(e){}
  return p;
};
const syncSnapOfBase = syncSnapOf;
syncSnapOf = function(pack){
  const s = syncSnapOfBase(pack), p = pack && pack.prefs;
  s.prefs = p ? JSON.stringify(prefHashes(p)) : '';
  return s;
};
const syncMergeBase = syncMerge;
syncMerge = function(local, remote, snap, base){
  const m = syncMergeBase(local, remote, snap, base);
  m.pack.prefs = prefsMerge(local && local.prefs, remote && remote.prefs);
  return m;
};
const syncApplyBase = syncApply;
syncApply = function(pack, opts){
  syncApplyBase(pack, opts);
  const p = pack && pack.prefs;
  if(p){
    const at = p.at || {}, mine = settings.prefsAt || {}, adopt = opts && opts.adopt;
    PREF_KEYS.forEach(k=>{
      const t = at[k] || (p[k] !== undefined ? (p.at ? 1 : p.upd || 1) : 0);
      if(!t || (!adopt && t < (mine[k] || 0))) return;
      if(p[k] === undefined) delete settings[k]; else settings[k] = p[k];
      mine[k] = t;
    });
    settings.prefsAt = mine;
    settings.prefsUpd = Math.max(settings.prefsUpd || 0, p.upd || 0);
    localStorage.setItem(PREF_BASE, JSON.stringify(prefHashes(prefsOf(settings))));
    save(K.settings, settings);
  }
  // A bill both devices posted, or one the other device already saw at the bank.
  try{
    const seen = {}, n = txns.length;
    const list = txns.filter(t=>{ if(!t.auto || !t.recurId) return true; const k = t.recurId + '|' + t.dueFor; if(seen[k]) return false; seen[k] = 1; return true; });
    if(list.length !== n){ txns = list; save(K.txns, txns); }
    reconcileAutoPosted();
  }catch(e){}
  try{ if(typeof pushSync === 'function') setTimeout(()=> pushSync(false), 400); }catch(e){}
};
// Never push a file that has lost most of the transactions the last sync had.
const syncPutBase = syncPut;
syncPut = async function(token, pack, sha){
  const st = syncState();
  const had = st.snapshot && st.snapshot.txns ? Object.keys(st.snapshot.txns).length : 0;
  const now = (pack.txns || []).length;
  if(had > 20 && now < had * 0.5 && !window.__syncAllowShrink){
    ledgerLog('Stopped a sync: ' + now + ' transactions against ' + had + ' last time', 'sync');
    const err = new Error('Stopped: this would remove most of your transactions (' + now + ' now, ' + had + ' last time). Check Health check, then Sync now.');
    err.code = 'shrink'; throw err;
  }
  return syncPutBase(token, pack, sha);
};
// Quiet retries when a sync fails for a passing reason, and as soon as you are back online.
let syncRetryN = 0, syncRetryT = null;
const syncNowBase = syncNow;
syncNow = async function(opts){
  const r = await syncNowBase(opts);
  if(r && r.ok){ syncRetryN = 0; clearTimeout(syncRetryT); if(r.pushed) mirrorSoon(); }
  else if(r && (r.reason === 'offline' || r.reason === 'http' || r.reason === 'conflict') && syncRetryN < 4){
    clearTimeout(syncRetryT);
    syncRetryT = setTimeout(()=> syncNow({auto:true, quiet:true}), [15, 60, 300, 900][syncRetryN++] * 1000);
  }
  return r;
};
window.addEventListener('online', ()=>{ if(syncEnabled()){ syncRetryN = 0; syncNow({auto:true, quiet:true}); } });

// Small readable copies beside the main file: read-only, for any helper.
//   ledger/summary.json  accounts, balances, last 3 months, bills, pots, health
//   ledger/txns-YYYY-MM.json  one month of transactions each
// Only files whose contents changed are written. The main file stays the one to edit.
// v82: written a little after the last change, so a burst of edits is one copy.
let mirrorT = null;
function mirrorSoon(){ clearTimeout(mirrorT); mirrorT = setTimeout(()=>{ try{ syncMirror(); }catch(e){} }, 45000); }
document.addEventListener('visibilitychange', ()=>{ if(document.hidden && mirrorT){ clearTimeout(mirrorT); mirrorT = null; try{ syncMirror(); }catch(e){} } });
let syncMirrorBusy = false;
async function syncMirror(){
  if(syncMirrorBusy || !syncEnabled() || !syncToken() || window.__noMirror) return 0;
  syncMirrorBusy = true;
  try{
    const token = syncToken();
    const base = SYNC_API.replace(/\/contents\/.*$/, '/contents/ledger/');
    let map = {}; try{ map = JSON.parse(localStorage.getItem('ledger:sync-mirror') || '{}'); }catch(e){}
    const files = {};
    const months = {};
    txns.forEach(t=>{ const m = String(t.date||'').slice(0,7); if(m) (months[m] = months[m] || []).push(t); });
    Object.keys(months).forEach(m=>{ files['txns-' + m + '.json'] = {month: m, count: months[m].length, txns: months[m].slice().sort((a,b)=> a.date < b.date ? -1 : 1)}; });
    const mk = monthKey(new Date()), mks = [mk, prevMonthKey(mk), prevMonthKey(prevMonthKey(mk))];
    const bal = allBalances();
    files['summary.json'] = {
      note: 'Read-only copy made by Ledger. To change anything, edit ledger-sync.json.',
      version: APP_VERSION, made: new Date().toISOString(),
      accounts: accts.map(a=>({id:a.id, name:a.name, type:a.type, balance: Math.round((bal[a.id]||0)*100)/100})),
      netWorth: Math.round(netWorthAt(todayYMD())),
      months: mks.map(m=>{ const t = monthTotals(m); return {month:m, in: Math.round(t.inn*100)/100, out: Math.round(t.out*100)/100, byCategory: t.byCat}; }),
      bills: recur.map(r=>({name:r.name, amount:r.amount, cadence:r.cadence, next: (()=>{ try{ return ymd(nextDueDate(r)); }catch(e){ return null; } })()})),
      pots: (typeof pots !== 'undefined' ? pots : []),
      health: ledgerHealth().map(h=>({check:h.title, ok:h.ok, detail:h.detail})),
      errors: ledgerErrors().slice(-10)
    };
    let wrote = 0;
    for(const name of Object.keys(files)){
      const text = JSON.stringify(files[name], null, 1);
      // the summary's clock and storage figures change every time: they alone never cause a write
      const h = syncHash(name === 'summary.json' ? JSON.stringify({...files[name], made: 0, health: files[name].health.map(x=> x.ok), errors: files[name].errors.length}) : text);
      if(map[name] && map[name].h === h) continue;
      const put = async sha=>{
        const body = {message: 'Ledger copy: ' + name, content: btoa(unescape(encodeURIComponent(text)))};
        if(sha) body.sha = sha;
        return fetch(base + name, {method:'PUT', headers:{'Authorization':'Bearer ' + token, 'Accept':'application/vnd.github+json', 'Content-Type':'application/json'}, body: JSON.stringify(body)});
      };
      let r = await put(map[name] && map[name].sha);
      if(r.status === 409 || r.status === 422){
        const g = await fetch(base + name, {headers:{'Authorization':'Bearer ' + token, 'Accept':'application/vnd.github+json'}, cache:'no-store'});
        const gd = g.ok ? await g.json() : null;
        r = await put(gd && gd.sha);
      }
      if(!r.ok){ ledgerLog('Copy ' + name + ' not written (' + r.status + ')', 'sync'); continue; }
      const d = await r.json().catch(()=>null);
      map[name] = {h, sha: d && d.content && d.content.sha};
      wrote++;
      localStorage.setItem('ledger:sync-mirror', JSON.stringify(map));
    }
    return wrote;
  }catch(e){ ledgerLog('Copies: ' + (e && e.message), 'sync'); return 0; }
  finally{ syncMirrorBusy = false; }
}
