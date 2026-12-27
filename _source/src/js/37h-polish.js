// ============================================================
// v79: polish. A live $ / £ converter, hide-my-figures, and a
// little more on the Spent card. Display only: no saved money data.
// ============================================================
const K_FX = 'ledger:fxusd', K_HIDE = 'ledger:hidefig';   // phone-only, never synced
const P_ICON = {
  fx:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
  eye:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  off:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.2A10.9 10.9 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-2.6 3.400M6.600 6.600C3.700 8.500 2 12 2 12s3.500 7 10 7a10 10 0 0 0 4.4-1"/></svg>'
};

// ---------- $ / £ ----------
function fxCached(){ try{ const c = JSON.parse(localStorage.getItem(K_FX)); return c && c.rate > 0 ? c : null; }catch(e){ return null; } }
// rate = pounds for one US dollar. Coinbase's public rate moves through the
// day; the daily bank reference rate is the fallback.
let fxBusy = null, fxFailed = false;
function fxRefresh(force){
  const c = fxCached();
  if(!force && c && Date.now() - c.at < 10*60*1000) return Promise.resolve(c);
  if(fxBusy) return fxBusy;
  fxBusy = (async()=>{
    let got = null;
    try{
      const d = await fetchJSON('https://api.coinbase.com/v2/exchange-rates?currency=USD', 6000);
      const n = Number(d && d.data && d.data.rates && d.data.rates.GBP);
      if(n > 0) got = {rate: n, at: Date.now(), src: 'live', date: todayYMD()};
    }catch(e){}
    if(!got) try{ const r = await fetchRate('USD', 'GBP'); got = {rate: r.rate, at: Date.now(), src: 'daily', date: r.date}; }catch(e){}
    fxFailed = !got;
    if(got) try{ localStorage.setItem(K_FX, JSON.stringify(got)); }catch(e){}
    fxBusy = null;
    return got || fxCached();
  })();
  return fxBusy;
}
const fxNum = v => { const n = Number(String(v).replace(/[^0-9.]/g,'')); return isFinite(n) ? n : 0; };
const fxShow = n => n ? n.toLocaleString('en-GB', {minimumFractionDigits:2, maximumFractionDigits:2}) : '';
let fxLast = 'usd';
function fxSum(from){
  const c = fxCached(), u = l2$('fx-usd'), g = l2$('fx-gbp');
  if(from) fxLast = from;
  if(!c) return;
  if(fxLast === 'usd') g.value = fxShow(fxNum(u.value) * c.rate);
  else u.value = fxShow(fxNum(g.value) / c.rate);
}
function fxPaint(){
  const c = fxCached(), big = l2$('fx-rate'), note = l2$('fx-note');
  if(!c){ big.textContent = fxFailed ? 'No rate yet' : 'Getting the rate…'; note.textContent = fxFailed ? 'Connect to the internet and tap Refresh.' : ''; }
  else {
    big.innerHTML = '$1 = <b>£' + c.rate.toFixed(4) + '</b>';
    const t = new Date(c.at).toLocaleTimeString('en-GB', {hour:'2-digit', minute:'2-digit'});
    const d = parseYMD(c.date || todayYMD()).toLocaleDateString('en-GB', {day:'numeric', month:'short'});
    note.textContent = '£1 = $' + (1/c.rate).toFixed(4) + ' · ' +
      (fxFailed ? 'offline, last rate from ' + d : c.src === 'live' ? 'live, checked ' + t : 'daily bank rate, ' + d);
    fxSum();
  }
  const sw = l2$('fx-under'), can = curCode() === 'GBP';
  sw.hidden = !can;
  sw.classList.toggle('on', secOn() && secCode() === 'USD');
  sw.setAttribute('aria-pressed', sw.classList.contains('on'));
}
function openConverter(){
  openSheet('fx-backdrop');
  fxPaint();
  fxRefresh().then(fxPaint);
}
// The second line under every figure, in dollars. Uses the existing "Second
// currency" setting and puts back whatever was there before when turned off.
function fxToggleUnder(){
  const c = fxCached();
  if(secOn() && secCode() === 'USD'){
    if(settings.secPrev) settings.secondary = settings.secPrev; else delete settings.secondary;
    delete settings.secPrev;
  } else {
    if(!c){ showToast('No rate yet. Try again when you are online.'); return; }
    if(settings.secondary && settings.secondary.code !== 'USD') settings.secPrev = settings.secondary;
    settings.secondary = {code:'USD', rate: 1 / c.rate, rateDate: c.date || todayYMD(), manual: false};
  }
  save(K.settings, settings);
  buzz(); render(); fxPaint();
}

