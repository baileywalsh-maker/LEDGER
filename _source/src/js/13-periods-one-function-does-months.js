// ============================================================
// Periods — one function does months, weeks and anything else,
// so a month card and a week card can never disagree.
// ============================================================
// ------------------------------------------------------------
// Refunds are not income, and the thing they refund is not spending
// ------------------------------------------------------------
// The fuel pump takes 99 pounds, you put 37 pounds in the tank, and days later
// the difference comes back. Counting the 99 as spending and the 62 as money in
// makes both figures wrong even though they cancel out: the category is
// overstated, and a month's "income" includes money that was always yours.
// So a refund is matched back to what it refunds, and both sides drop away.
//
// v73: pairing now looks across week and month edges. The pump takes 99 on
// Saturday and hands 60 back on Monday: the 60 comes off the Saturday purchase,
// so Saturday's week shows 39 spent and Monday's week shows no fake "income".
// Spending always counts on the day you bought, minus whatever came back.
//
// Two rules keep this from ever inventing a number:
//   - a refund can never exceed what was actually spent with that merchant;
//   - it only reaches back REFUND_WINDOW_DAYS, never forward.
const REFUND_WINDOW_DAYS = 21;

// Money in that you have filed as real earnings is never a refund, whatever the
// description says. Your own filing beats any guess this could make.
const NOT_A_REFUND = {income:1, gift:1, trading:1, transfers:1, own:1};
// Money that only changed place: investments, and between your own accounts.
function isMoved(cat){ return cat === 'invested' || cat === 'own'; }

const daysApart = (a, b) => Math.round((parseYMD(b) - parseYMD(a)) / 86400000);

// v73: money back you linked by hand. `backFor` on a money-in names the purchase
// it pays back (a friend's share of dinner, a part refund). Your link beats any
// guess. The money in can never take off more than the purchase cost; anything
// over that still counts as ordinary money in. `backNo` means you said it is
// not money back, so Ledger stops asking.
function linkTarget(t){
  if(!t || t.dir !== 'in' || !t.backFor) return null;
  const p = txnById(t.backFor);
  return (p && p.dir === 'out') ? p : null;
}
function txnById(id){
  if(!id) return null;
  const m = pairCache && pairCache.byId;
  if(m && m[id] && m[id].id === id) return m[id];
  return txns.find(x=>x.id===id) || null;
}

