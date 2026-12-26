// خصم الوزن/المبلغ في الفاتورة + تقرير الخصومات + الفرز الحر (ناتج موجود/جديد + هالك)
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5182);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5182/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'a',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const ids=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const cu=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم'})).id, mix=(await A('saveMaterial',{Name:'خلطة',Unit:'كجم'})).id, al=(await A('saveMaterial',{Name:'ألومنيوم',Unit:'كجم'})).id;
 await x.fetchData();return {cu,mix,al};});

eq('ton default',await app(x=>{x.openInvoice('شراء');const l=x.invForm.lines[0];return [x.priceTon,l.ton,l.dTon];}),[true,true,true]);
await app(x=>{x.invForm.show=false;x.priceTon=false;}); // الاختبارات اللي جاية بالكيلو
// ===== خصم وزن في الشراء: المخزن ياخد الصافي =====
await app(x=>x.openInvoice('شراء'));await p.waitForTimeout(200);
await app((x,id)=>{const l=x.invForm.lines[0];l.Material_ID=id;l.Qty=1000;l.Unit_Price=10;x.invForm.Party='تاجر';x.invForm.Paid=0;},ids.cu);await p.waitForTimeout(100);
await p.locator('.disc-add').first().click();await p.waitForTimeout(100);
eq('disc box open',await p.locator('.disc-box:visible').count(),1);
await p.fill('.disc-qty','50');await p.fill('.disc-amt','100');await p.waitForTimeout(100);
eq('line total',await app(x=>[x.lineTotal(x.invForm.lines[0]),x.lineDiscValue(x.invForm.lines[0]),x.invTotal]),[9400,600,9400]);
await app(async x=>{await x.saveInvoice();});await p.waitForTimeout(400);
const buy=()=>app((x,id)=>{const t=x.data.Transactions.find(t=>t.Type==='شراء'&&t.Material_ID===id);return [Number(t.Qty),Number(t.Total),Number(t.Disc_Qty),Number(t.Disc_Amount),x.stockIn(id,'WH-MAIN'),x.round(x.matAvg(id))];},ids.cu);
eq('purchase net',await buy(),[950,9400,50,100,950,9.89]);
// تعديل: الخصم يرجع زي ما هو
await app(x=>{const t=x.data.Transactions.find(t=>t.Type==='شراء');x.openEdit({type:'inv',rec:x.invoices.find(i=>i.ID===t.Invoice_ID)});});await p.waitForTimeout(300);
eq('edit reloads',await app(x=>{const l=x.invForm.lines[0];return [x.num(l.Qty),l.dOn,x.num(l.Disc_Qty),x.num(l.Disc_Amount),x.invTotal];}),[1000,true,50,100,9400]);
await app(x=>{x.invForm.lines[0].Disc_Amount='';});await app(async x=>{await x.saveInvoice();});await p.waitForTimeout(400);
eq('edit saved',await buy(),[950,9500,50,0,950,10]);

