/* تجهيز الشركة: فلوس البداية ورأس مال الشركاء، بضاعة أول المدة، الحسابات القديمة */
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const setting=k=>{const r=rows('Settings').find(s=>s.Key===k);return r?r.Value:'';};
const setup=()=>JSON.parse(setting('Setup')||'{}');
const mat=id=>rows('Materials').find(m=>m.ID===id);
const qty=(m,w)=>{const r=rows('Stock').find(s=>s.Material_ID===m&&s.Warehouse_ID===w);return r?r.Qty:0;};
const audit=a=>rows('AuditLog').filter(r=>r.Action===a);

// ---------- فلوس البداية ----------
const h=c('savePartner',{Name:'هليل',Kind:'شريك',Share:50}).id;
const a=c('savePartner',{Name:'ابو أنس',Kind:'شريك',Share:50}).id;
const l=c('savePartner',{Name:'الحاج سيد',Kind:'مُقرض'}).id;
const gen=rows('Cashboxes').find(x=>x.Is_General==='نعم').ID;
eq('empty cash rejected',c('saveOpeningCash',{Cashbox_ID:gen,deposits:[]}).error,'اكتب المبلغ اللي حطه كل شريك أو اللي كان في الخزنة');
eq('negative deposit rejected',c('saveOpeningCash',{Cashbox_ID:gen,deposits:[{Partner_ID:h,Amount:-5}]}).error,'اكتب المبلغ اللي حطه هليل بالموجب');
eq('negative opening rejected',c('saveOpeningCash',{Cashbox_ID:gen,Opening:-1}).success,false);
eq('unknown partner rejected',c('saveOpeningCash',{Cashbox_ID:gen,deposits:[{Partner_ID:'X',Amount:5}]}).error,'الشريك غير موجود');
eq('nothing written on errors',[rows('PartnerTx').length,setting('Setup')],[0,'']);
const r1=c('saveOpeningCash',{Cashbox_ID:gen,Date:'2026-11-22',Opening:'50000',deposits:[{Partner_ID:h,Amount:3500000},{Partner_ID:a,Amount:3500000},{Partner_ID:l,Amount:200000},{Partner_ID:a,Amount:0}]});
eq('opening cash saved',[r1.success,r1.count],[true,3]);
eq('deposits',rows('PartnerTx').map(r=>[r.Partner_ID===h?'h':r.Partner_ID===a?'a':'l',r.Type,r.Amount,r.Cashbox_ID===gen,r.Notes,new Date(r.Date).toISOString().slice(0,10)]),
  [['h','إيداع',3500000,true,'رأس مال البداية','2026-11-22'],['a','إيداع',3500000,true,'رأس مال البداية','2026-11-22'],['l','إيداع',200000,true,'قرض البداية','2026-11-22']]);
eq('cashbox opening',rows('Cashboxes').find(x=>x.ID===gen).Opening_Balance,50000);
eq('opening audit',audit('تعديل رصيد افتتاحي').map(r=>[r.Sheet,r.Record_ID===gen,JSON.parse(r.New).Opening_Balance]),[['Cashboxes',true,50000]]);
eq('setup flag cash',typeof setup().cash,'string');
eq('same opening again: no audit',[c('saveOpeningCash',{Cashbox_ID:gen,Opening:50000,deposits:[{Partner_ID:h,Amount:1000}]}).success,audit('تعديل رصيد افتتاحي').length,rows('PartnerTx').length],[true,1,4]);

