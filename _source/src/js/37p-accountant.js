// ============================================================
// v85: the Accountant. Works out, from what is already in Ledger:
//   - the one step that matters most now, and what it costs to finish it
//   - moves ranked by what each is worth in a year
//   - answers to typed questions ("can I afford 400?", "I got a 500 bonus")
// Everything is worked out on the device from your own figures; nothing is sent
// anywhere and there is no paid AI. It covers budgeting, buffers, bills and
// general UK rules. It never says which investment to buy or sell.
// Saved: settings.advisor {debt, pension, leaving, done:{id: day}} (synced).
// ============================================================
// UK figures it may quote, checked 26 Dec 2026 against the pages linked. Past `until`
// the numbers are left out and it points to the page instead.
const UK = {until: '2027-04-05', pa: 12570, isa: 20000, lisa: 4000, lisaBonus: 1000, aeTrigger: 10000, aeLow: 6240,
  twoJobs: 'https://www.gov.uk/guidance/how-tax-works-if-you-have-more-than-one-job', tax: 'https://www.gov.uk/check-income-tax-current-year',
  isaUrl: 'https://www.gov.uk/individual-savings-accounts', lisaUrl: 'https://www.gov.uk/lifetime-isa', pension: 'https://www.gov.uk/workplace-pensions/joining-a-workplace-pension',
  buffer: 'https://www.moneyhelper.org.uk/en/savings/types-of-savings/emergency-savings-how-much-is-enough', debt: 'https://www.moneyhelper.org.uk/en/money-troubles/dealing-with-debt/debt-advice-locator'};
const ukNow = ()=> todayYMD() <= UK.until;
const AC_NEED = {rent:1, groceries:1, transport:1, health:1, subs:1};
const acSet = ()=> settings.advisor || {};
function acSave(p){ settings.advisor = Object.assign({}, acSet(), p); save(K.settings, settings); }
const acMon = n => n < 10 ? (Math.round(n * 10) / 10).toString() : String(Math.round(n));
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

// ---------- the figures everything else uses ----------
function acFacts(){
  const now = new Date(), first = txns.reduce((a,t)=> !a || t.date < a ? t.date : a, '');
  // The same finished months as the Freedom card, newest first, so the two always agree.
  const ms = freedomStats().months.slice().reverse().map(k=> Object.assign({mk: k}, monthTotals(k)));
  const n = ms.length, avg = f => n ? ms.reduce((s,m)=> s + f(m), 0) / n : 0;
  const inn = avg(m=> m.inn), out = avg(m=> m.out), tv = travelCat();
  // v87: what is normal comes from Sense, the same figure the forecast and Freedom use.
  const kinds = senseKinds(), lumps = avg(m=> lumpsIn(m.txns)), usual = everyday().month;
  const cat = {}; ms.forEach(m=>{ Object.entries(m.byCat).forEach(([c, v])=>{ cat[c] = (cat[c]||0) + v / n; });
    // a hotel or a one-off desk isn't what that category usually costs you
    m.txns.forEach(t=>{ const x = kinds[t.id], c = t.cat || '__none'; if(x && t.cat !== tv && (x.k === 'trip' || x.k === 'once') && cat[c]) cat[c] = Math.max(0, cat[c] - x.amt / n); }); });
  const need = Object.keys(cat).reduce((s,c)=> s + (AC_NEED[c] ? cat[c] : 0), 0);
  const liquid = accts.filter(a=> a.type !== 'trading').reduce((s,a)=> s + acctBalance(a.id), 0);
  const bills = committedMonthly(), f = forecast();
  const y0 = (()=>{ const y = now.getFullYear(), s = y + '-04-06'; return todayYMD() >= s ? s : (y - 1) + '-04-06'; })();
  const since = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 100)), pay = {};
  txns.forEach(t=>{ if(t.dir === 'in' && t.cat === 'income' && t.date >= since){ const s = shopKey(t); pay[s] = (pay[s]||0) + 1; } });
  const inv = invTotals().value, invested = avg(m=> Math.max(0, m.movedOut - m.movedIn));
  return {n, ms, inn, out, usual, lumps, need, kept: inn - out, liquid, bills, f, cat, inv, invested, buffer: usual > 0 ? liquid / usual : 0,
    lowIn: n ? Math.min(...ms.map(m=> m.inn)) : 0, highIn: n ? Math.max(...ms.map(m=> m.inn)) : 0,
    employers: Object.values(pay).filter(x=> x > 1).length, unsorted: txns.filter(needsAttention).length,
    payYear: txns.filter(t=> t.dir === 'in' && t.cat === 'income' && t.date >= y0).reduce((s,t)=> s + t.amount, 0), trackedFrom: first, taxFrom: y0};
}

