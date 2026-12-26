// حركة رأس المال: كل أنواع العمليات ← المتوقع = الموجود فعلاً (فرق صفر)
// + جرد الخزنة (عجز/زيادة) + شطب الديون والخصومات من الواجهة + اعتماد بداية جديدة + الإقفال
const {chromium}=require('playwright');const fs=require('fs');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820},acceptDownloads:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const bad=await app(async x=>{
  const errs=[];const c=async(a,d)=>{const r=await x.callApi(a,d);if(!r||!r.success)errs.push(a+': '+(r&&r.error));return r||{};};
  await c('saveCashbox',{ID:x.data.Cashboxes[0].ID,Name:x.data.Cashboxes[0].Name,Opening_Balance:50000});
  const cu=(await c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350,Stock:100})).id;
  const fe=(await c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:20,Sell_Price:25})).id;
  const mix=(await c('saveMaterial',{Name:'خلطة',Unit:'طن',Buy_Price:1000,Sell_Price:0,For_Sorting:true})).id;
  const al=(await c('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Buy_Price:0,Sell_Price:90,Extract_Price:80})).id;
  await c('saveParty',{Name:'مصنع',Kind:'عميل',Opening_Balance:3000});
  await c('saveParty',{Name:'سيد',Kind:'مورد',Opening_Balance:-2000});
  const a=(await c('savePartner',{Name:'أحمد',Kind:'شريك',Share:60})).id;
  const m=(await c('savePartner',{Name:'محمود',Kind:'شريك',Share:40})).id;
  const l=(await c('savePartner',{Name:'الحاج',Kind:'مُقرض',Opening_Balance:10000})).id;
  await c('savePartnerTx',{Partner_ID:a,Type:'إيداع',Amount:40000});
  await c('savePartnerTx',{Partner_ID:l,Type:'إيداع',Amount:5000});
  await c('saveInvoice',{Type:'شراء',Party:'سيد',Paid:10000,Date:'2026-11-02',lines:[{Material_ID:cu,Qty:100,Unit_Price:310},{Material_ID:fe,Qty:1000,Unit_Price:20}],Transport:{Mode:'fixed',Amount:600,Party:'ناقل',Credit:true,In_Cost:true}});
  await c('saveInvoice',{Type:'شراء',Party:'سيد',Paid:5000,Partner_ID:m,Date:'2026-11-03',lines:[{Material_ID:fe,Qty:500,Unit_Price:22}]});
  await c('saveInvoice',{Type:'شراء',Party:'تاجر',Paid:0,Date:'2026-11-03',lines:[{Material_ID:mix,Qty:10,Unit_Price:1000}]});
  await c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:al,Qty:50}]});
  await c('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:20000,Date:'2026-11-05',lines:[{Material_ID:cu,Qty:120,Unit_Price:360},{Material_ID:al,Qty:20,Unit_Price:95}]});
  await c('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:3000,Partner_ID:a,Date:'2026-11-06',lines:[{Material_ID:fe,Qty:300,Unit_Price:26}]});
  await c('savePayment',{Type:'قبض',Party:'مصنع',Amount:4000,Date:'2026-11-07'});
  await c('savePayment',{Type:'صرف',Party:'سيد',Amount:3000,Partner_ID:m,Date:'2026-11-07'});
  await c('savePartyTransfer',{From_Party:'مصنع',To_Party:'سيد',Amount:1000});
  await c('saveExpense',{Category:'كهرباء',Amount:700,Date:'2026-11-08'});
  await c('saveExpense',{Category:'بوفيه',Amount:150,Partner_ID:a});
  await c('saveAdvance',{Type:'صرف',Holder:'مندوب',Amount:2000});
  await c('saveExpense',{Category:'بنزين',Amount:500,Advance_Holder:'مندوب'});
  await c('saveAdvance',{Type:'رد',Holder:'مندوب',Amount:300});
  const w=(await c('saveWorker',{Name:'محمد',Pay_Type:'شهري',Rate:4000,Opening_Balance:500})).id;
  await c('saveWorkerTx',{Worker_ID:w,Type:'سلفة',Amount:400});
  await c('saveWorkerTx',{Worker_ID:w,Type:'حافز',Amount:250});
  await c('saveWorkerTx',{Worker_ID:w,Type:'راتب',Period:'2026-11',Gross:4000,Amount:3000});
  await c('saveStockMove',{Type:'هالك',Material_ID:fe,From_Warehouse:'WH-MAIN',Waste_Qty:20});
  await c('saveStockMove',{Type:'جرد',Material_ID:fe,From_Warehouse:'WH-MAIN',Actual_Qty:1200});
  await c('savePartnerTx',{Partner_ID:m,Type:'بضاعة',Material_ID:cu,Qty:5,Amount:2000,Warehouse_ID:'WH-MAIN'});
  await c('savePartnerTx',{Partner_ID:a,Type:'سحب',Amount:1500});
  await c('distributeProfit',{From:'2026-11-01',To:'2026-11-30',Profit:5000});
  await x.fetchData();return errs;});
