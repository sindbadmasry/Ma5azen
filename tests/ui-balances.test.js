const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {makeBackend}=require('./helpers/mock');const R=require('path').join(__dirname,'..');
const B=makeBackend(R+'/backend.js');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'\n   got ='+JSON.stringify(a)+'\n   want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>{const r=B.call(a,d,T);if(!r.success)console.log('seed fail',a,r.error);return r;};
const wh2=c('saveWarehouse',{Name:'مخزن 2'}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:20,Sell_Price:25}).id;
c('saveAdvance',{Type:'صرف',Holder:'أحمد',Amount:50000});
c('saveInvoice',{Type:'شراء',Party:'سيد',Paid:30000,Advance_Holder:'أحمد',lines:[{Material_ID:cu,Qty:500,Unit_Price:300},{Material_ID:fe,Qty:3000,Unit_Price:20}]});
c('saveInvoice',{Type:'شراء',Party:'سيد',Warehouse_ID:wh2,Paid:'',lines:[{Material_ID:fe,Qty:1000,Unit_Price:20}]});
c('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:20000,lines:[{Material_ID:cu,Qty:200,Unit_Price:350},{Material_ID:fe,Qty:500,Unit_Price:25}]});
c('saveInvoice',{Type:'بيع',Paid:5000,lines:[{Material_ID:cu,Qty:20,Unit_Price:350}]}); // cash customer owes 2000
c('savePayment',{Type:'قبض',Party:'مصنع',Amount:10000});
c('savePayment',{Type:'صرف',Party:'سيد',Amount:15000,Advance_Holder:'أحمد'});
c('saveStockMove',{Type:'نقل',Material_ID:fe,From_Warehouse:'WH-MAIN',To_Warehouse:wh2,Qty_Sent:500,Qty_Received:480});
c('saveCashTransfer',{From_Cashbox:'CB-MAIN',To_Cashbox:'CB-GENERAL',Amount:3000});
const w=c('saveWorker',{Name:'محمد',Pay_Type:'شهري',Rate:4000,Opening_Balance:-200}).id;
c('saveWorkerTx',{Worker_ID:w,Type:'سلفة',Amount:500,Advance_Holder:'أحمد'});
c('saveWorkerTx',{Worker_ID:w,Type:'راتب',Period:'2026-12',Gross:4000,Amount:3000});
c('saveExpense',{Category:'نقل',Amount:800,Advance_Holder:'أحمد',Warehouse_ID:wh2});
c('saveAttendance',{Day:'2026-11-30',items:[{Worker_ID:w,Status:'حاضر'}]});
(async()=>{
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:850}});await require('./helpers/nodeco')(p,B);const errors=[];p.on('pageerror',e=>errors.push(e.message+' '+(e.stack||'').split('\n').slice(1,4).join(' | ')));
 await p.route('**/*',async r=>{const u=r.request().url();
  if(u.startsWith('http://app/')){const f=path.join(R,u.slice(11)||'index.html');return fs.existsSync(f)?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}
  return r.abort();});
 await p.goto('http://app/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
 await p.fill('input[placeholder="اسم المستخدم"] >> visible=true','admin');await p.fill('input[placeholder="كلمة المرور"] >> visible=true','admin');await p.click('button:text-is("دخول")');await p.waitForTimeout(600);
 const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 const snap=()=>app(x=>({cash:x.cashboxes.map(c=>[c.Name,x.round(x.cashboxBalance(c.ID))]),parties:x.allParties.map(p=>[p.Name,p.balance]).filter(r=>Math.abs(r[1])>0.001).sort(),
   holders:x.holders.map(h=>[h,x.holderBalance(h)]),workers:x.workers.map(w=>[w.Name,x.workerBalance(w.ID)]),stock:x.materials.map(m=>[m.Name,+m.Stock])}));
 const before=await snap();console.log('   before:',JSON.stringify(before));
 // hand-checked expectations
 eq('cash customer debt visible',before.parties.find(r=>r[0]==='عميل نقدي'),['عميل نقدي',2000]);
 eq('advance holder: 50000-30000-15000-500-800',before.holders,[['أحمد',3700]]);
 eq('worker: -200-500+4000-3000',before.workers,[['محمد',300]]);
 const backup=c('exportAll').backup;
 const code=c('requestCode',{purpose:'close'}).code;
 eq('close',c('closePeriod',{cutoff:new Date(Date.now()+864e5).toISOString(),code}).success,true);
 await app(x=>x.fetchData());await p.waitForTimeout(300);
 eq('balances identical after close',await snap(),before);
 eq('nothing left to show',await app(x=>[x.invoices.length,x.data.Expenses.length,x.data.Attendance.length]),[0,0,0]);
 const rc=c('requestCode',{purpose:'restore'}).code;c('restoreAll',{code:rc,backup});
 await app(x=>x.fetchData());await p.waitForTimeout(300);
 eq('balances identical after restore',await snap(),before);
 eq('invoices back (4)',await app(x=>x.invoices.length),4);
 console.log('   page errors:',errors);console.log(`\n${ok} passed, ${fail} failed`);await b.close();
})();
