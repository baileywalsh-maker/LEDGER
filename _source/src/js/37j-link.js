// ============================================================
// v82: linked devices. Phone and computer stay on the same Ledger:
//   - a change is sent about 2 seconds after you make it
//   - while Ledger is on screen it looks for changes every 5 seconds (a
//     "not modified" answer costs nothing), and at once when you come back
//   - two tabs on one computer share one copy
//   - a new device links from one card and takes everything across
// ============================================================
const LINK_EVERY = 5000;
let linkEtag = '', linkPolling = false, linkBusy = false;
const linkReady = ()=> syncEnabled() && !!syncToken();
// One sync at a time, across every tab on this device.
const linkSyncBase = syncNow;
syncNow = async function(opts){
  if(!linkReady()) return linkSyncBase(opts);
  linkBusy = true; linkPaint();
  try{
    let locks = null; try{ locks = navigator.locks; }catch(e){}
    if(locks && locks.request){
      try{
        const r = await locks.request('ledger-sync', {ifAvailable: true}, l=> l ? linkSyncBase(opts) : {ok: false, reason: 'busy'});
        if(r && r.reason === 'busy') syncSoon();
        return r;
      }catch(e){ if(!e || e.name !== 'SecurityError') throw e; }
    }
    return await linkSyncBase(opts);
  }finally{ linkBusy = false; linkPaint(); }
};
async function linkPoll(){
  if(!linkReady() || linkPolling || linkBusy || document.visibilityState !== 'visible' || navigator.onLine === false) return;
  linkPolling = true;
  try{
    const h = {'Authorization': 'Bearer ' + syncToken(), 'Accept': 'application/vnd.github+json'};
    if(linkEtag) h['If-None-Match'] = linkEtag;
    const r = await fetch(SYNC_API, {headers: h, cache: 'no-store'});
    if(r.status === 200){
      const et = r.headers.get('ETag') || '', d = await r.json();
      if(d.sha && d.sha !== syncState().sha){
        const s = await syncNow({auto: true, quiet: true});
        if(s && s.ok) linkEtag = et;
        if(s && s.ok && s.changed) linkFlash();
      } else linkEtag = et;
    }
  }catch(e){}
  linkPolling = false; linkPaint();
}
setInterval(linkPoll, LINK_EVERY);
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) linkPoll(); });
window.addEventListener('focus', ()=> linkPoll());

// Another tab on this computer saved something: read it back in.
let linkReloadT = null;
window.addEventListener('storage', e=>{
  if(!e.key || !(e.key in LEDGER_CORE)) return;
  clearTimeout(linkReloadT);
  linkReloadT = setTimeout(()=>{
    accts = load(K.accts, accts); txns = load(K.txns, txns); cats = load(K.cats, cats); rules = load(K.rules, rules);
    assets = load(K.assets, assets); settings = load(K.settings, settings); recur = load(K.recur, recur); budgets = load(K.budgets, budgets);
    invest = load(K_INV, invest); pots = load(K_POTS, pots);
    _updPrevTxns = {}; txns.forEach(n=>{ if(n && n.id) _updPrevTxns[n.id] = syncItemHash(n); });
    _updPrevTrades = {}; (invest.trades || []).forEach(n=>{ if(n && n.id) _updPrevTrades[n.id] = syncItemHash(n); });
    window.__ledgerRev = (window.__ledgerRev || 0) + 1;
    render(); linkPaint();
  }, 120);
});

