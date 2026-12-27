// ============================================================
// v88: live payments. Your iPhone tells Ledger about an Apple Pay tap as it happens.
//   - an automation in Apple's Shortcuts app drops a tiny file in the private sync repo:
//     taps/<yyyyMMddHHmmss>.json holding "amount | shop | card"
//   - whichever device is open picks it up, adds the payment, then removes the file
//   - the bank statement stays the truth: when its row arrives it takes the tap's place and
//     keeps the category, note, split, trip and link you gave it. Never counted twice.
// Saved: settings.taps {on, cards: {card name: account id}} (synced); txn.live true until the
// statement confirms it. Nothing is asked of GitHub unless this is on.
// ============================================================
const TAP_DIR = CLOUD_BASE + '/contents/taps', TAP_SEEN = 'ledger:tapseen';
const tapSet = ()=> settings.taps || {}, tapOn = ()=> !!tapSet().on && linkReady();
const tapSeen = ()=>{ try{ return JSON.parse(localStorage.getItem(TAP_SEEN)) || []; }catch(e){ return []; } };
const tapMark = n =>{ try{ localStorage.setItem(TAP_SEEN, JSON.stringify(tapSeen().filter(x=> x !== n).concat(n).slice(-300))); }catch(e){} };
const TAP_SIGN = [[/US\$/, 'USD'], [/R\$/, 'BRL'], [/AU?\$/, 'AUD'], [/CA\$|C\$/, 'CAD'], [/NZ\$/, 'NZD'], [/S\/\.?/, 'PEN'], [/£/, 'GBP'], [/€/, 'EUR'], [/¥/, 'JPY'], [/\$/, 'USD']];
// "£4.20", "US$1,204.50", "12,40 €", "CLP 5.000"
function tapMoney(s){
  s = String(s || '').trim(); const code = (s.match(/\b[A-Z]{3}\b/) || [])[0], sign = TAP_SIGN.find(([re])=> re.test(s));
  let n = (s.match(/\d[\d.,\s\u00a0]*/) || [''])[0].replace(/[\s\u00a0]/g, '').replace(/[.,]$/, '');
  const last = Math.max(n.lastIndexOf('.'), n.lastIndexOf(',')), dec = last >= 0 && n.length - last - 1 !== 3 ? last : -1;
  n = dec < 0 ? n.replace(/[.,]/g, '') : n.slice(0, dec).replace(/[.,]/g, '') + '.' + n.slice(dec + 1);
  return {n: Number(n) || 0, cur: code || (sign ? sign[1] : curCode())};
}
function tapAccount(card){
  const c = tapSet().cards || {}; if(c[card] && accts.some(a=> a.id === c[card])) return c[card];
  const on = accts.filter(a=> a.type === 'current'), k = squash(card);
  const hit = on.find(a=> squash(a.name).length > 2 && k.includes(squash(a.name))); if(hit) return hit.id;
  // Otherwise the account your payments usually come from.
  const n = {}; txns.slice(-200).forEach(t=>{ if(t.dir === 'out') n[t.acct] = (n[t.acct] || 0) + 1; });
  return (on.slice().sort((a,b)=> (n[b.id] || 0) - (n[a.id] || 0))[0] || accts[0] || {}).id;
}
// One file becomes one payment, or null if the phone sent it blank.
async function tapRead(name, text){
  const [a, shop, card] = String(text).split('|').map(x=> x.trim()), m = tapMoney(a), d = name.match(/^(\d{4})(\d\d)(\d\d)/);
  if(!(m.n > 0) || !accts.length) return null;
  const t = {id: 'tap-' + name.replace(/\W.*$/, ''), date: d && Number(d[2]) <= 12 && Number(d[3]) <= 31 ? d[1] + '-' + d[2] + '-' + d[3] : todayYMD(), amount: Math.round(m.n * 100) / 100, dir: 'out', acct: tapAccount(card || ''), toAcct: null, desc: shop || 'Apple Pay', live: true};
  if(card) t.tapCard = card;
  if(m.cur !== curCode()){
    const r = await fetchJSON('https://api.coinbase.com/v2/exchange-rates?currency=' + m.cur, 7000), x = Number(((r && r.data && r.data.rates) || {})[curCode()]);
    if(!(x > 0)) throw new Error('no rate');   // left where it is and tried again
    t.srcCur = m.cur; t.srcAmount = t.amount; t.amount = Math.max(.01, Math.round(m.n * x * 100) / 100);
  }
  t.cat = guessCategory(t.desc, 'out') || null;
  return t;
}
// Is this tap the payment on that statement row? Shops can charge a little more (a tip) or
// less (a fuel pump), so the same shop is given room. A different name needs the same amount.
function tapFits(t, row){
  if(row.dir !== 'out' || (t.acct && row.acct && t.acct !== row.acct)) return 0;
  const gap = daysApart(t.date, row.date); if(gap < -1 || gap > 6) return 0;
  const amt = t.splitTotal || t.amount, off = Math.abs(row.amount - amt) / Math.max(.01, amt), key = merchantKey(t.desc), same = !!key && merchantAgrees(key, row), near = t.srcCur ? .06 : 0;
  if(Math.abs(row.amount - amt) < .005) return (same ? 100 : 60) - Math.abs(gap);
  if(off <= near) return (same ? 80 : 40) - Math.abs(gap);
  return same && off <= .25 ? 30 - Math.abs(gap) : 0;
}
function tapSettle(rows){
  const live = txns.filter(t=> t.live && !t.splitOf); if(!live.length) return rows;
  const pairs = []; live.forEach(t=> rows.forEach((r, i)=>{ const s = tapFits(t, r); if(s > 0) pairs.push({t, i, s}); }));
  pairs.sort((a,b)=> b.s - a.s); const got = new Map(), gone = new Set();
  pairs.forEach(p=>{ if(got.has(p.t.id) || gone.has(p.i)) return; got.set(p.t.id, rows[p.i]); gone.add(p.i); });
  if(!got.size) return rows;
  txns = txns.map(t=>{
    const r = got.get(t.splitOf || t.id); if(!r || !t.live) return t;
    const n = {...t, date: r.date, desc: r.desc, note: r.note, acct: r.acct, imported: true}; delete n.live; delete n.tapCard;
    ['srcCur','srcAmount','fxRate','orig'].forEach(k=>{ if(r[k] !== undefined) n[k] = r[k]; else if(k !== 'fxRate' && k !== 'orig') delete n[k]; });
    if(!t.splitOf){
      if(!t.splitTotal) n.amount = r.amount;
      else { const more = Math.round((r.amount - t.splitTotal) * 100) / 100; if(t.amount + more > 0){ n.amount = Math.round((t.amount + more) * 100) / 100; n.splitTotal = r.amount; } }
      if(!n.cat) n.cat = r.cat;
    }
    return n;
  });
  save(K.txns, txns); tapSettled = got.size;
  return rows.filter((r, i)=> !gone.has(i));
}
let tapSettled = 0, tapBusy = false, tapEtag = '', tapErr = '', tapBlank = 0;
async function tapPull(force){
  if(!tapOn() || tapBusy || (!force && document.visibilityState !== 'visible') || navigator.onLine === false) return 0;
  tapBusy = true; let added = 0;
  try{
    const h = {'Authorization': 'Bearer ' + syncToken(), 'Accept': 'application/vnd.github+json'}, lh = tapEtag && !force ? Object.assign({'If-None-Match': tapEtag}, h) : h;
    const r = await fetch(TAP_DIR, {headers: lh, cache: 'no-store'});
    if(r.status === 200){
      const list = (await r.json()).filter(f=> f.type === 'file' && /^\d{8}.*\.json$/.test(f.name)); let left = 0; const done = [];
      for(const f of list.slice(0, 30)){
        const id = 'tap-' + f.name.replace(/\W.*$/, '');
        if(!tapSeen().includes(f.name) && !txns.some(t=> t.id === id)){
          try{
            const g = await fetch(TAP_DIR + '/' + f.name, {headers: h, cache: 'no-store'}); if(g.status === 404) continue; if(!g.ok) throw new Error(g.status);
            const raw = atob(String((await g.json()).content || '').replace(/\s/g, '')); let text = raw; try{ text = decodeURIComponent(escape(raw)); }catch(e){}
            const t = await tapRead(f.name, text);
            if(!t) tapBlank++;
            // The statement may have got here first.
            else if(!txns.some(x=> x.id === t.id || (x.imported && !x.live && tapFits(t, x) >= 50 && !txns.some(y=> y.live && tapFits(y, x) >= 50)))){ txns.push(t); added++; }
          }catch(e){ left++; continue; }
          tapMark(f.name);
        }
        done.push(f);
      }
      if(added){ save(K.txns, txns); render(); buzz(); const t = txns[txns.length - 1]; showToast(added === 1 ? '<b>' + esc(t.desc) + '</b> ' + money(t.amount) + ', just now' : '<b>' + added + '</b> new payments from your phone'); }
      // The file goes only once the payment is safely in the synced copy.
      if(done.length){ const s = added ? await syncNow({auto: true, quiet: true}) : {ok: true}; if(s && s.ok) for(const f of done) try{ await fetch(TAP_DIR + '/' + f.name, {method: 'DELETE', headers: Object.assign({'Content-Type': 'application/json'}, h), body: JSON.stringify({message: 'Tap added', sha: f.sha})}); }catch(e){} }
      tapEtag = left || done.length ? '' : r.headers.get('ETag') || ''; tapErr = '';
    } else tapErr = r.status === 401 || r.status === 403 ? 'Your sync key can\'t open the repo' : '';
  }catch(e){ tapErr = navigator.onLine === false ? '' : 'Couldn\'t check just now'; }
  tapBusy = false; tapRow(); return added;
}
setInterval(()=> tapPull(), 15000);
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) tapPull(); });
setTimeout(()=> tapPull(), 3500);
// Taps the statement has gone past without showing: declined, refunded or cancelled.
function tapLost(){
  const last = {}; txns.forEach(t=>{ if(t.imported && !(last[t.acct] > t.date)) last[t.acct] = t.date; });
  return txns.filter(t=> t.live && !t.splitOf && last[t.acct] && daysApart(t.date, last[t.acct]) > 6);
}

