// سجّل من الدفتر: سطور بتاخد من اللي فوقها، تنبيهات قبل الحفظ، حفظ الجاهز بس، مصاريف، وحفظ السطور على الجهاز
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5192);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:400,height:850}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const wait=t=>p.waitForTimeout(t||300);
const put=async(i,f,v)=>{await p.fill(`[data-bk="${i}-${f}"]`,v);};
const view=()=>app(x=>x.bookView.map(v=>({party:v.party,mat:v.matName,qty:v.qty,price:v.shown,total:v.total,state:v.state,iss:v.issues.map(i=>i.t)})));
await p.goto('http://127.0.0.1:5192/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await wait(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});
await app(x=>{x.priceTon=false;}); // الاختبار ده بأسعار الكيلو (الافتراضي بقى طن)
await wait(400);
const ids=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const fe=(await A('saveMaterial',{Name:'خردة',Unit:'كجم',Buy_Price:16})).id;const ra=(await A('saveMaterial',{Name:'رايش',Unit:'كجم',Buy_Price:9})).id;
 const cu=(await A('saveMaterial',{Name:'نحاس احمر',Unit:'كجم',Buy_Price:300})).id;
 await A('saveWarehouse',{Name:'الكسارة',createCashbox:false});
 const d5=x.dateKey(new Date(Date.now()-5*864e5)),d1=x.dateKey(new Date(Date.now()-864e5));
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Date:d5,lines:[{Material_ID:fe,Qty:20000,Unit_Price:16.5}]});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'ابو زياد',Date:d5,lines:[{Material_ID:ra,Qty:5000,Unit_Price:9}]});
 await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Date:d5,lines:[{Material_ID:fe,Qty:5000,Unit_Price:21}]});
 await A('saveExpense',{Category:'بنزين',Description:'',Amount:200,Date:d1});
 await x.fetchData();x.currentTab='home';
 return {fe,ra,cu,d5,d1,today:x.today(),cb:x.whCashbox('WH-MAIN')};});
await wait(500);

// ---------- الدخول ----------
eq('home button',await p.locator('button.bk-home:visible').count(),1);
eq('first quick action',await app(x=>x.quickActions[0].label),'سجّل من الدفتر');
await p.click('button.bk-home');await wait(400);
eq('sheet open on purchases, today',await app(x=>[x.book.show,x.book.type,x.book.date,x.book.wh,x.book.pay,x.book.src]),[true,'شراء',ids.today,'WH-MAIN','cash','CB:'+ids.cb]);
eq('one empty row',await app(x=>x.bookList.length),1);
eq('date bar today',(await p.locator('.bk-date small').innerText()).trim(),'النهارده — ثابت لكل السطور');
await p.click('.bk-date .arr >> nth=0');await wait(150);
eq('arrow goes back a day',await app(x=>x.book.date),ids.d1);
eq('date bar says not today',(await p.locator('.bk-date small').innerText()).trim(),'امبارح — مش النهارده، ثابت لكل السطور');
await p.click('.bk-date .arr >> nth=1');await wait(150);
eq('next arrow off on today',await p.evaluate(()=>document.querySelectorAll('.bk-date .arr')[1].classList.contains('off')),true);
await app(x=>x.bookShift(1));
eq('cannot go past today',await app(x=>x.book.date),ids.today);
await app(x=>x.bookShift(-1));

// ---------- سطور زي الدفتر ----------
await put(0,'party','طلبة');await put(0,'mat','خردة');await put(0,'qty','36400');await put(0,'price','16.5');
eq('new row appears',await app(x=>x.bookList.length),2);
await put(1,'qty','31500');await put(2,'qty','30500');await put(3,'qty','39,900');await put(4,'qty','٣٨٩٠٠');
let v=await view();
eq('row 2 takes name, item and price from above',[v[1].party,v[1].mat,v[1].price,v[1].total,v[1].state],['طلبة','خردة',16.5,519750,'ready']);
eq('comma and arabic digits',[v[3].qty,v[4].qty,v[4].total],[39900,38900,641850]);
eq('ghost placeholders',await p.evaluate(()=>['party','mat','price'].map(f=>document.querySelector('[data-bk="2-'+f+'"]').placeholder)),['طلبة','خردة','16.5']);
await p.dispatchEvent('[data-bk="4-qty"]','change');
eq('arabic digits normalized on leave',await app(x=>x.bookList[4].qty),'38900');
eq('summary',[await app(x=>x.bookReadyText),await app(x=>x.bookSum)],['5 فواتير جاهزة',{n:5,amt:2923800,qty:'177.2 طن'}]);
eq('footer',(await p.locator('.bk-fs').innerText()).replace(/\s+/g,' ').trim(),'5 فواتير جاهزة 177.2 طن · 2,923,800 ج');
eq('save label',(await p.locator('.bk-foot .btn-save').innerText()).trim(),'حفظ الـ 5 فواتير');

