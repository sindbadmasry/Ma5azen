// المخزن الخاص: حساباته منفصلة عن الشركة، والتحويل والدمج بكود تأكيد، وإنهاء عمل المخزن وإخفاؤه بعد تسويته
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5213);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1280,height:850}});p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message+' @'+(e.stack||'').split('\n').slice(1,3).join(' ')));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=(ms=250)=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:5213/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الأمل',pass:'1234',pass2:'1234'});await x.createOffline();});await W(300);
// مخزن تاني ليه خزنته، وفاتورة شراء وبيع فيه، وفاتورة في المخزن الرئيسي
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};
 const wh=(await A('saveWarehouse',{Name:'مخزن العبور'})).id;const cb=(await A('saveCashbox',{Name:'خزنة العبور',Warehouse_ID:wh})).id;
 const m=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350})).id;
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'سيد',Paid:0,lines:[{Material_ID:m,Qty:1000,Unit_Price:300}]});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:wh,Party:'حسن',Paid:0,lines:[{Material_ID:m,Qty:500,Unit_Price:300}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:wh,Party:'مصنع',Paid:20000,Cashbox_ID:cb,lines:[{Material_ID:m,Qty:100,Unit_Price:350}]});
 await x.fetchData();window.T={wh,cb,m};});
const T=await p.evaluate(()=>window.T);
const nums=()=>app(x=>[x.stats.buyTotal,x.stats.sellTotal,x.round(x.stockValue('')),x.warehouses.length,x.cashboxes.map(c=>c.Name).sort().join('،')]);
const before=await nums();
eq('قبل: الشركة فيها المخزنين',before.slice(0,4),[450000,35000,420000,2]);

// تحويله لخاص: تنبيه وكود
await app((x,T)=>x.openPrivW(x.whRaw(T.wh),'private',true),T);await W();
eq('نافذة التحويل فيها تنبيه',await p.locator('.o-privw .o-al.a li').count()>=3,true);
eq('زرار التأكيد مقفول من غير كود',await p.locator('.o-privw .pv-ok').isDisabled(),true);
await p.locator('.o-privw .pv-code button').click();await W(300);
const code=await p.locator('.o-privw .pv-c').textContent();
await p.locator('.o-privw .pv-code input').fill('000');eq('كود غلط = التأكيد مقفول',await p.locator('.o-privw .pv-ok').isDisabled(),true);
await p.locator('.o-privw .pv-code input').fill(code);await p.locator('.o-privw .pv-ok').click();await W(600);
eq('المخزن بقى خاص',await app((x,T)=>[x.isPrivateWh(T.wh),x.privW.show],T),[true,false]);
eq('حسابات الشركة من غيره',await nums(),[300000,0,300000,1,'الخزنة العامة،خزنة المخزن الرئيسي']);
eq('شاشة المخازن فيها اسمه بعلامة خاص',await app(x=>x.whListAll.length),2);

// صفحة المخزن الخاص من حسابات الشركة: اسم خزنته ظاهر، ومن غير أصفار مضللة
await app(x=>x.openAct('warehouses'));await W(500);
const cardT=async()=>(await p.locator('.o-card:visible').filter({hasText:'مخزن العبور'}).first().innerText()).replace(/\s+/g,' ');
eq('الكارت: الخزنة باسمها، والأرقام في حساباته',[/خزنة مخزن العبور|خزنة العبور/.test(await cardT()),/في حساباته/.test(await cardT()),/؟|0 ج/.test(await cardT())],[true,true,false]);
await p.locator('.o-card:visible').filter({hasText:'مخزن العبور'}).first().click();await W(500);
const sheetT=(await p.locator('.o-sheet:visible').innerText()).replace(/\s+/g,' ');
eq('الصفحة: زي الكارت',[/الخزنة خزنة/.test(sheetT),(sheetT.match(/في حساباته/g)||[]).length>=2,/؟/.test(sheetT)],[true,true,false]);

// حساباته لوحده
await app((x,T)=>x.switchBook(T.wh),T);await W(400);
eq('شريط الحسابات الخاصة ظاهر',await p.locator('.o-book-bar').isVisible(),true);
eq('حساباته هو بس',await nums(),[150000,35000,120000,1,'خزنة العبور،خزنة مخزن العبور']);
eq('خزنته فيها فلوس البيع',await app((x,T)=>x.cashboxBalance(T.cb),T),20000);
// مفيش نقل ولا تحويل بين الحسابين
const err=await app(async(x,T)=>{const a=await x.callApi('saveStockMove',{Type:'نقل',Material_ID:T.m,From_Warehouse:T.wh,To_Warehouse:'WH-MAIN',Qty_Sent:10,Qty_Received:10});const c=await x.callApi('saveCashTransfer',{From_Cashbox:T.cb,To_Cashbox:'CB-MAIN',Amount:5});return [a.success,c.success,/مخزن خاص/.test(a.error||''),/مخزن خاص/.test(c.error||'')];},T);
eq('مفيش نقل بضاعة ولا تحويل فلوس بين الحسابين',err,[false,false,true,true]);
await app(x=>x.switchBook(''));await W(300);
eq('الرجوع لحسابات الشركة',await nums(),[300000,0,300000,1,'الخزنة العامة،خزنة المخزن الرئيسي']);

