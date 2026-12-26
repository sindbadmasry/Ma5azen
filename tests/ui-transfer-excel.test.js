// التحويل بين حسابين من الواجهة + تصدير Excel (الحركات، المخزون، الحسابات، كشف الحساب، كل البيانات)
const {chromium}=require('playwright');const fs=require('fs');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5199);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1366,height:820},acceptDownloads:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5199/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
await app(async x=>{
  const cu=(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:100,Sell_Price:120})).id;
  await x.callApi('saveParty',{Name:'مصنع',Kind:'عميل'});await x.callApi('saveParty',{Name:'سيد',Kind:'مورد'});
  await x.callApi('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,lines:[{Material_ID:cu,Qty:20,Unit_Price:100}]});
  await x.callApi('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:10,Unit_Price:120}]});
  await x.fetchData();});
const V=require('./helpers/view')(p);
const cash0=await app(x=>x.cashboxes.map(c=>x.cashboxBalance(c.ID)));
// التحويل من شاشة الحسابات
await app(x=>x.go('parties'));await p.waitForTimeout(200);
await V.btn('تحويل بين حسابين').click();await p.waitForTimeout(200);
const m=p.locator('div[x-show="ptModal.show"]');
eq('modal open',await m.isVisible(),true);
await m.locator('input[x-model="ptForm.From_Party"]').fill('مصنع');
await m.locator('input[x-model="ptForm.To_Party"]').fill('سيد');await p.waitForTimeout(200);
eq('shows current balances',await m.locator('small:visible').allTextContents().then(a=>a.filter(t=>t.includes('رصيده الحالي')).map(t=>t.split(' · ')[1].trim())),['رصيده الحالي: 1,200 عليه','رصيده الحالي: 2,000 له']);
await m.locator('input[x-model="ptForm.Amount"]').fill('1000');
await m.locator('button:has-text("تحويل")').last().click();await p.waitForTimeout(600);
eq('saved & closed',[await m.isVisible(),await app(x=>(x.data.PartyTransfers||[]).length)],[false,1]);
eq('balances',await app(x=>[x.partyBalance('مصنع'),x.partyBalance('سيد')]),[200,-1000]);
eq('cash unchanged',await app(x=>x.cashboxes.map(c=>x.cashboxBalance(c.ID))),cash0);
// كشف الحساب
await app(x=>x.openLedger('party','مصنع'));await p.waitForTimeout(200);
eq('ledger row',await app(x=>x.ledgerRows.filter(r=>r.ref&&r.ref.type==='pt').map(r=>[r.desc,r.a,r.b])),[['تحويل إلى سيد',0,1000]]);
await app(x=>x.openLedger('party','سيد'));await p.waitForTimeout(200);
eq('other side',await app(x=>x.ledgerRows.filter(r=>r.ref&&r.ref.type==='pt').map(r=>[r.desc,r.a,r.b])),[['تحويل من مصنع',1000,0]]);
// تعديل من كشف الحساب
await app(x=>{const r=x.ledgerRows.find(r=>r.ref&&r.ref.type==='pt');x.openEdit(r.ref);});await p.waitForTimeout(200);
eq('edit form',await app(x=>[x.ptModal.show,x.ptForm.From_Party,x.ptForm.To_Party,Number(x.ptForm.Amount)]),[true,'مصنع','سيد',1000]);
await app(x=>{x.ptForm.Amount=700});await m.locator('button:has-text("حفظ التعديل")').click();await p.waitForTimeout(600);
eq('edited balances',await app(x=>[x.partyBalance('مصنع'),x.partyBalance('سيد')]),[500,-1300]);
eq('quick action listed',await app(x=>x.quickActions.some(q=>q.label==='تحويل بين حسابين')),true);
// Excel: نقرأ الملف المنزَّل بمكتبة XLSX في الصفحة
const readX=async(click)=>{const [d]=await Promise.all([p.waitForEvent('download'),click()]);const path=await d.path();const b64=fs.readFileSync(path).toString('base64');
  return {name:d.suggestedFilename(),book:await p.evaluate(b=>{const wb=XLSX.read(b,{type:'base64'});const o={};wb.SheetNames.forEach(n=>o[n]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:''}));return {o,rtl:!!(wb.Workbook&&wb.Workbook.Views&&wb.Workbook.Views[0]&&wb.Workbook.Views[0].RTL)}},b64)};};
