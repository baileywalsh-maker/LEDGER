// ============================================================
// Balance check
// ============================================================
/* v79: the figure you type becomes the balance. Bank accounts get a dated
   correction (not a transaction, so spending and income never move). Cash is
   physical: a shortfall was spent, so it is logged as spending. */
function balanceMeans(id, actual){
  const a = accts.find(x=>x.id===id);
  const d = Math.round((Number(actual) - acctBalance(id)) * 100) / 100;
  if(!a || !isFinite(d) || Math.abs(d) < 0.01) return null;
  return {acct: a, d, spent: a.type === 'cash' && d < 0};
}
function applyBalance(id, actual){
  const m = balanceMeans(id, actual);
  if(!m) return null;
  const a = m.acct, today = todayYMD();
  // A figure dated before the account started would never count.
  const date = (a.openingDate && a.openingDate > today) ? a.openingDate : today;
  if(m.spent){
    const cat = (cats.find(c=>c.id==='other') || cats.find(c=>c.kind==='spend') || {}).id || null;
    txns.push({id: uid(), date, amount: Math.abs(m.d), dir:'out', acct: id, toAcct: null,
      desc: 'Cash spent', cat, memo: 'Found by a balance check'});
    save(K.txns, txns);
  } else {
    accts = accts.map(x=> x.id !== id ? x : Object.assign({}, x, {adj: (Array.isArray(x.adj) ? x.adj.slice() : []).concat([{date, amount: m.d}])}));
    save(K.accts, accts);
  }
  return m;
}
document.getElementById('open-check').onclick = ()=>{
  if(accts.length===0){ alert('Add an account first: tap the gear, then Set up, then Accounts.'); return; }
  fillSelect(document.getElementById('c-acct'), accts);
  document.getElementById('c-actual').value = '';
  document.getElementById('c-result').innerHTML = '';
  document.getElementById('c-fix').style.display = 'none';
  openSheet('check-backdrop');
};
let checkDrift = 0, checkAcct = null;
document.getElementById('c-compare').onclick = ()=>{
  const id = document.getElementById('c-acct').value;
  const actual = Number(document.getElementById('c-actual').value);
  if(!document.getElementById('c-actual').value.trim()){ alert('Type what your bank says.'); return; }
  const mine = acctBalance(id);
  const drift = actual - mine;
  checkDrift = drift; checkAcct = id;
  const el = document.getElementById('c-result');
  const rows = '<div class="card" style="margin-top:12px;">'+
    '<div class="lrow"><div class="d1">Ledger says</div><div class="amtcol">'+moneyPair(mine)+'</div></div>'+
    '<div class="lrow"><div class="d1">Bank says</div><div class="amtcol">'+moneyPair(actual)+'</div></div>'+
    '<div class="lrow"><div class="d1"><b>Difference</b></div><div class="amtcol" style="color:'+(Math.abs(drift)<0.01?'var(--in)':'var(--brass)')+'">'+moneyPair(drift)+'</div></div></div>';
  let body = '';
  if(Math.abs(drift) < 0.01){
    body = '<p class="note" style="margin-top:10px;">Spot on. Nothing missing.</p>';
  } else {
    const causes = explainDrift(id, drift);
    body = causes.length
      ? '<div class="rule">What could explain it</div>' + causes.map((c,i)=>
          '<div class="card pad" style="margin-bottom:10px;">'+
          '<b style="font-size:13.5px;">'+c.title+'</b>'+
          '<div class="note" style="margin-top:5px;">'+c.body+'</div>'+
          (c.action ? '<button class="chip" data-cause="'+i+'" style="margin-top:9px;">'+esc(c.action)+'</button>' : '')+
          '</div>').join('')
      : '<p class="note" style="margin-top:10px;">Nothing in your data explains this one. The usual '+
        'cause is a transaction that has not been imported yet.</p>';
    body += '<p class="note" style="margin-top:4px;">Missing imports are worth fixing first. Otherwise use your figure below.</p>';
  }
  el.innerHTML = rows + body;
  wireDriftCauses(id, drift);
  const fix = document.getElementById('c-fix'), means = balanceMeans(id, actual);
  fix.style.display = means ? 'block' : 'none';
  if(means) fix.textContent = means.spent ? 'Log '+money(Math.abs(means.d))+' as cash spent' : 'Make '+money(actual)+' the balance';
  settings.lastCheck = todayYMD(); save(K.settings, settings);
  setTimeout(resumeWeekIfFlowing, 400);
};
// Each explanation carries its own fix, so the button does the thing rather than
// telling you where to go and do it.
function wireDriftCauses(acctId, drift){
  const causes = explainDrift(acctId, drift);
  document.querySelectorAll('[data-cause]').forEach(b=>{
    b.onclick = ()=>{
      const c = causes[Number(b.dataset.cause)];
      if(!c) return;
      if(c.kind === 'auto-one' || c.kind === 'auto-all' || c.kind === 'one-txn'){
        const ids = new Set(c.ids);
        if(!ids.size) return;
        const total = txns.filter(t=>ids.has(t.id)).reduce((s,t)=>s+t.amount, 0);
        if(!confirm('Remove '+ids.size+' transaction'+(ids.size===1?'':'s')+' worth '+money(total)+'?\n\n'+
          'This can be undone from More.')) return;
        snapshot('Remove '+ids.size+' transaction'+(ids.size===1?'':'s')+' while checking a balance');
        txns = txns.filter(t=>!ids.has(t.id));
        save(K.txns, txns);
        render();
        // Re-run the comparison so the new difference is on screen immediately.
        document.getElementById('c-compare').click();
        return;
      }
      if(c.kind === 'dupes'){ closeSheet('check-backdrop'); setTimeout(()=>document.getElementById('open-dupes').click(), 220); return; }
      if(c.kind === 'stale'){ closeSheet('check-backdrop'); setTimeout(()=>document.getElementById('open-import').click(), 220); return; }
      if(c.kind === 'before-open'){ closeSheet('check-backdrop'); setTimeout(()=>document.getElementById('open-accounts').click(), 220); return; }
    };
  });
}

document.getElementById('c-fix').onclick = ()=>{
  if(!checkAcct || Math.abs(checkDrift) < 0.01) return;
  const actual = Math.round((acctBalance(checkAcct) + checkDrift) * 100) / 100;
  const m = balanceMeans(checkAcct, actual);
  if(!m) return;
  if(!confirm(m.spent
    ? 'Log '+money(Math.abs(m.d))+' as cash spent?\n\nIt counts as spending today. This can be undone from More.'
    : 'Set '+m.acct.name+' to '+money(actual)+'?\n\nSaved as a correction dated today. Spending and income stay the same. This can be undone from More.')) return;
  snapshot('Balance check: '+m.acct.name+' to '+money(actual));
  applyBalance(checkAcct, actual);
  buzz();
  closeSheet('check-backdrop');
  render();
};
