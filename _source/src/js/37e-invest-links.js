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
    const cands = (pool[cat] || (pool[cat] = invMoneyInTrades(cat))).filter(tr=> !tr.bankTxn || tr.bankTxn === t.id);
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
    if(tr.src === 'bank') return 'Bought ' + fmtQty(tr.qty) + ' ' + tr.sym + ' at ' + money(tr.price) + ' each';
    return 'Matched: ' + (tr.kind === 'deposit' ? 'deposit' : (tr.kind === 'buy' ? tr.sym + ' buy' : tr.kind)) + ', ' + fmtDay(tr.date);
  }
  if(L.status === 'checked') return 'In your ' + fmtDay(L.on) + ' holdings check';
  if(L.status === 'waiting') return 'Tap to pick what you bought';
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
    (w > 0.005 ? '<p class="note" style="margin:8px 4px 0;">Waiting money counts at what you paid, so your net worth stays right. Tap one to pick what you bought: it becomes an \u201cI bought more\u201d entry at that day\u2019s price.</p>' : '') +
    '</div>';
}

// ---------- on the transaction ----------
// v75: an Investing payment becomes a real buy. Pick the coin, Ledger finds its
// Coinbase price on that day, works out roughly how much you got (you can type
// the exact amount from your Coinbase app) and adds an "I bought more" entry.
// A Coinbase file imported later replaces it with the exact buy (see
// absorbBankBuys), so it is never counted twice.
const INV_COMMON = {crypto: ['BTC','ETH','SOL'], shares: []};
let ibPick = null;   // {txnId, cat, sym, price, src, qty, busy, err}
function ibSymbols(cat){
  const S = invCategory(cat);
  const held = S.held.map(p=>p.sym);
  const common = INV_COMMON[invCatInfo(cat).type] || [];
  return held.concat(common.filter(x=> !held.includes(x))).filter(x=> !STABLE[x]).slice(0, 8);
}
async function coinPriceOn(sym, day){
  // 1. Coinbase's own pound price for that day.
  try{
    const rows = await fetchJSON('https://api.exchange.coinbase.com/products/' + sym + '-GBP/candles?granularity=86400&start=' + day + 'T00:00:00Z&end=' + day + 'T23:59:59Z', 8000);
    const r = Array.isArray(rows) && rows.find(x=> Array.isArray(x) && ymd(new Date(x[0]*1000)) === day);
    if(r && r[4] > 0) return {gbp: (Number(r[1]) + Number(r[2]) + Number(r[4])) / 3, src: 'day'};
  }catch(e){}
  // 2. Dollar history Ledger already keeps, times that day's rate.
  const dp = dayPrice('crypto', sym, day);
  if(dp > 0) return {gbp: dp, src: 'day'};
  // 3. Today's price, flagged so it is put right when Ledger is next online.
  const lp = livePrice('crypto', sym) || invPrice('crypto', sym, invCategory('crypto').P[sym]);
  return lp > 0 ? {gbp: lp, src: 'guess'} : null;
}
function ibBankTrade(t){ return invest.trades.find(tr=> tr.bankTxn === t.id) || null; }
function ibAddBuy(t, cat, sym, qty, price, guess){
  snapshot('Bought ' + sym + ' from your bank');
  const tr = {id: uid(), ext: 'bank:' + t.id, src: 'bank', bankTxn: t.id, cat, sym, kind: 'buy', date: t.date, ts: t.date + ' 12:00:00',
    qty, gbp: t.amount, fee: 0, price: t.amount / qty, dayPrice: price, fromBank: true,
    note: 'From your bank: ' + String(t.desc||'').split(' · ')[0], priceGuess: guess ? 1 : 0};
  invest.trades.push(tr); sortTrades(); saveInvest();
  txns = txns.map(x=> x.id === t.id ? {...x, investCat: cat, investTrade: tr.id} : x);
  save(K.txns, txns);
  sfx('arcade'); buzz();
  showToast('Added to ' + esc(invCatInfo(cat).name) + ': <b>' + fmtQty(qty) + ' ' + esc(sym) + '</b>', ()=>{ ibRemoveBuy(t.id); render(); });
  render();
}
function ibRemoveBuy(txnId){
  const had = invest.trades.some(tr=> tr.bankTxn === txnId);
  if(had){ invest.trades = invest.trades.filter(tr=> tr.bankTxn !== txnId); saveInvest(); }
  txns = txns.map(x=> x.id === txnId && x.investTrade ? (n=>{ delete n.investTrade; return n; })({...x}) : x);
  save(K.txns, txns);
}
// Someone deleted or re-filed the payment: its buy goes with it.
function ibForget(txnId){ if(invest.trades.some(tr=> tr.bankTxn === txnId)){ invest.trades = invest.trades.filter(tr=> tr.bankTxn !== txnId); saveInvest(); } }