// ===== خصم في البيع بالطن: المخزن يطلع الوزن كامل =====
await app(x=>x.openInvoice('بيع'));await p.waitForTimeout(200);
await app((x,id)=>{const l=x.invForm.lines[0];l.Material_ID=id;l.Qty=500;l.Unit_Price=12;l.dOn=true;l.dTon=true;l.Disc_Qty=0.02;x.invForm.Party='مصنع';x.invForm.Paid=0;},ids.cu);await p.waitForTimeout(100);
eq('sale ton disc',await app(x=>[x.lineDiscBase(x.invForm.lines[0]),x.lineTotal(x.invForm.lines[0])]),[20,5760]);
await app(async x=>{await x.saveInvoice();});await p.waitForTimeout(400);
eq('sale full weight',await app((x,id)=>{const t=x.data.Transactions.find(t=>t.Type==='بيع');return [Number(t.Qty),Number(t.Total),Number(t.Disc_Qty),Number(t.Cost_Total),x.stockIn(id,'WH-MAIN')];},ids.cu),[500,5760,20,5000,450]);
eq('wa disc',await app(x=>{let s='';const o=x.waOpen;x.waOpen=(a,t)=>{s=t;};const t=x.data.Transactions.find(t=>t.Type==='بيع');x.waInvoice(x.invoices.find(i=>i.ID===t.Invoice_ID));x.waOpen=o;return s.includes('خصم');}),true);
// خصم أكبر من الكمية مرفوض
eq('bad disc',await app(async (x,id)=>(await x.callApi('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:id,Qty:10,Unit_Price:5,Disc_Qty:10}]})).success,ids.cu),false);

// ===== تقرير الخصومات =====
const V=require('./helpers/view')(p);
await V.reports('الخصومات');
eq('disc report',await app(x=>{const t=x.discTotals(x.discRows);return [x.vw.act,x.discRows.length,t['شراء'].dq,t['شراء'].dqv,t['بيع'].dq,t['بيع'].dqv,t['بيع'].all];}),['discounts',2,50,500,20,240,240]);
eq('disc report shows them',await app(x=>[DO.last.rows.length,DO.last.rows.map(z=>z.r.all).sort()]),[2,[240,500]]);

// ===== الفرز =====
await app(async (x,ids)=>{await x.callApi('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:ids.mix,Qty:1000,Unit_Price:20}]});await x.fetchData();},ids);
await app(x=>x.go('stock'));await p.waitForTimeout(200);
await require('./helpers/view')(p).act('خلطة','فرز الصنف');await p.waitForTimeout(200);
eq('sort open',await app((x,id)=>[x.sortF.show,x.sortF.Source_ID===id,x.sortF.Warehouse_ID],ids.mix),[true,true,'WH-MAIN']);
await app((x,id)=>{const o=x.sortF.outputs[0];o.Material_ID=id;o.Qty=200;o.Price=40;const n=x.newSortOut();n.isNew=true;n.newName='نحاس أحمر';n.Qty=100;n.Price=50;x.sortF.outputs.push(n);x.sortF.Waste_Qty=50;},ids.al);await p.waitForTimeout(150);
eq('preview',await app(x=>{const v=x.sortPrev;return [v.consumed,v.remQty,x.round(v.remAvg),v.bad||''];}),[350,650,9.23,'']);
eq('preview ui',await p.evaluate(()=>[document.querySelector('.srt-consumed').textContent,document.querySelector('.srt-rem').textContent.split(' ·')[0]]),['350 كجم','650 كجم']);
await p.click('.srt-save');await p.waitForTimeout(600);
const S=()=>app((x,ids)=>{const n=x.materials.find(m=>m.Name==='نحاس أحمر');return [x.stockIn(ids.mix,'WH-MAIN'),x.round(x.matAvg(ids.mix)),x.stockIn(ids.al,'WH-MAIN'),x.round(x.matAvg(ids.al)),n?x.stockIn(n.ID,'WH-MAIN'):null,n?x.round(x.matAvg(n.ID)):null];},ids);
eq('after sort',await S(),[650,9.23,200,40,100,50]);
eq('sort loss',await app(x=>x.round(x.sortBatches[0].gain)),-1000);
// قيمة أكبر من الأصل مرفوضة
eq('too much value',await app(async (x,ids)=>(await x.callApi('saveSort',{Source_ID:ids.mix,Warehouse_ID:'WH-MAIN',outputs:[{Material_ID:ids.al,Qty:100,Price:500}]})).success,ids),false);
eq('too much qty',await app(async (x,ids)=>(await x.callApi('saveSort',{Source_ID:ids.mix,Warehouse_ID:'WH-MAIN',outputs:[{Material_ID:ids.al,Qty:900,Price:1}]})).success,ids),false);

// تقرير الفرز
await V.reports('الفرز ونواتجه');
eq('sort report',await app(x=>{const s=x.sortRepOf(x.sortRepBatches)[0];return [x.sortRepBatches.length,s.name,s.qty,s.waste,s.wastePct,s.outs.length];}),[1,'خلطة',350,50,14.3,2]);
eq('sort report card: source, its outputs and the waste',await p.locator('.o-view .o-card:visible').evaluateAll(l=>l.map(c=>[c.querySelector('.o-card-t').textContent,[...c.querySelectorAll('.o-card-l p')].map(e=>e.innerText.replace(/\s+/g,' '))])),[['خلطة',['الكمية 0.35 طن','ألومنيوم 0.2 طن (57.1%)','نحاس أحمر 0.1 طن (28.6%)','هالك 0.05 طن (14.3%)']]]);

// تعديل من الحركات
await app(x=>{x.openEdit({type:'sort',rec:x.sortBatches[0]});});await p.waitForTimeout(200);
eq('edit loads',await app(x=>[x.sortF.ID!=='',x.sortF.outputs.length,x.num(x.sortF.Waste_Qty)]),[true,2,50]);
await app(x=>{x.sortF.Waste_Qty='';});await app(async x=>{await x.saveSort();});await p.waitForTimeout(600);
eq('after edit',await S(),[700,10,200,40,100,50]);
// حذف يرجع كل حاجة
const bid=await app(x=>x.sortBatches[0].ID);
await app(async (x,id)=>{await x.callApi('deleteSort',{id});await x.fetchData();},bid);
eq('after delete',await S(),[1000,20,0,0,0,0]);

// ===== سلامة محاسبية =====
const cap=()=>app(x=>x.round(x.capital.diff));
// حذف فاتورة شراء اتباع منها: مرفوض، ومفيش حاجة اتغيرت (أوفلاين برضه)
const fe=await app(async x=>{const A=(a,d)=>x.callApi(a,d);const id=(await A('saveMaterial',{Name:'حديد',Unit:'كجم'})).id;
 const pr=await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:id,Qty:100,Unit_Price:10}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:id,Qty:60,Unit_Price:12}]});await x.fetchData();return {id,inv:pr.id};});
const delR=await app(async (x,f)=>{const n=x.data.Transactions.length;const r=await x.callApi('deleteInvoice',{id:f.inv});await x.fetchData();return [r.success,String(r.error||'').includes('بالسالب'),x.stockIn(f.id,'WH-MAIN'),x.data.Transactions.length===n];},fe);
eq('delete sold purchase blocked',delR,[false,true,40,true]);
eq('edit purchase below sold blocked',await app(async (x,f)=>{const i=x.invoices.find(i=>i.ID===f.inv);const r=await x.callApi('saveInvoice',{ID:i.ID,Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:f.id,Qty:50,Unit_Price:10}]});await x.fetchData();return [r.success,x.stockIn(f.id,'WH-MAIN')];},fe),[false,40]);
eq('balanced 1',await cap(),0);
// زيادة جرد لصنف فاضي وبعدين شراء بتاريخ أقدم: الزيادة تاخد المتوسط الصح
const pl=await app(async x=>{const A=(a,d)=>x.callApi(a,d);const id=(await A('saveMaterial',{Name:'بلاستيك',Unit:'كجم'})).id;
 const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 await A('saveStockMove',{Type:'جرد',Material_ID:id,From_Warehouse:'WH-MAIN',Actual_Qty:30,Date:d(2)});
 await A('saveInvoice',{Type:'شراء',Date:d(10),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:id,Qty:100,Unit_Price:20}]});await x.fetchData();
 const m=x.data.StockMoves.find(m=>m.Type==='جرد'&&m.Material_ID===id);return [x.stockIn(id,'WH-MAIN'),x.matAvg(id),Number(m.Cost_Value)];});