// ---------- the order money works hardest in ----------
function acSteps(A){
  const me = acSet(), gap = A.f && A.f.low.v < 0 ? -A.f.low.v : 0, one = A.usual, three = A.usual * 3;
  const potsLeft = pots.reduce((s,p)=> s + Math.max(0, (Number(p.target)||0) - potHave(p)), 0);
  return [
    {id: 'gap', t: 'Cover what\'s already coming', left: gap, d: 'Bills and spending before your next pay.'},
    {id: 'one', t: 'One month\'s spending in hand', left: Math.max(0, one - A.liquid), d: money0(one) + ', so a late payday never hurts.'},
    {id: 'debt', t: 'Clear expensive debt', left: me.debt === 'yes' ? Infinity : 0, d: me.debt === 'yes' ? 'Cards, overdraft or loans. Nothing safe beats that interest.' : me.debt === 'no' ? 'You said you have none.' : 'Tell me below if you have any cards, overdraft or loans.'},
    {id: 'three', t: 'Three months in hand', left: Math.max(0, three - A.liquid), d: money0(three) + '. The usual guide for a safety net.', src: UK.buffer},
    {id: 'plans', t: 'Plans you\'ve set', left: potsLeft, d: pots.length ? plural(pots.length, 'savings pot') + '.' : 'No savings pots yet. A trip belongs here.'},
    {id: 'long', t: 'Money for later', left: Infinity, d: 'Pension with your employer\'s share first, then long-term savings.'}
  ];
}
function acNow(A){ return acSteps(A).find(s=> s.left > 1); }
const acWhen = (left, per) => per > 1 && isFinite(left) ? (()=>{ const m = left / per; return m < 1.5 ? 'about a month' : m < 24 ? 'about ' + Math.round(m) + ' months' : 'about ' + Math.round(m / 12) + ' years'; })() : '';

function acHeadline(A){
  if(A.n < 1) return {t: 'Give it one full month', s: 'Once Ledger has a complete month of transactions, this page tells you what to do next and what it\'s worth.'};
  const s = acNow(A), w = acWhen(s.left, A.kept);
  if(s.id === 'gap') return {tone: 'bad', t: 'Find ' + money0(s.left) + ' before ' + foreDay(A.f.low.d), s: 'Your accounts dip below zero then. Hold spending under ' + money0(Math.max(0, A.f.daily - s.left / Math.max(1, A.f.low.i))) + ' a day until it passes, or move a bill.', go: ['See the forecast', ()=> switchView('plan')]};
  if(A.kept <= 0) return {tone: 'bad', t: 'Stop the leak first: ' + money0(-A.kept) + ' a month', s: 'Across your last ' + plural(A.n, 'full month') + ' more went out than came in.' + (A.lumps > -A.kept ? ' Your everyday spending is fine. It\'s trips and big one-offs, ' + money0(A.lumps) + ' a month.' : ' Everyday spending alone is ' + money0(A.usual) + ' a month against ' + money0(A.inn) + ' coming in.'), go: ['See where it went', ()=> switchView('year')]};
  if(s.id === 'one' || s.id === 'three') return {t: 'Put the next ' + money0(s.left) + ' into your safety net', s: 'You have ' + acMon(A.buffer) + ' month' + (acMon(A.buffer) === '1' ? '' : 's') + ' of normal spending in hand. ' + (s.id === 'one' ? 'Get to one month, then three.' : 'Three is the usual guide, and it matters more when pay moves around.') + (w ? ' At what you keep now that\'s ' + w + '.' : ''), go: ['Start a pot for it', ()=>{ openPot(null); }]};
  if(s.id === 'debt') return {tone: 'bad', t: 'Everything spare goes at the debt', s: 'Highest interest first, minimums on the rest. You keep about ' + money0(A.kept) + ' a month to throw at it.'};
  if(s.id === 'plans') return {t: 'Safety net done. Fill your plans', s: money0(s.left) + ' to go across your pots' + (w ? ', ' + w + ' at your current rate' : '') + '.', go: ['Open Plan', ()=> switchView('plan')]};
  return {tone: 'good', t: 'Safety net done. Now think years, not weeks', s: 'You keep about ' + money0(A.kept) + ' a month. Take any employer pension money first, then choose where the rest sits for the long run.'};
}

