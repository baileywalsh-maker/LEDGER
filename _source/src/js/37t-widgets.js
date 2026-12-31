// ============================================================
// v89: iPhone widgets. Nothing here changes anything saved on the device.
//   1. #checkin / #add / #plan also work while Ledger is already open;
//   2. ledger-widget.json in the sync space: the numbers the widgets show,
//      worked out with the app's own sums so they match what's on screen.
// ============================================================
function wgData(){
  const today = todayYMD(), month = today.slice(0, 7), r2 = v=> Math.round(v * 100) / 100;
  const out = d => txns.filter(t=> t.date === d);
  const o = {day: today, payday: null, perDay: null, spentToday: 0, checkedIn: null, pot: null, month: []};
  try{ const p = paydayInfo(); if(p){ o.payday = ymd(p.pay.next); o.perDay = r2(Math.max(0, p.perDay)); } }catch(e){}
  try{ o.spentToday = r2(normalIn(out(today))); }catch(e){}
  try{ o.checkedIn = (settings.ciLast && settings.ciLast.day) || null; }catch(e){}
  try{
    const open = syncPotsLocal().filter(p=> Number(p.target) > 0);
    const p = open.find(x=> /trip|travel|holiday/i.test(x.name || '')) || open[0];
    if(p) o.pot = {name: p.name, have: r2(potHave(p)), target: Number(p.target)};
  }catch(e){}
  try{ for(let d = 1; d <= Number(today.slice(8)); d++) o.month.push(r2(normalIn(out(month + '-' + String(d).padStart(2, '0'))))); }catch(e){}
  return o;
}
let wgLast = '';
async function wgPush(){
  try{
    const token = syncToken(); if(!token || !syncEnabled()) return;
    const o = wgData(), sig = JSON.stringify(o); if(sig === wgLast) return;
    const url = SYNC_API.replace(/[^\/]+$/, 'ledger-widget.json');
    const head = {'Authorization':'Bearer ' + token, 'Accept':'application/vnd.github+json', 'Content-Type':'application/json'};
    const have = await fetch(url, {headers: head, cache: 'no-store'});
    if(have.status !== 200 && have.status !== 404) return;
    let sha = null, same = false;
    if(have.status === 200){
      const j = await have.json(); sha = j.sha;
      try{ const old = JSON.parse(decodeURIComponent(escape(atob(String(j.content).replace(/\n/g, ''))))); delete old.at; same = JSON.stringify(old) === sig; }catch(e){}
    }
    if(!same){
      const body = {message: 'Ledger widgets', content: btoa(unescape(encodeURIComponent(JSON.stringify(Object.assign({at: new Date().toISOString()}, o)))))};
      if(sha) body.sha = sha;
      const r = await fetch(url, {method: 'PUT', headers: head, body: JSON.stringify(body)});
      if(!r.ok) return;
    }
    wgLast = sig;
  }catch(e){}   // the widgets are a nicety: never in the way of a sync
}
(function(){
  const run = syncNow;
  syncNow = async function(opts){ const r = await run.apply(this, arguments); if(r && r.ok) await wgPush(); return r; };
})();
window.addEventListener('hashchange', ()=>{
  const h = location.hash; if(h !== '#checkin' && h !== '#add' && h !== '#plan') return;
  try{ history.replaceState(null, '', location.pathname); }catch(e){}
  if(h === '#checkin') pushOpenCheckin(); else if(h === '#add') openTxn(null); else switchView('plan');
});
