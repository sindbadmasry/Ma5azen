// التقارير بنفس شكل شاشة المخزون: كروت على الموبايل، واختيارات شكل العرض، وبحث وفلاتر، ورجوع مظبوط، ونفس الأرقام في كل شكل
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5211);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.text().slice(0,300))});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=(ms=200)=>p.waitForTimeout(ms),V=require('./helpers/view')(p);
await p.goto('http://127.0.0.1:5211/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'السلام',pass:'1234',pass2:'1234'});await x.createOffline();});await W(300);
// بيانات فيها كل حاجة بتظهر في تقرير: بيع وشراء بضريبة وخصم، شيك، فرز، خلطة وتصفية، عربية، شركاء وتوزيع، عامل وحضور وسلفة، وتعديل متسجل
const seed=()=>app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 for(const [key,value] of [['Feature_Vehicles','نعم'],['Tax_On','نعم'],['Budgets',JSON.stringify({'سولار':1000})]])await A('saveSetting',{key,value});
 const wh2=(await A('saveWarehouse',{Name:'مخزن المصنع'})).id,own=(await A('saveVehicle',{Name:'ربع نقل',Owner:'شركة'})).id;
 const cu=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350,Category:'معادن'})).id,fe=(await A('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:20,Sell_Price:18,Category:'حديد'})).id,mix=(await A('saveMaterial',{Name:'خلطة',Unit:'كجم',Buy_Price:30,For_Sorting:true})).id,raw=(await A('saveMaterial',{Name:'خام',Unit:'كجم',Buy_Price:10})).id;
 await A('savePartner',{Name:'أحمد',Kind:'شريك',Share:60});await A('savePartner',{Name:'محمود',Kind:'شريك',Share:40});
 const w=(await A('saveWorker',{Name:'حسن السواق',Salary:9000,Wage_Type:'شهري'})).id;
 const buy=(Party,m,Qty,Unit_Price,o)=>A('saveInvoice',Object.assign({Type:'شراء',Date:d(0),Warehouse_ID:'WH-MAIN',Party,lines:[{Material_ID:m,Qty,Unit_Price}]},o||{}));
 await buy('سيد',cu,1000,300,{Tax_Rate:14,Vehicle_ID:own});await buy('حسن',fe,5000,20,{Warehouse_ID:wh2,lines:[{Material_ID:fe,Qty:5000,Unit_Price:20,Disc_Qty:100}]});await buy('سيد',mix,1000,30);await buy('حسن',raw,1000,10);
 await A('saveInvoice',{Type:'بيع',Date:d(0),Warehouse_ID:'WH-MAIN',Party:'مصنع النحاس',Paid:0,Tax_Rate:14,lines:[{Material_ID:cu,Qty:400,Unit_Price:350}]});
 await A('saveInvoice',{Type:'بيع',Date:d(0),Warehouse_ID:wh2,Party:'مصنع النحاس',Paid:0,lines:[{Material_ID:fe,Qty:500,Unit_Price:22}]});
 await A('saveInvoice',{Type:'بيع',Date:d(0),Warehouse_ID:wh2,Party:'ورشة النور',Paid:0,lines:[{Material_ID:fe,Qty:2000,Unit_Price:15}]});
 await A('saveExpense',{Category:'سولار',Amount:1800,Vehicle_ID:own,Date:d(0),Warehouse_ID:'WH-MAIN'});const e=(await A('saveExpense',{Category:'كهربا',Amount:700,Date:d(0)})).id;await A('saveExpense',{ID:e,Category:'كهربا',Amount:900,Date:d(0)});
 await A('saveSort',{Source_ID:raw,Warehouse_ID:'WH-MAIN',Date:d(0),Waste_Qty:50,outputs:[{Material_ID:cu,Qty:10,Price:300},{Material_ID:fe,Qty:300,Price:20}]});
 await A('saveExtract',{Source_ID:mix,Warehouse_ID:'WH-MAIN',outputs:[{Material_ID:cu,Qty:100,Price:290}]});await A('saveSettlement',{Source_ID:mix,Warehouse_ID:'WH-MAIN',Qty:400});
 await A('saveCheque',{Direction:'وارد',Party:'مصنع النحاس',Amount:50000,Number:'000871',Due_Date:d(-5),Date:d(0)});await A('saveCheque',{Direction:'صادر',Party:'سيد',Amount:20000,Number:'17',Due_Date:d(-3),Date:d(0)});
 await A('saveAttendance',{Day:d(0),items:[{Worker_ID:w,Status:'حاضر'}]});await A('saveWorkerTx',{Worker_ID:w,Type:'سلفة',Amount:500,Date:d(0)});
 await A('distributeProfit',{From:d(28),To:d(25),Profit:1000});await A('savePrices',{items:[{Material_ID:cu,Buy_Price:305,Sell_Price:355}]});
 await x.fetchData();window.T={cu,fe,mix,wh2};});
