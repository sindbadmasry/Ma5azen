// تقرير توزيع الأرباح: الإجماليات، التوزيعات، اللي لسه ما اتوزعش، Excel وواتساب، وحذف آخر توزيع بس
const {chromium}=require('playwright');const fs=require('fs');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820},acceptDownloads:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const ids=await app(async x=>{
  const cu=(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:100,Sell_Price:120})).id;
  const a=(await x.callApi('savePartner',{Name:'أحمد',Kind:'شريك',Share:60})).id;
  const m=(await x.callApi('savePartner',{Name:'محمود',Kind:'شريك',Share:40})).id;
  await x.callApi('saveInvoice',{Type:'شراء',Party:'مورد',Date:'2026-11-01',lines:[{Material_ID:cu,Qty:100,Unit_Price:100}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',Date:'2026-11-05',lines:[{Material_ID:cu,Qty:10,Unit_Price:200}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',Date:'2026-11-20',lines:[{Material_ID:cu,Qty:10,Unit_Price:150}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',lines:[{Material_ID:cu,Qty:10,Unit_Price:130}]});
  const d1=await x.callApi('distributeProfit',{From:'2026-11-01',To:'2026-11-15',Profit:1000});
  const d2=await x.callApi('distributeProfit',{From:'2026-11-16',To:'2026-11-30',Profit:500});
  await x.callApi('savePartnerTx',{Partner_ID:a,Type:'سحب',Amount:200});
  await x.fetchData();return {a,m,d1:d1.success,d2:d2.success};});
eq('distributed',[ids.d1,ids.d2],[true,true]);
await app(x=>x.go('cash'));await p.waitForTimeout(300);
await p.locator('button:has-text("تقرير التوزيع")').first().click();await p.waitForTimeout(300);
const M=p.locator('.o-vw');
eq('report open',[await M.isVisible(),await app(x=>x.vw.act)],[true,'distrep']);
const t=await app(x=>{const t=x.distTotals;return {total:t.total,count:t.count,und:t.undProfit,parts:t.parts.map(p=>[p.name,p.profits,p.withdrawals,p.balance]),batches:t.batches.map(b=>[b.from,b.to,b.profit,b.rows.map(r=>r.amount),!!b.last,b.changed])}});
eq('totals',[t.total,t.count],[1500,2]);
eq('undistributed (today sale 300)',t.und,300);
eq('partners',t.parts,[['أحمد',900,200,700],['محمود',600,0,600]]);
eq('batches newest first',t.batches,[['2026-11-16','2026-11-30',500,[300,200],true,0],['2026-11-01','2026-11-15',1000,[600,400],false,0]]);
eq('cards shown',await M.locator('text=لم يوزع بعد').count()>0,true);
eq('a card per batch, newest first, with each share',await M.locator('.o-card:visible').evaluateAll(l=>l.map(c=>[c.querySelector('.o-card-t').textContent,[...c.querySelectorAll('.o-card-l b')].map(b=>b.textContent),c.querySelector('.o-card-v').textContent])),[['2026-11-16 ← 2026-11-30',['300','200'],'500'],['2026-11-01 ← 2026-11-15',['600','400'],'1,000']]);
const del=()=>M.locator('.o-card button:visible').filter({hasText:'حذف التوزيع'});
eq('one delete button (last only)',[await del().count(),await M.locator('.o-card:visible').first().locator('button',{hasText:'حذف التوزيع'}).count()],[1,1]);
// تعديل بعد التوزيع يظهر تنبيه
await app(async x=>{const inv=x.invoices.find(i=>x.dateKey(i.Date)==='2026-11-20');await x.callApi('deleteInvoice',{id:inv.ID});await x.fetchData();});await p.waitForTimeout(300);
eq('changed warning',await app(x=>x.distTotals.batches[0].changed),-500);
eq('warning visible',[await M.locator('.o-card .o-badge:visible',{hasText:'اتعدلت بعد التوزيع'}).count(),await M.locator('.o-card:visible').first().innerText().then(t=>t.includes('فرق -500'))],[1,true]);
// حذف توزيع قديم مرفوض من السيرفر
const old=await app(async x=>{const b=x.distTotals.batches[1];return (await x.callApi('deletePartnerTx',{id:b.firstId})).error||'';});
eq('older batch delete refused',/آخر توزيع/.test(old),true);
// Excel
const [d]=await Promise.all([p.waitForEvent('download'),M.locator('button[title="تصدير Excel"]').click()]);
const book=await p.evaluate(b=>{const wb=XLSX.read(b,{type:'base64'});const o={};wb.SheetNames.forEach(n=>o[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:''}));return o},fs.readFileSync(await d.path()).toString('base64'));
eq('excel name',/^ma5azen-profit-distribution_/.test(d.suggestedFilename()),true);
eq('excel sheets',Object.keys(book),['الشركاء','التوزيعات','لم يوزع بعد']);
eq('excel partner row',book['الشركاء'][4].slice(0,6),['أحمد',60,900,200,0,700]);
eq('excel batch row',book['التوزيعات'][4].slice(0,6),['2026-11-16','2026-11-30',book['التوزيعات'][4][2],500,300,200]);
// واتساب
await app(x=>{window.__wa=[];window.open=u=>{window.__wa.push(u);return null;};});
await M.locator('.o-bar button:visible',{hasText:'واتساب'}).click();
const wa=await p.evaluate(()=>decodeURIComponent(window.__wa[0]||''));
eq('wa text',[wa.includes('تقرير توزيع الأرباح'),wa.includes('أحمد (60%)'),wa.includes('إجمالي الموزع: 1,500')],[true,true,true]);
// حذف آخر توزيع من التقرير
await del().click();await p.waitForTimeout(200);
await p.locator('button:has-text("تأكيد"):visible, button:has-text("نعم"):visible').first().click();await p.waitForTimeout(600);
eq('last batch deleted',await app(x=>[x.distTotals.count,x.lastDistributed]),[1,'2026-11-15']);
eq('no errors',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();process.exit(fail?1:0);})();