// ---------- بضاعة أول المدة ----------
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:10,Sell_Price:12}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:320}).id;
c('saveInvoice',{Type:'شراء',Party:'مورد',lines:[{Material_ID:fe,Qty:1000,Unit_Price:10}]});
const wh2=c('saveWarehouse',{Name:'الكسارة'}).id;
eq('no rows rejected',c('saveOpeningStock',{Warehouse_ID:wh2,rows:[{Material_ID:fe,Qty:0}]}).error,'اكتب كمية صنف واحد على الأقل');
eq('negative qty rejected',c('saveOpeningStock',{Warehouse_ID:wh2,rows:[{Material_ID:fe,Qty:-3,Cost:5}]}).error,'كمية حديد لازم تكون بالموجب');
const s1=c('saveOpeningStock',{Warehouse_ID:wh2,rows:[{Material_ID:fe,Qty:3000,Cost:14},{Material_ID:cu,Qty:100,Cost:''}]});
eq('opening stock saved',s1.success,true);
eq('stock added in warehouse',[qty(fe,wh2),qty(cu,wh2),mat(fe).Stock,mat(cu).Stock],[3000,100,4000,100]);
eq('avg cost blended / defaults to buy price',[mat(fe).Avg_Cost,mat(cu).Avg_Cost],[13,300]);
eq('opening stock value',Number(setting('Opening_Stock_Value')),72000);
const list=()=>JSON.parse(setting('Opening_Stock')||'[]');
eq('opening stock list',list().map(x=>[x.Material_Name,x.Warehouse_ID===wh2,x.Qty,x.Cost]),[['حديد',true,3000,14],['نحاس',true,100,300]]);
eq('stock audit',audit('بضاعة أول المدة').map(r=>JSON.parse(r.New).value),[72000]);
eq('setup flag stock',typeof setup().stock,'string');
// بيع جزء من النحاس ← مينفعش يتشال
c('saveInvoice',{Type:'بيع',Party:'عميل',Warehouse_ID:wh2,lines:[{Material_ID:cu,Qty:40,Unit_Price:320}]});
const cuRow=list().find(x=>x.Material_ID===cu);
eq('delete blocked after sale',c('deleteOpeningStock',{id:cuRow.ID}).success,false);
const feRow=list().find(x=>x.Material_ID===fe);
eq('delete iron opening',c('deleteOpeningStock',{id:feRow.ID}).success,true);
eq('delete reverses stock & avg',[qty(fe,wh2),mat(fe).Stock,mat(fe).Avg_Cost],[0,1000,10]);
eq('delete reduces value',Number(setting('Opening_Stock_Value')),30000);
eq('list after delete',list().map(x=>x.Material_Name),['نحاس']);
eq('delete audit',audit('حذف بضاعة أول المدة').length,1);

// ---------- الحسابات القديمة ----------
const p1=c('saveParty',{Name:'الصيني',Kind:'عميل'}).id;
const p2=c('saveParty',{Name:'المورد الكبير',Kind:'مورد'}).id;
const w1=c('saveWorker',{Name:'اشرف',Pay_Type:'شهري',Rate:6000}).id;
eq('no change rejected',c('saveOpenings',{parties:[{ID:p1,Opening_Balance:0}]}).error,'مفيش تغيير');
const o=c('saveOpenings',{parties:[{ID:p1,Opening_Balance:120000},{ID:p2,Opening_Balance:-30000}],workers:[{ID:w1,Opening_Balance:-2000}]});
eq('openings saved',[o.success,o.count],[true,3]);
eq('party openings',rows('Parties').filter(p=>[p1,p2].includes(p.ID)).map(p=>p.Opening_Balance),[120000,-30000]);
eq('worker opening',rows('Workers').find(w=>w.ID===w1).Opening_Balance,-2000);
eq('openings audit',audit('تعديل رصيد افتتاحي').map(r=>r.Sheet),['Cashboxes','Parties','Parties','Workers']);
eq('unknown account rejected',c('saveOpenings',{parties:[{ID:'nope',Opening_Balance:5}]}).error,'الحساب غير موجود');
eq('setup flag debts',typeof setup().debts,'string');
eq('flags kept together',Object.keys(setup()).sort(),['cash','debts','stock']);

// ---------- الصلاحيات ----------
c('addUser',{username:'w',password:'1',role:'worker'});const W=B.call('login',{username:'w',password:'1'}).token;
['saveOpeningCash','saveOpeningStock','deleteOpeningStock','saveOpenings'].forEach(x=>eq(x+' admin only',B.call(x,{Cashbox_ID:gen,Opening:1,Warehouse_ID:wh2,rows:[{Material_ID:fe,Qty:1}],id:cuRow.ID,parties:[{ID:p1,Opening_Balance:1}]},W).success,false));
eq('worker data has no setup settings',B.call('getAllData',{},W).Settings.map(s=>s.Key).filter(k=>/Setup|Opening/.test(k)),[]);

// ---------- بعد إقفال فترة ----------
const code=c('requestCode',{purpose:'close'}).code;
eq('close ok',c('closePeriod',{code,cutoff:new Date(Date.now()+86400000).toISOString().slice(0,10)}).success,true);
eq('opening stock blocked after close',c('saveOpeningStock',{Warehouse_ID:wh2,rows:[{Material_ID:fe,Qty:5,Cost:10}]}).success,false);
eq('opening stock delete blocked after close',c('deleteOpeningStock',{id:cuRow.ID}).success,false);
console.log(ok+' passed, '+fail+' failed');
