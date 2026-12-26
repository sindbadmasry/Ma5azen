// التنقل الجديد: شريط سفلي بـ4 أماكن + ➕، الحسابات المجمعة، الرئيسية للي بيسجّل، مركز التقارير، قائمة ⋯
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5189);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=ms=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:5189/index.html');await W(800);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});await W(400);
await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const m=(await A('saveMaterial',{Name:'خردة',Unit:'كجم',Buy_Price:16.5,Sell_Price:21})).id;
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Paid:0,lines:[{Material_ID:m,Qty:20000,Unit_Price:16.5}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:0,lines:[{Material_ID:m,Qty:5000,Unit_Price:0}],Zero_OK:1});
 await A('saveExpense',{Description:'نقل',Category:'نقل',Amount:2400,Warehouse_ID:'WH-MAIN'});
 await A('saveWorker',{Name:'جعفر',Pay_Type:'شهري',Rate:6000});
 await A('savePartner',{Name:'اشرف',Kind:'شريك',Share:50});
 await A('addUser',{username:'ali',password:'ali',role:'worker'});
 await A('addUser',{username:'mona',password:'mona',role:'viewer'});
 await x.fetchData();x.go('home');});
await W(400);

// الشريط السفلي
eq('bottom bar: 4 places + plus',await p.locator('nav.bottombar button:visible').allTextContents().then(t=>t.map(s=>s.trim())),['الرئيسية','الحركات','','المخازن','الحسابات']);
eq('header new button hidden on phone',await p.locator('header .btn-add').isVisible(),false);

// ➕
await p.click('.nb-plus');await W(250);
eq('plus sheet groups (admin)',await p.locator('.ps-gh > span').allTextContents(),['فواتير','فلوس','مخزون','عمال','شركاء']);
eq('plus has notebook & inventory count',[await p.locator('.ps-it:has-text("من الدفتر")').count(),await p.locator('.ps-it:has-text("جرد")').count()],[1,1]);
await p.click('.ps-it:has-text("قبض من عميل")');await W(250);
eq('plus item opens form and closes sheet',await app(x=>[x.plusOpen,x.payModal?x.payModal.show:null,x.payForm&&x.payForm.Type]),[false,true,'قبض']);
await app(x=>{x.payModal.show=false;});

// سلفة عامل من غير ما تختار العامل الأول
await p.click('.nb-plus');await p.click('.ps-it:has-text("سلفة عامل")');await W(250);
eq('worker picker shown',await p.locator('select:has(option:text-is("— اختار العامل —"))').isVisible(),true);
await app(x=>{x.wtxForm.Amount=500;});await app(x=>x.saveWtx());await W(200);
eq('no worker -> error, not saved',await app(x=>[x.wtxModal.show,x.toast.message,(x.data.WorkerTx||[]).length]),[true,'اختار العامل',0]);
await p.selectOption('select:has(option:text-is("— اختار العامل —"))',{label:'جعفر'});await W(100);
await app(x=>x.saveWtx());await W(400);
eq('advance saved for picked worker',await app(x=>[x.wtxModal.show,(x.data.WorkerTx||[]).map(t=>[x.workerName(t.Worker_ID),t.Type,Number(t.Amount)])]),[false,[['جعفر','سلفة',500]]]);

// شريك من ➕
await p.click('.nb-plus');await p.click('.ps-it:has-text("إيداع شريك")');await W(250);
eq('partner picker',await app(x=>[x.ptxModal.show,x.ptxForm.pick,x.ptxForm.Partner_ID,x.ptxForm.Type]),[true,true,'','إيداع']);
eq('partner option listed',await p.locator('option',{hasText:'اشرف'}).count()>0,true);
await app(x=>{x.ptxModal.show=false;});

// الحسابات المجمعة
await p.click('nav.bottombar >> text=الحسابات');await W(200);
eq('accounts opens parties first',await app(x=>[x.currentTab,x.inAcc]),['parties',true]);
eq('hub chips',await p.locator('.acc-hub button').allTextContents().then(t=>t.map(s=>s.trim())),['عملاء وموردين','خزائن وشركاء','العمال']);
eq('accounts tab active',await p.locator('nav.bottombar button.active').textContent().then(s=>s.trim()),'الحسابات');
await p.click('.acc-hub >> text=خزائن وشركاء');await W(150);
await p.click('nav.bottombar >> text=المخازن');await W(150);
eq('hub hidden outside accounts',await p.locator('.acc-hub').isVisible(),false);
await p.click('nav.bottombar >> text=الحسابات');await W(150);
eq('accounts remembers last section',await app(x=>x.currentTab),'cash');
await p.click('.acc-hub >> text=عملاء وموردين');await W(150);

