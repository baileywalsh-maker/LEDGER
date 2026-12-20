// ============================================================
// v81: a Sunday alert. "Your check-in is ready" on your phone, even with
// Ledger closed. Uses the same reminder helper COACH and Jot use (a free
// Cloudflare worker). The helper only ever gets an id and a time
// ("w-2026-12-27"); the words stay on the phone in the `ledger-rem` cache
// and sw.js shows them. Phone-only keys, never synced or backed up:
//   ledger:push:dev (this phone's random id), ledger:push:on, ledger:push:hr
// ============================================================
const PUSH_URL = 'https://jot-push.bailey-walsh.workers.dev/';
const PUSH_DEV = 'ledger:push:dev', PUSH_ON = 'ledger:push:on', PUSH_HR = 'ledger:push:hr', REM_CACHE = 'ledger-rem';
const PUSH_HOURS = [9, 12, 18, 20], PUSH_WEEKS = 8;
const pushOnNow = ()=>{ try{ return localStorage.getItem(PUSH_ON) === '1'; }catch(e){ return false; } };
const pushHour = ()=>{ try{ const h = Number(localStorage.getItem(PUSH_HR)); return PUSH_HOURS.includes(h) ? h : 18; }catch(e){ return 18; } };
const pushHourLabel = h=> h === 12 ? '12 noon' : (h > 12 ? (h - 12) + ' pm' : h + ' am');
function pushDev(){
  let d = ''; try{ d = localStorage.getItem(PUSH_DEV) || ''; }catch(e){}
  if(!/^[a-f0-9]{32}$/.test(d)){
    d = [...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');
    try{ localStorage.setItem(PUSH_DEV, d); }catch(e){}
  }
  return d;
}
// The next Sundays at the chosen hour. A Sunday you have already closed is left out.
function pushRemList(){
  const out = [], now = Date.now(), h = pushHour(), closed = settings.ciLast && settings.ciLast.day;
  const d = new Date(); d.setHours(h, 0, 0, 0);
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  for(let i = 0; i < PUSH_WEEKS; i++, d.setDate(d.getDate() + 7)){
    const ds = ymd(d), at = d.getTime();
    if(at > now && ds !== closed) out.push({id: 'w-' + ds, at, ds});
  }
  return out;
}
function pushText(r){
  let uns = 0; try{ uns = txns.filter(needsAttention).length; }catch(e){}
  return {title: 'Ledger · Sunday check-in',
    body: (uns ? uns + ' to sort. ' : '') + 'Import the week, close it off, see where it all went. About five minutes.', ds: r.ds};
}
async function pushRemWrite(list){
  if(!('caches' in window)) return;
  const c = await caches.open(REM_CACHE), keep = new Set(list.map(r=>'./rem/' + r.id));
  for(const r of list) await c.put('./rem/' + r.id, new Response(JSON.stringify(pushText(r)), {headers: {'content-type': 'application/json'}}));
  for(const k of await c.keys()){ const p = './rem/' + new URL(k.url).pathname.split('/').pop(); if(!keep.has(p) && p !== './rem/test') await c.delete(k); }
}
const pushPost = (path, body)=> fetch(PUSH_URL + path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
let pushBusy = false, pushSig = '';
async function pushSync(force){
  if(!pushOnNow() || pushBusy) return;
  const list = pushRemList(), sig = JSON.stringify(list.map(r=>[r.id, r.at]));
  pushBusy = true;
  try{
    await pushRemWrite(list);
    if(force || sig !== pushSig){
      const r = await pushPost('sync', {device: pushDev(), reminders: list.map(x=>({id: x.id, at: x.at}))});
      if(r.status === 404){ pushBusy = false; return pushOn(); }
      if(r.ok) pushSig = sig;
    }
  }catch(e){}
  pushBusy = false;
}
async function pushOn(){
  if(!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error('On iPhone, open Ledger from its Home Screen icon first, then switch this on.');
  if(await Notification.requestPermission() !== 'granted') throw new Error('Notifications are off for Ledger. Turn them on in iPhone Settings → Notifications → Ledger.');
  const k = await (await fetch(PUSH_URL + 'key')).json(); if(!k.key) throw new Error('The reminder helper isn\'t ready.');
  const u8 = s=>{ s = s.replace(/-/g, '+').replace(/_/g, '/'); s += '='.repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); };
  const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
  if(!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: u8(k.key)});
  const list = pushRemList(); await pushRemWrite(list);
  const r = await pushPost('subscribe', {device: pushDev(), subscription: sub.toJSON(), reminders: list.map(x=>({id: x.id, at: x.at}))});
  if(!r.ok) throw new Error('The reminder helper said ' + r.status);
  try{ localStorage.setItem(PUSH_ON, '1'); }catch(e){}
  pushSig = JSON.stringify(list.map(x=>[x.id, x.at]));
}
async function pushOff(){
  try{ await pushPost('unsubscribe', {device: pushDev()}); }catch(e){}
  try{ const reg = await navigator.serviceWorker.ready, s = await reg.pushManager.getSubscription(); if(s) await s.unsubscribe(); }catch(e){}
  try{ localStorage.removeItem(PUSH_ON); }catch(e){} pushSig = '';
}
async function pushTest(){
  try{ const c = await caches.open(REM_CACHE); const n = pushRemList()[0] || {id: 'w-test', ds: todayYMD()};
    await c.put('./rem/test', new Response(JSON.stringify(pushText(n)), {headers: {'content-type': 'application/json'}})); }catch(e){}
  const r = await pushPost('test', {device: pushDev()});
  if(!r.ok) throw new Error('The reminder helper said ' + r.status);
}
// ---------- Settings → Every week ----------
function pushRows(){
  const on = pushOnNow(), n = pushRemList().length;
  const row = (id, a, b, ic)=> '<div class="lrow pr-tap" id="' + id + '" style="cursor:pointer"><div><div class="d1">' + a + '</div><div class="d2">' + b + '</div></div><div class="amtcol">' + ic + '</div></div>';
  const chev = '<i class="ti ti-chevron-right" style="color:var(--text3)"></i>';
  return row('push-on', 'Sunday alert', on ? 'On · ' + pushHourLabel(pushHour()) + ' every Sunday' + (n ? '' : ' · next one after you close this week') : 'A nudge when your check-in is ready', '<b style="color:' + (on ? 'var(--green,#6fcf97)' : 'var(--text3)') + '">' + (on ? 'On' : 'Off') + '</b>') +
    (on ? row('push-hr', 'Alert time', pushHourLabel(pushHour()), chev) + row('push-test', 'Send a test alert', 'Check your phone buzzes', chev) : '') +
    '<div class="d2" id="push-msg" style="padding:0 16px 10px;"></div>';
}
function pushDrawRows(){
  const box = document.getElementById('push-rows'); if(!box) return;
  box.innerHTML = pushRows();
  const say = (t, bad)=>{ const m = document.getElementById('push-msg'); if(m){ m.textContent = t; m.style.color = bad ? '#ff8a7a' : 'var(--text3)'; } };
  document.getElementById('push-on').onclick = async ()=>{
    if(pushOnNow()){ await pushOff(); pushDrawRows(); return; }
    say('Turning on…');
    try{ await pushOn(); pushDrawRows(); }catch(e){ say(e.message, true); }
  };
  const hr = document.getElementById('push-hr');
  if(hr) hr.onclick = async ()=>{
    const i = PUSH_HOURS.indexOf(pushHour());
    try{ localStorage.setItem(PUSH_HR, String(PUSH_HOURS[(i + 1) % PUSH_HOURS.length])); }catch(e){}
    pushDrawRows(); await pushSync(true);
  };
  const t = document.getElementById('push-test');
  if(t) t.onclick = async ()=>{ say('Sending…'); try{ await pushTest(); say('Sent. Check your phone.'); }catch(e){ say(e.message, true); } };
}
(function(){
  const card = document.querySelector('#set-week-backdrop .set-rows');
  if(card && !document.getElementById('push-rows')){
    const box = document.createElement('div'); box.id = 'push-rows'; card.appendChild(box); pushDrawRows();
  }
})();
// Keep the alerts right: after a check-in closes (that Sunday's alert is dropped), when a day changes, on open.
(function(){
  const rc = ciRecordClose;
  ciRecordClose = function(){ const r = rc.apply(this, arguments); setTimeout(()=>pushSync(true), 300); return r; };
  const rs = renderSettingsHome;
  renderSettingsHome = function(){ const r = rs.apply(this, arguments); try{ pushDrawRows(); }catch(e){} return r; };
  setTimeout(()=>pushSync(false), 3000);
  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) pushSync(false); });
})();
// Tapping the alert opens the check-in.
function pushOpenCheckin(){ try{ switchView('home'); if(!ciOpen) openCheckin(); }catch(e){} }
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e=>{ if(e.data && e.data.type === 'open-checkin') pushOpenCheckin(); });
if(location.hash === '#checkin'){ try{ history.replaceState(null, '', location.pathname); }catch(e){} setTimeout(pushOpenCheckin, 1200); }
