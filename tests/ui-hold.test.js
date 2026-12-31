// فواتير تحت المعاينة من الواجهة: تسجيل، اعتماد بسعر أقل، رجوع، والميزان متوازن في كل خطوة
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5215);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=(ms=250)=>p.waitForTimeout(ms),shot=n=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/'+n+'.png'});
await p.goto('http://127.0.0.1:5215/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الأمل',pass:'1234',pass2:'1234'});await x.createOffline();});await W(300);
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};
 const m=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350})).id;
 await A('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,lines:[{Material_ID:m,Qty:1000,Unit_Price:300}]});await x.fetchData();x.setAll();});
const state=()=>app(x=>({stock:x.materials[0].Stock,inv:x.invoices.length,cust:x.partyBalance('عميل'),sup:x.partyBalance('سيد'),profit:x.stats.netProfit,pend:x.pendingHolds.length,bad:x.ledReconBad.length,led:x.ledOk,bs:x.ledBS.diff,cap:x.capital.diff}));
const sound={bad:0,led:true,bs:0,cap:0};
eq('قبل',await state(),{stock:1000,inv:1,cust:0,sup:-300000,profit:0,pend:0,...sound});

await app(x=>x.openTxModal('بيع'));await W(300);
await p.locator('.hold-row input').check();
await app(x=>{x.invForm.Party='عميل';x.invForm.lines[0].Material_ID=x.materials[0].ID;x.onLineMaterial(x.invForm.lines[0]);});await W(150);
await p.locator('#inv-qty-0').fill('0.4');await p.locator('.il-p input[aria-label="السعر"]').first().fill('');await W(200);
eq('الدفع مستخبي',await p.locator('.inv-pay').isVisible(),false);await shot('h1');
await p.locator('.btn-alt').click();await W(500);
eq('بيع تحت المعاينة: خرج من المخزن والحساب زي ما هو',await state(),{stock:600,inv:1,cust:0,sup:-300000,profit:0,pend:1,...sound});
await app(x=>x.openAct('holds'));await W(400);await shot('h2');
eq('ظاهرة في الشاشة',(await p.locator('body').innerText()).includes('السعر لسه'),true);

await app(x=>x.openHoldForm(x.pendingHolds[0],true));await W(300);
eq('السعر فاضي وآجل',await app(x=>[x.invForm.lines[0].Unit_Price,x.invPayMode,x.invShortages.length]),['','credit',0]);
await app(x=>{const l=x.invForm.lines[0];l.Qty=0.3;l.Unit_Price=l.ton?290000:290;});await W(200);await shot('h3');
await p.locator('.btn-save:visible').click();await W(500);
eq('اعتماد 300 كيلو بـ 290 (أقل من التكلفة)',await state(),{stock:700,inv:2,cust:87000,sup:-300000,profit:-3000,pend:0,...sound});
eq('متربطة بالفاتورة',await app(x=>[x.holds[0].Status,!!x.invoices.find(i=>i.ID===x.holds[0].Invoice_ID)]),['اعتمد',true]);

const buy=()=>app(async x=>{await x.run('saveHold',{Type:'شراء',Party:'سيد',lines:[{Material_ID:x.materials[0].ID,Qty:100,Unit_Price:310}]});});
await buy();eq('شراء تحت المعاينة: دخل المخزن وحساب المورد زي ما هو',await state(),{stock:800,inv:2,cust:87000,sup:-300000,profit:-3000,pend:1,...sound});
eq('مركز الشركة مايتأثرش',await app(x=>Math.round(x.companyPosition.net)),-3000);
await app(x=>x.askHoldBack(x.pendingHolds[0]));await W(200);await p.locator('#hold-why').fill('مش مطابق');await shot('h4');await p.locator('.hold-back footer .o-pri').click();await W(500);
eq('رجع للمورد',await state(),{stock:700,inv:2,cust:87000,sup:-300000,profit:-3000,pend:0,...sound});
await buy();await app(x=>x.openHoldForm(x.pendingHolds[0],false));await W(300);
await app(x=>{const l=x.invForm.lines[0];l.Qty=x.num(l.Qty)*2;});await W(150);await p.locator('.btn-save:visible').click();await W(500);
eq('تعديل المعلّقة',await state(),{stock:900,inv:2,cust:87000,sup:-300000,profit:-3000,pend:1,...sound});
eq('حركة الصنف مطابقة للرصيد',await app(x=>DO.matMoves(x).some(m=>m.kind==='رصيد أول المدة')),false);
await app(x=>{x.openAct('holds');});await W(200);
await app(async x=>{const h=x.pendingHolds[0];x.pushRec('holds',h.ID,x.company.id);});await W(400);await shot('h5');
eq('صفحة المعلّقة',(await p.locator('body').innerText()).includes('تحت المعاينة'),true);
eq('no errors',errs,[]);
console.log('\n'+ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
