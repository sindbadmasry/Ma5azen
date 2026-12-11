// تحويل بين حسابين: المحوِّل له والمحوَّل إليه عليه، بدون أثر على الخزائن، ويُرحَّل عند الإقفال
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:100,Sell_Price:120}).id;
c('saveParty',{Name:'مصنع',Kind:'عميل'});c('saveParty',{Name:'سيد',Kind:'مورد'});
c('saveInvoice',{Type:'شراء',Party:'سيد',Paid:0,lines:[{Material_ID:cu,Qty:20,Unit_Price:100}]});   // سيد له 2000
c('saveInvoice',{Type:'بيع',Party:'مصنع',Paid:0,lines:[{Material_ID:cu,Qty:10,Unit_Price:120}]});   // مصنع عليه 1200
eq('sheet created by migration',B.sheets.PartyTransfers.rows[0],['ID','Date','From_Party','To_Party','Amount','Notes','User','Edited_By','Edited_At']);
eq('same party rejected',c('savePartyTransfer',{From_Party:'مصنع',To_Party:'مصنع',Amount:5}).error,'اختر حسابين مختلفين');
eq('amount required',c('savePartyTransfer',{From_Party:'مصنع',To_Party:'سيد',Amount:0}).error,'أدخل المبلغ');
const r=c('savePartyTransfer',{From_Party:'مصنع',To_Party:'سيد',Amount:1000,Notes:'دفع لسيد عنا'});
eq('saved',[r.success,/^PT-/.test(r.id)],[true,true]);
eq('row',rows('PartyTransfers').map(t=>[t.From_Party,t.To_Party,t.Amount,t.Notes,t.User]),[['مصنع','سيد',1000,'دفع لسيد عنا','admin']]);
// تعديل
eq('edit',c('savePartyTransfer',{ID:r.id,From_Party:'مصنع',To_Party:'سيد',Amount:800}).success,true);
eq('edited',[rows('PartyTransfers')[0].Amount,rows('PartyTransfers')[0].Edited_By],[800,'admin']);
// إعادة تسمية الطرف تنتقل للتحويلات
const sid=rows('Parties').find(p=>p.Name==='سيد').ID;
c('saveParty',{ID:sid,Name:'سيد حسن',Kind:'مورد'});
eq('rename follows',rows('PartyTransfers')[0].To_Party,'سيد حسن');
// موظف: يضيف ولا يعدّل
c('addUser',{username:'w',password:'1',role:'worker'});const W=B.call('login',{username:'w',password:'1'}).token;
eq('worker can add',B.call('savePartyTransfer',{From_Party:'مصنع',To_Party:'سيد حسن',Amount:100},W).success,true);
eq('worker cannot edit',B.call('savePartyTransfer',{ID:r.id,From_Party:'مصنع',To_Party:'سيد حسن',Amount:1},W).error,'هذه العملية متاحة للمدير فقط');
eq('worker sees only own',B.call('getAllData',{},W).PartyTransfers.length,1);
const wid=rows('PartyTransfers').find(t=>t.User==='w').ID;
eq('worker cannot delete',B.call('deletePartyTransfer',{id:wid},W).success,false);
eq('admin deletes',c('deletePartyTransfer',{id:wid}).success,true);
// الإقفال: الأرصدة تترحّل (مصنع 1200-800=400 عليه، سيد 2000-800=1200 له)، والخزائن لا تتأثر
const code=c('requestCode',{purpose:'close'}).code;
const cl=c('closePeriod',{code,cutoff:new Date(Date.now()+864e5).toISOString()});
eq('close ok',cl.success,true);
const ob=n=>rows('Parties').find(p=>p.Name===n).Opening_Balance;
eq('opening balances',[ob('مصنع'),ob('سيد حسن')],[400,-1200]);
eq('transfers cleared',rows('PartyTransfers').length,0);
eq('cashboxes untouched',rows('Cashboxes').map(x=>Number(x.Opening_Balance)||0),[0,0]);
console.log('\n'+ok+' passed, '+fail+' failed');process.exit(fail?1:0);