// ---------- moves, ranked by what they're worth ----------
function acMoves(A){
  const out = [], add = (id, yr, t, why, go, src)=> out.push({id, yr, t, why, go, src});
  if(!A.n) return out;
  const nm = c => catById(c).name;
  if(A.unsorted > 4) add('sort', 0, 'Sort ' + A.unsorted + ' payments', 'Every figure here gets sharper once they have a category.', ['Sort them', openSort]);
  // two jobs: the allowance only sits on one
  if(A.employers > 1) add('tax', 0, 'Check both tax codes', 'You\'re paid by ' + A.employers + ' employers. The tax-free allowance normally sits on one job and the other is taxed from the first pound.' +
    (ukNow() ? ' You only owe tax on what you earn above ' + money0(UK.pa) + ' across both, so if one job doesn\'t use it up you can be overpaying.' : '') + ' ' + money0(A.payYear) + ' of pay has landed in Ledger ' + (A.trackedFrom > A.taxFrom ? 'since you started tracking' : 'since 6 April') + '.', ['Check on GOV.UK', UK.tax], UK.twoJobs);
  if(acSet().pension !== 'in' && acSet().leaving !== 'yes' && A.employers) add('pension', 0, 'Ask about your employer\'s pension share', 'If you\'re in the scheme, your employer has to pay in too: that\'s extra pay you only get by joining.' +
    (ukNow() ? ' You\'re put in automatically at 22 once one job pays over ' + money0(UK.aeTrigger) + ' a year. From ' + money0(UK.aeLow) + ' you can ask to join and they still pay in.' : ''), ['The rules', UK.pension]);
  // dearer than recorded, silent, or wrong
  recur.forEach(r=>{ const c = billChange(r); if(c && c > r.amount) add('bill-' + r.id, (c - r.amount) * recurMonthly(r) / r.amount * 12, r.name + ' has gone up', 'Recorded at ' + money(r.amount) + ', last charged ' + money(c) + '.', ['Open it', ()=> openRecur(r.id)]); });
  const yr = recur.map(r=>({r, y: billYear(r)})).sort((a,b)=> b.y - a.y), tot = yr.reduce((s,x)=> s + x.y, 0);
  if(tot > A.usual * .6 || tot > 600) add('subs', yr[0].y, 'Make ' + yr[0].r.name + ' earn its place', 'It\'s your dearest at ' + money0(yr[0].y) + ' a year, out of ' + money0(tot) + ' for everything on repeat. If you wouldn\'t sign up again today, cancel it.', ['See all bills', ()=> switchView('plan')]);
  // eating out against groceries
  const eat = A.cat.eatingout || 0, gro = A.cat.groceries || 0;
  if(eat > 40 && eat > gro * .8) add('eat', eat * .25 * 12, 'Swap one meal out in four', 'Eating out runs ' + money0(eat) + ' a month against ' + money0(gro) + ' on groceries. A quarter less is ' + money0(eat * .25) + ' a month.', ['See it', ()=>{ const mk = A.ms[0].mk; openCategory('eatingout', monthTotals(mk), mk); }]);
  // the biggest everyday category without a limit
  const soft = Object.entries(A.cat).filter(([c, v])=> v > 60 && !['rent','__none','eatingout','subs',travelCat()].includes(c) && catKind(c) === 'spend' && !noteCat(c)).sort((a,b)=> b[1] - a[1])[0];
  if(soft && !(Number(budgets[soft[0]]) > 0)){ const cap = Math.max(10, Math.floor(soft[1] * .9 / 10) * 10); add('cap-' + soft[0], (soft[1] - cap) * 12, 'Cap ' + nm(soft[0]) + ' at ' + money0(cap), 'You average ' + money0(soft[1]) + ' a month there with no limit. Ledger will show what\'s left per day and warn you at 80%.', ['Set it', ()=>{ snapshot('Cap ' + nm(soft[0])); budgets[soft[0]] = cap; save(K.budgets, budgets); render(); showToast('<b>' + esc(nm(soft[0])) + '</b> capped at <b>' + money0(cap) + '</b> a month', ()=>{ delete budgets[soft[0]]; save(K.budgets, budgets); render(); }); }]); }
  // small and often
  const since = ymd(new Date(Date.now() - 90 * 864e5)), sh = {};
  txns.forEach(t=>{ if(t.dir === 'out' && t.date >= since && t.amount < 15 && !isMoved(t.cat) && !AC_NEED[t.cat]){ const k = shopKey(t); if(k){ const s = sh[k] = sh[k] || {k, n: 0, v: 0, t}; s.n++; s.v += t.amount; } } });
  const sm = Object.values(sh).filter(s=> s.n >= 6).sort((a,b)=> b.v - a.v)[0];
  if(sm) add('small-' + sm.k, sm.v * 365 / 90 / 2, 'The small stuff at ' + niceName(l2Short(sm.t)), sm.n + ' payments in 90 days, ' + money0(sm.v) + ' in all. Going half as often saves half.', ['Show me', ()=> openShop(sm.k)]);
  // trips paid from the current account
  if(A.lumps > 100 && !pots.length) add('trip', 0, 'Give trips their own pot', 'Before trips and big one-offs you keep ' + money0(A.kept + A.lumps) + ' a month. They take ' + money0(A.lumps) + ' of it. Put aside ' + money0(Math.ceil(A.lumps / 2 / 10) * 10) + ' a month and half of them are paid for before you book.', ['Start a pot', ()=> openPot(null)]);
  // pay that moves
  if(A.n > 1 && A.highIn > A.lowIn * 1.4 && A.lowIn > 0) add('low', 0, 'Live on your lowest month', 'Pay ranged from ' + money0(A.lowIn) + ' to ' + money0(A.highIn) + ' across your last ' + A.n + ' full months. Plan spending on the low one and treat the rest as savings the day it lands.', ['See the year', ()=> switchView('year')]);
  if(A.invested > 30 && A.buffer < 3) add('order', 0, 'Safety net before investing', 'About ' + money0(A.invested) + ' a month is going into investments while you hold ' + acMon(A.buffer) + ' months of spending. Without a cushion, a bad month can force a sale at a bad price.', ['See the order', ()=>{ const e = l2$('ac-steps'); if(e) e.scrollIntoView({behavior: 'smooth', block: 'center'}); }], UK.buffer);
  // idle money
  if(A.liquid > A.usual && !accts.some(a=> a.type === 'savings')){ const idle = A.liquid - A.usual; if(idle > 300) add('idle', idle * .01, 'Move spare cash somewhere it earns', money0(idle) + ' sits beyond one month\'s spending. Every 1% of interest on it is ' + money0(idle * .01) + ' a year, for one transfer. Pick an account you can get at the same day.', null); }
  // one holding that decides everything
  const hold = acTop(); if(hold && hold.share > .6 && A.inv > A.usual) add('one-holding', 0, 'Most of your investments are ' + hold.name, Math.round(hold.share * 100) + '% of them. If it halved you\'d be down ' + money0(hold.v / 2) + ', about ' + acMon(hold.v / 2 / Math.max(1, A.usual)) + ' months of spending. Fine if you chose that on purpose; know the number either way.', null);
  const done = acSet().done || {}, cut = ymd(new Date(Date.now() - 30 * 864e5));
  const rank = {sort: 9e6, tax: 5e5, pension: 4e5, order: 1e5, low: 300, trip: 250, 'one-holding': 90};
  return out.filter(m=> !(done[m.id] > cut)).sort((a,b)=> (rank[b.id] || b.yr) - (rank[a.id] || a.yr));
}
function acTop(){
  const all = invCatIds().flatMap(c=> { const S = invCategory(c); return Object.keys(S.P).map(k=> ({name: S.P[k].sym || k, v: S.P[k].held ? Number(S.P[k].value) || 0 : 0})); });
  const sum = all.reduce((s,x)=> s + x.v, 0), top = all.sort((a,b)=> b.v - a.v)[0];
  return top && sum > 0 ? {name: top.name, v: top.v, share: top.v / sum} : null;
}

