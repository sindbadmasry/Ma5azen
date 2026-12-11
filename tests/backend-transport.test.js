const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id);
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:100,Sell_Price:120}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:10,Sell_Price:12}).id;
// purchase with transport per ton, capitalized, 2 lines -> allocation by value
const p1=c('saveInvoice',{Type:'شراء',Party:'مورد',lines:[{Material_ID:cu,Qty:1000,Unit_Price:100},{Material_ID:fe,Qty:1000,Unit_Price:10}],Transport:{Mode:'ton',Rate:550,Party:'سيد',In_Cost:true}});
eq('purchase ok',p1.success,true);
const ex=()=>rows('Expenses');
eq('transport expense',ex().map(e=>[e.Category,e.Amount,e.Ref_ID===p1.id,e.In_Cost,e.Credit,e.Cashbox_ID!=='',e.Rate_Mode,e.Rate]),[['نقل',1100,true,'نعم','',true,'ton',550]]);
eq('avg cost includes transport',[mat(cu).Avg_Cost,mat(fe).Avg_Cost],[101,10.1]);
eq('cost totals',rows('Transactions').map(t=>t.Cost_Total),[101000,10100]);
// errors
eq('credit needs party',c('saveInvoice',{Type:'شراء',lines:[{Material_ID:cu,Qty:1,Unit_Price:1}],Transport:{Mode:'fixed',Amount:50,Credit:true}}).error,'اكتب اسم الناقل لتسجيل مصاريف النقل آجلاً على حسابه');
eq('no partial writes',[rows('Transactions').length,ex().length],[2,1]);
eq('linked expense locked',c('deleteExpense',{id:ex()[0].ID}).success,false);
eq('linked expense edit locked',c('saveExpense',{ID:ex()[0].ID,Category:'x',Amount:5}).success,false);
// edit: credit, not capitalized
eq('edit ok',c('saveInvoice',{ID:p1.id,Type:'شراء',Party:'مورد',lines:[{Material_ID:cu,Qty:1000,Unit_Price:100},{Material_ID:fe,Qty:1000,Unit_Price:10}],Transport:{Mode:'fixed',Amount:800,Party:'سيد',Credit:true,In_Cost:false}}).success,true);
eq('edited expense',ex().map(e=>[e.Amount,e.Credit,e.In_Cost,e.Cashbox_ID,e.Party,e.Ref_ID===p1.id]),[[800,'نعم','','','سيد',true]]);
eq('avg back to price',[mat(cu).Avg_Cost,mat(fe).Avg_Cost],[100,10]);
// failed edit rolls back transport too
eq('failed edit',c('saveInvoice',{ID:p1.id,Type:'شراء',lines:[{Material_ID:cu,Qty:1,Unit_Price:1}],Transport:{Mode:'fixed',Amount:5,Credit:true}}).success,false);
eq('rollback kept transport',ex().map(e=>[e.Amount,e.Credit,e.Party]),[[800,'نعم','سيد']]);
// transfer with transport
const wh2=c('saveWarehouse',{Name:'مخزن 2'}).id;
const tr=c('saveStockMove',{Type:'نقل',Material_ID:cu,From_Warehouse:'WH-MAIN',To_Warehouse:wh2,Qty_Sent:200,Transport:{Mode:'unit',Rate:1.5}});
eq('transfer ok',tr.success,true);
eq('transfer expense',ex().filter(e=>e.Ref_ID===tr.id).map(e=>[e.Amount,e.In_Cost,e.Warehouse_ID]),[[300,'','WH-MAIN']]);
eq('transfer edit',c('saveStockMove',{ID:tr.id,Type:'نقل',Material_ID:cu,From_Warehouse:'WH-MAIN',To_Warehouse:wh2,Qty_Sent:100}).success,true);
eq('transport removed on edit without it',ex().filter(e=>e.Ref_ID===tr.id).length,0);
const tr2=c('saveStockMove',{Type:'نقل',Material_ID:cu,From_Warehouse:'WH-MAIN',To_Warehouse:wh2,Qty_Sent:50,Transport:{Mode:'fixed',Amount:100}});
eq('delete transfer removes expense',[c('deleteStockMove',{id:tr2.id}).success,ex().filter(e=>e.Ref_ID===tr2.id).length],[true,0]);
// capitalized purchase again for period close
const p2=c('saveInvoice',{Type:'شراء',Party:'مورد',lines:[{Material_ID:cu,Qty:100,Unit_Price:100}],Transport:{Mode:'fixed',Amount:200,In_Cost:true}});
c('saveExpense',{Category:'كهرباء',Amount:50});
const code=c('requestCode',{purpose:'close'}).code;
const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10);
const cl=c('closePeriod',{code,cutoff:tomorrow});
eq('close ok',cl.success,true);
const per=JSON.parse(rows('Periods').slice(-1)[0].Summary);
eq('period expenses exclude capitalized',[per.expenses.total,per.expenses.inCost,per.expenses.byCategory],[850,200,{'نقل':800,'كهرباء':50}]);
eq('carrier balance carried',rows('Parties').filter(p=>p.Name==='سيد').map(p=>p.Opening_Balance),[-800]);
eq('cash: warehouse box paid purchases+capitalized transport, credit untouched',rows('Cashboxes').map(c=>c.Opening_Balance).slice(0,2),[-50,-120200]);
// deleting invoice removes its transport
const p3=c('saveInvoice',{Type:'شراء',lines:[{Material_ID:fe,Qty:10,Unit_Price:10}],Transport:{Mode:'fixed',Amount:20}});
eq('delete invoice removes expense',[c('deleteInvoice',{id:p3.id}).success,ex().filter(e=>e.Ref_ID===p3.id).length],[true,0]);
console.log(ok+' passed, '+fail+' failed');