await seed();

// ========== شاشة التقارير على الموبايل ==========
await V.reports();
const cards=()=>p.locator('.o-view .o-card:visible'),titles=()=>p.locator('.o-view .o-card-t:visible').allTextContents(),at=()=>app(x=>[x.vw&&x.vw.act,x.vw&&x.vw.type,x.nav.length]);
eq('التقارير بتفتح كروت',await at(),['reports','kanban',1]);
// حدود الكروت ومربعات الأرقام والجداول في التقارير أوضح من باقي الشاشات، والشاشة بعرضها كله
const edges=()=>p.evaluate(()=>{const s=document.querySelector('.o-vw'),c=e=>e?getComputedStyle(e).borderTopColor:'',v=document.querySelector('.o-view');return [s.classList.contains('vw-rep'),c(v.querySelector('.o-kpi')),c(v.querySelector('.o-card')),getComputedStyle(s).maxWidth,getComputedStyle(s).borderTopWidth];});
eq('حدود التقارير أوضح',await edges(),[true,'rgb(197, 201, 207)','rgb(197, 201, 207)','none','0px']);
const total=await cards().count(),names=await titles();
eq('كل كارت لتقرير مختلف',[total,new Set(names).size===total],[12,true]);
eq('كروت كل الأقسام بترتيبها',await p.locator('.o-ksec > h3:visible').evaluateAll(l=>l.map(h=>h.firstChild.textContent.trim())),['الأرباح والتجارة','البضاعة والديون','المحاسبة والشركاء','المتابعة']);
eq('مربعات الأرقام اتنين في الصف زي المخزون',await p.locator('.o-view .o-kpi:visible').evaluateAll(l=>{const r=l.map(e=>e.getBoundingClientRect());return [l.map(e=>e.querySelector('small').textContent),Math.abs(r[0].top-r[1].top)<2,r[2].top>r[0].bottom,Math.abs(r[2].top-r[3].top)<2];}),[['المبيعات','المشتريات','مجمل ربح المبيعات','صافي الربح'],true,true,true]);
eq('أرقامها هي أرقام الفترة',await p.locator('.o-view .o-kpi:visible b').allTextContents(),await app(x=>[x.stats.sellTotal,x.stats.buyTotal,x.stats.grossProfit,x.stats.netProfit].map(v=>x.fmt(v))));
const side=n=>p.locator('.o-view .o-card:visible',{has:p.locator('b',{hasText:new RegExp('^'+n+'$')})}).locator('.o-card-side').textContent();
eq('الأرقام اللي على الكروت',[await side('المبيعات'),await side('الديون'),await side('القوايم المالية'),await side('المصروفات')],await app(x=>[x.fmt(x.stats.sellTotal)+' ج',x.fmt(x.totalReceivable)+' ج','متوازن',x.fmt(x.stats.expenses)+' ج']));
// البحث والأقسام
await p.fill('#vwq','متأخرات');await W(350);eq('البحث بيلاقي بالاسم أو بكلمة قريبة',await titles(),['الديون']);
await p.fill('#vwq','ربحية العملاء');await W(350);eq('البحث عن تبويب بيطلع كارته',await titles(),['المبيعات']);await cards().first().locator('.o-card-t').click();await W(250);
eq('وبيفتح على التبويب نفسه',[await at(),await p.locator('.o-segs .on span').textContent()],[['custprofit','kanban',2],'ربحية العملاء']);await p.goBack();await W(300);
await p.fill('#vwq','زرافة');await W(350);eq('مفيش نتيجة: كلام واضح مش شاشة فاضية',[await cards().count(),await p.locator('.o-empty:visible').count()],[0,1]);
await p.fill('#vwq','');await W(350);
const chips=await p.locator('.o-fch button').evaluateAll(l=>l.map(e=>[e.dataset.chip,Number(e.querySelector('b').textContent)]));
eq('الأقسام: مجموعها = الكل',[chips[0],chips.slice(1).reduce((s,c)=>s+c[1],0)],[['',total],total]);
for(const [id,n] of [chips[2],chips[4]]){await p.click('.o-fch [data-chip="'+id+'"]');await W(150);eq('قسم '+id+': عدد كروته زي المكتوب',[await cards().count(),await p.locator('.o-ksec > h3:visible').count()],[n,1]);}
eq('سطر الأقسام سطر واحد بيتسحب، والمختار باين',await p.locator('.o-fch').evaluate(e=>{const r=e.getBoundingClientRect(),o=e.querySelector('.on').getBoundingClientRect();return [r.height<60,o.left>=r.left-1&&o.right<=r.right+1];}),[true,true]);
await p.click('.o-fch [data-chip=""]');await W(150);
// اختيارات شكل العرض
const pick=async(box,label)=>{await p.locator(box+' .o-swm > button').click();await p.locator(box+' .o-swm .o-dd button:visible').first().waitFor();const l=await p.locator(box+' .o-swm .o-dd button:visible').allTextContents();await p.locator(box+' .o-swm .o-dd button:visible',{hasText:label}).first().click();await W(300);return l.map(s=>s.trim());};
eq('اختيارات العرض في التقارير',await pick('.o-vw','قايمة'),['كروت','قايمة','لوحة الأرقام']);
eq('القايمة فيها نفس التقارير',[await at(),(await p.locator('.o-view .o-list tr.r:visible .o-rn b').allTextContents()).sort()],[['reports','list',1],names.slice().sort()]);
await pick('.o-vw','لوحة الأرقام');
eq('لوحة الأرقام: نفس الشريط ونفس الاختيارات',[await app(x=>x.scr),await p.locator('main .kpi-net:visible').count(),await pick('.rp-scr','كروت')],['reports',1,['كروت','قايمة','لوحة الأرقام']]);
eq('الرجوع للكروت من نفس الزرار',await at(),['reports','kanban',1]);
await app(x=>x.go('home'));await W();await V.reports();eq('اللي اختاره بيفضل',(await at())[1],'kanban');

