// نموذج الصنف: الوحدة اختيار، العبوات «اسم = كمية»، الجملة اللي بتشرح، تصليح «كجم170»، وتغيير وحدة صنف عليه حركات
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5191);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:400,height:850}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const wait=t=>p.waitForTimeout(t||300);
const txt=async s=>(await p.locator(s+':visible').first().innerText()).replace(/\s+/g,' ').trim();
await p.goto('http://127.0.0.1:5191/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await wait(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});await wait(400);
const ids=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const fe=(await A('saveMaterial',{Name:'خردة',Unit:'كجم',Buy_Price:16.5,Sell_Price:21})).id;const old=(await A('saveMaterial',{Name:'معادن',Unit:'كجم'})).id;
 // بيانات قديمة: وحدة مكتوب فيها رقم
 const e=KhordaLocal.engine(x.company.id);await e.ready;const sh=e.sheets.Materials,H=sh.rows[0];sh.rows.find(r=>r[H.indexOf('Name')]==='معادن')[H.indexOf('Unit')]='كجم170';sh.touch();e.api.reset();
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',lines:[{Material_ID:fe,Qty:20000,Unit_Price:16.5}]});
 await x.fetchData();x.currentTab='stock';return {fe,old};});
await wait(400);

// ---------- صنف جديد ----------
await app(x=>x.openMaterialModal());await wait(300);
eq('opens as sheet',[await p.locator('.mf:visible').count(),await txt('.mf .pm-head h3')],[1,'صنف جديد']);
eq('unit choices',await p.locator('.mf-units button').allInnerTexts(),['كيلو','طن','قطعة','وحدة تانية']);
eq('kg by default, ton ready',[await app(x=>x.matUnit),await p.locator('.mf-pr.ro:visible').count()],['كجم',1]);
await p.fill('#mf-name','خرده');await wait(100);
eq('near duplicate warns',await txt('.mf-body > .wbox'),'فيه صنف اسمه «خردة» — اتأكد إنه مش نفس الصنف');
await p.fill('#mf-name','خردة');await wait(100);
eq('same name blocks',[await txt('.mf-body > .wbox'),await app(x=>x.matIssues.filter(i=>i.lvl==='err').length)],['فيه صنف اسمه «خردة» — اختار اسم تاني',1]);
await p.fill('#mf-name','معادن مشكلة');
await p.click('.mf-packs .add-dash');await wait(100);
eq('package row focused',await p.evaluate(()=>document.activeElement.dataset.pk),'0');
await p.fill('.mf-pk input.n','170');await wait(100);
eq('package needs a name',await app(x=>x.matIss('pack',0).map(i=>i.t)),['اكتب اسم العبوة (شيكارة، كرتونة...)']);
await p.fill('[data-pk="0"]','شيكارة');
await p.fill('#mf-buy','30000');await p.fill('#mf-sell','35000');await wait(150);
eq('price hints',await p.locator('.mf-hint:visible').allInnerTexts(),['للطن = 30 للكيلو','للطن = 35 للكيلو']);
eq('summary',await txt('.mf .review-box .rv-t'),'معادن مشكلة المخزون بتاعه بيتحسب بالكيلو. تقدر تشتري وتبيع بالكيلو، بالشيكارة (170 كجم) أو بالطن. الشراء المعتاد 30,000 والبيع 35,000 للطن.');
// سعر الكيلو في خانة الطن
await p.fill('#mf-buy','30');await wait(100);
eq('kg price in ton box warns',await txt('.mf-body > .wbox.wb-warn'),'سعر الشراء 30 للطن — ده سعر الكيلو؟ أيوه، يبقى 30,000 للطن');
await p.click('.mf-body > .wbox button:has-text("أيوه")');await wait(100);
eq('fixed to per ton',await app(x=>x.num(x.matForm.Buy_Price)),30000);
// وحدة تانية
await p.click('.mf-units button:has-text("وحدة تانية")');await wait(100);
eq('other unit focused',await p.evaluate(()=>document.activeElement===document.querySelector('[x-ref="mfUx"]')),true);
await p.fill('[x-ref="mfUx"]','لتر5');await wait(100);
eq('digits in unit blocked',await app(x=>x.matIss('unit').map(i=>i.lvl+':'+i.t)),['err:الوحدة كلمة بس من غير أرقام — الرقم مكانه العبوات أو الكمية']);
await p.fill('[x-ref="mfUx"]','لتر');await wait(100);
eq('custom unit in summary',await txt('.mf .review-box .rv-t'),'معادن مشكلة المخزون بتاعه بيتحسب باللتر. تقدر تشتري وتبيع باللتر أو بالشيكارة (170 لتر). الشراء المعتاد 30,000 والبيع 35,000 لكل لتر.');
await p.click('.mf-units button:has-text("كيلو")');
// إعدادات تانية
await p.click('.mf .fold-h');await wait(100);
await p.fill('.mf .fold-b input[type=number] >> nth=1','0.5');await wait(100);
eq('more summary',await txt('.mf .fold-h small'),'حد أدنى 0.5 طن');
await p.click('.mf button.btn-save');await wait(700);
const saved=await app(x=>{const m=x.materials.find(m=>m.Name==='معادن مشكلة');return m?[m.Unit,x.num(m.Buy_Price),x.num(m.Sell_Price),x.num(m.Min_Stock),x.packs(m).map(p=>[p.Name,x.num(p.Factor)])]:null;});
eq('saved',saved,['كجم',30,35,500,[['شيكارة',170]]]);
eq('closed after save',await app(x=>x.matModal.show),false);

