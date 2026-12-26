// شاشات Odoo: بحث وفلاتر، فلتر مخصص، تجميع، ترتيب وأعمدة، مفضلة، محوري ورسم وتقويم، صفحة السجل، تحديد وحذف، وبحث سريع
const {chromium}=require('playwright');const fs=require('fs');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5304);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:900},acceptDownloads:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.text().slice(0,300))});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=t=>p.waitForTimeout(t||180),V=require('./helpers/view')(p),T=async l=>(await l.innerText()).replace(/[\s\u200e]+/g,' ').trim(),TT=async l=>(await l.allInnerTexts()).map(s=>s.replace(/[\s\u200e]+/g,' ').trim());
const col=async k=>{const i=(await TT(p.locator('.o-list thead th:visible'))).findIndex(t=>t===k);return p.locator('.o-list tr.r:visible').evaluateAll((l,i)=>l.map(r=>r.children[i].innerText.trim()),i);};
const S=p.locator('.o-sm-box'),search=async()=>{if(!await S.isVisible())await p.click('.o-sb-t');await S.waitFor();},opt=async l=>{await search();await S.locator('.o-fi:visible').filter({hasText:new RegExp('^\\s*'+l+'\\s*$')}).first().click();await W();},shut=async()=>{if(await S.isVisible())await p.click('.o-sb-t');await W(80);};
const facets=()=>TT(p.locator('.o-facet:visible b')),foot=()=>T(p.locator('.o-list tfoot'));
await p.goto('http://127.0.0.1:5304/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'السلام',pass:'1234',pass2:'1234'});await x.createOffline();});
await app(async x=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};
 const m={};for(const [n,c,b,s] of [['نحاس','معادن',300,350],['حديد','معادن',15,18],['ورق','ورق',5,8]])m[n]=(await A('saveMaterial',{Name:n,Unit:'كجم',Category:c,Buy_Price:b,Sell_Price:s})).id;
 await A('saveInvoice',{Type:'شراء',Party:'مورد',Paid:0,Date:'2025-01-01T09:00:00',lines:[{Material_ID:m['نحاس'],Qty:1000,Unit_Price:300},{Material_ID:m['حديد'],Qty:10000,Unit_Price:15},{Material_ID:m['ورق'],Qty:1000,Unit_Price:5}]});
 for(const [d,q,n,w,pr,pd] of [['2025-01-10','عميل أ','نحاس',100,350,35000],['2025-01-20','عميل ب','حديد',1000,18,8000],['2025-02-05','عميل أ','نحاس',50,360,0],['2025-02-15','عميل ج','ورق',500,8,4000]])await A('saveInvoice',{Type:'بيع',Party:q,Paid:pd,Date:d+'T10:00:00',lines:[{Material_ID:m[n],Qty:w,Unit_Price:pr}]});
 await A('addUser',{username:'mona',password:'4321',role:'viewer'});await x.fetchData();x.setPeriod('all');});

// ---------- فتح التطبيق من شاشة البداية، والقايمة ----------
await p.click('.o-apps-b');await p.locator('.o-app[data-app="sales"]').click();await W(300);
eq('list, newest first',[await T(p.locator('.o-bc .last:visible')),await V.count(),await col('العميل / المورد')],['فواتير البيع',4,['عميل ج','عميل أ','عميل ب','عميل أ']]);
eq('totals row',await foot(),'4 سجل 1.65 طن 75,000 47,000 28,000');
await p.locator('.o-list th[data-sort="Total"]').click();await W();const d1=await col('الإجمالي');await p.locator('.o-list th[data-sort="Total"]').click();await W();
eq('sort by total: down then up',[d1,await col('الإجمالي')],[['35,000','18,000','18,000','4,000'],['4,000','18,000','18,000','35,000']]);

