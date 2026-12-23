// المراجعة (المدير): التنبيهات، الحركات الجديدة والتعديلات بالفرق، «تمام» و«تجاهل» و«راجعت الكل»
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5193);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:400,height:850}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5193/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const ids=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const m=(await A('saveMaterial',{Name:'خردة',Unit:'كجم'})).id; await A('saveMaterial',{Name:'نحاس',Unit:'كجم'});
 // بيانات قديمة: وحدة مكتوب فيها رقم (اتسجلت قبل ما الوحدة تبقى اختيار والسيرفر يرفضها)
 { const e=KhordaLocal.engine(x.company.id);await e.ready;const sh=e.sheets.Materials,H=sh.rows[0];sh.rows.find(r=>r[H.indexOf('Name')]==='نحاس')[H.indexOf('Unit')]='كجم170';sh.touch();e.api.reset(); }
 await A('saveWarehouse',{Name:'الكسارة'});await x.fetchData();const k=x.warehouses.find(w=>w.Name==='الكسارة').ID;
 for(const q of [10000,12000,9000]) await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Paid:'',lines:[{Material_ID:m,Qty:q,Unit_Price:16.5}]});
 for(const pr of [20.7,21,20.5]) await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:'',lines:[{Material_ID:m,Qty:1000,Unit_Price:pr}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:0,Zero_OK:true,lines:[{Material_ID:m,Qty:2400,Unit_Price:0}]});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:k,Party:'x',Paid:'',lines:[{Material_ID:m,Qty:2000,Unit_Price:16}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:k,Party:'سعد',Paid:'',Date:'2026-12-01',lines:[{Material_ID:m,Qty:1500,Unit_Price:20}]});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:k,Party:'الكسارة',Paid:'',lines:[{Material_ID:m,Qty:500,Unit_Price:16}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:'',lines:[{Material_ID:m,Qty:100,Unit_Price:20700}]});
 await A('saveWorker',{Name:'اشرف يوسف',Pay_Type:'شهري',Rate:10000});await x.fetchData();const w=x.data.Workers[0].ID;
 for(let i=0;i<2;i++) await A('saveWorkerTx',{Worker_ID:w,Type:'راتب',Period:x.thisMonth(),Gross:10000,Amount:10000,Cashbox_ID:x.generalCb});
 const e=(await A('saveExpense',{Category:'بنزين',Amount:300,Cashbox_ID:x.generalCb})).id;
 await x.fetchData();x.currentTab='home';return {m,k,e,odd:x.invoices.find(i=>i.lines[0].Unit_Price==20700).ID,talba:x.invoices.find(i=>i.Party==='طلبة').ID};});
await p.waitForTimeout(600);
const alerts=()=>app(x=>x.revAlerts.map(a=>a.key.split(':')[0]));
eq('alerts found',await alerts(),['zero','odd','cash','tl','sal','whname','unit']);
eq('negative cash grouped',await app(x=>{const a=x.revAlerts.find(a=>a.key==='cash:*');return [a.t,a.s];}),['خزنتين بالسالب — 30,300','الخزنة العامة، خزنة الكسارة · فلوس البداية ورأس المال مش متسجلين']);
eq('sold before it arrived',await app(x=>x.revAlerts.find(a=>a.key.startsWith('tl:')).t),'بيع 1.5 طن خردة لـسعد من الكسارة يوم 1/12 قبل ما يدخلها');
await app(x=>x.revToggle(true));await p.waitForTimeout(150);
eq('only 4 alerts until expanded',await p.locator('.rev-row:visible').count(),4);
await p.click('button.rev-more:has-text("اعرض الباقي")');
eq('all alerts after expand',await p.locator('.rev-row:visible').count(),7);
eq('feed: 14 new operations',await app(x=>[x.revItems.length,x.revItems.every(i=>i.isNew)]),[14,true]);
eq('KPIs',await app(x=>x.revKpis.map(k=>k.l)),['النقدية في الخزن','البضاعة في المخازن','ربح '+['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'][new Date().getMonth()]]);
// تعديل + حفظ من غير تغيير + حذف
await app(async (x,a)=>{const A=(n,d)=>x.callApi(n,d);
 await A('saveInvoice',{ID:a.odd,Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:'',lines:[{Material_ID:a.m,Qty:100,Unit_Price:20.7}]});
 const t=x.invoices.find(i=>i.ID===a.talba);
 await A('saveInvoice',{ID:a.talba,Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Paid:'',lines:[{Material_ID:a.m,Qty:t.lines[0].Qty,Unit_Price:16.5}]});
 await A('deleteExpense',{id:a.e});await x.fetchData();},ids);