// Enter: الوزن ← وزن السطر اللي بعده
await p.focus('[data-bk="1-qty"]');await p.keyboard.press('Enter');await wait(120);
eq('enter jumps to next weight',await p.evaluate(()=>document.activeElement.dataset.bk),'2-qty');
await p.focus('[data-bk="0-party"]');await p.keyboard.press('Enter');await wait(120);
eq('enter on name goes to item',await p.evaluate(()=>document.activeElement.dataset.bk),'0-mat');

// سعر بصفر زيادة + صنف مش موجود
await put(5,'party','ابو زياد');await put(5,'mat','رايش');await put(5,'qty','41000');await put(5,'price','90');
await put(6,'party','حمدي');await put(6,'mat','نحاس');await put(6,'qty','350');
await put(7,'qty','200');
v=await view();
eq('price 10x flagged',[v[5].state,v[5].iss],['bad',['السعر 90 للكيلو أكبر 10 مرات من آخر سعر (9)']]);
eq('unknown item flagged',[v[6].state,v[6].iss],['bad',['مفيش صنف اسمه «نحاس»']]);
eq('inherited unknown item says so',v[7].iss,['مفيش صنف اسمه «نحاس» (من السطر اللي فوق)']);
eq('row below inherits the bad item',[v[7].party,v[7].mat,v[7].state],['حمدي','نحاس','bad']);
eq('bad count in footer',(await p.locator('.bk-badn').innerText()).trim(),'3 محتاجين مراجعة');
eq('fix buttons',await p.locator('.bk-iss button.mini-use:visible').allInnerTexts(),['قصدك 9؟','قصدك نحاس احمر؟']);
eq('price cell red',await p.evaluate(()=>document.querySelector('[data-bk="5-price"]').classList.contains('c-err')),true);
await p.click('.bk-iss button:has-text("قصدك 9؟")');await wait(150);
v=await view();
eq('fixed price',[v[5].price,v[5].total,v[5].state],[9,369000,'ready']);

// سعر صفر يحتاج «متأكد»
await app(x=>{x.bookList[3].price='0';x.bookTouch(3);});await wait(100);
v=await view();
eq('zero price needs ack',[v[3].state,v[3].iss[0]],['bad','السعر صفر — البضاعة هتدخل ببلاش']);
eq('row below keeps the zero (same item)',v[4].price,0);
eq('ack box shown',await p.locator('.bk-ack:visible').count(),2);
await p.locator('.bk-ack:visible >> nth=0').click();await wait(100);
eq('acked row ready',await app(x=>x.bookView[3].state),'ready');
await app(x=>{x.bookList[3].price='';x.bookTouch(3);});await wait(100);
eq('back to inherited price',await app(x=>[x.bookView[3].price,x.bookView[3].state,x.bookList[3].ack]),[16.5,'ready',false]);

// السعر للطن: الأسعار المكتوبة بتتحول
await p.click('.wc-seg button:has-text("بالطن")');await wait(150);
eq('ton converts typed prices',await app(x=>[x.book.ton,x.bookList[0].price,x.bookList[5].price,x.bookView[1].shown,x.bookView[1].total]),[true,'16500','9000',16500,519750]);
eq('ton header',(await p.locator('.bk-hd span >> nth=4').innerText()).trim(),'سعر طن');
await p.click('.wc-seg button >> nth=0');await wait(150);
eq('back to kg',await app(x=>[x.book.ton,x.bookList[0].price,x.bookList[5].price]),[false,'16.5','9']);


// ---------- الحفظ: الجاهز بس ----------
const before=await app(x=>x.transactions.length);
await p.click('.bk-foot .btn-save');await wait(1500);
eq('saved message',await app(x=>x.book.saved),'اتسجل 6 فواتير شراء — 3,292,800 ج');
eq('6 invoices added',await app(x=>x.transactions.length)-before,6);
eq('invoices saved right',await app((x,a)=>x.transactions.filter(t=>x.dateKey(t.Date)===a.d1).map(t=>[t.Party,t.Material_Name,t.Qty,t.Unit_Price,t.Paid,t.Cashbox_ID]).sort((p,q)=>p[2]-q[2]),ids),
 [['طلبة','خردة',30500,16.5,503250,ids.cb],['طلبة','خردة',31500,16.5,519750,ids.cb],['طلبة','خردة',36400,16.5,600600,ids.cb],['طلبة','خردة',38900,16.5,641850,ids.cb],['طلبة','خردة',39900,16.5,658350,ids.cb],['ابو زياد','رايش',41000,9,369000,ids.cb]]);
