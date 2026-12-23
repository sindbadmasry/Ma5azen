// جرد حساب العميل/المورد + حساب شهر العامل وبداية الشهر وإنهاؤه بدري
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const SHOTS=process.env.SHOTS||'';
(async()=>{const srv=await require('./helpers/server')(5183);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5183/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'a',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(x=>{x.priceTon=false;}); // الاختبار ده بأسعار الكيلو (الافتراضي بقى طن)

const seed=await app(async x=>{const A=(a,d)=>x.callApi(a,d),R=[];
 const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const cu=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم'})).id, fe=(await A('saveMaterial',{Name:'حديد',Unit:'كجم'})).id;
 R.push(await A('saveParty',{Name:'مصنع',Kind:'عميل',Opening_Balance:1000}));
 R.push(await A('saveInvoice',{Type:'شراء',Date:d(40),Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:20,Unit_Price:100}]}));
 R.push(await A('saveInvoice',{Type:'بيع',Date:d(10),Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:10,Unit_Price:120}]}));
 R.push(await A('saveInvoice',{Type:'بيع',Date:d(5),Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:650,lines:[{Material_ID:cu,Qty:5,Unit_Price:130}]}));
 R.push(await A('saveInvoice',{Type:'شراء',Date:d(5),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:fe,Qty:200,Unit_Price:10}]}));
 R.push(await A('saveInvoice',{Type:'بيع',Date:d(5),Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:fe,Qty:100,Unit_Price:12}]}));
 R.push(await A('savePayment',{Type:'قبض',Date:d(2),Party:'مصنع',Amount:500}));
 await x.fetchData();return R.map(r=>r.success||r.error);});
eq('seed',seed,[true,true,true,true,true,true,true]);

// ===== جرد العميل =====
await app(x=>x.go('parties'));await p.waitForTimeout(200);
await p.locator('.bg-white:has-text("مصنع") .jrd-chip').first().click();await p.waitForTimeout(300);
eq('jard open',await app(x=>[x.jrd.show,x.jrd.name]),[true,'مصنع']);
const J=()=>app(x=>{const j=x.jard;return {mats:j.mats.map(m=>[m.type,m.name,m.qty,x.round(m.avg),m.total,m.min,m.max]),total:j.total,count:j.count,open:j.open,end:j.end,recv:j.recv,invRecv:j.invRecv,invPaid:j.invPaid};});
// افتراضي بالطن
eq('ton default',await app(x=>[x.jrd.unit,x.jard.mats.map(m=>[m.name,m.qty,m.unit,x.round(m.avg),m.min,m.max]),x.jard.sellQty]),['طن',[['نحاس',0.02,'طن',100000,100000,100000],['نحاس',0.015,'طن',123333.33,120000,130000],['حديد',0.1,'طن',12000,12000,12000]],0.115]);
eq('no avg column',await p.evaluate(()=>[...document.querySelectorAll('.jr-tbl th')].map(e=>e.textContent)),['الصنف','الكمية','الإجمالي']);
eq('ton ui',await p.evaluate(()=>[...document.querySelectorAll('.jr-tbl tbody td.n')].filter(e=>e.offsetParent).slice(0,2).map(e=>e.textContent)),['0.02 طن','2,000']);
await p.click('.jr-u-kg');await p.waitForTimeout(150);
eq('jard all',await J(),{mats:[['شراء','نحاس',20,100,2000,100,100],['بيع','نحاس',15,123.33,1850,120,130],['بيع','حديد',100,12,1200,12,12]],total:5050,count:4,open:1000,end:900,recv:500,invRecv:650,invPaid:0});
eq('jard state ui',await p.evaluate(()=>[document.querySelector('.jr-state').textContent,document.querySelector('.jr-end').textContent,document.querySelector('.jr-total').textContent]),['مدين (عليه)','900 ج','5,050']);
if(SHOTS)await p.screenshot({path:SHOTS+'/jard.png'});
// فترة: من 7 أيام
await app(x=>{const t=new Date();t.setDate(t.getDate()-7);x.jrd.from=x.dateKey(t);x.jrd.preset='';});await p.waitForTimeout(150);
eq('jard range',await J(),{mats:[['بيع','حديد',100,12,1200,12,12],['بيع','نحاس',5,130,650,130,130]],total:1850,count:2,open:200,end:900,recv:500,invRecv:650,invPaid:0});
await app(x=>x.jardPreset('all'));
eq('supplier credit state',await app(x=>{x.jrd.name='تاجر';return [x.jardState(x.jard.end),x.jard.end];}),['دائن (له)',-2000]);
await app(x=>{x.jrd.name='مصنع';x.jrd.det=true;});await p.waitForTimeout(150);
eq('detail lines',await p.evaluate(()=>[...document.querySelectorAll('.jr-box .jr-ln')].filter(e=>e.offsetParent).length),4);
eq('wa text',await app(x=>{let t='';const o=x.waOpen;x.waOpen=(ph,s)=>{t=s;};x.waJard();x.waOpen=o;return [t.includes('بيع نحاس: 15 كجم = 1,850 ج'),t.includes('الرصيد آخر المدة: مدين (عليه) 900 ج')];}),[true,true]);
await app(x=>{x.jrd.show=false;});