// الدمج بنفس الإجراءات
await app((x,T)=>x.openPrivW(x.whRaw(T.wh),'private',false),T);await W();
await p.locator('.o-privw .pv-code button').click();await W(300);
await p.locator('.o-privw .pv-code input').fill(await p.locator('.o-privw .pv-c').textContent());await p.locator('.o-privw .pv-ok').click();await W(600);
eq('بعد الدمج حساباته رجعت للشركة',await nums(),before);
// ويرجع خاص تاني
const setPriv=async(on,kind)=>app(async(x,a)=>{const c=(await x.callApi('requestCode',{purpose:'private'})).code;const r=await x.callApi(a[1]==='close'?'setClosedWh':'setPrivateWh',{id:a[0],on:a[2],code:c});await x.fetchData();return r.success?true:r.error;},[T.wh,kind,on]);
eq('يرجع خاص تاني',await setPriv(true,'private'),true);
eq('ومن غير كود صح يترفض',await app(async(x,T)=>{await x.callApi('requestCode',{purpose:'private'});return (await x.callApi('setPrivateWh',{id:T.wh,on:false,code:'1'})).success;},T),false);
eq('آخر مخزن للشركة مينفعش يبقى خاص',await app(async x=>{const c=(await x.callApi('requestCode',{purpose:'private'})).code;return /مخزن واحد/.test((await x.callApi('setPrivateWh',{id:'WH-MAIN',on:true,code:c})).error||'');}),true);
eq('يتدمج تاني',await setPriv(false,'private'),true);

// إنهاء عمل المخزن: لازم يتسوّى الأول
await app((x,T)=>x.openPrivW(x.whRaw(T.wh),'close',true),T);await W();
eq('فيه بضاعة = مينفعش يتقفل',[await p.locator('.o-privw .pv-block').isVisible(),await p.locator('.o-privw .pv-ok').isDisabled()],[true,true]);
await app(x=>x.privW.show=false);
await app(async(x,T)=>{await x.callApi('saveStockMove',{Type:'نقل',Material_ID:T.m,From_Warehouse:T.wh,To_Warehouse:'WH-MAIN',Qty_Sent:400,Qty_Received:400});await x.callApi('saveCashTransfer',{From_Cashbox:T.cb,To_Cashbox:'CB-MAIN',Amount:20000});await x.fetchData();},T);
await app((x,T)=>x.openPrivW(x.whRaw(T.wh),'close',true),T);await W();
eq('بعد التسوية يتقفل',await p.locator('.o-privw .pv-block').isVisible(),false);
await p.locator('.o-privw .pv-code button').click();await W(300);
await p.locator('.o-privw .pv-code input').fill(await p.locator('.o-privw .pv-c').textContent());await p.locator('.o-privw .pv-ok').click();await W(600);
eq('اختفى من البرنامج واسمه في المخازن بس',await app((x,T)=>[x.warehouses.some(w=>w.ID===T.wh),x.whListAll.some(w=>w.ID===T.wh),x.isClosedWh(T.wh),x.whName(T.wh)],T),[false,true,true,'مخزن العبور']);
eq('حركاته القديمة لسه محسوبة',await app(x=>[x.stats.buyTotal,x.stats.sellTotal]),[450000,35000]);
eq('يرجع للشغل',await setPriv(false,'close'),true);
eq('ظهر تاني',await app((x,T)=>x.warehouses.some(w=>w.ID===T.wh),T),true);

eq('ضريبة الفاتورة الآجلة تبع مخزن الفاتورة',await app((x,T)=>{const bk=x.whBook,d=Object.assign({},x.rawData,{Settings:[{Key:'Private_WH',Value:JSON.stringify([T.wh])}],Transactions:[{ID:'L1',Invoice_ID:'I1',Warehouse_ID:T.wh}],Taxes:[{ID:'TAX-I1',Ref_ID:'I1',Cashbox_ID:''}]});x.whBook='';const c=x.scopeData(d).Taxes.length;x.whBook=T.wh;const v=x.scopeData(d).Taxes.length;x.whBook=bk;return [c,v];},T),[0,1]);
eq('no errors',errs,[]);
console.log('\n'+ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
