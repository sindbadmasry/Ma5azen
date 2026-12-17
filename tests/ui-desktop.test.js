// واجهة الكمبيوتر: جداول قابلة للفرز، فتح الصف، البحث العام، الفاتورة صفحة كاملة، والرجوع للكروت على الموبايل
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
eq('desktop mode',await app(x=>x.deskW),true);
eq('sidebar visible',await p.locator('aside.side').isVisible(),true);
eq('bottom bar hidden',await p.locator('nav.bottombar').isVisible(),false);
// الحركات: جدول
await app(x=>x.go('moves'));await p.waitForTimeout(300);
const rows=()=>p.locator('main table.dtable:visible >> nth=0').locator('tr.r');
eq('invoice table rows',await rows().count(),2);
const partyOrder=async()=>(await rows().allTextContents()).map(t=>t.includes('سيد')?'سيد':'مصنع');
await p.locator('th:has-text("الإجمالي")').first().click();await p.waitForTimeout(150);
eq('sort total asc',await partyOrder(),['مصنع','سيد']);
await p.locator('th:has-text("الإجمالي")').first().click();await p.waitForTimeout(150);
eq('sort total desc',await partyOrder(),['سيد','مصنع']);
eq('detail hidden',await p.locator('tr.det:visible').count(),0);
await rows().first().click();await p.waitForTimeout(150);
eq('detail opens with lines',await p.locator('tr.det:visible').textContent().then(t=>t.includes('حديد')&&t.includes('نحاس')),true);
eq('footer totals',await p.locator('.dt-foot').first().textContent().then(t=>t.includes('280,000')),true);
// زر التعديل في الصف لا يفتح التفاصيل ويفتح الفاتورة صفحة كاملة
await rows().first().click();await p.waitForTimeout(100);
await rows().first().locator('.ib[title="تعديل"], .ib:has(.fa-pen)').first().click();await p.waitForTimeout(300);
const box=await p.locator('.page-modal:visible').first().boundingBox();
eq('invoice full page (fills main area)',!!box&&box.x<=1&&box.height>=810&&box.width>1000,true);
eq('edit form loaded',await app(x=>[x.invModal.show,x.invForm.Party]),[true,'سيد']);
eq('detail not toggled by action',await p.locator('tr.det:visible').count(),0);
await app(x=>x.go('stock'));await p.waitForTimeout(250);
eq('go() closes invoice',await app(x=>x.invModal.show),false);
// المخازن
eq('materials table',await p.locator('main table.dtable:visible tbody tr').count(),2);
eq('material cards hidden',await p.locator('main .kpi + div [x-text="m.Name"]:visible').count(),0);
// الحسابات + الفرز بالرصيد
await app(x=>x.go('parties'));await p.waitForTimeout(250);
const pnames=async()=>(await p.locator('main table.dtable:visible tbody tr td:first-child').allTextContents()).map(s=>s.trim());
await p.locator('th:has-text("الاسم")').first().click();await p.waitForTimeout(100);
const asc=await pnames();eq('sort by name',asc.length===2&&asc[0].localeCompare(asc[1],'ar')<=0,true);
await p.locator('th:has-text("الاسم")').first().click();await p.waitForTimeout(100);
eq('sort by name reversed',await pnames(),asc.slice().reverse());
// البحث العام
const gs=p.locator('.gsearch input').first();
await gs.fill('نصر');await p.waitForTimeout(200);
eq('search groups',await p.locator('.gs-group:visible').allTextContents().then(a=>a.map(s=>s.trim())),['العملاء والموردين','الفواتير']);
await gs.fill('حديد');await p.waitForTimeout(200);
eq('search finds material',await p.locator('.gs-item:visible').first().textContent().then(t=>t.includes('حديد')),true);
await gs.fill('مصنع النصر');await p.waitForTimeout(200);
await p.locator('.gs-item:visible:has-text("فاتورة بيع")').first().click();await p.waitForTimeout(300);
eq('search → invoice row open',await app(x=>[x.currentTab,x.txFilter,!!x.openRow]),['moves','بيع',true]);
eq('opened row visible',await p.locator('tr.det:visible').count(),1);
await gs.fill('xyzxyz');await p.waitForTimeout(150);
eq('no results message',await p.locator('.gs-empty:visible').count(),1);
await gs.press('Escape');
// الموبايل: كروت بدلاً من الجداول
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(300);
eq('mobile mode',await app(x=>x.deskW),false);
eq('no tables on mobile',await p.locator('main table.dtable:visible').count(),0);
eq('bottom bar visible',await p.locator('nav.bottombar').isVisible(),true);
// زرار البحث على الموبايل للعامل (المدير والمراقب مكانه «التسعير الذكي»)
await app(x=>{x.user.role='worker';});await p.waitForTimeout(150);
await p.locator('header button[title="بحث"]').click();await p.locator('#gsm').fill('سيد');await p.waitForTimeout(200);
eq('mobile search works',await p.locator('.gs-item:visible').count()>0,true);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