// ===== إضافة مخزون من غير توريد = فرز من مصدر =====
const mixId=await app(async x=>{const id=(await x.callApi('saveMaterial',{Name:'خلطة',Unit:'كجم'})).id;await x.callApi('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:id,Qty:100,Unit_Price:5}]});await x.fetchData();return id;});
await app(x=>x.go('stock'));await p.waitForTimeout(200);
const fe=await app(x=>x.materials.find(m=>m.Name==='حديد').ID);
eq('stock before',await app((x,id)=>[x.stockIn(id,'WH-MAIN'),x.matAvg(id)],fe),[100,10]);
await p.locator('.bg-white.border-2:has-text("حديد") .rm-btn').first().click();await p.waitForTimeout(150);
await p.locator('.rm-menu:visible button:has-text("إضافة مخزون")').click();await p.waitForTimeout(200);
eq('add opens sort form',await app((x,id)=>[x.sortF.show,x.sortF.into===id,x.sortF.Source_ID,x.sortF.outputs[0].Material_ID===id,x.moveModal.show],fe),[true,true,'',true,false]);
eq('source list excludes item',await app((x,id)=>x.sortSrcMats.some(m=>m.ID===id),fe),false);
await p.fill('.srt-qty','30');
await app(async x=>{await x.saveSort();});await p.waitForTimeout(300);
eq('source required',await app(x=>[x.sortF.show,(x.data.Sorts||[]).length]),[true,0]);
await p.selectOption('.srt-src',mixId);await p.waitForTimeout(150);
eq('price = item last-month avg',await app(x=>x.num(x.sortF.outputs[0].Price)),10);
await p.click('.srt-save');await p.waitForTimeout(500);
eq('after add',await app((x,a)=>[x.stockIn(a[0],'WH-MAIN'),x.round(x.matAvg(a[0])),x.stockIn(a[1],'WH-MAIN'),x.round(x.matAvg(a[1])),x.data.StockMoves.filter(m=>m.Type==='إضافة').length,x.sortBatches.length,x.round(x.capital.diff)],[fe,mixId]),[130,10,70,2.86,0,1,0]);
eq('backend: add without source rejected',await app(async (x,id)=>(await x.callApi('saveStockMove',{Type:'إضافة',Material_ID:id,From_Warehouse:'WH-MAIN',Qty_Received:5})).success,fe),false);
await app((x,id)=>x.openMoveModal('جرد',x.materialById(id)),fe);await p.waitForTimeout(200);
eq('count shows adds',await p.evaluate(()=>document.querySelector('.mv-adds').textContent),'اتضاف 0.03 طن من غير توريد (فرز وإضافة) من آخر جرد — داخلين في الدفتري وبيتخصموا من العجز');
await app(async x=>{x.moveForm.Actual_Qty=120;await x.saveMove();});await p.waitForTimeout(400);
eq('after count',await app((x,id)=>[x.stockIn(id,'WH-MAIN'),x.round(x.profitStats('','','').wasteLoss),x.round(x.capital.diff)],fe),[120,100,0]);
await app((x,id)=>x.openMoveModal('جرد',x.materialById(id)),fe);await p.waitForTimeout(150);
eq('adds reset after count',await app(x=>x.moveAdds),0);
await app(x=>{x.moveModal.show=false;});
await app(async x=>{await x.callApi('deleteSort',{id:x.sortBatches[0].ID});await x.fetchData();});
eq('delete returns to source',await app((x,a)=>[x.stockIn(a[0],'WH-MAIN'),x.stockIn(a[1],'WH-MAIN')],[fe,mixId]),[90,100]);

// ===== بداية الشهر =====
eq('default month',await app(x=>[x.payStart,x.payRange('2026-12'),x.payRange('2026-02')]),[1,['2026-12-01','2026-12-31'],['2026-02-01','2026-02-28']]);
await app(async x=>{await x.revPut('Pay_Start','26');});
eq('start 26',await app(x=>[x.payRange('2026-12'),x.payPeriodOf('2026-12-27'),x.payPeriodOf('2026-11-26'),x.payPeriodOf('2026-11-25'),x.periodLabel('2026-12')]),[['2026-11-26','2026-12-25'],'2027-01','2026-12','2026-11','شهر 2026-12 (من 26/11 لـ 25/12)']);
await app(async x=>{await x.revPut('Pay_Start','5');});
eq('start 5',await app(x=>[x.payRange('2026-12'),x.payPeriodOf('2026-12-03'),x.payPeriodOf('2027-01-04')]),[['2026-12-05','2027-01-04'],'2026-11','2026-12']);

// ===== حساب شهر العامل =====
const wid=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const id=(await A('saveWorker',{Name:'رضا',Pay_Type:'شهري',Rate:3000})).id;
 const [from]=x.payRange(x.curPayPeriod);
 const day=n=>{const t=new Date(from+'T12:00:00');t.setDate(t.getDate()+n);return x.dateKey(t);};
 for(let i=0;i<10;i++)await A('saveAttendance',{Day:day(i),items:[{Worker_ID:id,Status:'حاضر'}]});
 await A('saveAttendance',{Day:day(10),items:[{Worker_ID:id,Status:'نصف يوم'}]});
 await A('saveWorkerTx',{Worker_ID:id,Type:'سلفة',Amount:500,Date:day(1)});
 await A('saveWorkerTx',{Worker_ID:id,Type:'حافز',Amount:200,Date:day(2)});
 await A('saveWorkerTx',{Worker_ID:id,Type:'خصم',Amount:100,Date:day(3)});
 await x.fetchData();return id;});
await app(x=>x.go('exp'));await p.waitForTimeout(200);
eq('card remain',await p.evaluate(()=>[...document.querySelectorAll('.wm-left')].filter(e=>e.offsetParent).map(e=>e.textContent)),['الباقي له بالشهر: 2,600']);
await p.click('.wm-btn');await p.waitForTimeout(300);
const W=()=>app(x=>{const m=x.wmData;return {g:m.gross,inc:m.inc,ded:m.ded,adv:m.adv,paid:m.paid,before:m.before,remain:m.remain,days:m.days,early:m.early,rec:m.recorded};});
eq('month calc',await W(),{g:3000,inc:200,ded:100,adv:500,paid:0,before:0,remain:2600,days:10.5,early:1050,rec:false});
eq('month ui',await p.evaluate(()=>[document.querySelector('.wm-remain').textContent,!!document.querySelector('.wm-early-btn').offsetParent,!!document.querySelector('.wm-start-sel').offsetParent]),['2,600',true,true]);
// تغيير بداية الشهر من الشاشة
await p.selectOption('.wm-start-sel','1');await p.waitForTimeout(400);
eq('start changed',await app(x=>[x.payStart,x.setting('Pay_Start')]),[1,'1']);
await app(async x=>{await x.revPut('Pay_Start','5');x.wm.period=x.curPayPeriod;});await p.waitForTimeout(200);
if(SHOTS)await p.screenshot({path:SHOTS+'/worker-month.png'});
// إنهاء الشهر بدري
await p.click('.wm-early-btn');await p.waitForTimeout(300);
eq('salary early form',await app(x=>[x.salModal.show,x.salForm.early,x.salForm.Days,x.salForm.Gross,x.salForm.Amount,x.salForm.Notes]),[true,true,10.5,1050,650,'إنهاء الشهر بدري']);
eq('early inputs visible',await p.evaluate(()=>[!!document.querySelector('.sal-early').offsetParent,!!document.querySelector('.sal-days').offsetParent]),[true,true]);
await p.fill('.sal-days','10');await p.waitForTimeout(100);
eq('days edit recalcs',await app(x=>[x.salForm.Gross]),[1000]);
await app(x=>{x.salSuggest();});
await app(async x=>{await x.saveSalary();});await p.waitForTimeout(400);
eq('saved with days',await app(x=>{const t=x.workerTxs(x.wm.id).find(t=>t.Type==='راتب');return [Number(t.Days),Number(t.Gross),Number(t.Amount)];}),[10,1000,600]);
eq('month after pay',await W(),{g:1000,inc:200,ded:100,adv:500,paid:600,before:0,remain:0,days:10.5,early:0,rec:true});
eq('balance zero',await app(x=>x.workerBalance(x.wm.id)),0);
eq('ledger shows days',await app(x=>x.workerRows(x.wm.id).some(r=>r.desc.includes('(10 يوم)'))),true);
// تعديل الراتب يفتكر إنه إنهاء بدري
eq('edit keeps early',await app(x=>{const t=x.workerTxs(x.wm.id).find(t=>t.Type==='راتب');x.openSalaryModal(null,t);const r=[x.salForm.early,x.num(x.salForm.Days)];x.salModal.show=false;return r;}),[true,10]);
// الفترة اللي قبلها
await app(x=>x.wmShift(-1));await p.waitForTimeout(100);
eq('prev period empty',await app(x=>[x.wmData.items.length,x.wmData.remain]),[0,0]);
await app(x=>x.wmShift(1));
// الشهري العادي: الصرف الكامل من غير أيام
eq('normal monthly salary',await app(x=>{x.openSalaryModal(x.workerById(x.wm.id));const r=[x.salForm.early,x.salForm.Days,x.salForm.Gross];x.salModal.show=false;return r;}),[false,'',3000]);
await app(x=>{x.wm.show=false;});

// ===== المراقب والعامل =====
await app(x=>{x.user.role='viewer';x.openWorkerMonth(x.workerById(x.workers[0].ID));});await p.waitForTimeout(200);
eq('viewer: no start select / pay',await p.evaluate(()=>[!!document.querySelector('.wm-start-sel').offsetParent,!!document.querySelector('.wm-pay').offsetParent]),[false,false]);
await app(x=>{x.wm.show=false;x.user.role='worker';x.data.limited=true;x.go('parties');});await p.waitForTimeout(200);
eq('worker: no jard',await p.locator('.jrd-chip:visible').count(),0);
await app(x=>x.go('stock'));await p.waitForTimeout(150);
eq('worker: no add stock',await p.locator('.rm-menu button:has-text("إضافة مخزون"):visible').count(),0);
await app(x=>x.openJard('مصنع'));eq('worker cannot open',await app(x=>x.jrd.show),false);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
