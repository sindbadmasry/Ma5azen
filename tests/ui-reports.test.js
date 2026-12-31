// كل تقرير فيه طباعة و PDF و Excel في نفس المكان، والملف فيه نفس أرقام الشاشة
const {chromium}=require('playwright');const fs=require('fs');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5209);const b=await chromium.launch({env:{...process.env,LANG:'C.UTF-8',LC_ALL:'C.UTF-8'}}); // أسماء الملفات العربي
const p=await b.newPage({viewport:{width:1366,height:820},acceptDownloads:true});p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=ms=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:5209/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await W(400);
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 for(const [key,value] of [['Feature_Vehicles','نعم'],['Tax_On','نعم'],['Tax_No','123-456-789'],['Budgets',JSON.stringify({'سولار':2000})]])await A('saveSetting',{key,value});
 const own=(await A('saveVehicle',{Name:'ربع نقل',Owner:'شركة'})).id;
 const cu=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:200,Sell_Price:250})).id;
 const mix=(await A('saveMaterial',{Name:'خلطة',Unit:'كجم',Buy_Price:20,For_Sorting:true})).id;
 await A('savePartner',{Name:'أحمد',Kind:'شريك',Share:100});const w=(await A('saveWorker',{Name:'حسن',Salary:9000,Wage_Type:'شهري'})).id;
 await A('saveInvoice',{Type:'شراء',Date:d(3),Warehouse_ID:'WH-MAIN',Party:'سيد',Vehicle_ID:own,Tax_Rate:14,lines:[{Material_ID:cu,Qty:2000,Unit_Price:200,Disc_Qty:100}]});
 await A('saveInvoice',{Type:'شراء',Date:d(3),Warehouse_ID:'WH-MAIN',Party:'سيد',lines:[{Material_ID:mix,Qty:1000,Unit_Price:20}]});
 await A('saveInvoice',{Type:'بيع',Date:d(1),Warehouse_ID:'WH-MAIN',Party:'مصنع',Paid:0,Tax_Rate:14,lines:[{Material_ID:cu,Qty:1250,Unit_Price:250}]});
 await A('saveExpense',{Category:'سولار',Amount:1800,Vehicle_ID:own,Date:d(0)});
 await A('saveExtract',{Source_ID:mix,Warehouse_ID:'WH-MAIN',outputs:[{Material_ID:cu,Qty:100,Price:220}]});
 await A('saveSettlement',{Source_ID:mix,Warehouse_ID:'WH-MAIN',Qty:400});
 await A('saveCheque',{Direction:'وارد',Party:'مصنع',Amount:75000,Number:'000871',Bank:'بنك مصر',Due_Date:d(-5),Date:d(0)});
 const ex=(await A('saveExpense',{Category:'أكل',Amount:100,Date:d(0)})).id;await A('saveExpense',{ID:ex,Category:'أكل',Amount:150,Date:d(1)});
 await A('savePrices',{items:[{Material_ID:cu,Buy_Price:210,Sell_Price:260}]});
 await x.fetchData();window.T={cu,mix,w};});
await p.evaluate(()=>{window.open=()=>{const d={h:''};window.__doc=d;return {document:{write(h){d.h+=h;},close(){}}};};});
// فرز حر، وحضور، وتوزيع أرباح: عشان مفيش تقرير يطلع فاضي
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const raw=(await A('saveMaterial',{Name:'خام فرز',Unit:'كجم',Buy_Price:10})).id;await A('saveInvoice',{Type:'شراء',Date:d(3),Warehouse_ID:'WH-MAIN',Party:'سيد',lines:[{Material_ID:raw,Qty:1000,Unit_Price:10}]});
 await A('saveSort',{Source_ID:raw,Warehouse_ID:'WH-MAIN',Date:d(0),Waste_Qty:50,outputs:[{Material_ID:T.cu,Qty:100,Price:50}]});
 await A('saveAttendance',{Day:d(0),items:[{Worker_ID:T.w,Status:'حاضر'}]});await A('distributeProfit',{From:d(40),To:d(2),Profit:1000});await x.fetchData();x.setAll();});