function renderTxnInvest(t){
  const box = document.getElementById('t-inv');
  if(!box) return;
  const sel = document.getElementById('t-cat');
  const isInv = t ? (t.dir === 'out' && (sel ? sel.value : t.cat) === 'invested') : false;
  if(!isInv || !invCatIds().length){ box.innerHTML = ''; box.hidden = true; return; }
  const cur = bankInvestCat(t);
  const saved = !!(t.id && txns.some(x=>x.id===t.id && x.cat==='invested'));
  const L = saved ? bankInvestLinks().byTxn[t.id] : null;
  const mine = saved ? ibBankTrade(t) : null;
  const catChips = '<span class="ib-chips">' + invCatIds().map(id=> '<button type="button" class="chip' + (id === cur ? ' on' : '') + '" data-ibcat="' + esc(id) + '">' + esc(invCatInfo(id).name) + '</button>').join('') + '</span>';
  let body = '';
  if(!saved){
    body = '<span class="mb-sub">Save it, then pick what you bought.</span>' + catChips;
  } else if(L && L.status === 'matched' && !mine){
    body = '<span class="mb-sub">' + esc(invLinkLine(t)) + '. Already in Assets.</span>' + catChips;
  } else if(mine){
    body = '<span class="mb-sub">' + esc(invLinkLine(t)) + (mine.priceGuess ? ' (today\'s price for now, fixed when online)' : '') + '</span>' +
      '<span class="ib-chips"><button type="button" class="chip" id="ib-change">Change</button></span>';
  } else {
    const P = ibPick && ibPick.txnId === t.id && ibPick.cat === cur ? ibPick : null;
    const isCrypto = isCryptoCat(cur);
    body = (L && L.status === 'checked' ? '<span class="mb-sub">' + esc(invLinkLine(t)) + '. Add it as a buy anyway if you like.</span>' : '<span class="mb-sub">What did you buy?</span>') + catChips +
      '<span class="ib-chips ib-syms">' + ibSymbols(cur).map(x=> '<button type="button" class="chip' + (P && P.sym === x ? ' on' : '') + '" data-ibsym="' + esc(x) + '">' + esc(x) + '</button>').join('') +
      '<button type="button" class="chip" data-ibsym="__other">Other…</button></span>';
    if(P && P.sym){
      if(P.busy) body += '<span class="ib-calc">Finding the ' + esc(P.sym) + ' price on ' + esc(fmtDay(t.date)) + '…</span>';
      else if(P.err) body += '<span class="ib-calc err">' + esc(P.err) + '</span>';
      if(!P.busy && (P.price > 0 || !isCrypto)){
        body += '<span class="ib-calc">' + (P.price > 0 ? esc(P.sym + ' was ' + money(P.price) + (P.src === 'guess' ? ' (today\'s price: offline)' : ' on ' + fmtDay(t.date))) + '. ' : '') + 'How many did you get?</span>' +
          '<span class="ib-qty"><input type="number" id="ib-qty" inputmode="decimal" step="any" value="' + (P.qty ? +Number(P.qty).toPrecision(6) : '') + '" placeholder="Amount of ' + esc(P.sym) + '"><b>' + esc(P.sym) + '</b></span>' +
          '<span class="mb-sub">' + (isCrypto ? 'Worked out from what you paid. Check it against your Coinbase app if you like.' : 'From your broker app.') + '</span>' +
          '<button type="button" class="btn ib-add" id="ib-add">Add as “I bought more”</button>';
      }
    }
  }
  box.innerHTML = '<div class="mb-panel on ib-panel"><div class="mb-ico">' + INV_ICON + '</div><div class="mb-txt">' +
      '<span class="mb-k">In Assets</span><span class="mb-nm">Goes to ' + esc(invCatInfo(cur).name) + '</span>' + body + '</div>' +
      (saved ? '<div class="mb-btns"><button type="button" class="chip" id="t-inv-open">Open</button></div>' : '') + '</div>';
  box.hidden = false;
  const again = ()=> renderTxnInvest(txns.find(x=>x.id===t.id) || t);
  box.querySelectorAll('[data-ibcat]').forEach(b=> b.onclick = ()=>{
    if(!saved){ pendingInvestCat = b.dataset.ibcat; t.investCat = b.dataset.ibcat; renderTxnInvest(t); return; }
    txns = txns.map(x=> x.id === t.id ? {...x, investCat: b.dataset.ibcat} : x);
    save(K.txns, txns); render(); ibPick = null; again();
  });
  box.querySelectorAll('[data-ibsym]').forEach(b=> b.onclick = async ()=>{
    let sym = b.dataset.ibsym;
    if(sym === '__other'){ sym = (prompt(isCryptoCat(cur) ? 'Which coin? (its code, e.g. ADA)' : 'Which holding? (its code)') || '').trim().toUpperCase().replace(/[^A-Z0-9.]/g,''); if(!sym) return; }
    ibPick = {txnId: t.id, cat: cur, sym, busy: isCryptoCat(cur)};
    again();
    if(!isCryptoCat(cur)) return;
    const r = await coinPriceOn(sym, t.date);
    if(!ibPick || ibPick.txnId !== t.id || ibPick.sym !== sym) return;
    ibPick.busy = false;
    if(r){ ibPick.price = r.gbp; ibPick.src = r.src; ibPick.qty = t.amount / r.gbp; }
    else ibPick.err = 'Could not get a price for ' + sym + '. Type how many you got instead.';
    if(!r) ibPick.price = 0;
    again();
  });
  const add = document.getElementById('ib-add');
  if(add) add.onclick = ()=>{
    const q = Number(document.getElementById('ib-qty').value);
    if(!(q > 0)){ document.getElementById('ib-qty').focus(); return; }
    const P = ibPick; ibPick = null;
    // Left as worked out (the box only shows 6 digits): keep the exact figure.
    const qq = (P.qty && Math.abs(q - P.qty) / P.qty < 1e-5) ? P.qty : q;
    ibAddBuy(txns.find(x=>x.id===t.id), cur, P.sym, qq, P.price || t.amount / qq, P.src === 'guess');
    again();
  };
  const ch = document.getElementById('ib-change');
  if(ch) ch.onclick = ()=>{ ibRemoveBuy(t.id); render(); again(); };
  const o = document.getElementById('t-inv-open');
  if(o) o.onclick = ()=>{ closeSheet('txn-backdrop'); document.querySelector('[data-view=assets]').click(); setTimeout(()=>openInv(cur), 250); };
}

