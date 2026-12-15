// تجهيز الشركة: الكارت في الرئيسية، فلوس البداية (تقسيم على الشركاء)، بضاعة أول المدة، الحسابات القديمة، وإخفاء القايمة
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5194);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:400,height:850}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const wait=t=>p.waitForTimeout(t||300);
await p.goto('http://127.0.0.1:5194/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await wait(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});await wait(400);
const ids=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const fe=(await A('saveMaterial',{Name:'خردة حديد',Unit:'كجم',Buy_Price:16})).id;const al=(await A('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Buy_Price:80})).id;
 await A('saveWarehouse',{Name:'الكسارة',createCashbox:false});
 await A('savePartner',{Name:'هليل',Kind:'شريك',Share:50});await A('savePartner',{Name:'ابو أنس',Kind:'شريك',Share:50});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Date:'2026-11-22',lines:[{Material_ID:fe,Qty:200000,Unit_Price:16.5}]});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'المورد الكبير',Date:'2026-12-02',lines:[{Material_ID:fe,Qty:250000,Unit_Price:16}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Date:'2026-12-05',lines:[{Material_ID:fe,Qty:20000,Unit_Price:21}]});
 await A('saveWorker',{Name:'اشرف يوسف',Pay_Type:'شهري',Rate:10000});
 await x.fetchData();x.currentTab='home';
 return {fe,al,k:x.warehouses.find(w=>w.Name==='الكسارة').ID,cb:x.data.Cashboxes.find(c=>c.Warehouse_ID==='WH-MAIN').ID};});
await wait(600);

// ---------- الكارت والتنبيه ----------
await app(x=>x.revToggle(true));await p.waitForTimeout(150);
eq('card on home',await p.locator('button.su-home:visible').count(),1);
eq('card progress text',(await p.locator('button.su-home small').innerText()).trim(),'خلصت 5 من 10 · الخزنة بالسالب لحد ما تسجّل فلوس البداية');
eq('steps',await app(x=>x.setupSteps.map(s=>s.id+':'+(s.done?1:0))),['wh:1','mat:1','party:1','partners:1','workers:1','users:0','cash:0','stock:0','debts:0','assets:0']);
eq('dip found (lowest day, not today)',await app(x=>x.cashDips.map(d=>[d.c.Warehouse_ID,d.dip.v,d.dip.day])),[['WH-MAIN',-7300000,'2026-12-02']]);
eq('start = first operation day',await app(x=>x.setupStart),'2026-11-22');
const alertBtn=p.locator('.rev-row button:has-text("سجّل فلوس البداية")');
eq('cash alert links to setup',await alertBtn.count(),1);
await alertBtn.click();await wait(500);
eq('setup open on cash step',await app(x=>[x.setupW.show,x.setupW.open,x.setupCashF.cb]),[true,'cash',ids.cb]);
eq('partner rows',await p.locator('#su-cash .su-money:visible').count(),3);
eq('still short',(await p.locator('#su-cash .su-res').innerText()).trim(),'لسه ناقص 7,300,000 — الخزنة هتنزل تحت الصفر يوم 2/12');
await p.click('#su-cash button.su-split');await wait(200);
eq('split by share',await app(x=>x.setupCashF.rows.map(r=>[r.name,r.amt])),[['هليل',3650000],['ابو أنس',3650000]]);
eq('readable amount',(await p.locator('#su-cash .su-money small:visible').first().innerText()).trim(),'3.65 مليون');
eq('now balanced',(await p.locator('#su-cash .su-res').innerText()).trim(),'الخزنة مش هتنزل تحت الصفر — أقل رصيد 0 يوم 2/12');
// تاريخ بعد يوم النزول ← تحذير
await app(x=>{x.setupCashF.date='2026-12-03';});await wait(150);
eq('date after dip warns',await p.locator('#su-cash .wb-warn:visible').innerText().then(t=>t.trim()),'الخزنة نزلت تحت الصفر يوم 2/12 قبل التاريخ ده — خلّي التاريخ أقدم');
await app(x=>{x.setupCashF.date=x.setupStart;});await wait(150);
await p.click('#su-cash button.su-save');await wait(900);
eq('deposits saved in the dip cashbox on day one',await app(x=>x.data.PartnerTx.map(r=>[x.partnerName(r.Partner_ID),r.Type,r.Amount,r.Cashbox_ID,x.dateKey(r.Date),r.Notes])),
  [['هليل','إيداع',3650000,ids.cb,'2026-11-22','رأس مال البداية'],['ابو أنس','إيداع',3650000,ids.cb,'2026-11-22','رأس مال البداية']]);