await p.keyboard.press('Escape');await app(x=>{x.ledger.show=false;x.go('moves');});await p.waitForTimeout(250);
let r=await readX(()=>V.gear('كل الحركات Excel'));
eq('moves file name '+r.name,/^ma5azen-moves_\d{4}-\d{2}-\d{2}\.xlsx$/.test(r.name),true);
eq('moves sheets',Object.keys(r.book.o),['الفواتير','أصناف الفواتير','النقل والهالك والجرد','السندات','تحويلات بين الحسابات']);
eq('rtl',r.book.rtl,true);
const inv=r.book.o['الفواتير'];
eq('invoice header',inv[3].slice(0,8),['التاريخ','النوع','العميل / المورد','المخزن','الأصناف','الإجمالي','المدفوع','المتبقي']);
eq('invoice rows',inv.slice(4).map(x=>[x[1],x[2],x[5],x[7]]).sort(),[['بيع','مصنع',1200,1200],['شراء','سيد',2000,2000]]);
eq('transfer sheet',r.book.o['تحويلات بين الحسابات'].slice(4).map(x=>[x[1],x[2],x[3]]),[['مصنع','سيد',700]]);
// إكسل القايمة: نفس الفلتر والبحث اللي ظاهرين، ومعاه شيت الأصناف
await app(x=>{x.txFilter='شراء';x.go('moves');});await p.waitForTimeout(250);
const excel=()=>readX(()=>V.gear(/^\s*Excel\s*$/));
// صفوف شيت القايمة كأوبجكتات بأسماء الأعمدة
const recs=n=>{const s=r.book.o[n],h=s[3];return s.slice(4).map(x=>Object.fromEntries(h.map((k,i)=>[k,x[i]])));};
r=await excel();
eq('filter respected',[Object.keys(r.book.o),recs('فواتير الشراء').map(x=>[x['العميل / المورد'],x['الإجمالي'],x['المتبقي'],x['المستخدم']]),recs('أصناف الفواتير').map(x=>[x['النوع'],x['الصنف'],x['الكمية'],x['الوحدة'],x['السعر'],x['القيمة']])],
 [['فواتير الشراء','أصناف الفواتير'],[['سيد',2000,2000,'admin']],[['شراء','نحاس',0.02,'طن',100000,2000]]]);
