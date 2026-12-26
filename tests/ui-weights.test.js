// كروت الأصناف بتكتب كل كمية مرة واحدة، والوزن بالطن بالكيلو بالظبط في كل مكان (شاشة، فاتورة، تذكرة ميزان، تقرير، Excel)
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5210);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=ms=>p.waitForTimeout(ms||200),clean=s=>s.replace(/[\s\u200e\u200f]+/g,' ').trim();
await p.goto('http://127.0.0.1:5210/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'السلام',pass:'1234',pass2:'1234'});await x.createOffline();});await W(300);
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};
 const wh=(await A('saveWarehouse',{Name:'مخزن العبور'})).id,m={};
 for(const [n,b,s] of [['نحاس',400,450],['ألومنيوم',80,90],['حديد',15,18],['ورق',5,8]])m[n]=(await A('saveMaterial',{Name:n,Unit:'كجم',Category:'خردة',Buy_Price:b,Sell_Price:s})).id;
 m['مسامير']=(await A('saveMaterial',{Name:'مسامير',Unit:'قطعة',Category:'عدد',Buy_Price:2,Sell_Price:3,Packages:[{Name:'كرتونة',Factor:10,Sell_Price:28}]})).id;
 // صنف قديم متسجل له عبوة «طن»: هي نفس وحدة العرض
 for(const [n,pk] of [['اتربة بيضاء',[{Name:'طن',Factor:1000}]],['رمل',[{Name:'شيكارة',Factor:50}]],['زلط',[{Name:'طن',Factor:1000,Sell_Price:700}]],['سن',[{Name:'طن',Factor:1000,Buy_Price:300}]]])m[n]=(await A('saveMaterial',{Name:n,Unit:'كجم',Category:'مواد',Buy_Price:.62,Sell_Price:0,Packages:pk})).id;
 await A('saveInvoice',{Type:'شراء',Party:'الكسارة',Paid:0,Date:'2025-01-01T08:00:00',lines:[{Material_ID:m['اتربة بيضاء'],Pack_Name:'طن',Pack_Factor:1000,Pack_Qty:816.97,Unit_Price:620},{Material_ID:m['رمل'],Qty:1020,Unit_Price:.62}]});
 await A('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,Date:'2025-01-01T09:00:00',lines:[{Material_ID:m['نحاس'],Qty:1235,Unit_Price:400},{Material_ID:m['ورق'],Qty:100,Unit_Price:5},{Material_ID:m['مسامير'],Qty:253,Unit_Price:2}]});
 await A('saveInvoice',{Type:'شراء',Party:'المعلم حمدي',Paid:0,Truck_No:'س ص 123',Date:'2025-01-02T09:00:00',lines:[{Material_ID:m['ألومنيوم'],Gross:4275,Tare:1503,Qty:2772,Unit_Price:80}]});
 await A('saveStockMove',{Type:'نقل',Material_ID:m['ألومنيوم'],From_Warehouse:'WH-MAIN',To_Warehouse:wh,Qty_Sent:500,Qty_Received:495,Date:'2025-01-03T09:00:00'});
 await A('saveStockMove',{Type:'هالك',Material_ID:m['ورق'],From_Warehouse:'WH-MAIN',Waste_Qty:7,Date:'2025-01-04T09:00:00'});
 await x.fetchData();x.setPeriod('all');window.T={wh,m};});