// قائمة ⋯
const V=require('./helpers/view')(p);
eq('party cards with ⋮',[await V.count(),await p.locator('.o-card [data-keb]:visible').count()],[2,2]);
eq('⋮ menu items',await V.items('طلبة'),['كشف حساب','سداد / تحصيل','إرسال الكشف واتساب','جرد التعاملات','تحويل لحساب تاني','شيك','شطب / خصم','تعديل البيانات','حذف']);
eq('escape closes the menu',await p.locator('.o-rowpop:visible').count(),0);

// الرئيسية
await app(x=>x.go('home'));await W(200);
eq('today numbers',await app(x=>{const t=x.homeToday;return [t.buy,t.buyN,t.buyKg,t.sell,t.sellN,t.exp,t.expN];}),[330000,1,20000,0,1,2400,1]);
eq('today tons text',await app(x=>x.homeTons(x.homeToday.buyKg)),'20 طن');
eq('recent: mine, newest first',await app(x=>{const t=x.homeRecent.map(r=>r.t);return [t[0],t.slice().sort()];}),['سلفة · جعفر',['بيع · الصيني','سلفة · جعفر','شراء · طلبة','مصروف · نقل']]);
eq('zero price tagged',await app(x=>x.homeRecent.find(r=>r.t==='بيع · الصيني').zero),true);
eq('sync ok',await app(x=>x.syncState),{cls:'ok',text:'محفوظ على الجهاز'});
eq('4 big actions',await p.locator('.hm-act b').allTextContents(),['شراء','بيع','مصروف','سلفة عامل']);
eq('period stats moved off home',await p.locator('main .kpi-net:visible').count(),0);
await app(x=>{x.queue.push({ref:'r1',action:'saveExpense',data:{},label:'مصروف كهربا (300 ج)',at:new Date().toISOString()});});await W(150);
eq('queued item on top',await app(x=>[x.homeRecent[0].wait,x.homeRecent[0].t,x.syncState.cls]),[true,'مصروف كهربا (300 ج)','wait']);
eq('queued row shows tag',await p.locator('.hm-row.wait .tag-wait').isVisible(),true);
await app(x=>{x.queue.splice(0);});
await p.click('.hm-tgrid button:has-text("شراء")');await W(200);
eq('today buy -> purchases of today',[await app(x=>[x.currentTab,x.vw.act,x.filter.from===x.today()]),await V.count()],[['moves','purchases',true],1]);

// مركز التقارير
await app(x=>x.go('reports'));await W(250);
eq('reports: period stats here',await p.locator('main .kpi-net:visible').count(),1);
const all=()=>p.locator('button:visible').filter({hasText:/^\s*كل البيانات\s*$/}).count();
eq('reports: everything to Excel',await all(),1);
eq('home tab active on the numbers board',await p.locator('nav.bottombar button.active').textContent().then(s=>s.trim()),'الرئيسية');
await p.locator('.rp-scr .o-swm > button').click();await p.locator('.rp-scr .o-swm .o-dd button:visible',{hasText:'كروت'}).click();await W(300);
eq('reports: ready list',await p.locator('.o-view .o-card-t:visible').allTextContents(),['المراجع الذكي','ميزانية المصروفات','سجل التعديلات','تحليل المبيعات','ربحية العملاء','التسعير الذكي','الخصومات','سجل الأسعار','أسعار اليوم','تحليل المشتريات','تقييم الموردين','المخزون بالمخزن','شراء وبيع كل صنف','حركة الأصناف','الفرز ونواتجه','كشف حساب','أعمار الديون','الشيكات','المصروفات بالبنود','الربح حسب المخزن','ميزان المراجعة','قائمة الدخل','التدفقات النقدية','الميزانية','دفتر اليومية','سطور القيود','حركة رأس المال','تقرير الشركاء','توزيع الأرباح','مركز الشركة','سجل الحضور','السلف والرواتب']);
eq('reports cards: Excel of everything too',await all(),1);
await p.locator('.o-view .o-card:visible',{has:p.locator('b',{hasText:/^حركة رأس المال$/})}).click();await W(300);
eq('capital report opens',await app(x=>[x.vw.act,x.nav.length]),['capital',2]);
await p.goBack();await W(250);eq('back to the reports',await app(x=>[x.vw.act,x.vw.type]),['reports','kanban']);
eq('home tab active on reports',await p.locator('nav.bottombar button.active').textContent().then(s=>s.trim()),'الرئيسية');