eq('back-dated purchase reprices add',pl,[130,20,-600]);
eq('balanced 2',await cap(),0);
// فرز بتاريخ قبل الشراء + فرز ياخد الأصل كله
const sr=await app(async x=>{const A=(a,d)=>x.callApi(a,d);const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const src=(await A('saveMaterial',{Name:'كسر',Unit:'كجم'})).id,o=(await A('saveMaterial',{Name:'نظيف',Unit:'كجم'})).id;
 await A('saveInvoice',{Type:'شراء',Date:d(1),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:src,Qty:100,Unit_Price:10}]});
 const r1=await A('saveSort',{Source_ID:src,Warehouse_ID:'WH-MAIN',Date:d(5),Waste_Qty:10,outputs:[{Material_ID:o,Qty:40,Price:12}]});
 await x.fetchData();const c1=x.round(x.capital.diff);
 const r2=await A('saveSort',{Source_ID:src,Warehouse_ID:'WH-MAIN',Waste_Qty:0,outputs:[{Material_ID:o,Qty:50,Price:5}]});
 await x.fetchData();return [r1.success,c1,r2.success,x.stockIn(src,'WH-MAIN'),x.round(x.stockValue('')>0),x.round(x.capital.diff)];});
eq('sorts before purchase / full consumption balanced',sr,[true,0,true,0,1,0]);
// الأصل فضل له رصيد بقيمة صفر: البيع منه تكلفته صفر مش سعر الشراء
eq('zero-avg stock sells at zero cost',await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const a=(await A('saveMaterial',{Name:'خام صفر',Unit:'كجم',Buy_Price:50})).id,b=(await A('saveMaterial',{Name:'ناتج غالي',Unit:'كجم'})).id;
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:a,Qty:100,Unit_Price:10}]});
 await A('saveSort',{Source_ID:a,Warehouse_ID:'WH-MAIN',outputs:[{Material_ID:b,Qty:50,Price:20}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,lines:[{Material_ID:a,Qty:10,Unit_Price:3}]});await x.fetchData();
 const t=x.data.Transactions.filter(t=>t.Material_ID===a&&t.Type==='بيع')[0];return [x.matAvg(a),Number(t.Cost_Total),x.round(x.capital.diff)];}),[0,0,0]);