await app(x=>x.openAct('invoices',{texts:['مصنع']}));await p.waitForTimeout(250);
r=await excel();
eq('search respected',[recs('كل الفواتير').map(x=>[x['النوع'],x['العميل / المورد']]),recs('أصناف الفواتير').length],[[['بيع','مصنع']],1]);
await app(x=>x.go('stock'));await p.waitForTimeout(200);
r=await readX(()=>V.gear('المخزون Excel'));
eq('stock',r.book.o['المخزون'].slice(3).map(x=>[x[0],x[2],x[8]]),[['الصنف','الرصيد','القيمة'],['نحاس',0.01,1000]]);
await app(x=>x.go('parties'));await p.waitForTimeout(200);
r=await excel();
eq('parties',recs('العملاء والموردين').map(x=>[x['الاسم'],x['مستحق لنا'],x['مستحق علينا'],x['الحالة']]).sort(),[['سيد',0,1300,'له'],['مصنع',500,0,'عليه']]);
await app(x=>x.openLedger('party','مصنع'));await p.waitForTimeout(200);
r=await readX(()=>p.locator('button[title="تصدير Excel"]:visible').click());
const lg=r.book.o['كشف الحساب'];
eq('ledger excel',[lg[3],lg[lg.length-1].slice(1,6)],[['التاريخ','البيان','عليه','له','الرصيد','الحالة'],['تحويل إلى سيد','',700,500,'500 عليه']]);
await app(x=>{x.ledger.show=false;x.go('settings')});await p.waitForTimeout(200);
r=await readX(()=>p.locator('button:has-text("تصدير كل البيانات")').click());
eq('all data has tables',['الفواتير والحركات','العملاء والموردين','تحويلات بين الحسابات'].filter(n=>Object.keys(r.book.o).some(k=>k.startsWith(n.slice(0,8)))).length>=2,true);
eq('no password hashes',JSON.stringify(r.book.o).includes('Password_Hash'),false);
// حذف التحويل (مدير)
await app(async x=>{await x.run('deletePartyTransfer',{id:x.data.PartyTransfers[0].ID});});await p.waitForTimeout(400);
eq('deleted → balances back',await app(x=>[x.partyBalance('مصنع'),x.partyBalance('سيد')]),[1200,-2000]);
// واتساب: ملخص الحركات المعروضة
await app(x=>{x.go('moves');window.__wa=[];window.open=u=>{window.__wa.push(u);return null;};});await p.waitForTimeout(150);
await V.gear('إرسال القايمة واتساب');
const wa=decodeURIComponent((await p.evaluate(()=>window.__wa[0]||'')).split('text=')[1]||'');
eq('whatsapp moves summary',[/^https:\/\/wa\.me\/\?text=/.test(await p.evaluate(()=>window.__wa[0])),wa.includes('كل الفواتير'),wa.includes('🟢 شراء — سيد'),wa.includes('🟠 بيع — مصنع'),wa.includes('*الإجمالي* (2 حركة)')],[true,true,true,true,true]);
// الفرز: شيت الاستخلاص والتصفيات في Excel + كشف الفرز
await app(async x=>{const mx=(await x.callApi('saveMaterial',{Name:'خلطة',Unit:'طن',Buy_Price:1000,Sell_Price:0,For_Sorting:true})).id,fe=(await x.callApi('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:0,Sell_Price:0,Extract_Price:15})).id;
  await x.callApi('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,lines:[{Material_ID:mx,Qty:10,Unit_Price:1000}]});
  await x.callApi('saveExtract',{Source_ID:mx,outputs:[{Material_ID:fe,Qty:400}]});await x.callApi('saveSettlement',{Source_ID:mx,Qty:5});await x.fetchData();});
await app(x=>{x.txFilter='sort';x.go('moves');});await p.waitForTimeout(250);
r=await excel();
eq('sort sheets',Object.keys(r.book.o),['الفرز والاستخلاص','الأصناف المستخلصة','التصفيات']);
// الكمية بالطن والسعر كمان للطن (15 ج للكيلو)
eq('extract row',recs('الأصناف المستخلصة').map(x=>[x['الخلطة'],x['الصنف'],x['الكمية'],x['السعر'],x['القيمة'],x['الحالة']]),[['خلطة','حديد',0.4,15000,6000,'اتصفى']]);
await app(x=>{x.go('moves');});await p.waitForTimeout(200);r=await readX(()=>V.gear('كل الحركات Excel'));
eq('all moves has the sorting sheets',['الاستخلاص','التصفيات'].map(n=>r.book.o[n].length-4),[1,1]);
await app(x=>{x.go('moves');x.txFilter='sort';x.go('moves');});await p.waitForTimeout(200);r=await excel();
eq('settlement row',r.book.o['التصفيات'].slice(4).map(x=>[x[1],x[3],x[5],x[6],x[7],x[8],x[9],x[10],x[12]]),[['خلطة',5,0.4,8,4.6,92,5000,6000,1000]]);
await app(x=>{x.openSortReport()});await p.waitForTimeout(150);
r=await readX(()=>V.act('خلطة','تصدير Excel'));
eq('report file '+r.name,[/^ma5azen-sorting_/.test(r.name),Object.keys(r.book.o)],[true,['الملخص','الأصناف المستخلصة','التصفيات']]);
eq('report summary pct',r.book.o['الملخص'].slice(4).find(x=>x[0]==='نسبة الاستخراج %')[1],8);
await app(x=>{x.txFilter='all'});
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
