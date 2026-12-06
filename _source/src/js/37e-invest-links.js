// ============================================================
// v74: money you tag Investing shows up in Assets.
//
// A card payment to Coinbase leaves your bank, so it has to arrive somewhere,
// or your net worth drops by money you still own. Each Investing transaction
// (dir out, cat 'invested') goes to an investment category (guessed from the
// shop, or `investCat` if you picked one) and is in one of three states:
//   matched  - the same money is already in Assets: a Coinbase card buy or
//              deposit, or a buy you added by hand, within 4 days and about
//              the same amount (fees and exchange rates move it a little).
//              Counted once, as that entry. Nothing added.
//   checked  - you checked that category's holdings on or after that day, so
//              the value you typed already includes it. Nothing added.
//   waiting  - neither yet. Counted at what you paid, as "waiting to be
//              matched", until a file brings the buy in or you next check.
// Nothing is written to your investments: this is worked out each time, so a
// later Coinbase import simply turns "waiting" into "matched".
// ============================================================
const INV_MATCH_DAYS = 4;
const INV_CRYPTO_RE = /coinbase|binance|kraken|crypto\.com|bitstamp|gemini|swyftx|coinjar|bybit|okx|kucoin|revolut x|bitpanda/i;
const INV_SHARES_RE = /pearler|vanguard|trading ?212|freetrade|hargreaves|aj bell|interactive brokers|ibkr|etoro|nutmeg|moneybox|stake|commsec|selfwealth|raiz|spaceship|chip/i;

function bankInvestCat(t){
  const ids = invCatIds();
  if(t.investCat && ids.includes(t.investCat)) return t.investCat;
  const hay = String(t.desc||'') + ' ' + String(t.memo||'') + ' ' + String(t.note||'');
  const byType = ty => ids.find(id => invCatInfo(id).type === ty);
  if(INV_CRYPTO_RE.test(hay) && byType('crypto')) return byType('crypto');
  if(INV_SHARES_RE.test(hay) && byType('shares')) return byType('shares');
  return ids[0] || null;
}
// Entries in Assets that represent money arriving from your bank.
function invMoneyInTrades(cat){
  return invest.trades.filter(tr=>{
    const mine = tr.cat === cat || (isCryptoCat(cat) && tr.cat === 'cash' && tr.src === 'coinbase');
    if(!mine) return false;
    return tr.kind === 'deposit' || tr.fromBank || (tr.src !== 'coinbase' && tr.kind === 'buy');
  });
}
function invTradePaid(tr){ return (Number(tr.gbp)||0) + (tr.fromBank ? (Number(tr.fee)||0) : 0); }