// كارت المراجعة: مقفول، بيتفتح ويتقفل بالضغط، وبيفتكر
await app(x=>x.go('home'));await W(200);
eq('review card closed by default',[await p.locator('.rv-card').isVisible(),await p.locator('.rv-body').isVisible()],[true,false]);
eq('summary badges',await p.locator('.rv-sum em:visible').allTextContents().then(t=>t.some(s=>s.includes('محتاج انتباه'))&&t.some(s=>s.includes('حركات جديدة'))),true);
await p.click('.rv-head');await W(150);
eq('opens on click',[await p.locator('.rv-body').isVisible(),await p.locator('.rev-kpi:visible').count()>=3],[true,true]);
await app(x=>x.go('stock'));await app(x=>x.go('home'));await W(150);
eq('stays open',await p.locator('.rv-body').isVisible(),true);
await p.click('.rv-head');await W(150);
eq('closes on click',await p.locator('.rv-body').isVisible(),false);
eq('remembered on device',await app(x=>{x.revToggle(true);x.revCard=false;x.revCardLoad();const v=x.revCard;x.revToggle(false);return v;}),true);
eq('greeting above card',await p.evaluate(()=>{const a=document.querySelector('.hm-top'),b=document.querySelector('.rv-card');return !!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);}),true);

// الموظف: من غير شركاء ولا جرد ولا حافز
await app(async x=>{x.logout();x.loginForm={username:'ali',password:'ali'};await x.login();});await W(600);
eq('login lands on the apps screen',await app(x=>[x.launcher,x.atHome]),[true,true]);
await p.click('.o-app[data-app="board"]');await W(150);await p.click('nav.bottombar >> text=الرئيسية');await W(150);eq('bottom home opens the apps screen',await app(x=>[x.launcher,x.atHome]),[true,true]);
eq('home stays highlighted on the apps screen',await p.locator('nav.bottombar button.active').textContent().then(s=>s.trim()),'الرئيسية');
await p.click('.o-app[data-app="board"]');await W(150);eq('the review app opens the home page',await app(x=>[x.launcher,x.scr,x.curApp.name]),[false,'home','المراجعة']);
await p.click('.nb-plus');await W(200);
eq('worker plus groups',await p.locator('.ps-gh > span').allTextContents(),['فواتير','فلوس','مخزون','عمال']);
eq('worker: no inventory / bonus',[await p.locator('.ps-it:has-text("جرد")').count(),await p.locator('.ps-it:has-text("حافز")').count()],[0,0]);
await app(x=>{x.plusOpen=false;});
eq('worker home: actions & recent',[await p.locator('.hm-act').count(),await app(x=>x.homeRecent.length)],[4,0]);
eq('worker empty recent hint',await p.locator('text=لسه ما سجلتش حاجة').isVisible(),true);

// المراقب: مفيش ➕ ولا زراير تسجيل
await app(async x=>{x.logout();x.loginForm={username:'mona',password:'mona'};await x.login();});await W(600);await p.click('.o-app[data-app="board"]');await W(150);
eq('viewer: no plus, 4 places',await p.locator('nav.bottombar button:visible').count(),4);
eq('viewer: no actions on home',[await p.locator('.hm-act:visible').count(),await p.locator('.bk-home:visible').count()],[0,0]);
eq('viewer: today card',await p.locator('.hm-today').isVisible(),true);

// الكمبيوتر
await p.setViewportSize({width:1366,height:900});
await app(async x=>{x.logout();x.loginForm={username:'admin',password:'1234'};await x.login();});await W(600);
eq('desktop: header new button opens sheet',await p.locator('header .btn-add').isVisible(),true);
await p.click('header .btn-add');await W(200);
eq('desktop sheet open',await p.locator('.plus-sheet').isVisible(),true);
await p.keyboard.press('Escape');await W(150);
eq('escape closes',await app(x=>x.plusOpen),false);
// Alt+S: حفظ النافذة المفتوحة، ومن غيرها مفيش حاجة بتحصل، ومايدوسش على زرار مش «حفظ»
await app(x=>x.openPartyModal());await W(200);await p.locator('.o-dlg:visible input').first().fill('عميل بالاختصار');await p.keyboard.press('Alt+KeyS');await W(700);
eq('alt+S saves the open window',await app(x=>[x.openForms.length,x.data.Parties.some(r=>r.Name==='عميل بالاختصار')]),[0,true]);
await app(x=>x.openPayroll());await W(250);const wn=await app(x=>x.data.WorkerTx.length);await p.keyboard.press('Alt+KeyS');await W(300);
eq('alt+S never pays salaries',await app(x=>[x.payroll.show,x.data.WorkerTx.length,x.confirmBox.show]),[true,wn,false]);await app(x=>x.closeForms());await W(100);
await app(x=>x.go('exp'));await W(150);
eq('desktop: workers app menus instead of the hub',[await p.locator('.acc-hub').isVisible(),await p.locator('nav.o-menus .o-mi > button:visible').allTextContents().then(t=>t.map(s=>s.trim()))],[false,['العمال','الحضور','السلف والرواتب','كشف الرواتب']]);