// ========== كل تقرير بكل شكل عرض على الموبايل ==========
const all=await app(x=>DO.reports.map(r=>[r.act,r.act,r.n,DO.repCards.find(c=>c.id===r.card).n]));
eq('كل التقارير لصاحب الشركة',[all.length,await app(x=>DO.reports.filter(r=>!x.vwMay(r.act)).length)],[32,0]);
const empty=['ledrc','periods']; // المطابقة وهي مظبوطة، ومفيش فترة اتقفلت لسه
const bad=[],kinds={},first=[],twice=[];
for(const [id,act,n,card] of all.filter(r=>!empty.includes(r[0]))){
 await p.locator('.o-view .o-card:visible',{has:p.locator('b.o-card-t',{hasText:new RegExp('^'+card+'$')})}).click();await W(130);
 if(await app((x,a)=>x.vw.act!==a,act)){await p.locator('.o-segs button:visible',{hasText:new RegExp('^\\s*'+n)}).first().click();await W(130);}
 const r=await app(async(x,act)=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),out=[],dup=[],types=x.vwTypes.slice(),own=x.vw.type,here=x.vw.act===act&&x.nav.length===2;
  for(let i=0;i<20&&document.querySelector('.o-view .fa-spin');i++)await w(60);const tiles=[...document.querySelectorAll('.o-view .o-kpi')].map(e=>e.querySelector('b').textContent.trim());
  for(const t of types){if(x.vw.type!==t){x.vwType(t);await w(70);}
   if(t==='kanban')document.querySelectorAll('.o-view .o-card').forEach(c=>{const num=e=>e.textContent.replace(/[^\d.,]/g,''),v=c.querySelector('.o-card-v');if(v&&/[1-9]/.test(num(v))&&[...c.querySelectorAll('.o-card-l b')].some(e=>num(e)===num(v)))dup.push(c.querySelector('.o-card-t').textContent);});
   const box=document.querySelector('.o-view'),wide=document.documentElement.scrollWidth>innerWidth+1||[...box.querySelectorAll('.o-card,.o-kpi')].some(e=>{const r=e.getBoundingClientRect();return r.width&&(r.left<-1||r.right>innerWidth+1);});
   if(!DO.last.rows.length||box.querySelector('.o-empty')||box.textContent.trim().length<20||wide)out.push([t,DO.last.rows.length,!!box.querySelector('.o-empty'),wide]);}
  return {here,own,types,out,dup,tiles:tiles.length>1&&tiles.every(Boolean)&&!/NaN|undefined|null/.test(tiles.join()),sw:!!document.querySelector('.o-swm > button').offsetParent,q:!!document.querySelector('#vwq').offsetParent};},act);
 if(!r.here||r.out.length||!r.sw||!r.q||!r.tiles)bad.push([id,r.here,r.sw,r.q,r.tiles,r.out]);first.push([id,r.own]);kinds[id]=r.types.length;if(r.dup.length)twice.push([id,...r.dup]);
 await p.goBack();await W(110);if((await at()).join()!=='reports,kanban,1')bad.push([id,'الرجوع',await at()]);
}
eq('كل تقرير: بيفتح من كارته، فيه مربعات أرقام وبحث واختيارات عرض، كل شكل فيه بيانات ومش خارج برا الشاشة، والرجوع للتقارير',bad,[]);
// اللي باقي أرقام مختلفة طلعت متساوية من بيانات الاختبار: نقلة طن واحد (التكلفة = الطن بـ)، وأرباح الشريك راحت مع توزيعها، وربح من غير رأس مال أول المدة
eq('مفيش كارت كاتب الإجمالي مرتين',twice,[['fleetrep','ربع نقل'],['ledbs','حقوق الملكية'],['capital','المتوقع']]);
eq('أول شكل على الموبايل كروت في كل التقارير',first.filter(z=>z[1]!=='kanban'),[]);
eq('كل تقرير له 4 أشكال عرض أو أكتر',Object.entries(kinds).filter(z=>z[1]<4),[]);
const fresh=()=>app(()=>{for(const k in DO.mem)if(k!=='reports')delete DO.mem[k];});await fresh(); // كأنه أول مرة يفتح كل تقرير

