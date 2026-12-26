// واجهة الكمبيوتر: قوايم بأعمدة بتترتب، صفحة السجل، البحث السريع، الفاتورة صفحة كاملة، والرجوع للكروت على الموبايل
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5197);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5197/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(async x=>{
  const cu=(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350})).id;
  const fe=(await x.callApi('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:20,Sell_Price:25})).id;
  await x.callApi('saveParty',{Name:'مصنع النصر',Kind:'عميل',Phone:'0100'});
  await x.callApi('saveParty',{Name:'سيد',Kind:'مورد',Phone:'0111'});
  await x.callApi('saveInvoice',{Type:'شراء',Party:'سيد',Paid:30000,lines:[{Material_ID:cu,Qty:500,Unit_Price:300},{Material_ID:fe,Qty:3000,Unit_Price:20}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع النصر',Paid:20000,lines:[{Material_ID:cu,Qty:200,Unit_Price:350}]});
  await x.fetchData();});
const V=require('./helpers/view')(p);
eq('desktop mode',await app(x=>x.deskW),true);
eq('starts on the apps screen',[await app(x=>x.launcher),await p.locator('.o-app:visible').count()>10],[true,true]);
eq('the review app',await p.locator('.o-app[data-app="board"]').innerText().then(s=>s.includes('المتابعة')),true);
await p.click('.o-app[data-app="board"]');await p.waitForTimeout(200);eq('it opens the quick entry and today numbers',[await app(x=>[x.launcher,x.scr,x.curApp.name]),await p.locator('.hm-act:visible').count()],[[false,'home','المتابعة'],4]);
eq('bottom bar hidden',await p.locator('nav.bottombar').isVisible(),false);
// الحركات: جدول
await app(x=>x.go('moves'));await p.waitForTimeout(300);
eq('app menus in the navbar',await p.locator('nav.o-menus .o-mi > button:visible').allTextContents().then(a=>a.map(s=>s.trim())),['الفواتير','العملاء','الأصناف والأسعار','التقارير']);
const rows=()=>p.locator('.o-view .o-list tr.r');
eq('invoice table rows',await rows().count(),2);
const partyOrder=async()=>(await rows().allTextContents()).map(t=>t.includes('سيد')?'سيد':'مصنع');
// أول ضغطة على عمود أرقام: الأكبر الأول، والتانية تعكس
await p.locator('.o-list th:has-text("الإجمالي")').first().click();await p.waitForTimeout(150);
eq('sort total desc',await partyOrder(),['سيد','مصنع']);
await p.locator('.o-list th:has-text("الإجمالي")').first().click();await p.waitForTimeout(150);
eq('sort total asc',await partyOrder(),['مصنع','سيد']);
await p.locator('.o-list th:has-text("الإجمالي")').first().click();await p.waitForTimeout(150);
eq('footer totals',await p.locator('.o-list tfoot').first().textContent().then(t=>t.includes('280,000')),true);
// الضغط على السطر بيفتح صفحة الفاتورة بأصنافها، والمسار بيرجّع للقايمة
await rows().first().click();await p.waitForTimeout(150);
eq('record page opens with lines',[await rows().count(),...await p.locator('.o-form').textContent().then(t=>['حديد','نحاس','سيد'].map(s=>t.includes(s)))],[0,true,true,true]);
eq('pager: record 1 of 2',(await p.locator('.o-pager:visible').innerText()).replace(/\s+/g,' ').trim(),'1 / 2');
await p.locator('.o-bc button:visible').last().click();await p.waitForTimeout(150);
eq('breadcrumb back to the list',await rows().count(),2);
// زر التعديل في الصف لا يفتح السجل ويفتح الفاتورة صفحة كاملة تحت الشريط
await rows().first().locator('.ib[title="تعديل"]').first().click();await p.waitForTimeout(300);
const box=await p.locator('.o-page:visible').first().boundingBox();
eq('invoice full page (fills the area under the navbar)',!!box&&box.x<=1&&box.y<=48&&box.y+box.height>=818&&box.width>1300,true);
eq('edit form loaded',await app(x=>[x.invModal.show,x.invForm.Party]),[true,'سيد']);
eq('record page not opened by the action',await app(x=>x.vw.rec),'');
await app(x=>x.go('stock'));await p.waitForTimeout(250);
eq('go() closes invoice',await app(x=>x.invModal.show),false);
// المخازن
const type=async t=>{await p.click('.o-sw button[data-vt="'+t+'"]');await p.waitForTimeout(150);};
await type('list');eq('materials table',[await rows().count(),await p.locator('.o-card:visible').count()],[2,0]);
await type('kanban');eq('materials as cards',[await rows().count(),await p.locator('.o-card:visible').count()],[0,2]);
// الحسابات + الفرز بالرصيد
await app(x=>x.go('parties'));await p.waitForTimeout(250);
await type('list');const pnames=async()=>(await p.locator('.o-view .o-list tr.r td:nth-child(2)').allTextContents()).map(s=>s.trim());
await p.locator('.o-list th:has-text("الاسم")').first().click();await p.waitForTimeout(100);
const asc=await pnames();eq('sort by name',asc.length===2&&asc[0].localeCompare(asc[1],'ar')<=0,true);
await p.locator('.o-list th:has-text("الاسم")').first().click();await p.waitForTimeout(100);
eq('sort by name reversed',await pnames(),asc.slice().reverse());
// البحث السريع (Ctrl+K)
const gs=p.locator('.gsearch input').first();
await p.keyboard.press('Control+k');await p.waitForTimeout(150);eq('ctrl+k opens the palette',await gs.isVisible(),true);
await gs.fill('نصر');await p.waitForTimeout(200);
eq('search groups',await p.locator('.gs-group:visible').allTextContents().then(a=>a.map(s=>s.trim())),['العملاء والموردين','الفواتير']);
await gs.fill('حديد');await p.waitForTimeout(200);
eq('search finds material',await p.locator('.gs-item:visible').first().textContent().then(t=>t.includes('حديد')),true);
await gs.fill('مصنع النصر');await p.waitForTimeout(200);
await p.locator('.gs-item:visible:has-text("فاتورة بيع")').first().click();await p.waitForTimeout(300);
eq('search → invoice page open',await app(x=>[x.currentTab,x.vw.act,x.vwCrumbs[x.vwCrumbs.length-1].l]),['moves','invoices','فاتورة بيع — مصنع النصر']);
eq('opened record visible',await p.locator('.o-form').textContent().then(t=>t.includes('نحاس')&&t.includes('70,000')),true);
await p.keyboard.press('Control+k');await p.waitForTimeout(150);await gs.fill('xyzxyz');await p.waitForTimeout(150);
eq('no results message',await p.locator('.gs-empty:visible').count(),1);
await gs.press('Escape');
// الموبايل: كروت بدلاً من الجداول
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(300);
eq('mobile mode',await app(x=>x.deskW),false);
await app(x=>x.go('moves'));await p.waitForTimeout(200);
eq('cards, no tables on mobile',[await p.locator('.o-list:visible').count(),await p.locator('.o-card:visible').count()],[0,2]);
eq('bottom bar visible',await p.locator('nav.bottombar').isVisible(),true);
// زرار البحث على الموبايل للعامل (المدير والمراقب مكانه «التسعير الذكي»)
await app(x=>{x.user.role='worker';});await p.waitForTimeout(150);
await p.locator('header .o-find').click();await gs.fill('سيد');await p.waitForTimeout(200);
eq('mobile search works',await p.locator('.gs-item:visible').count()>0,true);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