const page=()=>p.locator('.o-page:visible').last(),scr=()=>p.locator('.o-repb'),bars=v=>v?scr():page().locator('.o-cp-3');
// [الاسم، الفتح، عنوان المستند]: شاشات التقارير الأول، وبعدها الكشوف اللي بتفتح لوحدها
const S=[
 ['المراجع','auditor','تقرير المراجع الذكي'],['الميزانية','budget','ميزانية المصروفات'],['سجل التعديلات','auditlog','سجل التعديلات والحذف'],['تحليل المبيعات','salesan','تحليل المبيعات'],['مين بيكسّبك','custprofit','ربحية العملاء'],
 ['التسعير','pricing','التسعير الذكي'],['الخصومات','discounts','تقرير الخصومات'],['سجل الأسعار كله','prices','سجل الأسعار'],['تحليل المشتريات','purchan','تحليل المشتريات'],['الموردين','supeval','تقييم الموردين'],
 ['المخزون بالمخزن','stocklines','المخزون بالمخزن'],['شراء وبيع كل صنف','matsum','شراء وبيع كل صنف'],['حركة الأصناف','itemmoves','حركة الأصناف'],['الفرز','sortrep','تقرير الفرز'],['كشف الفرز','srcrep','كشف فرز'],
 ['أعمار الديون','aging','أعمار الديون المستحقة لنا'],['الشيكات','cheques','كشف الشيكات'],['المخازن','whprofit','الربح حسب المخزن'],['النقل','fleetrep','تقرير النقل'],
 ['الميزان','ledtb','ميزان المراجعة'],['الدخل','ledpl','قائمة الدخل'],['التدفقات','ledcf','قائمة التدفقات النقدية'],['المركز المالي','ledbs','الميزانية (المركز المالي)'],['المطابقة','ledrc','مطابقة'],['اليومية','journal','دفتر اليومية'],['سطور القيود','trial','سطور القيود'],
 ['رأس المال','capital','حركة رأس المال'],['الضرايب','taxes','إقرار القيمة المضافة'],['الشركاء','partnersrep','تقرير الشركاء والقروض'],['التوزيع','distrep','تقرير توزيع الأرباح'],['المركز','position','مركز الشركة'],['الحضور','attendance','سجل الحضور']];
const R=S.map(([n,id,t])=>[n,'x.go("home");x.openRep("'+id+'"'+(id==='pricing'?',{flt:{}}':'')+')',t,1]).concat([
 ['كشف حساب','x.openLedger("party","مصنع")','كشف حساب: مصنع'],['جرد حساب','x.openJard("مصنع")','جرد حساب'],['سجل أسعار','x.openPriceHistory({ID:T.cu})','سجل أسعار'],['الرواتب','x.openPayroll()','كشف رواتب'],['حساب عامل','x.openWorkerMonth(x.data.Workers[0])','كشف مرتب']]);