eq('no more dips',await app(x=>x.cashDips.length),0);
eq('cash done, moved to next step',await app(x=>[x.setupSteps.find(s=>s.id==='cash').done,x.setupSteps.find(s=>s.id==='cash').sub,x.setupW.open]),[true,'هليل 3.65 مليون · ابو أنس 3.65 مليون','stock']);
eq('cash alert gone',await app(x=>x.revAlerts.some(a=>a.key.startsWith('cash'))),false);

// ---------- بضاعة كانت موجودة ----------
await app(x=>{x.setupStockF.wh=x.warehouses.find(w=>w.Name==='الكسارة').ID;});await wait(100);
const alRow=p.locator('#su-stock .su-gr').filter({hasText:'ألومنيوم'});
await alRow.locator('input').nth(0).fill('5000');await alRow.locator('input').nth(1).fill('80000');await wait(150);
eq('ton price warning',(await alRow.locator('.wbox').innerText()).includes('ده سعر الطن؟'),true);
await alRow.locator('button:has-text("قسّم على 1000")').click();await wait(150);
eq('price fixed',await app(x=>x.setupStockF.rows.find(r=>r.name==='ألومنيوم').cost),80);
eq('stock total',(await p.locator('#su-stock .su-res').innerText()).trim(),'1 صنف بقيمة 400,000 ج في الكسارة');
await p.click('#su-stock button.su-save');await wait(900);
eq('stock in warehouse',await app(x=>[x.stockIn(x.materials.find(m=>m.Name==='ألومنيوم').ID,x.warehouses.find(w=>w.Name==='الكسارة').ID),x.num(x.setting('Opening_Stock_Value',0))]),[5000,400000]);
eq('stock step done, stays open for another warehouse',await app(x=>[x.setupSteps.find(s=>s.id==='stock').sub,x.setupW.open,x.setupStockF.wh===x.warehouses.find(w=>w.Name==='الكسارة').ID]),['بقيمة 400,000 ج','stock',true]);
eq('recorded list',(await p.locator('#su-stock .su-rec .su-li b').innerText()).trim(),'ألومنيوم 5,000 كجم');
await p.click('#su-stock .su-rec button:has-text("شيل")');await wait(200);
eq('confirm text',(await p.locator('[x-show="confirmBox.show"] p').innerText()).trim(),'تشيل 5,000 كجم ألومنيوم من بضاعة أول المدة في الكسارة؟');
await p.click('[x-show="confirmBox.show"] button:has-text("شيل")');await wait(900);
eq('removed',await app(x=>[x.openingStockList.length,x.num(x.setting('Opening_Stock_Value',0))]),[0,0]);
await app(x=>x.setupFlag('stock'));await wait(300);

// ---------- حسابات قديمة ----------
eq('«مكانش فيه» moves to the next step',await app(x=>x.setupW.open),'debts');
eq('supplier defaults to «ليه علينا»',await app(x=>x.setupDebtF.parties.map(r=>[r.name,r.side])).then(l=>l.sort()),[['الصيني','عليه'],['المورد الكبير','له'],['طلبة','له']]);
const row=n=>p.locator('#su-debts .su-debt').filter({hasText:n});
await row('الصيني').locator('input').fill('120000');await row('طلبة').locator('input').fill('30000');
await row('اشرف يوسف').locator('input').fill('2000');await row('اشرف يوسف').locator('button:has-text("عليه (سلفة)")').click();await wait(150);
eq('debt summary',(await p.locator('#su-debts .su-res').innerText()).trim(),'لينا عند الناس 120,000 · علينا 30,000');
eq('save shows count',(await p.locator('#su-debts button.su-save').innerText()).trim(),'سجّل (3)');
await p.click('#su-debts button.su-save');await wait(900);
eq('openings saved',await app(x=>[x.data.Parties.find(r=>r.Name==='الصيني').Opening_Balance,x.data.Parties.find(r=>r.Name==='طلبة').Opening_Balance,x.data.Workers[0].Opening_Balance]),[120000,-30000,-2000]);
eq('party statement opening row',await app(x=>x.partyRows('الصيني')[0].desc),'رصيد سابق (افتتاحي)');
eq('debts done',await app(x=>x.setupSteps.find(s=>s.id==='debts').sub),'لينا 120,000 · علينا 30,000 · 1 عامل');