await p.waitForTimeout(700);
eq('odd price alert gone after fix',(await alerts()).includes('odd'),false);
eq('edit diff (price + total, paid in full not repeated)',await app((x,a)=>{const i=x.revItems.find(v=>v.key==='Transactions:'+a.odd);return [i.editCount,i.diff.map(d=>d.k+' '+d.a+' > '+d.b)];},ids),[1,['السعر 20,700,000 > 20,700','الإجمالي 2,070,000 > 2,070']]);
eq('re-save with no change is quiet',await app((x,a)=>[x.revFeed.quiet.map(q=>q.key),x.revItems.find(v=>v.key==='Transactions:'+a.talba).editCount||0],ids),[['Transactions:'+ids.talba],0]);
eq('delete shows in feed',await app(x=>{const d=x.revItems.find(v=>v.deleted);return d&&d.text.includes('حذف مصروف')&&d.text.includes('300');}),true);
eq('edit shows on screen',await p.locator('.feed .diff:has-text("السعر")').count(),1);
// «تمام» على حركة، «تجاهل» تنبيه
await p.locator('.feed').first().locator('button:has-text("تمام")').click();await p.waitForTimeout(500);
eq('ok removes item + saved',await app(x=>[x.revItems.length,JSON.parse(x.setting('Review_OK','[]')).length]),[13,1]);
const unitKey=await app(x=>x.revAlerts.find(a=>a.key.startsWith('unit:')).key);
await p.locator('.rev-row',{hasText:'كجم170'}).locator('button:has-text("تجاهل")').click();await p.waitForTimeout(500);
eq('ignored alert hidden + saved',await app((x,k)=>[x.revAlerts.some(a=>a.key===k),JSON.parse(x.setting('Review_Hide','[]'))],unitKey),[false,[unitKey]]);
eq('fixed alerts have no ignore',await p.locator('.rev-row',{hasText:'خزن بالسالب'}).locator('button:has-text("تجاهل")').isVisible(),false);
// راجعت الكل
await p.click('button:has-text("راجعت الكل")');await p.waitForTimeout(600);
eq('all reviewed',await app(x=>[x.revItems.length,x.reviewAtSet]),[0,true]);
eq('empty message',await p.locator('.rev-empty').isVisible(),true);
await app(async (x,a)=>{await x.callApi('savePayment',{Type:'قبض',Party:'الصيني',Amount:5000,Cashbox_ID:x.generalCb});await x.fetchData();},ids);await p.waitForTimeout(600);
eq('new op after review shows',await app(x=>x.revItems.map(i=>i.sheet)),['Payments']);
eq('payment text',await app(x=>x.revItems[0].text.replace(/<[^>]+>/g,'')),'سند قبض من الصيني 5,000 ج في الخزنة العامة');
// المراقب يشوف بس، والموظف ما يشوفش المراجعة
await app(x=>{x.user.role='viewer';});await p.waitForTimeout(200);
eq('viewer sees review without buttons',await app(x=>[document.querySelector('.rev').offsetParent!==null,[...document.querySelectorAll('.feed button')].filter(b=>b.offsetParent).length]),[true,0]);
await app(x=>{x.user.role='worker';});await p.waitForTimeout(200);
eq('worker has no review',await p.locator('.rev').isVisible(),false);
await app(x=>{x.user.role='admin';});
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
