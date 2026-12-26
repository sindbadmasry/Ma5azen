// إدخال الفواتير: السعر الصفر، سعر الطن، حفظ واللي بعده، سياق الشغل الثابت، وتأكيد العمليات المكررة
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5194);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:400,height:850}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5194/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'الرائد',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(x=>{x.priceTon=false;}); // الاختبار ده بأسعار الكيلو (الافتراضي بقى طن)

const ids=await app(async x=>{const m=await x.callApi('saveMaterial',{Name:'خردة',Unit:'كجم',Buy_Price:0,Sell_Price:0});const w=await x.callApi('saveWarehouse',{Name:'الكسارة'});await x.fetchData();return {m:m.id,w:x.warehouses.find(v=>v.Name==='الكسارة').ID};});
const im=p.locator('div[x-show="invModal.show"]'),L=()=>im.locator('div.line-card').first(),nums=()=>L().locator('input[type=number]:visible');
const today=await app(x=>x.today()),yday=await app(x=>{const d=new Date();d.setDate(d.getDate()-1);return x.dateKey(d);});

// ---------- 1) شراء: السعر فاضي مش صفر، والمخزن والتاريخ في شريط السياق
await app(x=>x.openInvoice('شراء'));await p.waitForTimeout(200);
await L().locator('select').first().selectOption(ids.m);
eq('no zero prefill',await app(x=>x.invForm.lines[0].Unit_Price),'');
eq('context: main warehouse + today',await app(x=>[x.invForm.Warehouse_ID,x.invForm.Date]),['WH-MAIN',today]);
await im.locator('.wctx select').first().selectOption(ids.w);
await im.locator('.wctx input[type=date]').fill(yday);
await p.fill('#inv-party','طلبة');
await nums().nth(0).fill('20000');await nums().nth(1).fill('16.5');await p.waitForTimeout(100);
eq('date chip warns',await im.locator('.wctx .date-note:visible').count(),1);
eq('review sentence',await im.locator('.review-box').textContent().then(t=>['20 طن خردة','طلبة','الكسارة','330,000 ج','امبارح'].map(s=>t.includes(s))),[true,true,true,true,true]);
await im.locator('button:has-text("حفظ واللي بعده")').click();await p.waitForTimeout(500);
eq('saved purchase',await app(x=>x.invoices.map(i=>[i.Type,i.Party,i.Total,x.txWh(i),x.dateKey(i.Date)])),[['شراء','طلبة',330000,ids.w,yday]]);
// ---------- 2) حفظ واللي بعده: نفس المخزن والتاريخ والصنف والسعر، والاسم والوزن فاضيين
eq('next invoice keeps context',await app(x=>{const f=x.invForm,l=f.lines[0];return [x.invModal.show,f.ID,f.Warehouse_ID,f.Date,f.Party,l.Material_ID,Number(l.Unit_Price),l.Qty];}),[true,'',ids.w,yday,'',ids.m,16.5,'']);
eq('saved message + recent party chip',await app(x=>[x.invForm.savedMsg.includes('20 طن خردة من طلبة'),x.invRecentParties[0]]),[true,'طلبة']);
eq('party input focused',await p.evaluate(()=>document.activeElement&&document.activeElement.id),'inv-party');
await im.locator('button.pchip:has-text("طلبة")').click();await nums().nth(0).fill('20000');await p.waitForTimeout(100);
eq('duplicate invoice flagged',await app(x=>x.invIssues.map(w=>[w.lvl,w.ack])),[['err',true]]);
eq('save blocked until ack',await app(async x=>{await x.saveInvoice();return x.invoices.length;}),1);
await im.locator('label.ack-row input').check();
eq('ack accepted',await app(x=>x.invAcked),true);
await im.locator('button:has-text("حفظ وقفل")').click();await p.waitForTimeout(500);
eq('second saved + closed',await app(x=>[x.invoices.length,x.invModal.show]),[2,false]);
// ---------- 3) السياق الثابت: المخزن والتاريخ للعمليات اللي بعدها
eq('sticky warehouse + date',await app(x=>{x.openInvoice('بيع');const r=[x.invForm.Warehouse_ID,x.invForm.Date];x.invModal.show=false;return r;}),[ids.w,yday]);
eq('payment gets sticky date',await app(x=>{x.openPaymentModal('صرف','طلبة');const r=[x.payForm.Date,x.dateCls(x.payForm.Date)];x.payModal.show=false;return r;}),[yday,'date-warn']);
eq('sticky date expires after 3 hours',await app(x=>{const a=x.workAt;x.workAt=Date.now()-4*3600000;const d=x.entryDate;x.workAt=a;return d;}),today);
eq('device remembers warehouse',await app(x=>x.storageGet(x.ck('scrap_default_wh'))),ids.w);
eq('new device: warehouse of my last invoice',await app(x=>{const d=x.defaultWh;x.defaultWh='';const r=x.workWh;x.defaultWh=d;return r;}),ids.w);