// المصروفات جوه الحركات
await p.setViewportSize({width:390,height:844});await W(200);
await app(x=>{x.setAll();x.go('home');});await W(200);
await p.click('.hm-tgrid button:has-text("مصروفات")');await W(250);
eq('today expenses -> expenses',await app(x=>[x.currentTab,x.vw.act]),['moves','expenses']);
eq('expense list with «new»',[await V.count(),await p.locator('.o-new > button').isVisible()],[1,true]);
await p.fill('#vwq','مش موجود');await W(300);
eq('search filters expenses',[await V.count(),await p.locator('.o-empty:visible').innerText().then(t=>t.includes('مفيش نتايج'))],[0,true]);
await p.fill('#vwq','');await W(300);eq('search cleared',await V.count(),1);
await app(x=>{x.expFilter.cat='نقل';x.txFilter='exp';x.go('moves');});await W(150);
eq('category facet',[await p.locator('.o-facet:visible').allInnerTexts().then(t=>t.map(s=>s.trim())),await V.count()],[['النهارده','البند: نقل'],1]);
await p.locator('.o-facet:visible button').last().click();await W(150);eq('facet removed',[await p.locator('.o-facet:visible').allInnerTexts().then(t=>t.map(s=>s.trim())),await V.count()],[['النهارده'],1]);
await app(x=>x.go('exp'));await W(150);
eq('workers screen has workers only',[await app(x=>x.vw.act),await V.texts().then(t=>t.length===1&&t[0].includes('جعفر'))],['workers',true]);

// المخازن: أدوات في ⋯ وقايمة لكل صنف
await app(x=>x.go('stock'));await W(200);
eq('stock: main buttons',await p.locator('.o-bar button:visible').allTextContents().then(t=>t.map(s=>s.trim())),['نقل','أسعار اليوم']);
await p.click('.o-gear > button');await W(150);
eq('stock tools menu',await p.locator('.o-gear .o-dd button:visible').allTextContents().then(t=>t.map(s=>s.trim())),['هالك','جرد','كشف جرد للطباعة','كشف جرد PDF','المخزون Excel (بالمخازن والعبوات)','التسعير الذكي','Excel','طباعة القايمة','PDF']);
await p.click('.o-gear > button');await W(100);
eq('item menu',await V.items('خردة'),['شراء','بيع','نقل لمخزن تاني','هالك','فرز الصنف','إضافة مخزون (من غير توريد)','جرد الصنف','سجل الأسعار','تعديل الصنف','حذف']);
await V.act('خردة','جرد الصنف');await W(250);
eq('inventory opens for item',await app(x=>[x.moveModal.show,x.moveForm.Type,x.materialById(x.moveForm.Material_ID).Name]),[true,'جرد','خردة']);
await app(x=>{x.moveModal.show=false;});

// الإعدادات: مجموعات
await app(x=>x.go('settings'));await W(200);
eq('settings groups',await p.locator('.st-gh:visible').allTextContents(),['الشركة','حسابي والجهاز ده','الضرايب','الأمان','البيانات والنسخ']);
eq('users folded',await p.locator('main button:has-text("إضافة مستخدم"):visible').count(),0);
await p.click('.st-row:has-text("المستخدمين والصلاحيات")');await W(150);
eq('users unfold',await p.locator('main button:has-text("إضافة مستخدم"):visible').count(),1);
eq('backup button direct',await p.locator('main button:has-text("نسخة احتياطية على الجهاز"):visible').count(),1);
eq('version shown',await p.locator('.st-foot').innerText().then(t=>t.includes('الإصدار')),true);

eq('no page errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
