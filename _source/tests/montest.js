const { chromium } = require('playwright'); const path=require('path');
(async()=>{ const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}); const ctx=await b.newContext({viewport:{width:390,height:844}});
await ctx.addInitScript({path: path.join(__dirname,'seed.js')}); await ctx.route('**/sw.js', r=>r.abort());
const p=await ctx.newPage(); p.on('dialog',d=>d.dismiss());
await p.goto('file://'+path.resolve('../app/index.html')); await p.waitForTimeout(2600);
// v76: nothing pops up by itself. The month close waits in Up next; tapping it opens the review.
console.log((await p.evaluate(()=>!ciOpen && !document.getElementById('month-backdrop').classList.contains('open'))?'PASS':'FAIL')+' nothing pops up on open');
const chip = await p.evaluate(()=>!!document.getElementById('l2-next-month'));
console.log((chip?'PASS':'FAIL')+' Up next offers "Close off" the last month');
if(chip){ await p.click('#l2-next-month'); await p.waitForTimeout(700); }
console.log((await p.evaluate(()=>document.getElementById('month-backdrop').classList.contains('open'))?'PASS':'FAIL')+' tapping it opens the month review');
await b.close(); })();