// One pass over every transaction, remembered until the next save, so a month
// card, a week card and a calendar day can never disagree.
//   off[purchaseId]   how much has come back against that purchase
//   used[moneyInId]   how much of that money in went to a purchase
//   back[purchaseId]  [{id, amt, linked}] where it came from
let pairCache = null;
function pairing(){
  const rev = (typeof window !== 'undefined' && window.__ledgerRev) || 0;
  if(pairCache && pairCache.arr === txns && pairCache.len === txns.length && pairCache.rev === rev) return pairCache;
  const byId = Object.create(null);
  for(const t of txns) byId[t.id] = t;
  pairCache = {arr: txns, len: txns.length, rev, byId};
  const off = Object.create(null), used = Object.create(null), back = Object.create(null);
  const note = (pid, id, amt, linked)=>{ (back[pid] || (back[pid] = [])).push({id, amt, linked}); };

  // 1. Your links first, oldest money in first.
  const linked = txns.filter(t=> t.dir === 'in' && t.backFor && byId[t.backFor] && byId[t.backFor].dir === 'out')
                     .sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  for(const r of linked){
    const p = byId[r.backFor];
    const room = p.amount - (off[p.id] || 0);
    const amt = Math.max(0, Math.min(r.amount, room));
    if(amt <= 0.005) continue;
    off[p.id] = (off[p.id] || 0) + amt; used[r.id] = amt; note(p.id, r.id, amt, true);
  }

  // v87: the bank gives a charge and what it hands back on that same charge one
  // reference (a fuel pump holds 99, then returns the rest). That is certain, so it goes first.
  const byBank = Object.create(null);
  if(typeof bankId === 'function') txns.forEach(t=>{ if(t.dir !== 'out' || t.auto) return; const id = bankId(t); if(id) (byBank[id] || (byBank[id] = [])).push(t); });
  for(const r of txns){
    if(r.dir !== 'in' || r.backFor || r.backNo || isMoved(r.cat)) continue;
    const id = typeof bankId === 'function' ? bankId(r) : '', same = id && byBank[id]; if(!same) continue;
    let left = r.amount;
    for(const p of same){ const amt = Math.min(left, p.amount - (off[p.id] || 0)); if(amt <= 0.005) continue; off[p.id] = (off[p.id] || 0) + amt; used[r.id] = (used[r.id] || 0) + amt; note(p.id, r.id, amt, false); left -= amt; }
  }

  // 2. Then the automatic match, for refunds from the same shop.
  const outs = txns.filter(t=> t.dir === 'out' && !t.auto)
                   .sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const ins = txns.filter(t=> t.dir === 'in' && !used[t.id] && !t.backFor && !t.backNo && !NOT_A_REFUND[t.cat || ''] && !fromAPerson(t))
                  .sort((a,b)=> a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const outDates = outs.map(t=>t.date);
  const lowerBound = d => { let lo = 0, hi = outDates.length; while(lo < hi){ const m = (lo+hi)>>1; if(outDates[m] < d) lo = m+1; else hi = m; } return lo; };
  for(const r of ins){
    const key = merchantKey(r.desc || '');
    if(!key || key.length < 3) continue;
    const from = ymd(new Date(parseYMD(r.date).getTime() - REFUND_WINDOW_DAYS*86400000));
    let best = null, bestGap = null;
    for(let i = lowerBound(from); i < outs.length && outs[i].date <= r.date; i++){
      const t = outs[i];
      if(!merchantAgrees(key, t)) continue;
      // Never hand back more than was spent - that is a rebate, not a reversal.
      if((t.amount - (off[t.id] || 0)) < r.amount - 0.005) continue;
      const gap = daysApart(t.date, r.date);
      if(bestGap === null || gap <= bestGap){ best = t; bestGap = gap; }
    }
    if(best){ off[best.id] = (off[best.id] || 0) + r.amount; used[r.id] = r.amount; note(best.id, r.id, r.amount, false); }
  }
  pairCache.off = off; pairCache.used = used; pairCache.back = back;
  return pairCache;
}
// A bank transfer or deposit is money from a person, never a shop refund: it is
// only ever linked by you. Matching it by name would let "Test Person" pay off
// a purchase at "Testtown Fuel".
function fromAPerson(t){
  if(/Transaction Details Type:\s*(DEPOSIT|TRANSFER)/i.test(String(t.note||''))) return true;
  return /\u00b7\s*(DEPOSIT|TRANSFER)\b/i.test(String(t.desc||'')) || / · (DEPOSIT|TRANSFER)\b/i.test(String(t.desc||''));
}
// Kept for anything that still asks for the old shape.
function matchRefunds(){ const p = pairing(); return {off: p.off, used: p.used}; }

// Is this category money you spend? A money in filed under one (a part refund
// at the pump, a shop handing money back) is never earnings.
const isSpendCat = c => !!c && !NOT_A_REFUND[c] && c !== 'refunds' && typeof catKind === 'function' && catKind(c) === 'spend';

function totalsOf(inRange, s, e){
  const P = pairing(), off = P.off, used = P.used;
  let inn = 0, out = 0, refundsBack = 0, movedOut = 0, movedIn = 0, backLinked = 0;
  const byCat = {};
  for(const t of inRange){
    if(t.cat === 'own') continue;   // v87: your own money, only somewhere else
    // v64: moved to or from your investments - not spending, not earnings
    if(t.cat === 'invested' && t.dir !== 'transfer'){
      if(t.dir === 'out') movedOut += t.amount; else if(t.dir === 'in') movedIn += t.amount;
      continue;
    }
    if(t.dir === 'in'){
      // The part that paid back a purchase already came off that purchase.
      const rest = t.amount - (used[t.id] || 0);
      if(used[t.id] && t.backFor) backLinked += used[t.id];
      if(rest > 0.005){
        // v63: filed as Refunds but not paired: still not earnings.
        // v73: same for money in filed under a spending category. But what is
        // left over after a link (paid back more than it cost) is money in.
        if(!used[t.id] && (t.cat === 'refunds' || isSpendCat(t.cat))) refundsBack += rest;
        else inn += rest;
      }
    }
    if(t.dir === 'out'){
      const amt = t.amount - (off[t.id] || 0);
      if(amt <= 0.005) continue;          // paid back in full: it never cost you
      out += amt;
      const c = t.cat || '__none';
      byCat[c] = (byCat[c]||0) + amt;
    }
    // transfers are movement between your own pots, never income or spending
  }
  out -= refundsBack;
  return {inn, out, net: inn - out, refundsBack, backLinked, movedOut, movedIn, count: inRange.length, byCat, txns: inRange,
          start: s, end: e, refundOff: off, refundUsed: used};
}

function periodTotals(startD, endD){
  const s = ymd(startD), e = ymd(endD);
  return totalsOf(txns.filter(t=> t.date >= s && t.date <= e), s, e);
}