// ---------- البحث والفلاتر ----------
await p.fill('#vwq','نحاس');await W(400);
eq('live search',[await V.count(),await facets()],[2,[]]);
await p.press('#vwq','Enter');await W();
eq('enter keeps it as a facet',[await V.count(),await facets(),await p.inputValue('#vwq')],[2,['نحاس'],'']);
await opt('عليها باقي');eq('and with a filter',[await V.count(),(await facets()).length],[1,2]);
await opt('مدفوعة');eq('same group = or',await V.count(),2);
await shut();await p.click('#vwq');await p.press('#vwq','Backspace');await W();
eq('backspace drops the last facet',[await facets(),await V.count()],[['مدفوعة أو عليها باقي'],4]);
await p.locator('.o-facet button').first().click();await W();eq('cleared',[await facets(),await V.count()],[[],4]);
// فلتر مخصص
await search();await S.locator('.o-fd:has-text("فلتر مخصص")').click();await S.locator('select[aria-label="الحقل"]').selectOption({label:'الإجمالي'});await W();
await S.locator('select[aria-label="الشرط"]').selectOption('<=');await S.locator('input[aria-label="القيمة"]').fill('18000');await S.locator('.o-cf button:has-text("طبّق")').click();await W();await shut();
eq('custom filter',[await V.count(),await facets()],[3,['الإجمالي لحد 18000']]);
await p.locator('.o-facet button').first().click();await W();

// ---------- الفترة ----------
await app(x=>{x.filter.from='2025-02-01';x.filter.to='2025-02-28';});await W();
eq('period limits the list and shows as a facet',[await V.count(),await foot(),(await facets()).length],[2,'2 سجل 0.55 طن 22,000 4,000 18,000',1]);
await opt('كل الفترات');await shut();eq('all periods',await V.count(),4);

// ---------- التجميع: مستويين بمجاميعهم ----------
await opt('العميل / المورد');await shut();
const G=()=>TT(p.locator('.o-list tr.o-g:visible'));
eq('grouped with totals',await G(),['عميل ج (1) 0.5 طن 4,000 4,000 0','عميل ب (1) 1 طن 18,000 8,000 10,000','عميل أ (2) 0.15 طن 53,000 35,000 18,000']);
eq('group rows are one line each',await p.locator('.o-list tr.o-g').evaluateAll(l=>l.every(e=>getComputedStyle(e).display==='table-row'&&e.offsetHeight<60)),true);
await p.locator('.o-list tr.o-g').filter({hasText:'عميل أ'}).click();await W();
eq('open a group',[await V.count(),await col('الإجمالي')],[2,['18,000','35,000']]);
await search();await S.locator('.o-fd').filter({hasText:'التاريخ'}).first().click();await S.locator('.o-fs button:visible').filter({hasText:'شهر'}).first().click();await W();await shut();
await p.locator('.o-list tr.o-g').filter({hasText:'عميل أ'}).click();await W();
eq('second level by month',(await G()).slice(2),['عميل أ (2) 0.15 طن 53,000 35,000 18,000','فبراير 2025 (1) 0.05 طن 18,000 0 18,000','يناير 2025 (1) 0.1 طن 35,000 35,000 0']);
await p.locator('.o-facet.g button').first().click();await W();
eq('ungrouped',[await V.count(),await p.locator('.o-list tr.o-g').count()],[4,0]);

// ---------- الأعمدة ----------
await p.locator('.o-list [data-cols]').first().click();await W();await p.locator('.o-cols .o-fi').filter({hasText:'مجمل الربح'}).click();await W();
eq('add a column',await col('مجمل الربح'),['1,500','3,000','3,000','5,000']);await p.keyboard.press('Escape');
await p.reload();await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0]&&document.body._x_dataStack[0].isLoggedIn);await W(500);
await app(x=>{x.setPeriod('all');x.openAct('sales');});await W(300);
eq('columns remembered',(await TT(p.locator('.o-list thead th:visible'))).includes('مجمل الربح'),true);
await p.locator('.o-list [data-cols]').first().click();await W();await p.locator('.o-cols .o-lnk').click();await W();await p.keyboard.press('Escape');await W(100);
eq('back to the default columns',(await TT(p.locator('.o-list thead th:visible'))).includes('مجمل الربح'),false);