// ===== الطن افتراضي + سعر الفرز من متوسط آخر شهر للصنف المضاف + الإضافات القديمة =====
await app(x=>{x.priceTon=true;});
const z=await app(async x=>{const A=(a,d)=>x.callApi(a,d);const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const zh=(await A('saveMaterial',{Name:'زهر',Unit:'كجم'})).id,k2=(await A('saveMaterial',{Name:'كسر2',Unit:'كجم'})).id,old=(await A('saveMaterial',{Name:'قديم',Unit:'كجم'})).id;
 await A('saveInvoice',{Type:'شراء',Date:d(3),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:zh,Qty:1000,Unit_Price:8}]});
 await A('saveInvoice',{Type:'شراء',Date:d(2),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:zh,Qty:500,Unit_Price:11}]});
 await A('saveInvoice',{Type:'شراء',Date:d(60),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:zh,Qty:100,Unit_Price:50}]});
 await A('saveInvoice',{Type:'شراء',Date:d(45),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:old,Qty:100,Unit_Price:7}]});
 await A('saveInvoice',{Type:'شراء',Date:d(1),Warehouse_ID:'WH-MAIN',Party:'تاجر',Paid:0,lines:[{Material_ID:k2,Qty:2000,Unit_Price:5}]});
 await x.fetchData();return {zh,k2,old};});
await app((x,z)=>x.openSortInto(x.materialById(z.zh)),z);await p.waitForTimeout(200);
eq('into: ton + last-month price of the item',await app(x=>[x.sortF.ton,x.num(x.sortF.outputs[0].Price),x.sortHint(x.sortF.outputs[0])]),[true,9000,'متوسط شراء آخر شهر: 9,000 للطن']);
eq('units in ton',await p.evaluate(()=>[...document.querySelectorAll('.srt-out .o-u')].filter(e=>e.offsetParent).map(e=>e.textContent)),['طن','ج/طن']);
eq('older purchase → last price',await app((x,z)=>x.sortSuggest(z.old).how.startsWith('آخر سعر شراء'),z),true);
await p.selectOption('.srt-src',z.k2);await p.fill('.srt-qty','0.3');await p.waitForTimeout(150);
eq('preview in ton',await p.evaluate(()=>document.querySelector('.srt-consumed').textContent),'0.3 طن');
await p.click('.srt-save');await p.waitForTimeout(500);
eq('into saved',await app((x,z)=>[x.stockIn(z.zh,'WH-MAIN'),x.stockIn(z.k2,'WH-MAIN'),x.round(x.matAvg(z.k2)),x.round(x.capital.diff)],z),[1900,1700,4.29,0]);
// تعديل الفرز: الكميات ترجع بالطن
await app(x=>x.openSort(null,x.sortBatches.find(b=>b.raw.Material_Name==='كسر2')));
eq('edit shows ton',await app(x=>[x.sortF.ton,x.num(x.sortF.outputs[0].Qty),x.num(x.sortF.outputs[0].Price)]),[true,0.3,9000]);
await app(x=>x.setSortTon(false));eq('toggle to kg',await app(x=>[x.num(x.sortF.outputs[0].Qty),x.num(x.sortF.outputs[0].Price)]),[300,9]);
await app(x=>{x.setSortTon(true);x.sortF.show=false;});
// إضافة قديمة من غير مصدر (اتعملت قبل التحديث)
const addId=await app(async (x,z)=>{const r=await x.callApi('saveStockMove',{Type:'جرد',Material_ID:z.zh,From_Warehouse:'WH-MAIN',Actual_Qty:1950});
 const e=KhordaLocal.engine(x.company.id),sh=e.sheets.StockMoves,H=sh.rows[0],row=sh.rows.find(r=>r[H.indexOf('ID')]===r0(r));function r0(r){return r[H.indexOf('Type')]==='جرد'&&r[H.indexOf('Material_ID')]===z.zh?r[H.indexOf('ID')]:null;}
 row[H.indexOf('Type')]='إضافة';row[H.indexOf('Qty_Sent')]='';row[H.indexOf('Qty_Received')]=50;e.dirty.add('StockMoves');await e.persist();e.api.reset();await x.fetchData();return row[H.indexOf('ID')];},z);