let invLinkCache = null;
function bankInvestLinks(){
  const rev = (typeof window !== 'undefined' && window.__ledgerRev) || 0;
  if(invLinkCache && invLinkCache.rev === rev && invLinkCache.arr === txns && invLinkCache.inv === invest.trades) return invLinkCache;
  const byTxn = Object.create(null), waiting = Object.create(null), usedTrade = Object.create(null);
  const list = txns.filter(t=> t.dir === 'out' && t.cat === 'invested')
                   .sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const pool = Object.create(null);
  for(const t of list){
    const cat = bankInvestCat(t);
    if(!cat){ byTxn[t.id] = {cat:null, status:'nocat'}; continue; }
    const cands = pool[cat] || (pool[cat] = invMoneyInTrades(cat));
    // Your own choice first.
    let best = null;
    if(t.investTrade === 'none'){ best = null; }
    else if(t.investTrade){ best = cands.find(tr=> tr.id === t.investTrade && !usedTrade[tr.id]) || null; }
    if(!best && t.investTrade !== 'none'){
      let bestScore = Infinity;
      const tol = Math.max(2, t.amount * 0.06);
      for(const tr of cands){
        if(usedTrade[tr.id]) continue;
        const gap = Math.abs(daysApart(t.date, tr.date));
        // A buy you typed in yourself may be dated a few days later than the card payment.
        if(gap > (tr.src === 'coinbase' ? INV_MATCH_DAYS : 10)) continue;
        const diff = Math.min(Math.abs(t.amount - invTradePaid(tr)), Math.abs(t.amount - (Number(tr.gbp)||0)));
        if(diff > tol) continue;
        const score = diff + gap * 0.5;
        if(score < bestScore){ best = tr; bestScore = score; }
      }
    }
    if(best){ usedTrade[best.id] = t.id; byTxn[t.id] = {cat, status:'matched', trade: best}; continue; }
    const check = invest.trades.find(tr=> tr.cat === cat && (tr.kind === 'value' || tr.kind === 'adjust') && tr.date >= t.date);
    if(check){ byTxn[t.id] = {cat, status:'checked', on: check.date}; continue; }
    byTxn[t.id] = {cat, status:'waiting'};
    (waiting[cat] || (waiting[cat] = [])).push(t);
  }
  invLinkCache = {rev, arr: txns, inv: invest.trades, byTxn, waiting, usedTrade};
  return invLinkCache;
}
function invWaiting(cat, upto){
  const w = bankInvestLinks().waiting[cat] || [];
  return w.reduce((s,t)=> s + (!upto || t.date <= upto ? t.amount : 0), 0);
}
function invBankRows(cat){
  const L = bankInvestLinks();
  return txns.filter(t=> t.dir === 'out' && t.cat === 'invested' && L.byTxn[t.id] && L.byTxn[t.id].cat === cat)
             .sort((a,b)=> a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
}
function invLinkLine(t){
  const L = bankInvestLinks().byTxn[t.id];
  if(!L) return '';
  if(L.status === 'matched'){
    const tr = L.trade;
    return 'Matched: ' + (tr.kind === 'deposit' ? 'deposit' : (tr.kind === 'buy' ? tr.sym + ' buy' : tr.kind)) + ', ' + fmtDay(tr.date);
  }
  if(L.status === 'checked') return 'In your ' + fmtDay(L.on) + ' holdings check';
  if(L.status === 'waiting') return 'Waiting to be matched';
  return 'Add an investment category to show it in Assets';
}

// ---------- in Assets: the category page ----------
function invBankHTML(cat){
  const rows = invBankRows(cat);
  if(!rows.length) return '';
  const w = invWaiting(cat);
  const shown = rows.slice(0, 8);
  return '<div class="inv-sec'+(rows.length > 8 ? '' : ' open')+'"><div class="rule">From your bank'+
      (w > 0.005 ? ' <span class="ib-wait">' + money0(w) + ' waiting</span>' : '') + '</div>' +
    '<div class="card">' + (rows.length > 8 ? rows : shown).map(t=>{
      const L = bankInvestLinks().byTxn[t.id] || {};
      const ico = L.status === 'matched' ? '<span class="ib-st ok">&#10003;</span>' : L.status === 'waiting' ? '<span class="ib-st wait">&bull;</span>' : '<span class="ib-st chk">&#10003;</span>';
      return '<button class="lrow tap" data-ibtxn="' + esc(t.id) + '"><div class="tx-main">' + ico + '<div class="tx-text">' +
        '<div class="d1">' + esc(String(t.desc||'Investing').split(' · ')[0]) + '</div>' +
        '<div class="d2">' + esc(invLinkLine(t)) + '</div></div></div>' +
        '<div class="amtcol"><b class="fig">' + money(t.amount) + '</b><span class="sub">' + esc(fmtDay(t.date)) + '</span></div></button>';
    }).join('') + '</div>' +
    (w > 0.005 ? '<p class="note" style="margin:8px 4px 0;">Waiting money counts at what you paid, so your net worth stays right. It turns into the real holding when you import your ' + (isCryptoCat(cat) ? 'Coinbase' : 'broker') + ' file or check your holdings on Sunday.</p>' : '') +
    '</div>';
}

// ---------- on the transaction ----------
function renderTxnInvest(t){
  const box = document.getElementById('t-inv');
  if(!box) return;
  const sel = document.getElementById('t-cat');
  const isInv = t ? (t.dir === 'out' && (sel ? sel.value : t.cat) === 'invested') : false;
  if(!isInv || !invCatIds().length){ box.innerHTML = ''; box.hidden = true; return; }
  const cur = bankInvestCat(t);
  const L = t.id ? bankInvestLinks().byTxn[t.id] : null;
  box.innerHTML = '<div class="mb-panel on"><div class="mb-ico">' + INV_ICON + '</div><div class="mb-txt">' +
      '<span class="mb-k">In Assets</span><span class="mb-nm">Goes to ' + esc(invCatInfo(cur).name) + '</span>' +
      '<span class="mb-sub">' + esc(L ? invLinkLine(t) + (L.status === 'waiting' ? ', counted at ' + money(t.amount) + ' for now' : '') : 'Shows in Assets once saved') + '</span>' +
      '<span class="ib-chips">' + invCatIds().map(id=> '<button type="button" class="chip' + (id === cur ? ' on' : '') + '" data-ibcat="' + esc(id) + '">' + esc(invCatInfo(id).name) + '</button>').join('') + '</span></div>' +
      (t.id ? '<div class="mb-btns"><button type="button" class="chip" id="t-inv-open">Open</button></div>' : '') + '</div>';
  box.hidden = false;
  box.querySelectorAll('[data-ibcat]').forEach(b=> b.onclick = ()=>{
    if(!t.id){ pendingInvestCat = b.dataset.ibcat; t.investCat = b.dataset.ibcat; renderTxnInvest(t); return; }
    txns = txns.map(x=> x.id === t.id ? {...x, investCat: b.dataset.ibcat} : x);
    save(K.txns, txns); render();
    renderTxnInvest(txns.find(x=>x.id===t.id));
  });
  const o = document.getElementById('t-inv-open');
  if(o) o.onclick = ()=>{ closeSheet('txn-backdrop'); document.querySelector('[data-view=assets]').click(); setTimeout(()=>openInv(cur), 250); };
}
const INV_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19h16"/><path d="M4 15l4-6 4 2 4-5 4 4"/></svg>';
document.getElementById('t-cat').addEventListener('change', ()=>{
  const t = editingTxn ? txns.find(x=>x.id===editingTxn) : {dir: txnDir, desc: document.getElementById('t-desc').value};
  if(t) renderTxnInvest({...t, dir: txnDir, investCat: t.investCat || pendingInvestCat || undefined});
});