// ---------- setting it up ----------
function tapRow(){ const s = l2$('tap-sub'); if(!s) return; const n = txns.filter(t=> t.live).length; s.textContent = !tapSet().on ? 'Tap your phone to pay and it appears here' : !linkReady() ? 'Switch Sync on first' : tapErr || (n ? plural(n, 'payment') + ' waiting for your statement' : 'On. Waiting for your next tap'); }
const TAP_URL = TAP_DIR + '/';
function openTaps(){
  const on = !!tapSet().on, step = (n, h, p, x)=> '<div class="tp-s"><i>' + n + '</i><div><b>' + h + '</b><p>' + p + '</p>' + (x || '') + '</div></div>', v = s=> '<span class="tp-v">' + s + '</span>';
  const cards = [...new Set(txns.map(t=> t.tapCard).filter(Boolean).concat(Object.keys(tapSet().cards || {})))];
  l2$('taps-body').innerHTML = '<h2>Live payments</h2><p class="note" style="margin:0;">Pay with Apple Pay and it lands in Ledger within seconds. Your statement later confirms it, so nothing counts twice.</p>' +
    '<button class="btn' + (on ? ' ghost' : '') + '" id="tp-on" style="margin:14px 0 4px;">' + (on ? 'Switch off' : 'Switch on') + '</button>' +
    (!on ? '' : !linkReady() ? '<p class="note">Switch Sync on first, in Settings, Data.</p>' :
      '<div class="tp-list">' + step(1, 'On your iPhone, open Shortcuts', 'Tap Automation, then +, then ' + v('Wallet') + ' (called Transaction on older iPhones). Tick your cards, choose ' + v('Run Immediately') + ', tap Next, then New Blank Automation.') +
      step(2, 'Add the action "Text"', 'Fill it with these three, a | between each. For each one insert Shortcut Input, tap it, and pick the detail.<br>' + v('Amount') + ' | ' + v('Merchant') + ' | ' + v('Card or Pass')) +
      step(3, 'Add "Base64 Encode"', 'Open its arrow and set Line Breaks to None.') +
      step(4, 'Add "Get Contents of URL"', 'Paste this address. Straight after it insert ' + v('Current Date') + ', tap it, set Date Format to Custom and type ' + v('yyyyMMddHHmmss') + '. Then type ' + v('.json') + ' on the end.', '<button class="btn soft" id="tp-url">Copy the address</button>') +
      step(5, 'Open that action\'s arrow', 'Method: ' + v('PUT') + '. Add a header called ' + v('Authorization') + ' and paste this as its text. It holds your key, so never share the shortcut.', '<button class="btn soft" id="tp-key">Copy the key line</button>') +
      step(6, 'Request Body: JSON', 'Add two Text fields. ' + v('message') + ' is the word tap. ' + v('content') + ' is the ' + v('Base64 Encoded') + ' result. Tap Done.') + '</div>' +
      '<p class="note">It only sees Apple Pay taps. Online card payments, transfers and pay still come from your statement. Apple sometimes misses a tap, and the statement fills those in too.</p>' +
      '<button class="btn soft" id="tp-check">Check for payments now</button>' + (cards.length ? '<div class="rule">Your cards</div>' + cards.map(c=> '<div class="tp-c"><span>' + esc(c) + '</span><select data-tpc="' + esc(c) + '" aria-label="Account for ' + esc(c) + '">' + accts.map(a=> '<option value="' + esc(a.id) + '"' + (tapAccount(c) === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div>').join('') : '')) +
    '<button class="btn ghost" id="tp-done" style="margin-top:12px;">Done</button>';
  const copy = async (s, m)=>{ try{ await navigator.clipboard.writeText(s); showToast(m); }catch(e){ showToast('Couldn\'t copy it here'); } }, set = p=>{ settings.taps = Object.assign({}, tapSet(), p); save(K.settings, settings); };
  l2$('tp-on').onclick = ()=>{ set({on: !on}); buzz(); openTaps(); tapRow(); if(!on) tapPull(true); };
  l2$('tp-done').onclick = ()=> closeSheet('taps-backdrop');
  const u = l2$('tp-url'); if(u){ u.onclick = ()=> copy(TAP_URL, 'Address copied'); l2$('tp-key').onclick = ()=> copy('Bearer ' + syncToken(), 'Copied. Paste it only into your own shortcut');
    l2$('tp-check').onclick = async ()=>{ tapBlank = 0; const n = await tapPull(true); if(!n) showToast(tapErr || (tapBlank ? 'A tap arrived empty. Check step 2' : 'Nothing new yet')); }; }
  l2$('taps-body').querySelectorAll('[data-tpc]').forEach(s=> s.onchange = ()=>{ const c = s.dataset.tpc; set({cards: Object.assign({}, tapSet().cards, {[c]: s.value})}); txns = txns.map(t=> t.live && t.tapCard === c ? {...t, acct: s.value} : t); save(K.txns, txns); render(); });
  openSheet('taps-backdrop');
}
l2$('open-taps').onclick = ()=>{ buzz(); openTaps(); }; tapRow();