eq('legacy add exists',await app(x=>x.data.StockMoves.filter(m=>m.Type==='إضافة').length),1);
eq('alert to add source',await app(x=>x.revAlertsAll.filter(a=>a.key.startsWith('addsrc:')).map(a=>a.t)),['إضافة مخزون من غير مصدر: 0.05 طن زهر']);
eq('edit other move into add blocked',await app(async (x,z)=>{const r=await x.callApi('saveStockMove',{Type:'هالك',Material_ID:z.zh,From_Warehouse:'WH-MAIN',Waste_Qty:1});const r2=await x.callApi('saveStockMove',{ID:r.id,Type:'إضافة',Material_ID:z.zh,From_Warehouse:'WH-MAIN',Qty_Received:5});await x.callApi('deleteStockMove',{id:r.id});await x.fetchData();return r2.success;},z),false);
await app(x=>{x.txFilter='stock';x.go('moves');});await p.waitForTimeout(250);
eq('moves card warns',await p.locator('.o-card:visible').filter({hasText:'من غير مصدر'}).count(),1);
await require('./helpers/view')(p).act('من غير مصدر','حدد المصدر');await p.waitForTimeout(250);
eq('from-add form',await app((x,id)=>[x.sortF.show,x.sortF.fromAdd===id,x.num(x.sortF.outputs[0].Qty),x.sortF.Source_ID],addId),[true,true,0.05,'']);
await p.selectOption('.srt-src',z.k2);await p.click('.srt-save');await p.waitForTimeout(500);
eq('converted to sort',await app((x,z)=>[x.data.StockMoves.filter(m=>m.Type==='إضافة').length,x.revAlertsAll.some(a=>a.key.startsWith('addsrc:')),x.stockIn(z.zh,'WH-MAIN'),x.stockIn(z.k2,'WH-MAIN'),x.sortBatches.filter(b=>b.raw.Material_Name==='كسر2').length,x.round(x.capital.diff)],z),[0,false,1950,1650,2,0]);