// ---------- كروت الأصناف ----------
const card=name=>p.locator('.o-view .o-card:visible').filter({has:p.locator('.o-card-t',{hasText:new RegExp('^\\s*'+name+'\\s*$')})}).evaluate(c=>{const t=e=>e?e.textContent.replace(/[\s\u200e\u200f]+/g,' ').trim():'';return [[...c.querySelectorAll('.o-tags span')].map(t),t(c.querySelector('.o-card-vl')),t(c.querySelector('.o-card-v'))];});
await app(x=>x.openAct('materials',{type:'kanban'}));await W(300);
eq('صنف في مخزن واحد: اسم المخزن، والكمية مرة واحدة',await card('نحاس'),[['المخزن الرئيسي'],'','1.235 طن']);
eq('صنف في مخزنين: كل مخزن بكميته، وتحتهم الإجمالي',await card('ألومنيوم'),[['المخزن الرئيسي: 2.272 طن','مخزن العبور: 0.495 طن'],'الإجمالي','2.767 طن']);
eq('صنف خلصان: الكمية مرة واحدة',await card('حديد'),[[],'','0 طن']);
eq('صنف بالعبوات: العدد وبعده العبوات',await card('مسامير'),[['المخزن الرئيسي'],'','253 قطعة · 25 كرتونة + 3 قطعة']);
eq('عبوة «طن»: الكمية ماتتكتبش تاني بيها',await card('اتربة بيضاء'),[['المخزن الرئيسي'],'','816.97 طن']);
eq('عبوة حقيقية: الباقي بوحدته',await card('رمل'),[['المخزن الرئيسي'],'','1.02 طن · 20 شيكارة + 20 كجم']);
const packs=name=>p.locator('.o-view .o-card:visible').filter({has:p.locator('.o-card-t',{hasText:new RegExp('^\\s*'+name+'\\s*$')})}).locator('.o-card-l').innerText().then(t=>/كجم\)/.test(t));
eq('سطر العبوة: بيظهر للعبوة الحقيقية، ولعبوة الطن لو ليها سعر بيع لوحدها بس',[await packs('اتربة بيضاء'),await packs('رمل'),await packs('زلط'),await packs('سن')],[false,true,true,false]);
await app(x=>{x.stockWh=T.wh;x.vwTick();});await W(300);
eq('لما تختار مخزن: كميته بس',await card('ألومنيوم'),[[],'','0.495 طن']);
await app(x=>{x.stockWh='';x.vwTick();});await W();

// ---------- حركات المخزون ----------
const lines=name=>p.locator('.o-view .o-card:visible').filter({hasText:name}).locator('.o-card-l p').evaluateAll(l=>l.map(e=>[...e.children].map(z=>z.textContent.trim()).join(': ')||e.textContent.trim()));
await app(x=>x.openAct('stockmoves',{type:'kanban',all:1}));await W(300);
eq('كارت النقل: المبعوت والمستلم والعجز بالكيلو',await lines('ألومنيوم'),['المخزن الرئيسي ← مخزن العبور','الكمية: 0.5 طن ← 0.495 طن','هالك / عجز: 0.005 طن']);
eq('كارت الهالك: الكمية مرة واحدة',await lines('ورق'),['المخزن الرئيسي','هالك / عجز: 0.007 طن']);
await app(x=>x.vwOpen(DO.last.rows.find(r=>r.r.Type==='هالك').k));await W(300);
eq('صفحة الهالك: الكمية مرة واحدة',await p.locator('.o-grp:visible').first().innerText().then(s=>(s.match(/0\.007/g)||[]).length),1);