// ---------- خلطة للفرز ----------
await app(x=>x.openMaterialModal());await wait(200);
await p.fill('#mf-name','خلطة الكسارة');await p.click('.mf .fold-h');await wait(100);
eq('new item: no sorting flag (فرز حر)',await p.locator('.mf-chk:visible').count(),0);
await app(x=>{x.matForm.For_Sorting=true;});await wait(100);
eq('sorting mix: no sell price',await p.locator('#mf-sell:visible').count(),0);
eq('sorting summary',await txt('.mf .review-box .rv-t'),'خلطة الكسارة خلطة للفرز، المخزون بتاعه بيتحسب بالكيلو. بتشتريها بالكيلو أو بالطن. رصيدها = الكمية اللي لسه ما اتفرزتش، وبتستخلص منها أصناف.');
await app(x=>{x.matModal.show=false;});

// ---------- «كجم170» قديمة ----------
await app((x,a)=>x.openMaterialModal(x.materialById(a.old)),ids);await wait(300);
eq('legacy unit read as kg',[await app(x=>x.matForm.uk),await txt('.mf-body > .wbox.wb-warn')],['كجم','الوحدة كانت مكتوبة «كجم170» — بقت «كجم». لو 170 ده وزن عبوة (شيكارة مثلاً) ضيفها تحت. + عبوة 170 كجم']);
eq('empty prices instead of 0',await app(x=>[x.matForm.Buy_Price,x.matForm.Sell_Price]),['','']);
await p.click('.mf-body > .wbox button:has-text("+ عبوة 170 كجم")');await wait(150);
eq('package added and focused',[await app(x=>x.matForm.Packages.map(p=>[p.Name,p.Factor])),await p.evaluate(()=>document.activeElement.dataset.pk)],[[['',170]],'0']);
eq('suggestion gone',await p.locator('.mf-body > .wbox button:has-text("+ عبوة")').isVisible(),false);
await p.fill('[data-pk="0"]','شيكارة');
await p.click('.mf button.btn-save');await wait(700);
eq('legacy fixed',await app((x,a)=>{const m=x.materialById(a.old);return [m.Unit,x.packs(m).map(p=>[p.Name,x.num(p.Factor)])];},ids),['كجم',[['شيكارة',170]]]);

// ---------- تغيير وحدة صنف عليه حركات ----------
await app((x,a)=>x.openMaterialModal(x.materialById(a.fe)),ids);await wait(300);
eq('existing prices shown',await app(x=>[x.matForm.Buy_Price,x.matForm.Sell_Price]),[16500,21000]);
await p.click('.mf-units button:has-text("طن")');await wait(100);
eq('unit change warns',await txt('.mf-body > .wbox.wb-err p'),'الصنف ليه رصيد وحركات متسجلة بالكيلو — تغيير الوحدة مش بيحوّل الكميات (100 كجم هتبقى 100 طن)');
await p.click('.mf button.btn-save');await wait(300);
eq('save blocked',[await app(x=>x.matModal.show),await app(x=>x.toast.message)],[true,'الصنف ليه رصيد وحركات متسجلة بالكيلو — تغيير الوحدة مش بيحوّل الكميات (100 كجم هتبقى 100 طن)']);
await p.click('.mf-body .ack-row');await wait(100);
eq('confirmed turns to warning',await app(x=>x.matIss('unit').map(i=>i.lvl)),['warn']);
await p.click('.mf button.btn-save');await wait(700);
eq('unit changed',await app((x,a)=>x.materialById(a.fe).Unit,ids),'طن');
await app((x,a)=>x.openMaterialModal(x.materialById(a.fe)),ids);await wait(200);
await p.click('.mf-units button:has-text("كيلو")');await p.click('.mf-body .ack-row');await p.click('.mf button.btn-save');await wait(700);
eq('changed back',await app((x,a)=>x.materialById(a.fe).Unit,ids),'كجم');
// العبوة «طن» لصنف بالكيلو
await app((x,a)=>{x.openMaterialModal(x.materialById(a.fe));x.matForm.Packages.push({Name:'طن',Factor:1000});},ids);await wait(150);
eq('ton package not needed',await app(x=>x.matIss('pack',0).map(i=>i.t)),['الطن موجود جاهز (1000 كجم) — مش محتاج تضيفه']);
await app(x=>{x.matModal.show=false;});

eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
