// حساب المراقب: يرى كل الحسابات والتقارير والأرباح، ولا تظهر له أي أزرار إضافة أو تعديل أو حذف
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5198);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5198/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(async x=>{
  const cu=(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350})).id;
  await x.callApi('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,lines:[{Material_ID:cu,Qty:500,Unit_Price:300}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:200,Unit_Price:350}]});
  await x.callApi('addUser',{username:'mona',password:'mona',role:'viewer'});
  await x.fetchData();});
// نموذج المستخدم يعرض المراقب
await app(x=>{x.go('settings');x.openUserModal();x.userForm.role='viewer';});await p.waitForTimeout(200);
eq('user form: viewer option & hint',await p.locator('option[value="viewer"]').count()>0&&await p.locator('text=المراقب يرى كل الحسابات').isVisible(),true);
await app(x=>{x.userModal.show=false;});
await app(async x=>{x.logout();x.loginForm={username:'mona',password:'mona'};await x.login();});await p.waitForTimeout(700);
eq('viewer logged in',await app(x=>[x.isLoggedIn,x.user.role,x.isViewer,x.seeAll,x.canWrite,x.isAdmin]),[true,'viewer',true,true,false,false]);
eq('role label',await p.locator('aside .side-sub').last().textContent().then(t=>t.trim()),'مراقب');
eq('no new button / quick actions',[await p.locator('header .btn-add').isVisible(),await app(x=>x.quickActions.length),await p.locator('.side-quick:visible').count()],[false,0,0]);
eq('reports tab',await app(x=>x.menuTabs.some(t=>t.id==='reports')),true);
await app(x=>x.go('home'));await p.waitForTimeout(250);
eq('home: profits visible, shortcuts hidden',[await p.locator('main .kpi-big:visible').count()>0,await p.locator('main .shortcut:visible').count()],[true,0]);
eq('profit computed',await app(x=>x.profitStats('','','').grossProfit!==undefined||x.stats!==undefined),true);
await app(x=>x.go('moves'));await p.waitForTimeout(250);
eq('moves: no toolbar, export buttons only',[await p.locator('div[x-show="currentTab === \'moves\'"] .toolbar').count(),await p.locator('div[x-show="currentTab === \'moves\'"] button.mini:visible').allTextContents().then(a=>a.map(s=>s.trim()))],[0,['Excel','واتساب']]);
eq('moves: rows visible, no edit/delete',[await p.locator('main table.dtable:visible tr.r').count(),await p.locator('main .ib[title="تعديل"]:visible, main .ib.del:visible').count()],[2,0]);
await app(x=>x.go('stock'));await p.waitForTimeout(250);
eq('stock: cost & value columns',await p.locator('main th:visible',{hasText:'متوسط التكلفة'}).count(),1);
eq('stock: no write buttons',await p.locator('main .toolbar .tbtn:visible').allTextContents().then(a=>a.map(s=>s.trim()).filter(s=>/^(صنف|نقل|هالك|جرد|لوحة)/.test(s))),[]);
eq('stock: no row actions except history',await p.locator('main table.dtable:visible .ib:visible').evaluateAll(els=>[...new Set(els.map(e=>e.title))]),['سجل الأسعار']);
await app(x=>x.go('parties'));await p.waitForTimeout(250);
eq('parties: balances, no add/pay/edit',[await p.locator('main th:visible',{hasText:'الرصيد'}).count(),await p.locator('main .tbtn-ok:visible').count(),await p.locator('main .ib[title="سداد"]:visible, main .ib[title="تعديل"]:visible').count()],[1,0,0]);
await app(x=>x.go('cash'));await p.waitForTimeout(250);
eq('cash: total visible, no transfer',[await p.locator('main .kpi-big:visible').count(),await p.locator('main button:visible',{hasText:'تحويل بين الخزائن'}).count()],[1,0]);
await app(x=>x.go('reports'));await p.waitForTimeout(400);
eq('reports open',await app(x=>x.currentTab),'reports');
await app(x=>x.go('settings'));await p.waitForTimeout(250);
eq('settings: viewer panel, no users/backup',[await p.locator('text=حساب مراقب').isVisible(),await p.locator('text=المستخدمين والصلاحيات').isVisible()],[true,false]);
// حتى لو فُتحت نافذة بالكود، الخادم يرفض
const r=await app(x=>x.callApi('saveParty',{Name:'x'}));
eq('server refuses write',r.error,'حساب المراقب للعرض فقط ولا يمكنه تعديل البيانات');
eq('audit allowed',await app(x=>x.callApi('getAudit',{limit:5}).then(r=>r.success)),true);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