// ---------- القايمة والمحوري ----------
const cell=async(name,k)=>{const i=(await p.locator('.o-list thead th:visible').allInnerTexts()).findIndex(t=>clean(t)===k);return clean(await p.locator('.o-list tr.r:visible').filter({hasText:name}).first().locator('td').nth(i).innerText());};
await app(x=>x.openAct('materials',{type:'list'}));await W(300);
eq('القايمة: الرصيد وحسب المخزن',[await cell('نحاس','الرصيد (طن)'),clean((await cell('ألومنيوم','حسب المخزن')))],['1.235 طن','المخزن الرئيسي: 2.272، مخزن العبور: 0.495']);
eq('القايمة: عبوة «طن» مابتتكررش',[await cell('اتربة بيضاء','الصنف'),await cell('اتربة بيضاء','الرصيد (طن)'),(await cell('رمل','الرصيد (طن)')).replace(/\s/g,'')],['اتربة بيضاء','816.97 طن','1.02طن20شيكارة+20كجم']);
eq('مجموع القايمة',/822\.085 طن/.test(clean(await p.locator('.o-list tfoot').innerText())),true);
await app(x=>x.openAct('materials',{type:'pivot'}));await W(300);
const pv=async n=>(await p.locator('.o-view table:visible').first().locator('tr').evaluateAll(l=>l.map(r=>[...r.children].map(c=>c.textContent.replace(/[\s\u200e\u200f]+/g,' ').trim())))).find(r=>r[0]===n)||[];
eq('المحوري: الطن لوحده والقطعة لوحدها',[(await pv('الإجمالي')).includes('822.085 طن + 253 قطعة'),(await pv('خردة')).includes('4.095'),(await pv('عدد')).includes('253 قطعة')],[true,true,true]);
eq('Excel المحوري: رقم، ونص لو الوحدات مختلفة',await p.evaluate(()=>{const x=document.body._x_dataStack[0];let out;const old=x.exportExcel;x.exportExcel=(f,s)=>{out=s;};try{x.vwPivotExport();}finally{x.exportExcel=old;}const R=out[0].rows,g=n=>R.find(r=>r[0]===n);return [g('خردة').includes(4.095),g('الإجمالي').includes('822.085 طن + 253 قطعة')];}),[true,true]);
await app(x=>{x.openAct('materials',{type:'graph'});x.vw.ms='Qty';x.vwTick();});await W(400);
eq('الرسم بالطن بس، ومكتوب إن القطعة مش محسوبة',[clean(await p.locator('.o-graph .o-gh em').innerText()),clean(await p.locator('.o-graph .o-note').innerText())],['822.085 طن','الرسم بوحدة «طن» بس، و 1 سجل بوحدة تانية مش محسوبين فيه']);

// ---------- المطبوعات ----------
await p.evaluate(()=>{window.open=()=>{const d={h:''};window.__doc=d;return {document:{write(h){d.h+=h;},close(){}}};};});
const doc=fn=>p.evaluate(f=>{const x=document.body._x_dataStack[0];window.__doc=null;new Function('x','return ('+f+')(x)')(x);const D=new DOMParser().parseFromString(window.__doc.h,'text/html');return [...D.querySelectorAll('table tr')].map(r=>[...r.children].map(c=>c.textContent.replace(/[\s\u200e\u200f]+/g,' ').trim()));},fn.toString());
const inv=(await doc(x=>x.printInvoice(x.invoices.find(i=>i.Party==='المعلم حمدي')))).find(r=>r.includes('ألومنيوم'));
eq('الفاتورة: القائم والفارغ والكمية والسعر والقيمة',inv,['1','ألومنيوم','4.275','1.503','2.772 طن','80,000 / طن','221,760']);
eq('الكمية × السعر = القيمة المكتوبة',Math.round(parseFloat(inv[4])*80000),221760);
eq('تذكرة الميزان: القائم − الفارغ = الصافي',(await doc(x=>x.printTicket(x.invoices.find(i=>i.Party==='المعلم حمدي')))).find(r=>r.includes('ألومنيوم')),['ألومنيوم','4.275','1.503','2.772 طن']);
eq('إذن النقل',(await doc(x=>x.printMove(x.data.StockMoves.find(m=>m.Type==='نقل')))).find(r=>r.includes('ألومنيوم')),['ألومنيوم','0.5 طن','0.495 طن','0.005 طن']);
eq('تقييم الموردين بالأطنان',(await doc(x=>{x.setAll();x.printProfit('s',x.profitList('s'));})).find(r=>r[0]==='المعلم حمدي').slice(0,3),['المعلم حمدي','2.772','221,760']);
// نفس المستند Excel: الرقم كامل
eq('Excel: الكمية رقم كامل',await p.evaluate(()=>{const x=document.body._x_dataStack[0];let out;const old=x.exportExcel;x.exportExcel=(f,s)=>{out=s;};try{x.asXls(()=>x.printInvoice(x.invoices.find(i=>i.Party==='المعلم حمدي')));}finally{x.exportExcel=old;}const r=out[0].rows.find(r=>r.includes('ألومنيوم'));return r.slice(2,5).map(c=>c.v);}),[4.275,1.503,2.772]);