// ---------- hide my figures ----------
let hideOn = false; try{ hideOn = localStorage.getItem(K_HIDE) === '1'; }catch(e){}
const MONEY_RE = /(£|\$|€)\s?\d/;
const HIDE_ROOTS = ['view-home', 'view-spend', 'view-assets', 'ci-body'];
// v80: the sheets too (a transaction, an account, investment pages).
function hideRoots(){
  return HIDE_ROOTS.map(l2$).concat([...document.querySelectorAll('.backdrop:not(#fx-backdrop)')]).filter(Boolean);
}
function hideScan(){
  hideRoots().forEach(root=>{
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; while((n = walk.nextNode())) if(MONEY_RE.test(n.nodeValue) && n.parentElement) n.parentElement.classList.add('amt-x');
  });
}
function hidePaint(){
  document.body.classList.toggle('hide-fig', hideOn);
  const b = l2$('tb-eye');
  if(b){ b.innerHTML = hideOn ? P_ICON.off : P_ICON.eye; b.setAttribute('aria-pressed', hideOn); b.setAttribute('aria-label', hideOn ? 'Show figures' : 'Hide figures'); b.classList.toggle('on', hideOn); }
  if(hideOn) hideScan();
}
let hideQueued = false;
const hideWatch = new MutationObserver(()=>{
  if(!hideOn || hideQueued) return;
  hideQueued = true;
  requestAnimationFrame(()=>{ hideQueued = false; hideScan(); });
});

// ---------- Spent card: a day, and the days you spent nothing ----------
function spentStats(){
  const tot = l2$('s-total'); if(!tot) return;
  if(!l2$('l2-spentsub')) tot.insertAdjacentHTML('afterend', '<div class="l2-spentsub" id="l2-spentsub"></div>');
  const box = l2$('l2-spentsub');
  const [y, m] = spendMonth.split('-').map(Number);
  const isNow = spendMonth === monthKey(new Date());
  const days = isNow ? new Date().getDate() : new Date(y, m, 0).getDate();
  // v80: days before the first transaction are unknown, not free.
  const first = txns.reduce((a, t)=> !a || t.date < a ? t.date : a, '');
  let free = 0, known = 0;
  for(let d = 1; d <= days; d++){
    const dt = new Date(y, m-1, d);
    if(ymd(dt) < first) continue;
    known++;
    if(periodTotals(dt, dt).out <= 0.5) free++;
  }
  const mt = monthTotals(spendMonth), out = mt.out, lump = lumpsIn(mt.txns);
  box.innerHTML = out > 0.5
    ? '<span><b class="fig">' + money0(normalIn(mt.txns) / Math.max(1, known)) + '</b> ' + (lump > .5 ? 'on a normal day</span><span><b class="fig">' + money0(lump) + '</b> trips and one-offs' : 'a day') + '</span><span><b class="fig">' + free + '</b> no-spend day' + (free === 1 ? '' : 's') + '</span>'
    : '';
}

// ---------- wiring ----------
(function(){
  document.body.insertAdjacentHTML('beforeend',
    '<div class="backdrop" id="fx-backdrop"><div class="sheet"><div class="grab"></div>' +
    '<h2>Dollars and pounds</h2>' +
    '<div class="fx-rate fig" id="fx-rate"></div><div class="fx-note" id="fx-note"></div>' +
    '<label class="fx-box" for="fx-usd"><span>US dollars</span><div><i>$</i><input id="fx-usd" inputmode="decimal" autocomplete="off" placeholder="0.00"></div></label>' +
    '<label class="fx-box" for="fx-gbp"><span>British pounds</span><div><i>£</i><input id="fx-gbp" inputmode="decimal" autocomplete="off" placeholder="0.00"></div></label>' +
    '<button class="fx-under" id="fx-under"><span>Show $ under every figure</span><i></i></button>' +
    '<button class="btn ghost" id="fx-again">Refresh rate</button>' +
    '</div></div>');
  const bd = l2$('fx-backdrop');
  bd.addEventListener('click', e=>{ if(e.target === bd) closeSheet('fx-backdrop'); });
  l2$('fx-usd').addEventListener('input', ()=> fxSum('usd'));
  l2$('fx-gbp').addEventListener('input', ()=> fxSum('gbp'));
  l2$('fx-under').onclick = fxToggleUnder;
  l2$('fx-again').onclick = ()=>{ buzz(); l2$('fx-note').textContent = 'Checking…'; fxRefresh(true).then(fxPaint); };

  const right = document.querySelector('header.topbar .tb-right');
  if(right){
    right.insertAdjacentHTML('afterbegin',
      '<button id="tb-eye" class="tb-icon"></button><button id="tb-fx" class="tb-icon" aria-label="Dollar and pound converter">' + P_ICON.fx + '</button>');
    l2$('tb-fx').onclick = ()=>{ buzz(); openConverter(); };
    l2$('tb-eye').onclick = ()=>{
      buzz(); hideOn = !hideOn;
      try{ localStorage.setItem(K_HIDE, hideOn ? '1' : '0'); }catch(e){}
      hidePaint();
    };
  }
  hideRoots().forEach(el=> hideWatch.observe(el, {childList: true, subtree: true, characterData: true}));
  hidePaint();
})();
const polishRenderNow = renderNow;
renderNow = function(){
  polishRenderNow();
  if(currentView === 'spend') spentStats();
  if(hideOn) hideScan();
};