// ========== نفس الرقم في كل شكل ==========
const same=await app(async x=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),num=s=>Number(String(s).replace(/[^\d.-]/g,'')),sumF=(f)=>x.round(DO.last.rows.reduce((s,z)=>s+(Number(DO.last.M.fields[f].v(z.r,z.c))||0),0)),out={};
 const cardSum=()=>x.round([...document.querySelectorAll('.o-view .o-card-v')].reduce((s,e)=>s+num(e.textContent),0)),listTot=()=>[...document.querySelectorAll('.o-view .o-list tfoot td')].map(e=>e.textContent.trim());
 x.openAct('salesan',{type:'kanban',cg:'Material'});await w(150);out.sales=[cardSum()===x.stats.sellTotal,sumF('Total')===x.stats.sellTotal];x.vwType('list');await w(120);out.salesList=listTot().includes(x.fmt(x.stats.sellTotal));x.vwType('pivot');await w(120);out.salesPivot=document.querySelector('.o-view').textContent.includes(x.fmt(x.stats.sellTotal));
 x.openAct('custprofit',{type:'kanban'});await w(150);out.cust=sumF('Net')===x.round(x.profitList('c').reduce((s,r)=>s+r.net,0));
 x.openAct('aging',{type:'kanban'});await w(150);out.aging=cardSum()===x.totalReceivable;
 x.openAct('whprofit',{type:'list'});await w(150);out.wh=[x.round(sumF('Net')+x.stats.sortGain)===x.stats.netProfit,document.querySelector('.o-rnote').textContent.includes('مكسب الفرز '+x.capSign(x.stats.sortGain))];
 x.openAct('ledpl',{type:'kanban'});await w(150);out.pl=[x.round(DO.last.rows.filter(z=>z.r.sec==='الإيرادات').reduce((s,z)=>s+z.r.v,0)-DO.last.rows.filter(z=>z.r.sec!=='الإيرادات').reduce((s,z)=>s+Math.abs(z.r.v),0))===x.round(x.ledPL.net),x.round(x.ledPL.net)===x.stats.netProfit];
 x.openAct('expenses',{type:'kanban',cg:'Cat'});await w(150);out.exp=cardSum()===x.stats.expenses;
 return out;});