// ---------- المفضلة ----------
await opt('عليها باقي');await opt('العميل / المورد');await search();await S.locator('input[aria-label="اسم البحث"]').fill('الآجل بالعميل');await S.locator('.o-cf input[type=checkbox]').check();await S.locator('.o-cf button:has-text("حفظ")').click();await W();
await app(x=>{x.openAct('purchases');});await W();await app(x=>{x.openLauncher();});await W();await p.locator('.o-app[data-app="sales"]').click();await W(300);
eq('default favourite opens with the app',[await app(x=>[x.vw.flt.due,x.vw.grp]),(await G()).length],[[true,['Party']],2]);
await search();await S.locator('.o-fx').click();await W();await shut();
eq('deleted',await app(x=>x.favs('sales').length),0);
await app(x=>x.openAct('sales'));await W();eq('plain again',await V.count(),4);

// ---------- المحوري ----------
await p.click('.o-sw [data-vt="pivot"]');await W(300);
const PV=()=>TT(p.locator('.o-view table tbody tr'));
eq('pivot: customers by month, sales and profit',await PV(),['الإجمالي 53,000 8,000 22,000 4,500 75,000 12,500','عميل أ 35,000 5,000 18,000 3,000 53,000 8,000','عميل ب 18,000 3,000 18,000 3,000','عميل ج 4,000 1,500 4,000 1,500']);
await p.locator('.o-tools button:has-text("المقاييس")').click();await p.locator('.o-tools .o-dd .o-fi:visible').filter({hasText:'مجمل الربح'}).click();await W();await p.keyboard.press('Escape');await W(80);
await p.locator('.o-tools button:has-text("اقلب")').click();await W();eq('one measure, flipped',await PV(),['الإجمالي 53,000 18,000 4,000 75,000','فبراير 2025 18,000 4,000 22,000','يناير 2025 35,000 18,000 53,000']);
const readX=async click=>{const [d]=await Promise.all([p.waitForEvent('download'),click()]);const b64=fs.readFileSync(await d.path()).toString('base64');return p.evaluate(b=>{const wb=XLSX.read(b,{type:'base64'}),o={};wb.SheetNames.forEach(n=>o[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:''}));return o;},b64);};
eq('pivot excel',Object.values(await readX(()=>p.locator('.o-tools button:has-text("Excel")').click()))[0].slice(3),[['التاريخ (شهر)','عميل أ','عميل ب','عميل ج','الإجمالي'],['فبراير 2025',18000,0,4000,22000],['يناير 2025',35000,18000,0,53000],['الإجمالي',53000,18000,4000,75000]]);

// ---------- الرسم ----------
await p.click('.o-sw [data-vt="graph"]');await W(400);
eq('two months',await p.locator('.o-view [data-bar]').count()>=2,true);
await p.locator('.o-tools button:has-text("الأرقام")').click();await W();eq('chart numbers',await TT(p.locator('.o-view table tbody tr')),['يناير 2025 53,000','فبراير 2025 22,000']);await p.locator('.o-tools button:has-text("الأرقام")').click();
await p.locator('.o-tools select[aria-label="حسب"]').selectOption({label:'العميل / المورد'});await W(300);await p.locator('.o-view [data-bar]').first().click();await W(300);
eq('a bar opens its records',[await app(x=>x.vw.type),await V.count(),await facets()],['list',2,['العميل / المورد: عميل أ']]);

