// كشف حساب العميل/المورد: كل الفواتير تظهر حتى المدفوعة بالكامل، والرصيد لا يتغير
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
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
// الرصيد الافتتاحي من نافذة العميل/المورد
await p.keyboard.press('Escape');await app(x=>{x.ledger.show=false;});
await app(x=>x.openPartyModal(x.allParties.find(q=>q.Name==='مصنع')));await p.waitForTimeout(200);
const PM=p.locator('div[x-show="partyModal.show"]');
await PM.locator('#party-ob').fill('300');await PM.locator('button:text-is("عليه")').click();
await PM.locator('button:has-text("حفظ")').click();await p.waitForTimeout(500);
eq('opening saved',await app(x=>[x.num(x.data.Parties.find(q=>q.Name==='مصنع').Opening_Balance),x.partyBalance('مصنع')]),[300,1000]);
eq('opening first ledger row',await app(x=>{const r=x.partyRows('مصنع')[0];return [r.opening,r.a,r.desc]}),[true,300,'رصيد سابق (افتتاحي)']);
await app(x=>x.openPartyModal(x.allParties.find(q=>q.Name==='مصنع')));await p.waitForTimeout(150);
eq('form reloads side',await app(x=>[Number(x.partyForm.OB),x.partyForm.OB_Side]),[300,'عليه']);
await app(x=>{x.partyForm.OB=150;x.partyForm.OB_Side='له';});await app(x=>x.saveParty());await p.waitForTimeout(400);
eq('supplier side',await app(x=>[x.num(x.data.Parties.find(q=>q.Name==='مصنع').Opening_Balance),x.partyBalance('مصنع')]),[-150,550]);
eq('capital still balanced',await app(x=>Math.abs(x.capital.diff)<1),true);
eq('no errors',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();process.exit(fail?1:0);})();