// ---------- what it says ----------
function linkOthers(){
  const me = syncDevice().id, d = syncState().devices || {};
  return Object.keys(d).filter(id=> id !== me && d[id] && d[id].at).map(id=> d[id]).sort((a,b)=> a.at < b.at ? 1 : -1);
}
function linkAgo(iso){
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m/60) + 'h ago' : Math.floor(m/1440) + 'd ago';
}
function linkInfo(){
  if(!linkReady()) return {tone: 'off', t: 'Not linked', s: 'Link your devices'};
  const st = syncState();
  if(navigator.onLine === false) return {tone: 'warn', t: 'Offline', s: 'Changes are kept and sent later'};
  if(st.lastError) return {tone: 'bad', t: 'Link needs a look', s: st.lastError};
  if(linkBusy) return {tone: 'busy', t: 'Updating', s: 'Sending and checking'};
  const o = linkOthers()[0];
  return {tone: 'ok', t: o ? 'Linked with your ' + o.name : 'Linked', s: st.lastSync ? 'Up to date' : 'Getting your copy'};
}
function linkPaint(){
  const i = linkInfo(), el = document.getElementById('pc-link');
  if(el){
    el.className = 'pc-link ' + i.tone;
    const h = '<i></i><span><b>' + esc(i.t) + '</b><small>' + esc(i.s) + '</small></span>';
    if(el._h !== h){ el._h = h; el.innerHTML = h; }
  }
  const box = document.getElementById('link-devices');
  if(box){
    const list = Object.entries(syncState().devices || {}).filter(([,d])=> d && d.at).sort((a,b)=> a[1].at < b[1].at ? 1 : -1).slice(0, 4), me = syncDevice().id;
    box.innerHTML = list.length ? '<div class="link-dev">' + list.map(([id, d])=>
      '<div><b>' + esc(d.name === 'computer' ? 'Computer' : d.name) + (id === me ? ' <em>this one</em>' : '') + '</b><span>last change ' + linkAgo(d.at) + '</span></div>').join('') + '</div>' : '';
  }
}
// A soft pulse on the link line when the other device's change lands.
function linkFlash(){ const el = document.getElementById('pc-link'); if(el){ el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }
const linkPaintSync = paintSync;
paintSync = function(){ linkPaintSync(); linkPaint(); };

// ---------- a device with nothing on it yet ----------
// Bailey's apps share one address, so a computer that already runs HQ or TRADER
// holds a GitHub key. It is only tried when the button is pressed, only against
// Ledger's own private copy.
function linkKeysHere(){
  const out = [];
  try{ for(let i = 0; i < localStorage.length; i++){
    const k = localStorage.key(i); if(!/token/i.test(k) || k === SYNC_TOKEN_KEY) continue;
    const v = String(localStorage.getItem(k) || '').replace(/^"|"$/g, '');
    if(/^(github_pat_|ghp_)\w{20,}$/.test(v) && !out.includes(v)) out.push(v);
  } }catch(e){}
  return out;
}
async function linkTry(key){
  let r; try{ r = await fetch(SYNC_API, {headers: {'Authorization': 'Bearer ' + key, 'Accept': 'application/vnd.github+json'}, cache: 'no-store'}); }catch(e){ return 'offline'; }
  return r.ok ? 'ok' : 'no';
}
async function linkWith(key){
  const res = await linkTry(key);
  if(res !== 'ok') return res;
  syncSetToken(key); settings.syncEnabled = true; save(K.settings, settings); paintSync();
  const r = await syncNow({manual: true, quiet: true});
  return r && r.ok ? 'ok' : 'failed';
}
let linkSkip = false;
function linkWelcome(){
  let el = document.getElementById('link-new');
  const need = !accts.length && !txns.length && !linkReady() && !linkSkip;
  if(!need){ if(el) el.remove(); return; }
  if(el) return;
  el = document.createElement('div'); el.id = 'link-new'; el.className = 'link-new';
  const found = linkKeysHere().length > 0, here = syncDevice().name;
  el.innerHTML = '<div class="link-card"><svg width="56" height="56" viewBox="0 0 1024 1024" aria-hidden="true"><path d="M372 270h96v330h196v88H372z" fill="#eef0f3"/><rect x="372" y="742" width="292" height="26" rx="13" fill="#d9b44a"/></svg>' +
    '<h1>Link this ' + esc(here) + '</h1><p>Your accounts, spending and settings come across, and stay matched with your other devices.</p>' +
    (found ? '<button class="btn" id="ln-found">Link with the key already on this ' + esc(here) + '</button><p class="ln-or">or paste Ledger\'s own key</p>' : '') +
    '<input type="password" id="ln-key" placeholder="Paste your sync key" autocomplete="off" spellcheck="false" aria-label="Sync key"><button class="btn' + (found ? ' ghost' : '') + '" id="ln-go">Link</button>' +
    '<p class="ln-say" id="ln-say" role="status"></p><button class="ln-skip" id="ln-skip">Start with an empty Ledger</button></div>';
  document.body.appendChild(el);
  const say = (t, bad)=>{ const s = document.getElementById('ln-say'); if(s){ s.textContent = t; s.classList.toggle('bad', !!bad); } };
  const done = ()=>{ el.classList.add('out'); setTimeout(()=> el.remove(), 380); render(); };
  const WHY = {offline: 'No connection. Try again when you are online.', no: 'That key can\'t open Ledger\'s copy. On GitHub it needs the LEDGER-sync repo, with Contents set to read and write.', failed: 'The key works, but the copy did not come through. Try again.'};
  const go = async keys=>{
    say('Linking…');
    let last = 'no';
    for(const k of keys){ last = await linkWith(k); if(last === 'ok') return done(); if(last !== 'no') break; }
    say(WHY[last], true);
  };
  const f = document.getElementById('ln-found'); if(f) f.onclick = ()=> go(linkKeysHere());
  document.getElementById('ln-go').onclick = ()=>{ const v = document.getElementById('ln-key').value.trim(); if(!v){ say('Paste the key first.', true); return; } go([v]); };
  document.getElementById('ln-key').onkeydown = e=>{ if(e.key === 'Enter') document.getElementById('ln-go').click(); };
  document.getElementById('ln-skip').onclick = ()=>{ linkSkip = true; done(); };
}
setTimeout(()=>{ linkPaint(); linkPoll(); }, 2600);
