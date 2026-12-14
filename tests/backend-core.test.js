const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>{const r=B.call(a,d,T);return r;};
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id);
const st=(id,wh='WH-MAIN')=>{const r=rows('Stock').find(s=>s.Material_ID===id&&s.Warehouse_ID===wh);return r?r.Qty:0};
const mix=c('saveMaterial',{Name:'خردة مخلوطة',Unit:'كجم',Buy_Price:20,Sell_Price:0}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:15,Sell_Price:18}).id;
// partners
const a=c('savePartner',{Name:'أحمد',Kind:'شريك',Share:60}).id;const m=c('savePartner',{Name:'محمود',Kind:'شريك',Share:40}).id;
eq('share > 100 rejected',c('savePartner',{Name:'x',Kind:'شريك',Share:10}).error,'مجموع نسب الشركاء أكبر من 100%');
const l=c('savePartner',{Name:'الحاج علي',Kind:'مُقرض'}).id;
// purchase 1000kg mix paid by partner Ahmed
eq('purchase paid by partner',c('saveInvoice',{Type:'شراء',Party:'مورد خردة',Partner_ID:a,lines:[{Material_ID:mix,Qty:1000,Unit_Price:20}]}).success,true);
eq('partner id on line',rows('Transactions')[0].Partner_ID,a);
eq('lender cannot pay invoice',c('saveInvoice',{Type:'شراء',Party:'مورد',Partner_ID:l,lines:[{Material_ID:mix,Qty:1,Unit_Price:20}]}).error,'الشريك غير موجود');
// استخلاص مستمر من الخلطة (مخصصة للفرز) ثم تصفية 800 كجم
eq('mark mix for sorting',c('saveMaterial',{ID:mix,Name:'خردة مخلوطة',Unit:'كجم',Buy_Price:20,Sell_Price:0,For_Sorting:true}).success,true);
eq('no list price → rejected',c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:cu,Qty:1}]}).error,'حدد سعر الاستخلاص للصنف نحاس من لوحة الأسعار');
eq('price board sets extract prices',c('savePrices',{items:[{Material_ID:cu,Buy_Price:300,Sell_Price:350,Extract_Price:225},{Material_ID:fe,Buy_Price:15,Sell_Price:18,Extract_Price:15}]}).changed,2);
const s1=c('saveExtract',{Warehouse_ID:'WH-MAIN',Source_ID:mix,outputs:[{Material_ID:cu,Qty:100},{Material_ID:fe,Qty:500}]});
eq('extract saved',s1.success,true);
eq('mix untouched, outputs in',[st(mix),st(cu),st(fe)],[1000,100,500]);
eq('edit extract (copper 120)',c('saveExtract',{ID:s1.id,Warehouse_ID:'WH-MAIN',Source_ID:mix,outputs:[{Material_ID:cu,Qty:120,Price:225},{Material_ID:fe,Qty:500,Price:15}]}).success,true);
eq('after edit',[st(mix),st(cu),st(fe),mat(cu).Avg_Cost,mat(fe).Avg_Cost],[1000,120,500,225,15]);
eq('early gain (34500 > 20000)',rows('Extracts').reduce((a,r)=>a+r.Gain,0),14500);
const stl=c('saveSettlement',{Source_ID:mix,Warehouse_ID:'WH-MAIN',Qty:800});
eq('settlement',[stl.success,stl.settlement.Cost,stl.settlement.Out_Qty,stl.settlement.Out_Value,stl.settlement.Early_Gain,stl.settlement.Gain,st(mix)],[true,16000,620,34500,14500,4000,200]);
// sale received by partner Mahmoud
eq('sale collected by partner',c('saveInvoice',{Type:'بيع',Party:'مصنع',Partner_ID:m,lines:[{Material_ID:cu,Qty:100,Unit_Price:350}]}).success,true);
// expense paid by Ahmed, payment received by Mahmoud
c('saveExpense',{Category:'نقل',Amount:500,Partner_ID:a});
// partner tx
eq('deposit',c('savePartnerTx',{Partner_ID:a,Type:'إيداع',Amount:10000,Cashbox_ID:'CB-GENERAL'}).success,true);
eq('loan',c('savePartnerTx',{Partner_ID:l,Type:'إيداع',Amount:50000}).success,true);
eq('loan repay',c('savePartnerTx',{Partner_ID:l,Type:'سحب',Amount:5000}).success,true);
const g=c('savePartnerTx',{Partner_ID:m,Type:'بضاعة',Material_ID:fe,Qty:100,Amount:1600,Warehouse_ID:'WH-MAIN'});
eq('goods withdrawal',[g.success,st(fe),rows('PartnerTx').find(r=>r.Type==='بضاعة').Cost_Value],[true,400,1500]);
eq('lender goods rejected',c('savePartnerTx',{Partner_ID:l,Type:'بضاعة',Material_ID:fe,Qty:1,Amount:1}).error,'سحب البضاعة للشركاء فقط');
// edit goods
eq('edit goods',c('savePartnerTx',{ID:g.id,Partner_ID:m,Type:'بضاعة',Material_ID:fe,Qty:50,Amount:800,Warehouse_ID:'WH-MAIN'}).success,true);
eq('stock after goods edit',st(fe),450);
const today=new Date().toISOString().slice(0,10);
eq('distribute',c('distributeProfit',{From:'2026-01-01',To:today,Profit:10000}).success,true);
eq('dist rows',rows('PartnerTx').filter(r=>r.Type==='أرباح').map(r=>r.Amount),[6000,4000]);
eq('overlap rejected',/تم توزيع أرباح حتى/.test(c('distributeProfit',{From:today,To:today,Profit:5}).error),true);
const d1=rows('PartnerTx').find(r=>r.Type==='أرباح').ID;
eq('delete distribution',c('deletePartnerTx',{id:d1}).success,true);
eq('both dist rows gone',rows('PartnerTx').filter(r=>r.Type==='أرباح').length,0);
eq('redistribute ok',c('distributeProfit',{From:'2026-01-01',To:today,Profit:10000}).success,true);
eq('delete partner with tx rejected',/لا يمكن الحذف/.test(c('deletePartner',{id:a}).error),true);
// staff
c('addUser',{username:'w',password:'1',role:'worker'});const W=B.call('login',{username:'w',password:'1'}).token;
eq('staff cannot use partner',B.call('saveExpense',{Category:'x',Amount:5,Partner_ID:a},W).error,'هذه العملية متاحة للمدير فقط');
const sd=B.call('getAllData',{},W);eq('staff data: no partners, extracts without value',[sd.Partners.length,sd.PartnerTx.length,'Value' in sd.Extracts[0],'Extract_Price' in sd.Materials[0],sd.Settlements.length],[0,0,false,false,0]);
eq('staff can extract',B.call('saveExtract',{Source_ID:mix,outputs:[{Material_ID:fe,Qty:10,Price:1}]},W).success,true);
eq('staff price ignored (list price)',rows('Extracts').slice(-1)[0].Value,150);
eq('staff cannot settle',B.call('saveSettlement',{Source_ID:mix,Qty:1},W).error,'هذه العملية متاحة للمدير فقط');
// viewer (مراقب): يرى كل شيء ولا يكتب
eq('add viewer',c('addUser',{username:'v',password:'1',role:'viewer',warehouse:'WH-MAIN'}).success,true);
const VL=B.call('login',{username:'v',password:'1'});const V=VL.token;
eq('viewer login role, no warehouse',[VL.user.role,VL.user.warehouse],['viewer','']);
eq('viewer stored without warehouse',rows('Users').find(u=>u.Username==='v').Warehouse_ID,'');
const vd=B.call('getAllData',{},V);
eq('viewer sees everything',[vd.limited,vd.Partners.length>0,'Avg_Cost' in vd.Materials[0],'Value' in vd.Extracts[0],'Cost_Total' in vd.Transactions[0],vd.Users.length],[undefined,true,true,true,true,3]);
const RO='حساب المراقب للعرض فقط ولا يمكنه تعديل البيانات';
eq('viewer cannot add invoice',B.call('saveInvoice',{Type:'شراء',Party:'x',lines:[{Material_ID:cu,Qty:1,Unit_Price:1}]},V).error,RO);
eq('viewer cannot add party',B.call('saveParty',{Name:'y'},V).error,RO);
eq('viewer cannot attend',B.call('saveAttendance',{},V).error,RO);
eq('viewer cannot backup',B.call('exportAll',{},V).error,RO);
eq('viewer cannot add user',B.call('addUser',{username:'q',password:'1'},V).error,RO);
eq('viewer can read audit',B.call('getAudit',{limit:5},V).success,true);
eq('worker cannot read audit',B.call('getAudit',{limit:5},W).success,false);
eq('viewer can change own password',B.call('changePassword',{oldPassword:'1',newPassword:'2222'},V).success,true);
// close period
const code=c('requestCode',{purpose:'close'}).code;
const tomorrow=new Date(Date.now()+864e5).toISOString();
const cl=c('closePeriod',{code,cutoff:tomorrow});
eq('close ok',cl.success,true);const S=cl.summary;
eq('sorting summary',[S.sorting.extracts,S.sorting.settlements,S.sorting.settledQty,S.sorting.extractValue,S.sorting.gain],[2,1,800,34650,18500]);
eq('unsettled extract kept after close',rows('Extracts').map(r=>[r.Material_Name,r.Qty,r.Settle_ID]),[['حديد',10,'']]);
eq('partners summary',[S.partners.paidForCompany,S.partners.collected,S.partners.deposits,S.partners.withdrawals,S.partners.goodsValue,S.partners.goodsCost,S.partners.distributed],[20500,35000,60000,5000,800,750,10000]);
// Ahmed: +20000 purchase +500 exp +10000 deposit +6000 profit = 36500 ; Mahmoud: -35000 sale -800 goods +4000 = -31800; lender 45000
eq('partner balances',S.balances.partners,{'أحمد':36500,'محمود':-31800,'الحاج علي':45000});
eq('opening balances stored',rows('Partners').map(p=>p.Opening_Balance),[36500,-31800,45000]);
eq('general cashbox (deposit+loan-repay)',S.balances.cashboxes['الخزنة العامة'],55000);
eq('no distribution before close date',/تم توزيع أرباح حتى/.test(c('distributeProfit',{From:today,To:today,Profit:5}).error),true);
// الرصيد الافتتاحي للعميل/المورد: المدير بس
c('saveParty',{Name:'رصيد قديم',Kind:'عميل',Opening_Balance:1234});
const ob=()=>rows('Parties').find(p=>p.Name==='رصيد قديم');
eq('admin sets party opening',ob().Opening_Balance,1234);
B.call('saveParty',{ID:ob().ID,Name:'رصيد قديم',Kind:'عميل',Opening_Balance:9},W);
eq('worker cannot change opening',ob().Opening_Balance,1234);
console.log('\n'+ok+' passed, '+fail+' failed');