// A Coinbase file brings the exact buy: it replaces the one made from your bank
// payment, and the payment now points at it. Same coin, within 4 days, about
// the same money. Returns how many were swapped.
function absorbBankBuys(fresh){
  let n = 0;
  const repoint = {};
  for(const c of fresh){
    if(c.kind !== 'buy' || !c.fromBank) continue;
    const paid = (Number(c.gbp)||0) + (Number(c.fee)||0);
    const bank = invest.trades.find(tr=> tr.src === 'bank' && tr.sym === c.sym && Math.abs(daysApart(tr.date, c.date)) <= INV_MATCH_DAYS &&
      Math.abs(tr.gbp - paid) <= Math.max(2, tr.gbp * 0.06));
    if(!bank) continue;
    invest.trades = invest.trades.filter(tr=> tr !== bank);
    repoint[bank.bankTxn] = c.id; n++;
  }
  if(n){
    txns = txns.map(t=> repoint[t.id] ? {...t, investTrade: repoint[t.id]} : t);
    save(K.txns, txns);
  }
  return n;
}
// Bought while offline at today's price: put the real day's price on it.
async function fixBankBuyPrices(){
  const todo = invest.trades.filter(tr=> tr.src === 'bank' && tr.priceGuess);
  let n = 0;
  for(const tr of todo){
    const r = await coinPriceOn(tr.sym, tr.date);
    if(r && r.src === 'day'){ tr.qty = tr.gbp / r.gbp; tr.price = r.gbp; tr.dayPrice = r.gbp; tr.priceGuess = 0; n++; }
  }
  if(n){ saveInvest(); render(); }
  return n;
}
const INV_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19h16"/><path d="M4 15l4-6 4 2 4-5 4 4"/></svg>';
document.getElementById('t-cat').addEventListener('change', ()=>{
  const t = editingTxn ? txns.find(x=>x.id===editingTxn) : {dir: txnDir, desc: document.getElementById('t-desc').value};
  if(t) renderTxnInvest({...t, dir: txnDir, investCat: t.investCat || pendingInvestCat || undefined});
});