eq('all operations saved',bad,[]);
const cap=()=>app(x=>{const c=x.capital;return {diff:c.diff,exp:c.exp.value,now:c.now.total,auto:c.exp.base.auto,deferred:c.now.deferred}});
let c=await cap();
console.log('capital',JSON.stringify(c));
eq('equation balances (diff < 1)',Math.abs(c.diff)<1,true);
eq('auto base',c.auto,true);
eq('deferred sort gain counted',c.deferred<0,true);

// جرد الخزنة من الواجهة: عجز
await app(x=>x.go('cash'));await p.waitForTimeout(300);
const book=await app(x=>x.cashboxBalance(x.data.Cashboxes[0].ID));
await p.locator('button[title="جرد الخزنة"]').first().click();await p.waitForTimeout(200);
const CC=p.locator('div[x-show="ccModal.show"]');
eq('cash count modal',await CC.isVisible(),true);
eq('book shown',await app(x=>x.ccBook),book);
await CC.locator('#cc-actual').fill(String(book-250));await p.waitForTimeout(100);
eq('diff label',(await CC.locator('div:has-text("عجز") >> visible=true').count())>0,true);
await CC.locator('button:has-text("تسجيل الفرق")').click();await p.waitForTimeout(500);
eq('shortage saved',await app(x=>[(x.data.CashCounts||[]).map(r=>[r.Type,r.Amount]),x.cashboxBalance(x.data.Cashboxes[0].ID)]),[[['عجز',250]],book-250]);
eq('profit has cash diff',await app(x=>x.profitStats('','','').cashDiff),-250);
// زيادة
await app(x=>{x.openCashCount(x.data.Cashboxes[0].ID);x.ccForm.Actual=x.ccBook+100;});await app(x=>x.saveCashCount());await p.waitForTimeout(400);
eq('overage saved',await app(x=>x.profitStats('','','').cashDiff),-150);
// تعديل جرد: الدفتري بيستبعد الحركة نفسها
const ed=await app(x=>{const r=x.data.CashCounts.find(r=>r.Type==='عجز');x.openCashCount(r.Cashbox_ID,r);return [x.ccDiff,x.ccForm.ID===r.ID];});
eq('edit keeps diff',ed,[-250,true]);
await app(x=>{x.ccForm.Actual=x.num(x.ccForm.Actual)+50;});await app(x=>x.saveCashCount());await p.waitForTimeout(400);
eq('edited to 200',await app(x=>x.data.CashCounts.find(r=>r.Type==='عجز').Amount),200);
await app(x=>{x.ccModal.show=false;});

// شطب: خصم مسموح على العميل + دين معدوم + خصم مكتسب من المورد
await app(x=>x.go('parties'));await p.waitForTimeout(300);
const before=await app(x=>[x.partyBalance('مصنع'),x.partyBalance('سيد')]);
await app(x=>x.openWriteOff('مصنع'));await p.waitForTimeout(150);
const WO=p.locator('div[x-show="woModal.show"]');
eq('writeoff modal + customer types',[await WO.isVisible(),await app(x=>x.woTypes)],[true,['خصم مسموح','دين معدوم']]);
await WO.locator('#wo-amount').fill(String(before[0]+1));await WO.locator('button:has-text("تسجيل")').click();await p.waitForTimeout(300);
eq('amount over balance rejected',await app(x=>[x.woModal.show,(x.data.WriteOffs||[]).length]),[true,0]);
await WO.locator('#wo-amount').fill('200');await WO.locator('button:has-text("تسجيل")').click();await p.waitForTimeout(400);
await app(x=>{x.openWriteOff('مصنع');x.woForm.Type='دين معدوم';x.woForm.Amount=300;});await app(x=>x.saveWriteOff());await p.waitForTimeout(300);
await app(x=>{x.openWriteOff('سيد');});eq('supplier type',await app(x=>x.woTypes),['خصم مكتسب']);
await app(x=>{x.woForm.Amount=150;});await app(x=>x.saveWriteOff());await p.waitForTimeout(300);
eq('balances after write-offs',await app(x=>[x.partyBalance('مصنع'),x.partyBalance('سيد')]),[before[0]-500,before[1]+150]);
eq('profit write-offs',await app(x=>x.profitStats('','','').writeOffs),-350);
eq('ledger rows',await app(x=>x.partyRows('مصنع').filter(r=>r.ref&&r.ref.type==='wo').map(r=>[r.desc,r.b])),[['خصم مسموح',200],['دين معدوم',300]]);
c=await cap();eq('still balanced after adjustments',Math.abs(c.diff)<1,true);