eq('bad rows stay with their real values',await app(x=>x.bookList.map(r=>[r.party,r.mat,r.qty])),[['حمدي','نحاس','350'],['حمدي','نحاس','200'],['','','']]);
eq('saved banner',(await p.locator('.saved-msg:visible').innerText()).trim(),'اتسجل 6 فواتير شراء — 3,292,800 ج');
eq('context remembered',await app(x=>[x.workDate,x.defaultWh||x.workWh]),[ids.d1,'WH-MAIN']);
// متسجلة قبل كده
await app(x=>{x.bookList[0].mat='نحاس احمر';x.bookList[1].mat='نحاس احمر';x.bookList[0].price='300';x.bookTouch(0);x.bookTouch(1);});
await put(2,'party','طلبة');await put(2,'mat','خردة');await put(2,'qty','36400');await put(2,'price','16.5');
v=await view();
eq('duplicate of saved invoice',[v[2].state,v[2].iss],['bad',['فيه فاتورة بنفس الاسم والصنف والوزن متسجلة في اليوم ده — مش بتسجلها مرتين؟']]);
await app(x=>{x.bookList.splice(2,1);x.bookTouch(1);});
eq('two copper rows ready',await app(x=>x.bookView.map(v=>v.state)),['ready','ready','empty']);
await p.click('.bk-foot .btn-save');await wait(1200);
eq('saved copper',await app(x=>x.book.saved),'اتسجل 2 فواتير شراء — 165,000 ج');
eq('next row carries last saved',await app(x=>{const v=x.bookView[0];return [x.bookList.length,v.party,v.matName,v.shown,v.state];}),[1,'حمدي','نحاس احمر',300,'empty']);
eq('carry ghosts visible',await p.evaluate(()=>['party','mat','price'].map(f=>document.querySelector('[data-bk="0-'+f+'"]').placeholder)),['حمدي','نحاس احمر','300']);

// ---------- البيع: المتاح في المخزن ----------
await p.click('.bk-types button:has-text("بيع")');await wait(200);
eq('sale tab',await app(x=>[x.book.type,x.book.src,x.bookView.length]),['بيع','CB:'+ids.cb,1]);
// آجل: لازم اسم العميل
await p.selectOption('.bk-ctx select >> nth=1','credit');await wait(100);
eq('credit dims cashbox',await p.locator('.bk-ctx .wc.dim').count(),1);
await put(0,'mat','خردة');await put(0,'qty','1000');await put(0,'price','21');
v=await view();
eq('credit needs a name',[v[0].state,v[0].iss],['bad',['اكتب اسم العميل — الفاتورة آجل']]);
eq('name placeholder in credit',await p.evaluate(()=>document.querySelector('[data-bk="0-party"]').placeholder),'الاسم');
await p.selectOption('.bk-ctx select >> nth=1','cash');await wait(100);
eq('cash: no name is fine',await app(x=>[x.bookView[0].state,x.bookView[0].party]),['ready','']);
await put(0,'party','الصيني');await put(0,'mat','خردة');await put(0,'qty','100000');await put(0,'price','21');
await put(1,'qty','100000');
v=await view();
eq('first sale fits',v[0].state,'ready');
eq('second exceeds stock',[v[1].state,v[1].iss],['bad',['المتاح من خردة في المخزن الرئيسي 92.2 طن بس (بعد السطور اللي فوق)','نفس السطر 1 (نفس الاسم والصنف والوزن)']]);
await put(1,'qty','5000');await put(1,'price','15');
v=await view();
eq('below cost warns but ready',[v[1].state,v[1].iss],['ready',['أقل من التكلفة (16.5) — خسارة 7,500 ج']]);
eq('warn row marked',await p.evaluate(()=>document.querySelectorAll('.bk-r')[1].classList.contains('has-w')),true);
eq('purchase tab badge hidden when empty',await p.locator('.bk-types button:has-text("شراء") em:visible').count(),0);