// الصلاحيات
await app(x=>{x.user.role='viewer';});await app(x=>x.openSort());eq('viewer no form',await app(x=>x.sortF.show),false);
await app(x=>{x.go('home');x.user.role='worker';x.data.limited=true;});await p.waitForTimeout(150);
eq('worker no disc card',await app(x=>[x.apps.some(a=>a.id==='reports'),x.apps.flatMap(a=>DO.menuLeaves(a.menus).filter(m=>x.menuOk(m)&&m.act==='discounts')).length]),[false,0]);
eq('worker cannot open discounts',await app(x=>{x.openRep('discounts');return [x.scr,x.nav.length];}),['home',0]);
// ---------- كل حاجة بالطن: الفاتورة والنقل والجرد بالطن وبتتسجل بالكيلو
await app(x=>{x.user.role='admin';x.data.limited=false;x.priceTon=true;});
const tn=await app(async (x,ids)=>{x.openInvoice('شراء');const f=x.invForm;f.Party='طن تست';f.Warehouse_ID='WH-MAIN';const l=f.lines[0];l.Material_ID=ids.al;x.onLineMaterial&&x.onLineMaterial(l);
 l.Qty=2.5;l.Unit_Price=40000;l.Disc_Qty='';l.Disc_Amount='';
 const r=[l.ton,x.lineUnitName(l),x.lineUnits(l),x.invTotal];await x.saveInvoice();await x.fetchData();
 const t=x.data.Transactions.filter(t=>t.Party==='طن تست');return [r,t.map(t=>[Number(t.Qty),Number(t.Unit_Price)])];},ids);
eq('ton invoice: typed tons, stored kg',tn,[[true,'طن',2500,100000],[[2500,40]]]);
const ed=await app(x=>{const i=x.invoices.find(i=>i.Party==='طن تست');x.openInvoice(i.Type,null,i);const l=x.invForm.lines[0];const r=[l.ton,Number(l.Qty),Number(l.Unit_Price)];x.invModal.show=false;return r;});
eq('ton invoice edit restores tons',ed,[true,2.5,40000]);
eq('kg toggle converts qty',await app((x,ids)=>{x.openInvoice('شراء');const l=x.invForm.lines[0];l.Material_ID=ids.al;l.Qty=1.2;l.Unit_Price=30000;x.setLineTon(l,false);const r=[Number(l.Qty),Number(l.Unit_Price),x.lineUnits(l)];x.setLineTon(l,true);x.invModal.show=false;return r.concat([Number(l.Qty)]);},ids),[1200,30,1200,1.2]);
const mv=await app(async (x,ids)=>{await x.callApi('saveWarehouse',{Name:'مخزن طن'});await x.fetchData();const w2=x.warehouses.find(w=>w.Name==='مخزن طن').ID;
 x.openMoveModal('نقل',x.materialById(ids.al));Object.assign(x.moveForm,{From_Warehouse:'WH-MAIN',To_Warehouse:w2,Qty_Sent:1,Qty_Received:0.98});
 const lab=[x.moveUnitName,x.moveWaste,x.moveQty];await x.saveMove();await x.fetchData();
 const m=x.data.StockMoves.find(m=>m.Type==='نقل'&&String(m.Material_ID)===String(ids.al));
 x.openMoveModal(null,null,m);const back=[x.moveForm.ton,Number(x.moveForm.Qty_Sent),Number(x.moveForm.Qty_Received)];x.moveModal.show=false;
 return [lab,[Number(m.Qty_Sent),Number(m.Qty_Received),Number(m.Waste_Qty)],back,x.stockIn(ids.al,w2)];},ids);
eq('ton transfer: tons in, kg stored, edit back in tons',mv,[['طن',0.02,1000],[1000,980,20],[true,1,0.98],980]);
eq('stock & move texts in tons',await app((x,ids)=>[x.qtyT(x.stockIn(ids.al,'WH-MAIN'),'كجم'),x.moveQtyText(x.data.StockMoves.find(m=>m.Type==='نقل'&&String(m.Material_ID)===String(ids.al)),980)],ids),['1.5 طن','0.98 طن']);
eq('line price shown per ton',await app(x=>{const t=x.data.Transactions.find(t=>t.Party==='طن تست');return [x.txPrice(t),x.txQtyText(t)];}),[40000,'2.5 طن']);
eq('kg typed in ton box is caught',await app((x,ids)=>{x.openInvoice('شراء');const l=x.invForm.lines[0];l.Material_ID=ids.al;l.Qty=33500;l.Unit_Price=20700;
 const w=x.lineIssues(l).find(i=>i.qty);const r=[!!w,w&&w.lvl,w&&w.ack];w.fix.fn();const r2=[Number(l.Qty),x.lineUnits(l),x.lineIssues(l).some(i=>i.qty)];x.invModal.show=false;return r.concat(r2);},ids),[true,'err',true,33.5,33500,false]);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