// ---------- asking it ----------
// A figure with a currency sign wins; otherwise the biggest number typed ("400 in 2 weeks" is 400).
function acAmount(q){
  const all = [...q.matchAll(/([£$€])?\s?(\d[\d,]*(?:\.\d+)?)\s?(k)?(?![\w%])/gi)].map(m=> ({c: !!m[1], n: Number(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1)})).filter(x=> x.n > 0);
  const pick = all.some(x=> x.c) ? all.filter(x=> x.c) : all; return pick.length ? Math.max(...pick.map(x=> x.n)) : 0;
}
// Pour an amount down the steps in order.
function acPour(A, n){
  const out = []; let left = n;
  for(const s of acSteps(A)){ if(left < 1) break; if(!(s.left > 1)) continue; const x = Math.min(left, s.left); out.push([s.t, x]); left -= x; }
  return out;
}
const AC_ASK = [
  // [id, pattern, answer(A, q, n)]
  ['debt', /\b(debt|loan|overdraft|credit card|klarna|bnpl|borrow|owe|finance)\b/, (A, q, n)=>({t: 'Clear it before anything clever', p: ['List every debt with its interest rate. Pay the minimum on all, and everything spare on the highest rate.', n && A.kept > 0 ? money0(n) + ' takes about ' + acWhen(n, A.kept).replace('about ', '') + ' at the ' + money0(A.kept) + ' a month you keep, before interest.' : 'You keep about ' + money0(A.kept) + ' a month to put at it.', 'Keep one month\'s spending (' + money0(A.usual) + ') back, so a surprise doesn\'t go on a card.', 'If payments are being missed, free debt advice beats any plan from an app.'], src: [['Free debt advice', UK.debt]]})],
  ['which', /\b(which|what) (stock|share|coin|crypto|fund|etf)|\b(buy|sell|short|long)\b.*\b(btc|bitcoin|eth|sol|crypto|stock|shares?|coin)\b|\bshould i (buy|sell|hold)\b.*\b(btc|bitcoin|eth|ethereum|sol|solana|stock|shares?|fund|etf|crypto)\b/, A=>({t: 'I won\'t pick what to buy or sell', p: ['That needs a regulated adviser, or your own tested rules. What I can tell you is how much you could lose without it touching your life.', A.liquid > A.usual * 3 ? 'After three months\' safety net you have ' + money0(A.liquid - A.usual * 3) + ' spare. That\'s the most that should be at risk.' : 'You\'re ' + money0(A.usual * 3 - A.liquid) + ' short of a three-month safety net, so there\'s no truly spare money yet.', A.inv > 0 ? 'You already hold ' + money0(A.inv) + ' in investments. A 50% fall would cost ' + money0(A.inv / 2) + '.' : '']})],
  ['trade', /\b(trading account|hyperliquid|prop firm|funded account|top up|deposit to trade|trade with)\b/, (A, q, n)=>({t: n ? 'Treat that ' + money0(n) + ' as spent' : 'Only fund it with money you\'ve written off', p: [n ? 'That\'s how Ledger counts it. It\'s ' + acMon(n / Math.max(1, A.usual)) + ' months of normal spending.' : 'Ledger counts trading money as spent, so set it like a budget.', A.f && n ? (A.f.low.v - n < 0 ? 'It would leave your accounts short on ' + foreDay(A.f.low.d) + '. Not this month.' : 'Your lowest point over 60 days becomes ' + money0(A.f.low.v - n) + '.') : '', A.kept > 0 ? 'A fixed amount works better than top-ups after a loss. Ten percent of what you keep is ' + money0(A.kept * .1) + ' a month.' : 'You\'re spending more than comes in, so a top-up comes straight out of your safety net.']})],
  ['pension', /\b(pension|retire)/, A=>({t: 'Take your employer\'s money first', p: ['If you\'re in a workplace scheme your employer has to pay in as well. Skipping it is turning down pay.', ukNow() ? 'You\'re enrolled automatically from 22 once a single job pays over ' + money0(UK.aeTrigger) + ' a year. Between ' + money0(UK.aeLow) + ' and that you can ask to join and they must still pay in.' : '', acSet().leaving === 'yes' ? 'You said you may leave the UK. The money stays yours but is locked until later life, so weigh that.' : 'It\'s locked away until later life, so your safety net comes first.'], src: [['Workplace pensions', UK.pension]]})],
  ['tax', /\b(tax|hmrc|p60|p45|payslip|allowance)\b/, A=>({t: A.employers > 1 ? 'With two jobs, check both codes' : 'Five minutes on GOV.UK settles it', p: [ukNow() ? 'You pay tax only on what you earn above ' + money0(UK.pa) + ' a year across all your jobs.' : 'You pay tax only above your Personal Allowance, across all your jobs.', 'With more than one job, one normally gets the whole allowance and the other gets none. If the first doesn\'t use it up, you overpay through the year. HMRC can split it.', 'Pay that has landed in Ledger ' + (A.trackedFrom > A.taxFrom ? 'since you started tracking' : 'since 6 April') + ': ' + money0(A.payYear) + ', after tax.'], src: [['Check your tax now', UK.tax], ['More than one job', UK.twoJobs]]})],
  ['job', /\b(quit\w*|fired|redundan\w*|no work|stop working|time off|unemploy\w*)\b|\b(los\w+|lost|leav\w+)\b.*\b(job|work|jobs|income)\b/, A=>{ const r = A.need > 0 ? A.liquid / A.need : 0; return {t: 'You could last ' + acMon(A.buffer) + ' months as you are', p: ['That\'s ' + money0(A.liquid) + ' against ' + money0(A.usual) + ' of normal spending a month.', r > A.buffer * 1.1 ? 'Cut to essentials (' + money0(A.need) + ' a month) and it stretches to ' + acMon(r) + ' months.' : '', 'Before you choose to leave: get to three months, have no unpaid bills waiting, and know the date your last pay lands.', A.inv > 0 ? 'I\'ve left your ' + money0(A.inv) + ' of investments out, because you don\'t want to be forced to sell.' : '']}; }],
  ['raise', /\b(raise|pay ?rise|promotion|new job|earn more|more hours|extra shift|overtime)\b/, (A, q, n)=>({t: 'Bank the rise before you feel it', p: [n ? money0(n) + (/\bmonth/.test(q) ? ' a month is ' + money0(n * 12) + ' a year' : /\bweek/.test(q) ? ' a week is about ' + money0(n * 52 / 12) + ' a month' : ' more') + ' before tax.' : 'Send half of anything extra to savings from the first payday, so your lifestyle never adjusts to it.', A.kept > 0 ? 'You keep ' + money0(A.kept) + ' a month now. An extra ' + money0(100) + ' kept each month gets you to three months\' safety net ' + (A.usual * 3 > A.liquid ? 'in ' + acWhen(A.usual * 3 - A.liquid, A.kept + 100).replace('about ', '') + '.' : '— already done, so it goes to your plans.').replace(' — ', ' ') : 'You spend more than comes in now, so the first of it goes to closing that ' + money0(-A.kept) + ' a month.', 'If it means a second job, check the tax codes.']})],
  ['windfall', /\b(got|get|given|won|bonus|windfall|inherit\w*|rebate|refund|gift|birthday money|spare|left over|what (should|do) i do with)\b/, (A, q, n)=>{ n = n || Math.max(0, Math.round(A.kept)); if(n < 1) return {t: 'Nothing spare just yet', p: ['You\'re spending more than comes in. Closing that gap is the best use of the next pound.']}; const p = acPour(A, n); return {t: 'Here\'s where ' + money0(n) + ' works hardest', rows: p, p: ['It goes down your steps in order, and only moves on when one is full.', n > 100 ? 'Want to enjoy some? Decide the amount now, 10% is ' + money0(n * .1) + ', and don\'t revisit it.' : '']}; }],
  ['rent', /\b(rent|move out|moving out|flat|apartment|mortgage|house|deposit)\b/, (A, q, n)=>{ const now = A.cat.rent || 0, after = n ? A.kept - (n - now) : 0; return {t: !n ? 'Tell me the rent and I\'ll test it' : after > A.inn * .1 ? money0(n) + ' a month works' : after > 0 ? money0(n) + ' fits, with little to spare' : money0(n) + ' a month is too much right now', p: [n ? 'It would be ' + Math.round(n / Math.max(1, A.inn) * 100) + '% of the ' + money0(A.inn) + ' a month that comes in. Around a third or less keeps life comfortable.' : 'A third of what comes in would be ' + money0(A.inn / 3) + ' a month.', n ? 'You\'d go from keeping ' + money0(A.kept) + ' a month to ' + money0(after) + ', before council tax, energy and internet.' : '', n && n > A.lowIn * .45 ? 'In your lowest recent month only ' + money0(A.lowIn) + ' came in. Rent doesn\'t shrink with it.' : '', 'Have the deposit, the first month and a month\'s spending ready' + (n ? ': roughly ' + money0(n * 2 + A.usual) : '') + '. You have ' + money0(A.liquid) + '.']}; }],
  ['invest', /\b(invest\w*|isa|lisa|savings? account|interest|grow my money|compound\w*)\b/, A=>{ const short = A.usual * 3 - A.liquid; return {t: short > 0 ? 'Save first, then invest' : 'You\'re ready to think long term', p: [short > 0 ? 'You\'re ' + money0(short) + ' short of three months\' spending. Until then, cash you can reach beats anything that can fall.' : 'Your safety net is full, so money you won\'t need for five years or more can take some risk.', 'In order: employer pension money, then tax-free accounts, then anything else.', ukNow() ? 'You can put up to ' + money0(UK.isa) + ' a year in ISAs and pay no tax on what it earns. A Lifetime ISA adds 25%, up to ' + money0(UK.lisaBonus) + ' a year, for a first home or later life. Take it out for anything else and there\'s a charge.' : '', acSet().leaving === 'yes' ? 'You said you may leave the UK: check what happens to an ISA before you open one.' : '', 'I don\'t choose investments. For that, use a regulated adviser or your own research.'], src: [['ISAs', UK.isaUrl], ['Lifetime ISA', UK.lisaUrl]]}; }],
  ['save', /\b(how much should i (save|keep|have)|emergency|safety net|buffer|rainy day)\b/, A=>({t: A.buffer >= 3 ? 'You\'re covered: ' + acMon(A.buffer) + ' months in hand' : 'Aim for ' + money0(A.usual * 3), p: ['That\'s three months of your normal spending, ' + money0(A.usual) + ' a month. You have ' + money0(A.liquid) + '.', A.buffer < 3 && A.kept > 0 ? 'At the ' + money0(A.kept) + ' a month you keep, you get there in ' + acWhen(A.usual * 3 - A.liquid, A.kept) + '.' : '', 'Move it the day you\'re paid, not what\'s left at the end.'], src: [['Why three months', UK.buffer]]})],
  ['cut', /\b(save more|cut|cutting|spend less|reduce|wast\w*|cheaper|leak|budget)\b/, A=>{ const m = acMoves(A).filter(x=> x.yr > 5).slice(0, 4), s = m.reduce((a,x)=> a + x.yr, 0); return {t: m.length ? 'These add up to about ' + money0(s) + ' a year' : 'Your everyday spending is already lean', rows: m.map(x=> [x.t, x.yr]), unit: ' a year', p: [m.length ? 'Biggest first. Do one this week, not all of them.' : 'The big swings are trips and one-offs, ' + money0(A.lumps) + ' a month. That\'s where to look.']}; }],
  ['afford', /\b(afford|buy|buying|cost\w*|spend|purchase|worth it|get a|book|trip|holiday|flight|ticket|subscription|sign up|join)\b/, (A, q, n)=>{
    if(!n) return {t: 'What does it cost?', p: ['Add the price, like "can I afford 400" or "45 a month for a gym".']};
    const per = /\b(a|per|every|each) ?(month|mo)\b|\/mo|monthly/.test(q) ? 12 : /\b(a|per|every|each) ?week\b|weekly/.test(q) ? 52 : 0;
    if(per){ const mo = n * per / 12, aft = A.kept - mo; return {t: aft > A.inn * .1 ? 'Yes, it fits' : aft > 0 ? 'It fits, but it eats your savings' : 'Not at the moment', p: ['It\'s really ' + money0(mo * 12) + ' a year.', 'You keep ' + money0(A.kept) + ' a month now. This makes it ' + money0(aft) + '.', recur.length ? 'It would sit on top of ' + money0(A.bills * 12) + ' a year of bills you already have. Swapping one out makes it free.' : '']}; }
    const c = affordCheck(n), aft = A.liquid - n, b = aft / Math.max(1, A.usual);
    if(!c) return {t: 'I need an account and some history first', p: []};
    return {t: c.tone === 'bad' ? 'Not yet' : b >= 3 ? 'Yes, comfortably' : b >= 1 ? 'You can. Decide if it\'s worth the cushion' : 'You could pay it, but I wouldn\'t', p: [c.s, 'Your safety net goes from ' + acMon(A.buffer) + ' to ' + acMon(Math.max(0, b)) + ' months.', A.kept > 0 ? 'At what you keep, it takes ' + acWhen(n, A.kept).replace('about ', 'about ') + ' to earn it back.' : 'You\'re not keeping anything at the moment, so nothing earns it back.', n > A.usual * .25 ? 'For anything this size, wait 72 hours. If you still want it, it\'s a real want.' : '']}; }],
  ['doing', /\b(how am i|doing|on track|healthy|summary|overview|net worth|goal|freedom|future|help|advice|priorit\w*|first)\b/, A=>{ const h = acHeadline(A), tgt = freedomTarget(), nw = netWorthAt(todayYMD()); return {t: h.t, p: [h.s, 'Last ' + plural(A.n, 'full month') + ': ' + money0(A.inn) + ' in, ' + money0(A.out) + ' out, ' + money0(A.kept) + ' kept each month.', tgt > nw && A.kept > 0 ? 'Your ' + money0(tgt) + ' goal is ' + acWhen(tgt - nw, A.kept).replace('about ', 'about ') + ' away on savings alone, with no growth counted.' : '']}; }]
];
function acAsk(q){
  const A = acFacts(), s = ' ' + String(q || '').toLowerCase().replace(/[?!.]+(?=\s|$)/g, ' ') + ' ', n = acAmount(s);
  if(!A.n) return {id: 'early', t: 'I need one full month first', p: ['Import a statement and ask again. I only answer from your real figures.']};
  let hit = AC_ASK.find(([, re])=> re.test(s));
  // "Can I afford a £50 gift" is about buying, whatever else it mentions.
  if(n && /\b(afford|buy|buying|cost\w*|book|booking)\b/.test(s) && (!hit || ['windfall', 'raise', 'cut', 'invest', 'save'].includes(hit[0]))) hit = AC_ASK.find(x=> x[0] === 'afford');
  hit = hit || (n ? AC_ASK.find(x=> x[0] === 'afford') : null);
  if(!hit) return {id: 'none', t: 'I don\'t have a solid answer to that', p: ['I work from your figures, so I\'m best on buying, saving, bills, debt, rent, tax, pay and time off. For anything else, copy your numbers below and ask Claude.']};
  const r = hit[2](A, s, n); r.id = hit[0]; r.p = (r.p || []).filter(Boolean); return r;
}
// A plain summary to paste into a chat. Totals only: no shops, names or account details.
function acBrief(){
  const A = acFacts(), cats2 = Object.entries(A.cat).filter(([,v])=> v > 5).sort((a,b)=> b[1] - a[1]).slice(0, 9).map(([c, v])=> (c === '__none' ? 'Unsorted' : catById(c).name) + ' ' + money0(v)).join(', '), me = acSet();
  return ['My money, from Ledger, ' + fmtDay(todayYMD()) + ' (monthly averages over ' + plural(A.n, 'full month') + ')', 'In: ' + money0(A.inn) + ' (lowest month ' + money0(A.lowIn) + ')', 'Out: ' + money0(A.out) + ', of which trips and big one-offs ' + money0(A.lumps), 'Kept: ' + money0(A.kept), 'By category: ' + cats2, 'Bills on repeat: ' + money0(A.bills) + ' a month', 'Cash: ' + money0(A.liquid) + ' (' + acMon(A.buffer) + ' months of normal spending)', 'Investments: ' + money0(A.inv), A.f ? 'Lowest point in the next 60 days: ' + money0(A.f.low.v) : '', 'Employers: ' + A.employers, me.debt ? 'Expensive debt: ' + me.debt : '', me.leaving ? 'Might leave the UK within 5 years: ' + me.leaving : '', '', 'My question: '].filter((x, i, a)=> x || i === a.length - 2).join('\n');
}

