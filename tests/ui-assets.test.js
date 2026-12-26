// الأصول الثابتة: شراء (خزنة / آجل / شريك / مملوك قبل البرنامج)، الإهلاك في الربح، البيع والتكهين، الإقفال، ورأس المال متطابق
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const today=await app(x=>x.today());
const back=(d)=>app((x,d)=>{const t=new Date(x.today()+'T12:00:00');t.setDate(t.getDate()-d);return x.dateKey(t);},d);
const d334=await back(334), d40=await back(40);
const cb=await app(async x=>{const c=x.data.Cashboxes[0];await x.callApi('saveCashbox',{ID:c.ID,Name:c.Name,Opening_Balance:100000});const a=(await x.callApi('savePartner',{Name:'أحمد',Kind:'شريك',Share:100})).id;await x.fetchData();return {id:c.ID,a};});
const cap=()=>app(x=>Math.abs(x.capital.diff)<1);

// إضافة أصل من الواجهة
await app(x=>x.go('cash'));await p.waitForTimeout(300);
await p.locator('#assets-card button:has-text("أصل جديد")').click();await p.waitForTimeout(200);
const M=p.locator('div[x-show="faModal.show"]');
eq('asset modal',await M.isVisible(),true);
await M.locator('#fa-name').fill('ميزان بسكول');await M.locator('#fa-cost').fill('60000');await M.locator('#fa-years').fill('5');
await M.locator('input[type="date"]').fill(d334);await p.waitForTimeout(100);
eq('monthly preview',await app(x=>x.faMonthly),1000);
await M.locator('button:has-text("حفظ")').click();await p.waitForTimeout(500);
const a1=await app(x=>{const a=x.assets[0];return {id:a.ID,cost:a.Cost,life:a.Life_Months,tx:(x.data.AssetTx||[]).length}});
eq('asset saved with purchase tx',[a1.cost,a1.life,a1.tx],[60000,60,1]);
eq('cash paid',await app((x,c)=>x.cashboxBalance(c),cb.id),40000);
const dep=Math.round(1000*334/30.4375*100)/100;
eq('depreciation in profit',await app(x=>x.profitStats('','','').depreciation),dep);
eq('book value',await app(x=>x.assetBook(x.assets[0])),Math.round((60000-dep)*100)/100);
eq('card shows asset',await p.locator('#assets-card >> text=ميزان بسكول').count(),1);
eq('capital balanced (purchase + depreciation)',await cap(),true);

// مملوك قبل البرنامج + آجل + دفعها الشريك
const more=await app(async(x,[d40,pa])=>{
  const r1=await x.callApi('saveAsset',{Name:'ونش',Purchase_Date:d40,Cost:30000,Salvage:0,Life_Months:36,Opening:true});
  const r2=await x.callApi('saveAsset',{Name:'مكبس',Purchase_Date:d40,Cost:24000,Salvage:4000,Life_Months:24,Credit:true,Party:'ورشة'});
  const r3=await x.callApi('saveAsset',{Name:'لاب توب',Purchase_Date:d40,Cost:12000,Salvage:0,Life_Months:24,Partner_ID:pa});
  await x.fetchData();
  return {ok:[r1.success,r2.success,r3.success],tx:x.data.AssetTx.length,party:x.partyBalance('ورشة'),partner:x.partnerBalance(pa)};
},[d40,cb.a]);
eq('opening/credit/partner saved',more.ok,[true,true,true]);
eq('opening asset has no money tx',more.tx,3);
eq('credit: seller owed',more.party,-24000);
eq('partner paid: his balance',more.partner,12000);
eq('capital balanced (all purchase kinds)',await cap(),true);

