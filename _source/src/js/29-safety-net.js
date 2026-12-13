// ============================================================
// Safety net
// ============================================================
// Two operations rewrite data wholesale: restoring a backup and converting
// currency. Both take a snapshot first, so a mistake is one tap from undone
// rather than gone. Ordinary edits do not need this — they change one record.
const K_ROLLBACK = 'ledger:rollback';

const UNDO_DEPTH = 10;

// A stack, not a single slot. Previously a second destructive action overwrote
// the snapshot taken before the first, so undoing once left you stranded
// halfway — which is exactly how a bad conversion became unrecoverable.
// v80: ten full copies of everything filled the phone. A part that has not
// changed since the next step is now stored as SAME (one copy, not ten), and
// the oldest steps give way once the history passes UNDO_ROOM characters.
const UNDO_ROOM = 700000, UNDO_KEEP = 3, UNDO_SAME = '=';
const UNDO_PARTS = ['accts','txns','cats','rules','assets','settings','recur','budgets','invest','pots'];
function loadUndoStack(){
  try{
    const raw = JSON.parse(localStorage.getItem(K_ROLLBACK));
    if(!raw) return [];
    const stack = Array.isArray(raw) ? raw : [raw];   // migrate the old single object
    for(let i = stack.length - 2; i >= 0; i--)
      UNDO_PARTS.forEach(k=>{ if(stack[i][k] === UNDO_SAME) stack[i][k] = stack[i+1][k]; });
    return stack;
  }catch(e){ return []; }
}
// The stack as it is written: newest whole, older ones only what differs.
function packUndo(stack){
  let steps = stack.slice(-UNDO_DEPTH);
  for(;;){
    const out = steps.map((s, i)=>{
      const next = steps[i+1];
      if(!next) return s;
      const c = Object.assign({}, s);
      UNDO_PARTS.forEach(k=>{ const v = JSON.stringify(s[k]); if(v !== undefined && v.length > 60 && v === JSON.stringify(next[k])) c[k] = UNDO_SAME; });
      return c;
    });
    const text = JSON.stringify(out);
    if(text.length <= UNDO_ROOM || steps.length <= UNDO_KEEP) return text;
    steps = steps.slice(1);
  }
}
function writeUndo(stack){
  if(stack.length) localStorage.setItem(K_ROLLBACK, packUndo(stack));
  else localStorage.removeItem(K_ROLLBACK);
}
// Once on open: shrink a history saved by an older version.
setTimeout(()=>{ try{
  const raw = localStorage.getItem(K_ROLLBACK);
  if(raw && raw.length > UNDO_ROOM) writeUndo(loadUndoStack());
}catch(e){} }, 1500);

function snapshot(label){
  try{
    const stack = loadUndoStack();
    stack.push({
      label, at: new Date().toISOString(),
      accts, txns, cats, rules, assets, settings, recur, budgets, invest, pots
    });
    writeUndo(stack);
  }catch(e){
    // Out of space: drop the oldest entries and keep the most recent one,
    // which is the one most likely to be needed.
    try{
      localStorage.setItem(K_ROLLBACK, JSON.stringify([{
        label, at: new Date().toISOString(),
        accts, txns, cats, rules, assets, settings, recur, budgets, invest, pots
      }]));
    }catch(e2){}
  }
}

function rollbackAvailable(){
  const stack = loadUndoStack();
  return stack.length ? stack[stack.length-1] : null;
}
function undoDepth(){ return loadUndoStack().length; }

function doRollback(){
  const stack = loadUndoStack();
  const s = stack[stack.length-1];
  if(!s) return;
  const more = stack.length - 1;
  if(!confirm('Undo "'+s.label+'" and put everything back as it was?'+
    (more ? '\n\n'+more+' earlier step'+(more===1?'':'s')+' can be undone after this one.' : ''))) return;
  accts = s.accts||[]; txns = s.txns||[]; cats = s.cats||DEFAULT_CATS;
  rules = s.rules||[]; assets = s.assets||[]; settings = s.settings||{};
  recur = s.recur||[]; budgets = s.budgets||{};
  // Snapshots from before v57 have no investments: those are left as they are.
  if(s.invest && Array.isArray(s.invest.trades)){ invest = s.invest; saveInvest(); }
  if(Array.isArray(s.pots)){ pots = s.pots; savePots(); }   // v69; older steps have none
  save(K.accts,accts); save(K.txns,txns); save(K.cats,cats); save(K.rules,rules);
  save(K.assets,assets); save(K.settings,settings); save(K.recur,recur); save(K.budgets,budgets);
  stack.pop();
  writeUndo(stack);
  render();
  alert('Put back as it was.' + (stack.length ? ' '+stack.length+' further step'+(stack.length===1?'':'s')+' can still be undone.' : ''));
}