// ---------- the page ----------
const AC_TRY = ['Can I afford £400?', 'I got a £500 bonus', 'How do I spend less?', 'What if I quit my job?', 'Rent of £650 a month', 'Should I invest?'];
let acQ = '', acR = null;
function acLink(g){ return typeof g === 'string'; }
function acAnswerHTML(r){
  return '<div class="ac-a"><h3>' + esc(r.t) + '</h3>' + (r.rows && r.rows.length ? '<div class="ac-rows">' + r.rows.map(([k, v])=> '<div><span>' + esc(k) + '</span><b class="fig">' + money0(v) + (r.unit || '') + '</b></div>').join('') + '</div>' : '') +
    (r.p.length ? '<ul>' + r.p.map(x=> '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + (r.src ? '<div class="ac-src">' + r.src.map(([t, u])=> '<a href="' + u + '" target="_blank" rel="noopener">' + esc(t) + ' ↗</a>').join('') + '</div>' : '') + '</div>';
}
function acRun(q){ acQ = q; acR = acAsk(q); const i = l2$('ac-q'); if(i) i.value = q; l2$('ac-ans').innerHTML = acAnswerHTML(acR); }
function renderAccountant(){
  const box = l2$('view-advisor'), A = acFacts(), H = acHeadline(A), M = acMoves(A), S = acSteps(A), cur = acNow(A), me = acSet();
  if(!l2$('ac-top')){
    box.innerHTML = '<section id="ac-top"></section><section class="ac-ask"><form id="ac-form"><input id="ac-q" type="text" placeholder="Ask about any money decision" autocomplete="off" enterkeyhint="go" aria-label="Ask the accountant"><button type="submit" aria-label="Ask">→</button></form><div class="ac-try">' + AC_TRY.map(t=> '<button type="button" data-try="' + esc(t) + '">' + esc(t) + '</button>').join('') + '</div><div id="ac-ans" role="status"></div></section>' +
      '<section id="ac-moves"></section><section id="ac-steps"></section><section id="ac-me"></section><section id="ac-foot"></section>';
    l2$('ac-form').onsubmit = e=>{ e.preventDefault(); const v = l2$('ac-q').value.trim(); if(v){ acRun(v); l2$('ac-q').blur(); } };
    box.querySelectorAll('[data-try]').forEach(b=> b.onclick = ()=>{ buzz(); acRun(b.dataset.try); });
  }
  if(acR){ acR = acAsk(acQ); l2$('ac-ans').innerHTML = acAnswerHTML(acR); }
  const fig = (k, v, s)=> '<div><small>' + k + '</small><b class="fig">' + v + '</b><em>' + s + '</em></div>';
  l2$('ac-top').innerHTML = '<div class="pl-k">Your next move</div><h2 class="' + (H.tone || '') + '">' + esc(H.t) + '</h2><p>' + esc(H.s) + '</p>' + (H.go ? '<button class="l2-btn" id="ac-go">' + H.go[0] + '</button>' : '') +
    (A.n ? '<div class="ac-figs">' + fig('Kept a month', money0(A.kept), A.inn > 0 ? Math.round(A.kept / A.inn * 100) + '% of pay' : '') + fig('Safety net', acMon(A.buffer) + ' months', A.buffer >= 3 ? 'past the 3 to aim for' : 'aim for 3') + fig('Normal month', money0(A.usual), 'without one-offs') + fig('Trips and one-offs', money0(A.lumps), A.lumps > 20 ? 'you\'d keep ' + money0(A.kept + A.lumps) + ' without' : 'a month, averaged') + '</div>' : '');
  const go = l2$('ac-go'); if(go) go.onclick = ()=>{ buzz(); H.go[1](); };
  const worth = M.reduce((s,m)=> s + m.yr, 0);
  l2$('ac-moves').innerHTML = A.n ? '<div class="rule">Worth doing ' + (worth > 20 ? '<b>up to ' + money0(worth) + ' a year</b>' : '') + '</div>' + (M.length ? '<div class="card pad ac-list">' + M.slice(0, 6).map((m, i)=> '<div class="ac-m"><i>' + (i + 1) + '</i><div><b>' + esc(m.t) + '</b><p>' + esc(m.why) + '</p><div class="ac-act">' + (m.go ? (acLink(m.go[1]) ? '<a href="' + m.go[1] + '" target="_blank" rel="noopener">' + esc(m.go[0]) + ' ↗</a>' : '<button data-acgo="' + i + '">' + esc(m.go[0]) + '</button>') : '') + (m.src ? '<a class="q" href="' + m.src + '" target="_blank" rel="noopener">Why ↗</a>' : '') + '<button class="q" data-acdone="' + esc(m.id) + '">Done</button></div></div>' + (m.yr > 5 ? '<em class="fig">' + money0(m.yr) + '<small>a year</small></em>' : '') + '</div>').join('') + '</div>' : '<div class="card pad"><p class="note" style="margin:0;">Nothing left to fix. New ones appear as your spending changes.</p></div>') : '';
  box.querySelectorAll('[data-acgo]').forEach(b=> b.onclick = ()=>{ buzz(); M[b.dataset.acgo].go[1](); });
  box.querySelectorAll('[data-acdone]').forEach(b=> b.onclick = ()=>{ const old = acSet().done || {}, id = b.dataset.acdone; acSave({done: Object.assign({}, old, {[id]: todayYMD()})}); sfx('pencil'); buzz(); render(); showToast('Done. It comes back in 30 days if it still applies', ()=>{ acSave({done: old}); render(); }); });
  let passed = true;
  l2$('ac-steps').innerHTML = A.n ? '<div class="rule">Where the next pound goes</div><div class="card pad ac-steps">' + S.map(s=>{ const now = cur && s.id === cur.id; if(now) passed = false; const c = now ? 'now' : !passed ? '' : (s.id === 'debt' && !me.debt) || (s.id === 'plans' && !pots.length) ? 'ask' : 'ok'; return '<div class="' + c + '"><i>' + (c === 'ok' ? '✓' : c === 'ask' ? '?' : '') + '</i><span><b>' + esc(s.t) + '</b><small>' + esc(s.d) + '</small></span><em class="fig">' + (now && isFinite(s.left) ? money0(s.left) + ' to go' : '') + '</em></div>'; }).join('') + '</div>' : '';
  const q = (k, t, o)=> '<div class="ac-q"><span>' + t + '</span><div>' + o.map(([v, l])=> '<button data-ack="' + k + '" data-acv="' + v + '" class="' + (me[k] === v ? 'on' : '') + '" aria-pressed="' + (me[k] === v) + '">' + l + '</button>').join('') + '</div></div>';
  l2$('ac-me').innerHTML = '<div class="rule">Things Ledger can\'t see</div><div class="card pad">' + q('debt', 'Any card, loan or overdraft debt?', [['yes','Yes'],['no','No']]) + q('pension', 'Are you in a workplace pension?', [['in','Yes'],['out','No'],['unsure','Not sure']]) + q('leaving', 'Might you leave the UK within 5 years?', [['yes','Yes'],['no','No']]) + '</div>';
  box.querySelectorAll('[data-ack]').forEach(b=> b.onclick = ()=>{ buzz(); acSave({[b.dataset.ack]: me[b.dataset.ack] === b.dataset.acv ? undefined : b.dataset.acv}); render(); });
  l2$('ac-foot').innerHTML = '<button class="btn ghost" id="ac-copy">Copy my numbers to ask Claude</button><p class="note">Guidance worked out from your own Ledger figures. It isn\'t regulated financial advice, and it never picks investments. UK rules checked December 2026.</p>';
  l2$('ac-copy').onclick = async ()=>{ try{ await navigator.clipboard.writeText(acBrief()); showToast('Copied: totals only, no shops or account details'); }catch(e){ showToast('Couldn\'t copy it here'); } };
}

const AC_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v18M7 21h10M4 7h16"/><path d="M6 7l-3 7a3.200 3.200 0 0 0 6 0zM18 7l-3 7a3.200 3.200 0 0 0 6 0z"/></svg>';

// ---------- on Home ----------
const acHome = l2Home;
l2Home = function(){
  acHome();
  const nx = l2$('l2-next-sec'); if(!nx || !accts.length) return;
  if(!l2$('ac-card')){ nx.insertAdjacentHTML('afterend', '<button class="ac-card" id="ac-card"></button>'); l2$('ac-card').onclick = ()=>{ buzz(); switchView('advisor'); }; }
  const H = acHeadline(acFacts());
  l2$('ac-card').innerHTML = '<span class="ac-ic">' + AC_ICON + '</span><span><small>Accountant</small><b>' + esc(H.t) + '</b></span><i class="ti ti-chevron-right"></i>';
};