// ---------- المعدات + المستخدمين ----------
await app(x=>x.setupToggle('assets'));await wait(300);
await p.click('#su-assets button:has-text("حاجة كانت موجودة")');await wait(300);
eq('asset form as opening, dated day one',await app(x=>[x.faModal.show,x.faForm.Opening,x.faForm.Purchase_Date]),[true,true,'2026-11-22']);
await app(x=>{x.faModal.show=false;});
await p.click('#su-assets button:has-text("مفيش")');await wait(300);
eq('next undone step opens (users)',await app(x=>x.setupW.open),'users');
await p.click('#su-users button:has-text("أنا بس اللي بسجّل")');await wait(400);
eq('all done',await app(x=>[x.setupLeft,x.setupDoneCount,x.setupSteps.length]),[0,10,10]);
eq('done message',await p.locator('.su-end .su-res:visible').count(),1);
eq('capital summary',await app(x=>x.setupCapital),{rows:[['اللي حطه الشركاء',7300000],['لينا عند الناس − علينا',90000],['حسابات العمال',2000]],total:7392000});

// ---------- الإخفاء والإعدادات ----------
await app(x=>{x.setupW.show=false;});await wait(300);
eq('card hidden when all done',await p.locator('button.su-home:visible').count(),0);
await app(x=>x.go('settings'));await wait(300);
const entry=p.locator('button:has-text("تجهيز الشركة وأرصدة البداية")');
eq('settings entry',[await entry.isVisible(),(await entry.innerText()).includes('خلص')],[true,true]);
await entry.click();await wait(300);
eq('reopens from settings',await app(x=>[x.setupW.show,x.setupW.open]),[true,'']);
await app(x=>{x.setupW.show=false;});
// القايمة بترجع لو خطوة اتفتحت تاني (مثلاً شريك جديد بنسبة غلط) ولحد ما المدير يقفلها
await app(async x=>{const h=x.partners.find(p=>p.Name==='هليل');await x.callApi('savePartner',{ID:h.ID,Name:'هليل',Kind:'شريك',Share:40});await x.fetchData();x.go('home');});await wait(400);
eq('shares warning reopens step',await app(x=>{const s=x.setupSteps.find(s=>s.id==='partners');return [s.warn,s.done,x.setupCard];}),['مجموع النسب 90٪ مش 100٪',false,true]);
eq('card back on home',await p.locator('button.su-home:visible').count(),1);
await app(x=>x.openSetup());await wait(300);
await p.click('.su-end button:has-text("شيلها من الرئيسية")');await wait(400);
eq('closed flag',await app(x=>[!!x.setupState.closed,x.setupCard,x.setupW.show]),[true,false,false]);

// ---------- سجل المراجعة ----------
await app(x=>x.revEnsureAudit());await wait(300);
const logs=await app(x=>x.revFeed.list.filter(i=>i.sys).map(i=>i.text.replace(/<[^>]+>/g,'')));
eq('feed: opening stock',logs.some(t=>t==='سجّل بضاعة كانت موجودة في الكسارة: ألومنيوم 5,000 — 400,000 ج'),true);
eq('feed: opening stock removed',logs.some(t=>t==='شال من بضاعة أول المدة: ألومنيوم 5,000 من الكسارة'),true);
eq('feed: worker opening',logs.some(t=>t==='عدّل الحساب القديم لـاشرف يوسف: 0 ← -2,000'),true);

// ---------- المراقب ----------
await app(async x=>{await x.callApi('addUser',{username:'mona',password:'mona',role:'viewer'});await x.callApi('saveSetting',{key:'Setup',value:'{}'});x.logout();x.loginForm={username:'mona',password:'mona'};await x.login();x.go('home');});await wait(800);
eq('viewer: no card, no setup in settings',[await p.locator('button.su-home:visible').count(),await app(x=>x.setupCard)],[0,false]);
await app(x=>x.go('settings'));await wait(300);
eq('viewer: no settings entry',await p.locator('button:has-text("تجهيز الشركة وأرصدة البداية"):visible').count(),0);
eq('viewer cannot open',await app(x=>{x.openSetup('cash');return x.setupW.show;}),false);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