// أي تقرير جديد يتضاف في شاشة «التقارير» لازم يبقى في الجدول ده (الفترات المقفلة ليها فحص لوحدها تحت)
eq('كل تقارير الشاشة متغطية',await app((x,l)=>DO.reports.filter(r=>r.act&&DO.actions[r.act].rep&&x.vwMay(r.act)&&!l.includes(r.act)).map(r=>r.act),S.map(s=>s[1])),['settles','periods']);
const books={};
for(const [n,open,title,v] of R){
 await p.evaluate(j=>{const x=document.body._x_dataStack[0];x.closeForms();return new Function('x','T','return (async()=>{'+j+'})()')(x,window.T);},open);await W(120);
 const bar=bars(v),btn=t=>bar.locator('button[title="'+t+'"]:visible');
 eq(n+': الأزرار التلاتة فوق',[await btn('طباعة').count(),await btn('مشاركة PDF').count(),await btn('تصدير Excel').count()],[1,1,1]);
 await p.evaluate(()=>{window.__doc=null;});await btn('طباعة').click();await W(50);
 const h=await p.evaluate(()=>window.__doc?(new DOMParser().parseFromString(window.__doc.h,'text/html').querySelector('h1')||{}).textContent||'':'');
 eq(n+': المستند بعنوانه',h.includes(title),true);
 const [d]=await Promise.all([p.waitForEvent('download'),btn('تصدير Excel').click()]);
 books[n]=await p.evaluate(b=>{const wb=XLSX.read(b,{type:'base64',cellNF:true}),s=wb.Sheets[wb.SheetNames[0]];return {name:'',rows:XLSX.utils.sheet_to_json(s,{header:1,defval:''}),txt:XLSX.utils.sheet_to_json(s,{header:1,defval:'',raw:false})};},fs.readFileSync(await d.path()).toString('base64'));
 books[n].name=d.suggestedFilename();
 eq(n+': ملف Excel فيه بيانات',[books[n].name.replace(/^.*(\.xlsx)$/,'$1'),books[n].rows.length>4],['.xlsx',true]);
}
const row=(n,k,t)=>(t?books[n].txt:books[n].rows).find(r=>r[0]===k)||[];
// الأرقام أرقام، والوحدة شكل بس
eq('ربحية العملاء زي الشاشة',[row('مين بيكسّبك','مصنع')[3],row('مين بيكسّبك','مصنع')[8]],await app(x=>{const r=x.profitList('c')[0];return [r.total,r.margin];}));
eq('النسبة رقم وبتبان %',[row('الميزانية','سولار')[3],row('الميزانية','سولار',true)[3]],[.9,'90%']);
eq('الكمية رقم ووحدتها «طن»',[row('جرد حساب','نحاس')[2],row('جرد حساب','نحاس',true)[2],row('جرد حساب','نحاس')[3]],[1.25,'1.25 طن',312500]);
eq('رقم الشيك زي ما هو',books['الشيكات'].rows.find(r=>r[2]==='مصنع').slice(3),['000871','بنك مصر','فاضل 5 يوم',75000]);
eq('الميزانية',row('الميزانية','سولار'),['سولار',1800,2000,.9,row('الميزانية','سولار')[4]]);
eq('الضريبة',[row('الضرايب','ضريبة المبيعات (مستحقة)').slice(1),row('الضرايب','ضريبة المشتريات (تخصم)').slice(1)],[[312500,43750],[380000,53200]]);
eq('النقل',row('النقل','ربع نقل').slice(1,6),['ملك الشركة',1,1.9,1800,947.37]);
eq('اسم الملف بالعربي',/^تقرير النقل \d{4}-\d\d-\d\d\.xlsx$/.test(books['النقل'].name),true);
// تاريخين جنب بعض كل واحد في مكانه (القديم ← الجديد)
const log=await p.evaluate(async()=>{const x=document.body._x_dataStack[0];x.closeForms();x.go('home');x.openAudit();await new Promise(r=>setTimeout(r,250));document.querySelector('.o-fch [data-chip="a0"]').click();await new Promise(r=>setTimeout(r,150));window.__doc=null;x.vwPrint();return window.__doc.h;});
eq('سجل التعديلات: القديم وبعده الجديد',/التاريخ: \u200e\d{4}-\d\d-\d\d\u200f ← \u200e\d{4}-\d\d-\d\d\u200f/.test(log),true);
eq('الفلتر بيتطبع معاه',/<b>الفلتر<\/b><span>تعديل<\/span>/.test(log),true);
// PDF من نفس المستند
await app(x=>{x.closeForms();x.go('home');x.openCheques();});await W(150);await scr().locator('button[title="مشاركة PDF"]').click();await p.waitForFunction(()=>document.body._x_dataStack[0].pdfW.show,null,{timeout:20000});
eq('ملف PDF',await app(x=>[/^كشف الشيكات .*\.pdf$/.test(x.pdfW.name),x.pdfW.file.size>20000]),[true,true]);
await app(x=>{x.pdfW.show=false;x.closeForms();});
// فلتر من عنوان الكشف نفسه (الشيكات المعلقة) مبيتكررش، وكلام البحث بيتكتب
const pr=async f=>{await app(f);await W(250);await p.evaluate(()=>{window.__doc=null;});await scr().locator('button[title="طباعة"]').click();return p.evaluate(()=>{const D=new DOMParser().parseFromString(window.__doc.h,'text/html');return [D.querySelector('h1').textContent,[...D.querySelectorAll('.pd-i div')].map(e=>e.querySelector('b').textContent+': '+e.querySelector('span').textContent).filter(s=>/^(بحث عن|الفلتر|المخزن)/.test(s))];});};
eq('كشف بفلتر في عنوانه + بحث',await pr(x=>{x.go('home');x.openRep('cheques',{texts:['مصنع']});}),['كشف الشيكات المعلقة',['بحث عن: مصنع']]);
eq('كشف بفلتر ومخزن',await pr(x=>{x.go('home');x.openRep('discounts',{flt:{buy:true}});x.filter.wh='WH-MAIN';}),['تقرير الخصومات',['المخزن: المخزن الرئيسي','الفلتر: شراء (لينا)']]);
eq('قايمة بفلتر على حقل',await pr(x=>{x.filter.wh='';x.go('home');x.openRep('salesan',{type:'list',fv:[{f:'Material',v:'نحاس',l:'نحاس'}]});}),['تحليل المبيعات',['الفلتر: الصنف: نحاس']]);
eq('من غير فلاتر: مفيش خانة زيادة',await pr(x=>{x.go('home');x.openRep('salesan',{type:'list'});}),['تحليل المبيعات',[]]);
// الموبايل: الأزرار باينة من غير ما تخرج برا الشاشة
await p.setViewportSize({width:390,height:844});
await app(x=>{x.go('home');x.openRep('custprofit');});await W(250);
eq('على الموبايل جوه الشاشة: الفترة والأزرار التلاتة',await scr().locator('button:visible').evaluateAll(l=>[l.map(b=>b.title),l.every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=30;})]),[['الفترة','طباعة','مشاركة PDF','تصدير Excel'],true]);
eq('no page errors',errs,[]);
console.log('\n'+ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