// ---------- فاتورة قديمة متسجلة بعبوة «طن» ----------
eq('الكمية في الفاتورة مرة واحدة',await app(x=>x.txQtyText(x.invoices.find(i=>i.Party==='الكسارة').lines.find(l=>l.Pack_Name))),'816.97 طن');
eq('والمطبوعة',(await doc(x=>x.printInvoice(x.invoices.find(i=>i.Party==='الكسارة')))).find(r=>r.includes('اتربة بيضاء')),['1','اتربة بيضاء','816.97 طن','620 / طن','506,521.4']);
eq('كشف الجرد: الكيلو مرة واحدة، والعبوة الحقيقية تحته',(await doc(x=>{x.stockWh='WH-MAIN';x.printStockCount();x.stockWh='';})).filter(r=>['اتربة بيضاءمواد','رملمواد','نحاسخردة'].includes(r[1])).map(r=>r[2]),['1,235 كجم','816,970 كجم','1,020 كجم20 شيكارة + 20 كجم']);
eq('ملف الفاتورة الإلكترونية: عبوة «طن» وحدتها طن مش قطعة',await app(x=>x.eInvoiceDoc(x.invoices.find(i=>i.Party==='الكسارة')).invoiceLines.map(l=>[l.unitType,l.quantity])),[['TNE',816.97],['TNE',1.02]]);
const sel=()=>p.locator('select[x-model="l.Pack_Name"]:visible').evaluateAll(l=>l.map(e=>[e.selectedOptions[0]&&e.selectedOptions[0].textContent.trim(),e.options.length]));
await app(x=>{x.closeForms();x.openTxModal('شراء');x.invForm.lines[0].Material_ID=T.m['اتربة بيضاء'];x.onLineMaterial(x.invForm.lines[0]);});await W(300);
eq('فاتورة جديدة: «طن» مرة واحدة في الوحدات',[await sel(),(await p.locator('.il .o-u:visible, .o-in .o-u:visible').allTextContents()).map(clean).includes('طن')],[[],true]);
await app(x=>{x.closeForms();x.openEdit({type:'inv',rec:x.invoices.find(i=>i.Party==='الكسارة')});});await W(400);
eq('تعديل القديمة: العبوة والكمية زي ما اتسجلوا',[(await sel())[0],await app(x=>[x.invForm.lines[0].Qty,x.lineBase(x.invForm.lines[0]),x.invTotal])],[['طن (1,000 كجم)',2],[816.97,816970,507153.8]]);

// ---------- باقي الأماكن ----------
eq('الفلوس رقمين عشريين زي ما هي',await app(x=>[x.fmt(1234.567),x.qfmt(1234.5678)]),['1,234.57','1,234.568']);
await app(x=>{x.closeForms();x.openSort();x.sortF.Source_ID=T.m['ألومنيوم'];});await W(300);
eq('اختيار المخزن في الفرز بالطن',(await p.locator('#srt-wh option').allTextContents()).map(clean),['المخزن الرئيسي (2.272 طن)','مخزن العبور (0.495 طن)']);
eq('مقارنة نسخة بالحالية: فرق 4 كيلو بيظهر',await app(x=>{const live=JSON.parse(JSON.stringify(x.data)),old=x.readMode;live.Materials.find(m=>m.Name==='نحاس').Stock=1231;x.readMode={on:true,live,name:'',at:''};try{return x.readReport().bal.filter(b=>b[1]==='نحاس');}finally{x.readMode=old;}}),[['المخزون (طن/وحدة)','نحاس',1.235,1.231,-.004]]);
eq('مفيش أخطاء',errs,[]);
console.log(ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