eq('المجموع واحد في الكروت والقايمة والمحوري وفي أرقام البرنامج',same,{sales:[true,true],salesList:true,salesPivot:true,cust:true,aging:true,wh:[true,true],pl:[true,true],exp:true});

// ========== جوه التقرير: الكارت ← سطوره ← السجل ← رجوع ==========
await fresh();await V.reports('تحليل المبيعات');
eq('المبيعات كروت مجمّعة',[await at(),await p.locator('[data-cg].on').textContent(),(await titles()).sort()],[['salesan','kanban',2],'الصنف',['حديد','نحاس']]);
await p.click('[data-cg]:has-text("العميل")');await W(150);eq('التجميع بزرار',(await titles()).sort(),['مصنع النحاس','ورشة النور']);
const open=async n=>{await p.locator('.o-view .o-card:visible',{has:p.locator('b.o-card-t',{hasText:new RegExp('^'+n+'$')})}).locator('.o-card-t').click();await W(250);};
await open('مصنع النحاس');
eq('كارت العميل بيفتح مبيعاته هو بس، مجمّعة بالصنف',[await at(),await app(x=>[DO.last.rows.length,DO.last.rows.every(z=>z.r.Party==='مصنع النحاس'),x.vwTitle||x.vwCrumbs[x.vwCrumbs.length-1].l]),(await titles()).sort()],[['salesan','kanban',3],[2,true,'مصنع النحاس'],['حديد','نحاس']]);
await open('حديد');eq('كارت فيه بيعة واحدة بيفتح فاتورتها على طول',await app(x=>[x.vw.act,x.nav.length,x.invoices.find(i=>x.vw.rec.endsWith('|'+i.ID)).Party]),['invoices',4,'مصنع النحاس']);
await p.goBack();await W(250);eq('رجوع خطوة: مبيعات العميل',await at(),['salesan','kanban',3]);
await p.goBack();await W(250);eq('رجوع: نفس الكروت ونفس التجميع',[await at(),await p.locator('[data-cg].on').textContent()],[['salesan','kanban',2],'العميل']);
await p.goBack();await W(250);eq('رجوع تاني: التقارير',(await at())[0],'reports');
// الفترة: زرار واحد فوق، وبيغيّر الأرقام
await V.reports('تحليل المشتريات');
const buy=()=>p.locator('.o-view .o-kpi:visible b').first().textContent();const now=await buy();
await p.click('.o-per');await p.locator('.o-perb:visible button, .o-dd:visible button').filter({hasText:/^امبارح$/}).first().click();await W(250);
eq('الفترة «امبارح»: مفيش مشتريات',[await p.locator('.o-per').textContent().then(t=>t.trim()),await app(x=>DO.last.rows.length)],['امبارح',0]);
await app(x=>x.setPeriod('month'));await W(200);eq('والشهر ده بيرجّع الرقم',await buy(),now);
// الشهر بالأسهم في الميزانية
await V.reports('ميزانية المصروفات');const mon=()=>p.locator('.o-mon b').textContent(),m0=await mon();
await p.click('.o-mon button[title="الشهر اللي فات"]');await W(150);const m1=await mon();await p.click('.o-mon button[title="الشهر اللي بعده"]');await W(150);eq('الميزانية بالشهر',[m0!==m1,await mon()===m0],[true,true]);
// تقارير العيلة الواحدة جنب بعض: التنقل بينهم مش خطوات في الرجوع
await V.reports('ميزان المراجعة');for(const t of ['التدفقات النقدية','الميزانية العمومية','المطابقة']){await p.locator('.o-segs button',{hasText:new RegExp('^'+t)}).click();await W(150);}
eq('المطابقة مفتوحة وزرارها باين',[await at(),await p.locator('.o-segs .on').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})],[['ledrc','kanban',2],true]);
await p.goBack();await W(250);eq('رجوع واحد للتقارير',await at(),['reports','kanban',1]);
// الكشف: نفس الورقة المطبوعة على الشاشة
await V.reports('ربحية العملاء');await pick('.o-vw','كشف');
eq('شكل «كشف» فيه الورقة وجدولها',[await p.locator('.o-paper h1').textContent(),await p.locator('.o-paper tbody tr').count()>=2],['ربحية العملاء',true]);
await app(x=>x.vwType('kanban'));