// بيع بمكسب من الواجهة
const id1=a1.id;
await app((x,id)=>x.openSellAsset(x.assetById(id)),id1);await p.waitForTimeout(200);
const S=p.locator('div[x-show="faSell.show"]');
const book=await app(x=>x.faSellBook);
await S.locator('#fa-price').fill('55000');await p.waitForTimeout(100);
eq('gain preview',(await S.locator('div:has-text("مكسب") >> visible=true').count())>0,true);
await S.locator('button:has-text("تسجيل")').click();await p.waitForTimeout(500);
const sold=await app((x,id)=>{const a=x.assetById(id);return [a.Status,x.profitStats('','','').assetGain,x.assetTotals.count]},id1);
eq('sold, gain = price − book',sold,['مباع',Math.round((55000-book)*100)/100,3]);
eq('cash received',await app((x,c)=>x.cashboxBalance(c),cb.id),95000);
eq('capital balanced (sale)',await cap(),true);
// إلغاء البيع
await app((x,id)=>x.unsellAsset(x.assetById(id)),id1);await p.waitForTimeout(150);
await p.locator('div[x-show="confirmBox.show"] button.bg-rose-600').click();await p.waitForTimeout(500);
eq('unsold',await app((x,[id,c])=>[x.assetById(id).Status,x.cashboxBalance(c),x.profitStats('','','').assetGain],[id1,cb.id]),['',40000,0]);
// تكهين (صفر) = خسارة بالقيمة الدفترية
await app(async(x,id)=>{await x.callApi('sellAsset',{Asset_ID:id,Amount:0});await x.fetchData();},id1);
eq('scrap loss = book',await app(x=>x.profitStats('','','').assetGain),-Math.round(book*100)/100);
eq('capital balanced (scrap)',await cap(),true);
await app(async(x,id)=>{await x.callApi('unsellAsset',{id});await x.fetchData();},id1);
// حذف أصل بحركة شرائه
const del=await app(async x=>{const a=x.assets.find(a=>a.Name==='لاب توب');const r=await x.callApi('deleteAsset',{id:a.ID});await x.fetchData();return [r.success,x.assets.length,x.data.AssetTx.length];});
eq('delete asset + its purchase',del,[true,3,2]);
// كشف الخزنة فيه حركة الشراء، والتعديل من الكشف يفتح الأصل
eq('cashbox ledger row',await app((x,c)=>x.cashboxRows(c).filter(r=>r.ref&&r.ref.type==='fat').map(r=>[r.desc,r.b]),cb.id),[['شراء أصل: ميزان بسكول',60000]]);
// إقفال فترة (قبل 20 يوم): إهلاك الفترة المقفلة في ملخصها، والأرباح بعدها من غير تكرار
const cut=await back(20);
const cl=await app(async(x,cut)=>{
  const before=x.round(x.profitStats('','','').depreciation);
  const code=(await x.callApi('requestCode',{purpose:'close'})).code;
  const r=await x.callApi('closePeriod',{code,cutoff:new Date(cut+'T23:59:59').toISOString(),equityBase:x.closeEquityBase(cut)});
  await x.fetchData();
  const per=JSON.parse(x.data.Periods[x.data.Periods.length-1].Summary);
  const after=x.round(x.profitStats('','','').depreciation);
  return {ok:r.success,err:r.error||'',before,closed:per.assets.depreciation,after,cap:Math.abs(x.capital.diff)<1,purchaseGone:!x.assetTx(x.assets.find(a=>a.Name==='ميزان بسكول'),'شراء')};
},cut);
eq('closed',[cl.ok,cl.err],[true,'']);
eq('closed + after = total depreciation',Math.round((cl.closed+cl.after)*100)/100,cl.before);
eq('purchase tx archived',cl.purchaseGone,true);
eq('capital balanced after close',cl.cap,true);
const locked=await app(async x=>{const a=x.assets.find(a=>a.Name==='ميزان بسكول');return (await x.callApi('saveAsset',{ID:a.ID,Name:a.Name,Purchase_Date:x.dateKey(a.Purchase_Date),Cost:70000,Salvage:0,Life_Months:60})).error||'';});
eq('cost locked after close',/فترة مقفلة/.test(locked),true);
const rename=await app(async x=>{const a=x.assets.find(a=>a.Name==='ميزان بسكول');const r=await x.callApi('saveAsset',{ID:a.ID,Name:'ميزان 60 طن',Purchase_Date:x.dateKey(a.Purchase_Date),Cost:a.Cost,Salvage:0,Life_Months:60});await x.fetchData();return r.success&&x.assets.some(a=>a.Name==='ميزان 60 طن');});
eq('rename allowed after close',rename,true);
eq('no errors',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();process.exit(fail?1:0);})();