// ---------- الحفظ على الجهاز ----------
await app(x=>{x.book.show=false;x.book.rows={'شراء':[],'بيع':[],'مصروف':[]};});
await app(x=>x.openBook());await wait(300);
eq('unsaved rows restored',await app(x=>[x.book.type,x.book.date,x.bookList.filter(r=>x.bookTyped(r)).map(r=>[r.party,r.mat,r.qty,r.price])]),['بيع',ids.d1,[['الصيني','خردة','100000','21'],['','','5000','15']]]);
// قفل وفيه سطور
await p.click('.book-sheet .inv-x');await wait(200);
eq('close asks',(await p.locator('[x-show="confirmBox.show"] p').first().innerText()).trim(),'فيه 2 سطور لسه ما اتحفظتش — هتفضل موجودة لما تفتح الدفتر تاني على الجهاز ده. تقفل؟');
await p.click('[x-show="confirmBox.show"] button:has-text("اقفل")');await wait(200);
eq('closed',await app(x=>x.book.show),false);
await app(x=>x.openBook('بيع'));await wait(300);
// النت قطع: السطور تستنى على الجهاز
await app(x=>{x._co=x.company;x.company=Object.assign({},x.company,{mode:'cloud-test'});x._ca=x.callApi;x.callApi=async()=>({success:false,offline:true,error:'مفيش نت'});});
await p.click('.bk-foot .btn-save');await wait(600);
eq('queued while offline',await app(x=>[x.queue.length,x.queue.map(q=>q.action+':'+q.label)]),[2,['saveInvoice:فاتورة بيع - الصيني (2,100,000 ج)','saveInvoice:فاتورة بيع - الصيني (75,000 ج)']]);
eq('queued message',await app(x=>x.book.saved),'اتسجل 2 فواتير بيع — 2,175,000 ج (محفوظ على الجهاز لحد ما النت يرجع)');
await app(x=>{x.callApi=x._ca;x.company=x._co;x.queue=[];x.saveQueue();});

// ---------- المصاريف ----------
await p.click('.bk-types button:has-text("مصروف")');await wait(200);
eq('expense context: money source only',await p.locator('.bk-ctx .wc:visible').count(),1);
await put(0,'cat','بنزين');await put(0,'amt','200');
await put(1,'cat','أكل');await put(1,'desc','فطار العمال');await put(1,'amt','150');
await put(2,'cat','صيانة');await put(2,'desc','1500');
v=await view();
eq('expense dup same day',[v[0].state,v[0].iss],['bad',['فيه مصروف بنزين بنفس المبلغ متسجل في نفس اليوم — مش بتسجله مرتين؟']]);
eq('number in details',[v[2].state,v[2].iss],['bad',['اكتب المبلغ','البيان رقم بس — المبلغ ليه خانته']]);
await put(2,'desc','');await put(2,'amt','1,500');
await p.locator('.bk-ack:visible >> nth=0').click();await wait(100);
eq('expense summary',[await app(x=>x.bookReadyText),await app(x=>x.bookSum.amt)],['3 مصاريف جاهزة',1850]);
eq('expense button',(await p.locator('.bk-foot .btn-save').innerText()).trim(),'حفظ الـ 3 مصاريف');
const eb=await app(x=>(x.data.Expenses||[]).length);
await p.click('.bk-foot .btn-save');await wait(1200);
eq('expenses saved',await app((x,a)=>(x.data.Expenses||[]).filter(e=>x.dateKey(e.Date)===a.d1).map(e=>[e.Category,e.Description,e.Amount,e.Cashbox_ID]).sort((p,q)=>p[2]-q[2]),ids),[['أكل','فطار العمال',150,ids.cb],['بنزين','بنزين',200,'CB-GENERAL'],['بنزين','بنزين',200,ids.cb],['صيانة','صيانة',1500,ids.cb]]);
eq('3 new expenses',await app(x=>(x.data.Expenses||[]).length)-eb,3);
eq('expense saved text',await app(x=>x.book.saved),'اتسجل 3 مصاريف — 1,850 ج');

// ---------- التاريخ ----------
await app(x=>{x.book.date=x.dateKey(new Date(Date.now()+864e5));});await wait(100);
eq('future date blocks',(await p.locator('.bk-body > .wbox:visible').innerText()).trim(),'التاريخ في المستقبل — اختار اليوم الصح');
await app(x=>{x.book.date=x.dateKey(new Date(Date.now()-20*864e5));});await wait(100);
eq('old date warns',(await p.locator('.bk-body > .wbox:visible').innerText()).trim(),'التاريخ من 20 يوم — اتأكد إنه اليوم اللي في الدفتر');
await app(x=>{x.book.show=false;});

// ---------- المراقب ----------
await app(x=>{x._u=x.user;x.user=Object.assign({},x.user,{role:'viewer'});x.openBook();});await wait(150);
eq('viewer cannot open',[await app(x=>x.book.show),await app(x=>x.quickActions.length),await p.locator('button.bk-home:visible').count()],[false,0,0]);
await app(x=>{x.user=x._u;});

eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1);});
