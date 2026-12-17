// التسعير الذكي: التكلفة المتوسطة + نصيب المصروفات + الهامش، وشرح «ليه؟» وتطبيق السعر
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const SHOTS=process.env.SHOTS||'';
(async()=>{const srv=await require('./helpers/server')(5187);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5187/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'a',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const seed=await app(async x=>{const A=(a,d)=>x.callApi(a,d),R=[];
 const cu=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم',Sell_Price:110,Packages:[{Name:'شيكارة',Factor:50,Sell_Price:5400}]})).id;
 const fe=(await A('saveMaterial',{Name:'حديد',Unit:'كجم',Sell_Price:12})).id;
 const al=(await A('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Sell_Price:80})).id;
 await A('saveMaterial',{Name:'كرتون',Unit:'كجم'});
 const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 R.push(await A('saveInvoice',{Type:'شراء',Date:d(20),Warehouse_ID:'WH-MAIN',Party:'طلبة',Paid:0,Transport:{Mode:'fixed',Amount:500,In_Cost:true,Credit:true,Party:'ناقل'},lines:[{Material_ID:cu,Qty:100,Unit_Price:100}]}));
 R.push(await A('saveInvoice',{Type:'شراء',Date:d(10),Warehouse_ID:'WH-MAIN',Party:'سيد',Paid:0,lines:[{Material_ID:cu,Qty:100,Unit_Price:120},{Material_ID:fe,Qty:1000,Unit_Price:10},{Material_ID:al,Qty:100,Unit_Price:50}]}));
 R.push(await A('saveInvoice',{Type:'بيع',Date:d(5),Warehouse_ID:'WH-MAIN',Party:'حسن',Paid:0,lines:[{Material_ID:cu,Qty:50,Unit_Price:110},{Material_ID:fe,Qty:500,Unit_Price:12}]}));
 R.push(await A('saveExpense',{Date:d(3),Description:'كهربا',Amount:1000,Warehouse_ID:'WH-MAIN'}));
 await x.fetchData();return R.map(r=>r.success||r.error);});
eq('seed',seed,[true,true,true,true]);
eq('header: pricing shown, search icon hidden for admin',await p.evaluate(()=>[!!document.querySelector('.tb-price').offsetParent,[...document.querySelectorAll('.topbar button[title="بحث"]')].some(e=>e.offsetParent)]),[true,false]);
await p.click('.tb-price');await p.waitForTimeout(300);
eq('modal open',await app(x=>x.pricing.show),true);
const rows=()=>app(x=>Object.fromEntries(x.pricingAll.map(r=>[r.name,[r.st,x.round(r.cost,2),r.sug,r.cur]])));
eq('load rate = 1000 / 10625',await app(x=>[x.pricingLoad.opex,x.pricingLoad.cogs,x.round(x.pricingLoad.rate*100,2)]),[1000,10625,9.41]);
eq('rows',await rows(),{'ألومنيوم':['high',50,63,80],'حديد':['low',10,13,12],'كرتون':['none',0,0,0],'نحاس':['loss',112.5,142,110]});
eq('need filter list',await p.evaluate(()=>[...document.querySelectorAll('.pr-row .pr-name')].filter(e=>e.offsetParent).map(e=>e.textContent)),['حديد','نحاس']);
eq('loss badge',await p.evaluate(()=>[...document.querySelectorAll('.pr-warn')].filter(e=>e.offsetParent).map(e=>e.textContent)),['اتباع بخسارة 1 مرة (125 ج)']);
if(SHOTS)await p.screenshot({path:SHOTS+'/pricing-list.png'});
// ليه؟
await p.locator('.pr-row:has-text("نحاس") .pr-why').click();await p.waitForTimeout(300);
const why=await p.evaluate(()=>document.querySelector('.pr-whybox').innerText);
eq('why: title',why.includes('ليه 142 ج لـ نحاس؟'),true);
eq('why: purchases with transport',why.includes('105 (فيها نقل)')&&why.includes('سيد'),true);
eq('why: expense share',why.includes('كل 100 ج بضاعة بتتباع بتشيل 9.41 ج مصروفات'),true);
eq('why: loss sale listed',why.includes('حسن')&&why.includes('بيعات اتعملت تحت التكلفة'),true);
eq('why: pack per unit',why.includes('شيكارة (50)')&&why.includes('108'),true);
if(SHOTS)await p.screenshot({path:SHOTS+'/pricing-why.png'});
await p.click('.pr-whybox button:has-text("طبّق")');await p.waitForTimeout(200);
await p.click('text=أيوه، طبّق');await p.waitForTimeout(700);
eq('applied copper + pack scaled',await app(x=>{const m=x.materials.find(m=>m.Name==='نحاس');return [x.num(m.Sell_Price),x.packs(m)[0].Sell_Price,x.pricing.why];}),[142,6970.91,'']);
// تعديل يدوي للمقترح قبل التطبيق
await p.locator('.pr-row:has-text("حديد") .pr-in').fill('12.5');
await p.locator('.pr-row:has-text("حديد") .pr-ok').click();await p.click('text=أيوه، طبّق');await p.waitForTimeout(700);
eq('manual edit applied',await app(x=>x.num(x.materials.find(m=>m.Name==='حديد').Sell_Price)),12.5);
eq('still under target',await app(x=>x.pricingAll.find(r=>r.name==='حديد').st),'low');
// ارفع الكل
await p.click('.pr-all');await p.click('text=أيوه، ارفعها');await p.waitForTimeout(700);
eq('raise all',await app(x=>[x.num(x.materials.find(m=>m.Name==='حديد').Sell_Price),x.num(x.materials.find(m=>m.Name==='ألومنيوم').Sell_Price),x.pricingCounts.need]),[13,80,0]);
// الهامش وتحميل المصروفات بيتحفظوا للشركة
await p.locator('input[aria-label="الهامش المستهدف"]').fill('20');await p.locator('input[aria-label="الهامش المستهدف"]').dispatchEvent('change');await p.waitForTimeout(600);
eq('margin saved',await app(x=>[x.pricingCfg.margin,JSON.parse(x.setting('Pricing','{}')).margin,x.pricingAll.find(r=>r.name==='نحاس').sug]),[20,20,148]);
await p.locator('.pr-chk input').uncheck();await p.waitForTimeout(600);
eq('no expense load',await app(x=>[x.pricingCfg.load,x.pricingAll.find(r=>r.name==='نحاس').sug]),[false,135]);
await app(async x=>{await x.fetchData();});
eq('settings survive reload',await app(x=>[x.pricingCfg.margin,x.pricingCfg.load]),[20,false]);
await p.keyboard.press('Escape');await p.waitForTimeout(200);
eq('escape closes',await app(x=>x.pricing.show),false);
// مداخل تانية: التقارير وقائمة المخازن
await app(x=>x.go('reports'));await p.waitForTimeout(200);
await p.click('.rp-grid button:has-text("التسعير الذكي")');await p.waitForTimeout(200);
eq('from reports',await app(x=>x.pricing.show),true);
await app(x=>{x.pricing.show=false;x.go('stock');});await p.waitForTimeout(200);
await p.click('.toolbar .mob > button');await p.click('.rm-menu button:visible:has-text("التسعير الذكي")');await p.waitForTimeout(200);
eq('from stock menu',await app(x=>x.pricing.show),true);
await app(x=>{x.pricing.show=false;});
// المراقب: يشوف القائمة و«ليه؟» من غير تطبيق ولا تغيير الهامش
await app(x=>{x.user.role='viewer';});await p.waitForTimeout(200);
eq('viewer: pricing in header',await p.evaluate(()=>[!!document.querySelector('.tb-price').offsetParent,[...document.querySelectorAll('.topbar button[title="بحث"]')].some(e=>e.offsetParent)]),[true,false]);
await p.click('.tb-price');await app(x=>{x.pricing.filter='all';});await p.waitForTimeout(300);
eq('viewer: list, no apply',await p.evaluate(()=>{const v=s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent).length;return [v('.pr-row'),v('.pr-ok'),v('.pr-all'),v('.pr-ro'),document.querySelector('input[aria-label="الهامش المستهدف"]').disabled,document.querySelector('.pr-in').readOnly];}),[4,0,0,1,true,true]);
await p.locator('.pr-row:has-text("نحاس") .pr-why').click();await p.waitForTimeout(300);
eq('viewer: why opens, no apply',await p.evaluate(()=>[!!document.querySelector('.pr-whybox').offsetParent,[...document.querySelectorAll('.pr-whybox button')].filter(e=>e.offsetParent).map(e=>e.textContent.trim())]),[true,['','رجوع']]);
await app(x=>{x.pricingSet('margin',50);});await p.waitForTimeout(300);
eq('viewer cannot change margin',await app(x=>x.pricingCfg.margin),20);
await app(x=>{x.pricing.show=false;x.pricing.why='';});
// العامل: مفيش زرار والبحث راجع
await app(x=>{x.user.role='worker';});await p.waitForTimeout(200);
await p.waitForTimeout(200);
eq('worker: no pricing, search back',await p.evaluate(()=>[!!document.querySelector('.tb-price').offsetParent,[...document.querySelectorAll('.topbar button[title="بحث"]')].some(e=>e.offsetParent)]),[false,true]);
await app(x=>x.openPricing());eq('worker cannot open',await app(x=>x.pricing.show),false);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