// التقرير
await app(x=>x.go('cash'));await p.waitForTimeout(200);
await require('./helpers/view')(p).top('المحاسبة','رأس المال');await p.waitForTimeout(300);
const R=p.locator('.o-vw');
eq('capital report open',await app(x=>[x.vw.act,x.curAppId]),['capital','cash']);
eq('report shows match',await R.locator('text=الحسابات متطابقة').count(),1);
// اعتماد بداية جديدة
const certify=async()=>{await R.locator('button:has-text("اعتماد الأرصدة الحالية")').click();await p.waitForTimeout(200);await p.locator('div[x-show="confirmBox.show"] button.bg-rose-600').click();await p.waitForTimeout(600);};
await certify();
eq('certified',await app(x=>[Math.abs(x.capital.diff)<1,x.capital.exp.base.auto,x.capital.exp.base.date===x.today()]),[true,false,true]);
// غلط بعد الاعتماد: رصيد افتتاحي اتعدل ← فرق
await app(async x=>{const cb=x.data.Cashboxes[0];await x.callApi('saveCashbox',{ID:cb.ID,Name:cb.Name,Opening_Balance:x.num(cb.Opening_Balance)+500});await x.fetchData();});await p.waitForTimeout(300);
eq('opening edit shows diff',await app(x=>Math.round(x.capital.diff)),500);
eq('warning visible',await R.locator('text=فيه فرق مش متفسّر').count(),1);
const [d]=await Promise.all([p.waitForEvent('download'),R.locator('button[title="تصدير Excel"]').click()]);
const book2=await p.evaluate(b=>{const wb=XLSX.read(b,{type:'base64'});return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''})},fs.readFileSync(await d.path()).toString('base64'));
eq('excel diff row',Math.round(book2.find(r=>r[0]==='الفرق')[1]),500);
await certify();
eq('re-certified',await app(x=>Math.abs(x.capital.diff)<1),true);
// حركة بعد الاعتماد بتاريخ بكرة تتحسب
await app(async x=>{const d=new Date();d.setDate(d.getDate()+1);await x.callApi('saveExpense',{Category:'صيانة',Amount:90,Date:x.dateKey(d)});await x.fetchData();});
eq('post-base flows balanced',await app(x=>Math.abs(x.capital.diff)<1),true);
// إقفال فترة: الأرصدة تترحّل، والشطب/الجرد القديم يتأرشف، ورأس المال يفضل متطابق
const cl=await app(async x=>{
  await x.callApi('saveWriteOff',{Party:'مصنع',Type:'خصم مسموح',Amount:100,Date:'2026-11-20'});
  await x.callApi('saveCashCount',{Cashbox_ID:x.data.Cashboxes[0].ID,Type:'زيادة',Amount:40,Date:'2026-11-21'});
  await x.fetchData();
  const before={cash:x.round(x.cashboxBalance(x.data.Cashboxes[0].ID)),party:x.round(x.partyBalance('مصنع')),diff:Math.round(x.capital.diff)};
  const code=(await x.callApi('requestCode',{purpose:'close'})).code;
  const cut=new Date('2026-11-30T23:59:59');
  const r=await x.callApi('closePeriod',{code,cutoff:cut.toISOString(),equityBase:x.closeEquityBase('2026-11-30')});
  await x.fetchData();
  const after={cash:x.round(x.cashboxBalance(x.data.Cashboxes[0].ID)),party:x.round(x.partyBalance('مصنع')),diff:Math.round(x.capital.diff)};
  const per=JSON.parse(x.data.Periods[x.data.Periods.length-1].Summary);
  return {ok:r.success,err:r.error||'',before,after,base:x.capital.exp.base,old:(x.data.WriteOffs||[]).filter(w=>x.dateKey(w.Date)<='2026-11-30').length,adj:per.adjustments};
});
eq('closed',[cl.ok,cl.err],[true,'']);
eq('balances carried',[cl.after.cash,cl.after.party],[cl.before.cash,cl.before.party]);
eq('old write-off archived',cl.old,0);
eq('period summary has adjustments',cl.adj,{cash:40,writeOffs:-100});
eq('base kept (newer than cutoff)',[cl.base.closed,cl.base.date>'2026-11-30'],[false,true]);
eq('backdated entries after base show as diff, unchanged by close',[cl.before.diff,cl.after.diff],[-60,-60]);
eq('no errors',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();process.exit(fail?1:0);})();