// ========== أمر من الكارت ==========
await V.reports('كشف الخلطات');eq('تصفية من كارت الخلطة',[await V.rec('خلطة').locator('[data-act]').evaluateAll(l=>l.map(b=>b.textContent.trim())),(await V.rec('خلطة').locator('[data-act="st"]').click(),await W(200),await app(x=>[x.stModal.show,x.stForm.Source_ID===T.mix]))],[['تصفية','طباعة','PDF'],[true,true]]);
await app(x=>{x.stModal.show=false;});await W(150);
await V.reports('أعمار الديون');await V.rec('ورشة النور').locator('[data-act="pay"]').click();await W(200);
eq('سند قبض من كارت المديون',await app(x=>[x.payModal.show,x.payForm.Party]),[true,'ورشة النور']);await app(x=>{x.closeForms();});await W(150);

// ========== مربعات وتجميع السلف والرواتب وسجل الأسعار ==========
await fresh();await V.reports('السلف والرواتب');await p.click('[data-cg]:has-text("العامل")');await W(150);
eq('السلف: مربع لكل نوع، وكارت العامل فيه مجموع كل نوع',[await p.locator('.o-view .o-kpi:visible b').allTextContents(),await V.rec('حسن السواق').locator('.o-card-l').innerText().then(s=>s.replace(/\s+/g,' ').trim())],[['500','0','0','0'],'سلف 500']);
await V.reports('سجل الأسعار');await p.click('[data-cg]:has-text("الصنف")');await W(150);
eq('سجل الأسعار بالصنف: آخر سعر',await V.rec('نحاس').locator('.o-card-l').innerText().then(s=>s.replace(/\s+/g,' ').trim()),'آخر شراء الطن 305,000 آخر بيع الطن 355,000');

// ========== شاشات الشغل: التبويبات جوه التقارير بس ==========
await V.reports('المصروفات بالبنود');eq('المصروفات من التقارير: بتبويباتها',await p.locator('.o-segs button:visible').count(),3);
await app(x=>x.openAct('expenses'));await W();eq('ومن تطبيقها: من غيرهم',await p.locator('.o-segs button:visible').count(),0);
await app(x=>x.openAct('parties'));await W();eq('العملاء والموردين زي ما هي',await p.locator('.o-segs button:visible').count(),0);
eq('البحث العام بيلاقي كل تقرير',await app(x=>{x.openPal();const o=DO.reports.filter(r=>{x.gq=r.n;return !x.palRows.some(z=>z.t===r.n);}).map(r=>r.n);x.gq='';x.gOpen=false;return o;}),[]);
eq('قايمة التقارير 3 بس',await app(x=>DO.apps.find(a=>a.id==='reports').menus.map(m=>m.l)),['التقارير','لوحة الأرقام','كل البيانات Excel']);
// شركة جديدة من غير أي بيانات: مفيش كارت ولا تبويب بيستخبى
eq('من غير بيانات: كل الكروت والتبويبات موجودة',await app(x=>{const d=x.data;x.data=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,Array.isArray(v)&&!['Settings','Warehouses','Cashboxes'].includes(k)?[]:v]));const r=[DO.models.report.rows(x).length,DO.reports.filter(t=>x.vwMay(t.act)).length];x.data=d;return r;}),[12,32]);

// ========== الفترات المقفلة ==========
await V.reports('الفترات المقفلة');eq('قبل أي إقفال: التبويب موجود وفاضي',[await app(x=>x.vw.act),await cards().count(),await p.locator('.o-empty:visible').count()],['periods',0,1]);
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 await A('saveInvoice',{Type:'شراء',Date:d(50),Warehouse_ID:'WH-MAIN',Party:'سيد',Paid:0,lines:[{Material_ID:T.cu,Qty:50,Unit_Price:290}]});await A('saveInvoice',{Type:'بيع',Date:d(48),Warehouse_ID:'WH-MAIN',Party:'ورشة النور',Paid:0,lines:[{Material_ID:T.cu,Qty:20,Unit_Price:340}]});await A('saveExpense',{Category:'نقل',Amount:700,Date:d(45)});await x.fetchData();});
const cl=await app(async x=>{const code=(await x.callApi('requestCode',{purpose:'close'})).code,t=new Date();t.setDate(t.getDate()-30);t.setHours(23,59,59);const r=await x.callApi('closePeriod',{code,cutoff:t.toISOString(),equityBase:x.closeEquityBase(x.dateKey(t))});await x.fetchData();return r.success||r.error;});eq('إقفال فترة',cl,true);
await V.reports('الفترات المقفلة');eq('كارت الفترة بأرقامها',[await cards().count(),await p.locator('.o-view .o-kpi:visible b').allTextContents(),await cards().first().locator('.o-card-l b').allTextContents(),await cards().first().locator('.o-card-v').textContent()],[1,['1','6,800','14,500','300'],['6,800','14,500','700'],'300 ج']);
await cards().first().locator('.o-card-t').click();await W(250);
eq('ملخص الفترة صفحة كاملة',[await app(x=>[x.vw.act,!!x.vw.rec]),await p.locator('.o-view .o-tabs button:visible').allTextContents(),await p.locator('.o-tabp tr',{hasText:'صافي الربح'}).last().innerText().then(s=>s.replace(/\s+/g,' ').trim())],[['periods',true],['الملخص','الأصناف'],'صافي الربح 300']);
await p.goBack();await W(200);await p.goBack();await W(200);

