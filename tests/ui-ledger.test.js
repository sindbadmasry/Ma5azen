// كشف حساب العميل/المورد: كل الفواتير تظهر حتى المدفوعة بالكامل، والرصيد لا يتغير
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForTimeout(800);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(async x=>{
  const cu=(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:100,Sell_Price:120})).id;
  await x.callApi('saveParty',{Name:'مصنع',Kind:'عميل'});
  await x.callApi('saveInvoice',{Type:'شراء',Party:'مصنع',lines:[{Material_ID:cu,Qty:20,Unit_Price:100}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:10,Unit_Price:120}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',lines:[{Material_ID:cu,Qty:1,Unit_Price:120}]});
  await x.callApi('savePayment',{Type:'قبض',Party:'مصنع',Amount:500});
  await x.fetchData();});
await app(x=>x.go('parties'));await p.waitForTimeout(300);
await p.locator('button[title="كشف حساب"]').first().click();await p.waitForTimeout(400);
eq('all rows',await app(x=>x.ledgerRows.map(r=>[r.a,r.b,r.balance])),[[2000,2000,0],[1200,0,1200],[120,120,1200],[0,500,700]]);
eq('rows visible',await p.locator('div[x-show="ledger.show"] tbody tr:visible').count(),4);
eq('balance',await app(x=>x.partyBalance('مصنع')),700);
eq('no errors',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();process.exit(fail?1:0);})();