// ---------- 4) بيع: آخر سعر، السعر الصفر لازم تأكيد، والباك إند يرفضه من غير تأكيد
await app(x=>x.openInvoice('بيع'));await p.waitForTimeout(200);
await p.fill('#inv-party','الصيني');await L().locator('select').first().selectOption(ids.m);
eq('sale price empty (no history, Sell_Price 0)',await app(x=>x.invForm.lines[0].Unit_Price),'');
await nums().nth(0).fill('3000');await nums().nth(1).fill('0');await p.waitForTimeout(100);
eq('zero price error with loss',await app(x=>{const w=x.lineIssues(x.invForm.lines[0]);return [w.length,w[0].lvl,w[0].zero,w[0].t.includes('خسارة 49,500')];}),[1,'err',true,true]);
eq('zero sale blocked',await app(async x=>{await x.saveInvoice();return x.invoices.length;}),2);
eq('ack label',await im.locator('label.ack-row').textContent().then(t=>t.includes('متأكد إن السعر صفر')),true);
eq('backend rejects zero sale without flag',await app(async x=>{const r=await x.callApi('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'س',Paid:'',lines:[{Material_ID:x.invForm.lines[0].Material_ID,Qty:1,Unit_Price:0}]});return [r.success,String(r.error||'').includes('سعر البيع صفر')];}),[false,true]);
// ---------- 5) سعر الطن مكتوب في خانة الكيلو
await nums().nth(1).fill('20700');await p.waitForTimeout(100);
eq('ton price caught',await app(x=>{const w=x.lineIssues(x.invForm.lines[0]);return [w[0].lvl,w[0].t.includes('قصدك 20,700 للطن')];}),['err',true]);
await im.locator('button:has-text("أيوه، للطن")').click();await p.waitForTimeout(100);
eq('ton toggle on, no issues, total',await app(x=>{const l=x.invForm.lines[0];return [l.ton,x.lineIssues(l).length,x.invTotal];}),[true,0,62100]);
eq('price unit hint',await L().textContent().then(t=>t.includes('يعني 20.7 للكيلو')),true);
// ---------- 6) آجل من غير اسم / جزء من غير مبلغ
await p.fill('#inv-party','');await im.locator('.inv-pay button:has-text("آجل")').click();
eq('credit needs a name',await app(async x=>{await x.saveInvoice();return x.invoices.length;}),2);
await p.fill('#inv-party','الصيني');await im.locator('.inv-pay button:has-text("جزء")').click();
eq('part needs amount',await app(async x=>{await x.saveInvoice();return x.invoices.length;}),2);
await im.locator('input[x-model="invForm.Paid"]').fill('50000');
eq('part sentence',await im.locator('.review-box').textContent().then(t=>t.includes('محصّل 50,000 ج')&&t.includes('12,100 ج آجل على الصيني')),true);
await im.locator('button:has-text("حفظ وقفل")').click();await p.waitForTimeout(500);
eq('sale saved per kg',await app(x=>{const i=x.invoices.find(v=>v.Type==='بيع');return [i.Total,i.Paid,Number(i.lines[0].Unit_Price)];}),[62100,50000,20.7]);
eq('price unit remembered',await app(x=>{x.openInvoice('بيع');x.invForm.lines[0].Material_ID=x.materials[0].ID;x.onLineMaterial(x.invForm.lines[0]);const l=x.invForm.lines[0];const r=[l.ton,Number(l.Unit_Price)];x.invModal.show=false;return r;}),[true,20700]);

// ---------- 7) تأكيد المصروف المكرر والبيان الرقمي والراتب المكرر
await app(x=>{x.openExpenseModal();Object.assign(x.expForm,{Category:'بنزين',Description:'',Amount:200});});
await app(x=>x.saveExpense());await p.waitForTimeout(300);
eq('first expense saved',await app(x=>x.data.Expenses.length),1);
await app(x=>{x.openExpenseModal();Object.assign(x.expForm,{Category:'بنزين',Description:'',Amount:200});});
await app(x=>x.saveExpense());await p.waitForTimeout(200);
eq('duplicate expense asks',await app(x=>[x.confirmBox.show,x.confirmBox.message.includes('بنفس المبلغ'),x.confirmBox.ok]),[true,true,'أيوه، سجّلها']);
await p.click('div[x-show="confirmBox.show"] button:has-text("إلغاء")');
eq('cancel keeps one',await app(x=>x.data.Expenses.length),1);
await app(x=>x.saveExpense());await p.waitForTimeout(200);await p.click('div[x-show="confirmBox.show"] button:has-text("أيوه، سجّلها")');await p.waitForTimeout(400);
eq('confirm saves second',await app(x=>x.data.Expenses.length),2);
await app(x=>{x.openExpenseModal();Object.assign(x.expForm,{Category:'',Description:'500',Amount:500});x.saveExpense();});await p.waitForTimeout(200);
eq('numeric description asks',await app(x=>[x.confirmBox.show,x.confirmBox.message.includes('رقم بس')]),[true,true]);
await p.click('div[x-show="confirmBox.show"] button:has-text("إلغاء")');
const wid=await app(async x=>{await x.callApi('saveWorker',{Name:'اشرف',Pay_Type:'شهري',Rate:6000});await x.fetchData();return x.data.Workers[0].ID;});
await app(async x=>{x.openSalaryModal(x.data.Workers[0]);await x.saveSalary();});await p.waitForTimeout(400);
await app(x=>{x.openSalaryModal(x.data.Workers[0]);x.saveSalary();});await p.waitForTimeout(200);
eq('second salary same month asks',await app(x=>[x.confirmBox.show,x.confirmBox.message.includes('متسجل قبل كده'),x.data.WorkerTx.length]),[true,true,1]);
await p.click('div[x-show="confirmBox.show"] button:has-text("إلغاء")');
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