// ========== الصلاحيات ==========
await app(x=>{x.go('home');x.user.role='viewer';});await W(200);await V.reports();
eq('المشاهد: كل التقارير، ومفيش شاشات شغل',[await cards().count(),(await titles()).includes('أسعار اليوم')],[total,false]);
await V.reports('كشف الخلطات');eq('المشاهد: مفيش تصفية',await V.rec('خلطة').locator('[data-act]').evaluateAll(l=>l.map(b=>b.dataset.act)),['print','pdf']);
await V.reports('أعمار الديون');eq('المشاهد: مفيش قبض',(await V.rec('ورشة النور').locator('[data-act]').evaluateAll(l=>l.map(b=>b.dataset.act))).includes('pay'),false);
await V.reports('الشيكات');eq('المشاهد: مفيش شيك جديد ولا «اتصرف»',[await p.locator('.o-new:visible').count(),await p.locator('.o-view [data-act="ok"]:visible').count()],[0,0]);
await app(x=>{x.go('home');x.user.role='worker';x.data.limited=true;});await W(200);
eq('العامل: مفيش تطبيق تقارير، ولا بيتفتح',await app(x=>{const n=x.apps.some(a=>a.id==='reports');x.openRep('reports');x.openRep('ledtb');x.openRep('custprofit');return [n,x.scr];}),[false,'home']);
// اللي بيفتحه من تطبيقاته هو: كشوف حركته، من غير تكلفة ولا ربح ولا قيمة مخزون
await app(async x=>{x.user.role='admin';x.data.limited=false;await x.fetchData();const r=await x.callApi('addUser',{username:'ali',password:'ali1',role:'worker'});if(!r.success)throw new Error(r.error);await x.logout();});await W(400);
const login=async(u,w)=>{await p.fill('input[placeholder="اسم المستخدم"] >> visible=true',u);await p.fill('input[placeholder="كلمة المرور"] >> visible=true',w);await p.click('button:text-is("دخول")');await p.waitForFunction(()=>document.body._x_dataStack[0].isLoggedIn);await W(500);};
await login('ali','ali1');
eq('تقارير العامل',await app(x=>DO.reports.filter(r=>r.act&&DO.actions[r.act].rep&&x.vwMay(r.act)).map(r=>r.act)),['salesan','purchan','stocklines','itemmoves']);
const seen=[];for(const a of ['salesan','purchan','stocklines','itemmoves'])for(const ty of ['kanban','list','pivot','graph']){await app((x,a,ty)=>x.openAct(a,{type:ty}),a,ty);await W(90);const s=await p.locator('.o-view').innerText();if(/ربح|تكلفة|هامش|قيمة المخزون|خصومات/.test(s)||s.length<20)seen.push([a,ty,s.slice(0,80)]);}
eq('العامل مبيشوفش ربح ولا تكلفة في أي شكل عرض',seen,[]);
await app(x=>x.logout());await W(300);await login('admin','1234');

// باقي الشاشات حدودها زي ما هي
await app(x=>{x.go('home');x.openAct('materials',{type:'kanban'});});await p.locator('.o-view .o-card:visible').first().waitFor();
eq('حدود باقي الشاشات زي ما هي',(await edges()).slice(0,1).concat((await edges()).slice(2,3)),[false,'rgb(216, 218, 221)']);
eq('no errors',errs,[]);
console.log('\n'+ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
