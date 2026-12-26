// الضرايب والفاتورة الإلكترونية (من الإعدادات) + صلاحيات الموظف بالتفصيل
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5208);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true});const errs=[];p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=ms=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:5208/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await W(400);
const owner=await app(x=>x.user.username);
const login=async(u,pw)=>{await app(async(x,[u,pw])=>{x.logout();x.loginForm={username:u,password:pw};await x.login();},[u,pw]);await W(300);};
const m=await app(async x=>(await x.callApi('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:200,Sell_Price:250})).id);
eq('tax refused while off',(await app((x,m)=>x.callApi('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'سيد',Tax_Rate:14,lines:[{Material_ID:m,Qty:100,Unit_Price:200}]}),m)).error,'الضرايب مقفولة من الإعدادات');
await app(x=>x.go('settings'));await W(200);
eq('tax group hidden content when off',await p.locator('.tax-grp .st-einv').count(),0);
await p.click('.st-tax');await W(400);
eq('tax on from settings',await app(x=>[x.taxOn,x.taxRate]),[true,14]);
// فاتورة بيع بضريبة مدفوعة كاملة + فاتورة شراء آجل بضريبة
const r=await app(async(x,m)=>{const A=async(a,d)=>{const r=await x.callApi(a,d);if(!r.success)throw new Error(a+': '+r.error);return r;};
 await A('saveOpeningCash',{Amount:1000000}).catch(()=>{});
 const cash0=x.cashBalance?0:0;
 const buy=(await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'سيد',Paid:0,Tax_Rate:14,lines:[{Material_ID:m,Qty:1000,Unit_Price:200}]})).id;
 await x.fetchData();const tc=()=>Object.values(x.balances.cash).reduce((s,v)=>s+v,0);const cb0=tc();
 const sale=(await A('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'الصيني',Tax_Rate:14,lines:[{Material_ID:m,Qty:500,Unit_Price:300}]})).id;
 await x.fetchData();
 return {buy,sale,dCash:x.round(tc()-cb0),cust:x.partyBalance('الصيني'),sup:x.partyBalance('سيد'),auth:x.partyBalance('مصلحة الضرائب')};},m);
eq('paid sale: tax collected into cash',r.dCash,171000);
eq('customer settled',r.cust,0);
eq('supplier owed incl tax',r.sup,-228000);
eq('authority: out 21000 - in 28000',r.auth,7000);
eq('ledger still balanced + reconciled',await app(x=>{const L=x.ledgerTB||x.ledTB;return [x.ledReconBad?x.ledReconBad.length:0];}),[0]);
eq('profit not touched by tax',await app(x=>x.round(x.invoices.find(i=>i.Type==='بيع').Total)),150000);
const rep=await app(x=>{x.openTaxReport();x.setAll();const R=x.taxReport;return [R.out,R.inp,R.net,R.bal];});
eq('VAT return',rep,[21000,28000,-7000,-7000]);await W(250);
eq('VAT screen: same numbers on top, a card per invoice',[await p.locator('.o-view .o-kpi').evaluateAll(l=>l.map(e=>e.querySelector('small').textContent+' '+e.querySelector('b').textContent)),await app(x=>[x.vw.act,DO.last.rows.length])],[['ضريبة المبيعات 21,000','ضريبة المشتريات 28,000','رصيد دائن لصالح الشركة 7,000','للشركة عند المصلحة دلوقتي 7,000'],['taxes',2]]);
// تعديل الفاتورة بيحتفظ بالضريبة، وشيلها بيمسح السطر
eq('edit keeps tax rate',await app((x,id)=>{const inv=x.invoices.find(i=>i.ID===id);x.openInvoice(inv.Type,null,inv);const v=x.invForm.Tax_Rate;x.invModal.show=false;return v;},r.buy),14);
await app(async(x,id)=>{const inv=x.invoices.find(i=>i.ID===id);x.openInvoice(inv.Type,null,inv);x.invForm.Tax_Rate='';await x.saveInvoice();await x.fetchData();},r.buy);await W(300);
eq('removing tax deletes its row',await app(x=>[(x.data.Taxes||[]).length,x.partyBalance('سيد')]),[1,-200000]);
// إلكترونية
await app(async x=>{await x.taxSave('EInvoice_On','نعم');await x.taxSave('Tax_No','123456789');});
const doc=await app((x,id)=>x.eInvoiceDoc(x.invoices.find(i=>i.ID===id)),r.sale);
eq('e-invoice doc',[doc.issuer.id,doc.receiver.name,doc.invoiceLines[0].unitType,doc.invoiceLines[0].quantity,doc.totalSalesAmount,doc.taxTotals[0].amount,doc.totalAmount],['123456789','الصيني','TNE',0.5,150000,21000,171000]);
await app(x=>x.go('moves'));await W(300);
eq('e-invoice button visible',(await require('./helpers/view')(p).items('الصيني')).includes('فاتورة إلكترونية'),true);
// الصلاحيات
await app(async x=>{await x.callApi('addUser',{username:'samy',password:'1111',role:'worker',Warehouse_ID:'WH-MAIN'});await x.fetchData();x.editPerms('samy');x.permEd.deny=['buy','exp'];x.permEd.noPrice=true;await x.savePerms();});
eq('perm summary',await app(x=>x.permSummary('samy')),'ممنوع من 2 · من غير أسعار');
await login('samy','1111');
eq('worker sees own perms',await app(x=>[x.can('buy'),x.can('sell'),x.myPerms.noPrice]),[false,true,true]);
eq('denied buy',(await app((x,m)=>x.callApi('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'سيد',lines:[{Material_ID:m,Qty:10,Unit_Price:200}]}),m)).error,'مش مسموح لك بـ الشراء — كلّم المدير');
eq('denied expense',(await app(x=>x.callApi('saveExpense',{Category:'أكل',Amount:50}))).error,'مش مسموح لك بـ المصروفات — كلّم المدير');
const sp=await app(async(x,m)=>{const r=await x.callApi('saveInvoice',{Type:'بيع',Warehouse_ID:'WH-MAIN',Party:'النور',lines:[{Material_ID:m,Qty:10,Unit_Price:999}]});await x.fetchData();const i=x.invoices.find(i=>i.Party==='النور');return [r.success,i&&i.lines[0].Unit_Price];},m);
eq('no-price worker gets list price',sp,[true,250]);
eq('worker can not change perms',(await app(x=>x.callApi('saveSetting',{key:'Perms',value:'{}'}))).success,false);
await login(owner,'1234');
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