// ---------- التقويم والكروت ----------
await app(x=>x.openAct('sales'));await W();await p.click('.o-sw [data-vt="calendar"]');await W(300);
await app(x=>{x.vw.cal='2025-02';});await W(300);eq('calendar events',(await TT(p.locator('.o-view .o-cal [data-k]'))).length,2);
await p.click('.o-sw [data-vt="kanban"]');await W(300);eq('cards',await V.count(),4);await p.click('.o-sw [data-vt="list"]');await W(200);
await app(x=>x.openAct('salesan',{type:'sheet'}));await W();eq('a view the screen does not have falls back to its own',await app(x=>[x.vwTypesOf(x.vwA).includes('sheet'),x.vw.type,x.vwTypesOf(x.vwA).includes(x.vw.type)]),[false,'graph',true]);await app(x=>x.openAct('sales'));await W();
await p.click('.o-gear > button');await W();eq('tools menu stays inside the screen',await p.locator('.o-gear .o-dd').evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth}),true);await p.click('.o-gear > button');await W(80);

// ---------- صفحة السجل ----------
await p.locator('.o-list tr.r:visible').first().click();await W(300);
eq('record page',[await T(p.locator('.o-form h1, .o-form h2').first()),await T(p.locator('.o-pager > span').first())],['فاتورة بيع — عميل ج','1 / 4']);
await p.locator('.o-pager button[aria-label="التالي"]').click();await W(250);eq('next record',await T(p.locator('.o-pager > span').first()),'2 / 4');
await p.keyboard.press('Alt+ArrowLeft');await W(250);eq('keyboard next',await T(p.locator('.o-pager > span').first()),'3 / 4');
await p.goBack();await W(300);eq('browser back returns to the list',[await app(x=>!!x.vwRec),await V.count()],[false,4]);

// ---------- صفحة السجل على الموبايل: مفيش حاجة برّه الشاشة، والاسم والرقم في سطر واحد ----------
await p.setViewportSize({width:390,height:844});await W();const wide=[],rows=[];
for(const a of ['sales','purchases','parties','materials']){await app((x,a)=>{x.openAct(a,{all:1});},a);await W(250);await app(x=>x.vwOpen(DO.last.rows[0].k));await W(250);
 for(let i=0,n=await p.locator('.o-tabs button').count()||1;i<n;i++){await app((x,i)=>{x.vw.tab=i;},i);await W(120);const r=await p.evaluate(()=>({w:document.documentElement.scrollWidth-innerWidth,l:[...document.querySelectorAll('.o-sub.stk tbody tr')].filter(t=>t.offsetParent&&t.querySelector('.nm')).map(t=>{const a=t.querySelector('.nm').getBoundingClientRect(),l=[...t.querySelectorAll('.ld')].filter(e=>e.offsetWidth);return l.length>0&&l.every(e=>e.getBoundingClientRect().top<a.bottom);})}));if(r.w>0)wide.push(a+i+':'+r.w);rows.push(...r.l);}}
eq('phone record pages fit the screen',[wide,rows.length>8,rows.every(Boolean)],[[],true,true]);
await p.setViewportSize({width:1366,height:900});await app(x=>{x.setPeriod('all');x.openAct('sales');});await W(300);

// ---------- تحديد وحذف ----------
await V.rec('عميل ب').locator('input[data-chk]').check();await V.rec('عميل ج').locator('input[data-chk]').check();await W();
eq('selection bar and totals of selected',[await T(p.locator('.o-selbar .o-facet')),await foot()],['2 محدد','2 محدد من 4 سجل 1.5 طن 22,000 12,000 10,000']);
await p.locator('.o-selbar .o-del').click();await W();await p.locator('div[x-show="confirmBox.show"] button.bg-rose-600').click();await W(900);
eq('bulk delete',[await V.count(),await app(x=>x.materials.find(m=>m.Name==='حديد').Stock)],[2,10000]);

// ---------- المراقب: يشوف من غير أوامر تعديل ----------
await app(x=>x.logout());await W(300);await p.fill('input[placeholder="اسم المستخدم"] >> visible=true','mona');await p.fill('input[placeholder="كلمة المرور"] >> visible=true','4321');await p.click('button:text-is("دخول")');await W(900);
await app(x=>{x.setPeriod('all');x.openAct('sales');});await W(300);
eq('viewer: no new, no delete',[await V.count(),await p.locator('.o-new').isVisible(),await V.items('عميل أ')],[2,false,['طباعة','PDF','واتساب']]);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
