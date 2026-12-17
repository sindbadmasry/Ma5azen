// التكلفة المتوسطة بترتيب التواريخ: تعديل/حذف عملية قديمة أو تسجيل عملية بتاريخ قديم
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id);
const sale=inv=>rows('Transactions').filter(t=>t.Invoice_ID===inv).map(t=>t.Cost_Total);
const D=n=>{const d=new Date('2026-06-01T10:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString();};
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:10,Sell_Price:30}).id;

// 1) تعديل فاتورة شرا قديمة بعد ما اتباع منها
const p1=c('saveInvoice',{Type:'شراء',Date:D(1),Party:'أ',lines:[{Material_ID:cu,Qty:100,Unit_Price:10}]}).id;
c('saveInvoice',{Type:'شراء',Date:D(2),Party:'ب',lines:[{Material_ID:cu,Qty:100,Unit_Price:20}]});
const s1=c('saveInvoice',{Type:'بيع',Date:D(3),Party:'ع',lines:[{Material_ID:cu,Qty:100,Unit_Price:30}]}).id;
eq('in order: avg 15, sale cost 1500',[mat(cu).Avg_Cost,sale(s1)],[15,[1500]]);
eq('edit old purchase price 10 → 12',c('saveInvoice',{ID:p1,Type:'شراء',Date:D(1),Party:'أ',lines:[{Material_ID:cu,Qty:100,Unit_Price:12}]}).success,true);
eq('after edit: avg 16, sale cost 1600',[mat(cu).Avg_Cost,sale(s1)],[16,[1600]]);

// 2) شرا بتاريخ قديم (قبل البيعة)
const w=c('saveStockMove',{Type:'هالك',Material_ID:cu,From_Warehouse:'WH-MAIN',Waste_Qty:10,Date:D(4)});
eq('waste at avg 16',rows('StockMoves').find(m=>m.ID===w.id).Cost_Value,160);
const p0=c('saveInvoice',{Type:'شراء',Date:D(2),Party:'ج',lines:[{Material_ID:cu,Qty:200,Unit_Price:13}]}).id;
// يوم 1: 100×12، يوم 2: 100×20 ثم 200×13 → (1200+2000+2600)/400 = 14.5
eq('back-dated purchase: avg 14.5',mat(cu).Avg_Cost,14.5);
eq('sale and waste re-costed',[sale(s1),rows('StockMoves').find(m=>m.ID===w.id).Cost_Value],[[1450],145]);

// 3) حذف الفاتورة القديمة يرجّع الحساب
eq('delete back-dated purchase',c('deleteInvoice',{id:p0}).success,true);
eq('after delete: back to 16',[mat(cu).Avg_Cost,sale(s1),rows('StockMoves').find(m=>m.ID===w.id).Cost_Value],[16,[1600],160]);

// 4) بيعة بتاريخ قديم بتغيّر الرصيد اللي بيتوزن بيه الشرا اللي بعدها
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:5,Sell_Price:9}).id;
c('saveInvoice',{Type:'شراء',Date:D(1),Party:'أ',lines:[{Material_ID:fe,Qty:100,Unit_Price:5}]});
c('saveInvoice',{Type:'شراء',Date:D(5),Party:'أ',lines:[{Material_ID:fe,Qty:100,Unit_Price:10}]});
eq('iron avg 7.5',mat(fe).Avg_Cost,7.5);
const s2=c('saveInvoice',{Type:'بيع',Date:D(3),Party:'ع',lines:[{Material_ID:fe,Qty:100,Unit_Price:9}]}).id;
eq('back-dated sale: cost at day-3 avg (5), later purchase is all of the stock',[sale(s2),mat(fe).Avg_Cost],[[500],10]);

// 4ب) بيعة بتاريخ قبل ما الصنف يدخل: بتاخد تكلفة أول دخول بعدها
const zn=c('saveMaterial',{Name:'زنك',Unit:'كجم',Buy_Price:0,Sell_Price:40}).id;
c('saveInvoice',{Type:'شراء',Date:D(6),Party:'أ',lines:[{Material_ID:zn,Qty:50,Unit_Price:30}]});
const s3=c('saveInvoice',{Type:'بيع',Date:D(6),Party:'ع',lines:[{Material_ID:zn,Qty:20,Unit_Price:40}]}).id;
c('saveInvoice',{ID:s3,Type:'بيع',Date:D(2),Party:'ع',lines:[{Material_ID:zn,Qty:20,Unit_Price:40}]});
eq('sold before it entered: cost from next purchase, stock value kept',[sale(s3),mat(zn).Avg_Cost],[[600],30]);
// 5) العمليات العادية بالترتيب ما بتتأثرش
const al=c('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Buy_Price:50,Sell_Price:70,Stock:10}).id;
c('saveInvoice',{Type:'شراء',Party:'أ',lines:[{Material_ID:al,Qty:30,Unit_Price:60}]});
eq('creation stock counted at creation price',mat(al).Avg_Cost,57.5);
eq('rebuild finds nothing to change',c('rebuildCosts',{dry:true}).rows,[]);

// 6) إعادة حساب الكل: بيانات اتلخبطت من غير الإصلاح
const r=B.sheets.Materials.rows;const h=r[0];const i=r.findIndex(x=>x[0]===cu);r[i][h.indexOf('Avg_Cost')]=16.88;
const dry=c('rebuildCosts',{dry:true});
eq('dry run lists drift',[dry.dry,dry.rows.map(x=>[x.name,x.from,x.to])],[true,[['نحاس',16.88,16]]]);
eq('dry run writes nothing',mat(cu).Avg_Cost,16.88);
eq('apply',c('rebuildCosts',{}).rows.length,1);
eq('fixed',mat(cu).Avg_Cost,16);
eq('audit logged',rows('AuditLog').some(a=>a.Action==='إعادة حساب التكلفة'),true);
const V=(c('addUser',{username:'v',password:'1234',role:'viewer'}),B.call('login',{username:'v',password:'1234'}).token);
eq('viewer cannot rebuild',B.call('rebuildCosts',{dry:true},V).success,false);

// 7) بعد الإقفال: البداية من رصيد وتكلفة يوم الإقفال
const code=c('requestCode',{purpose:'close'}).code;
eq('close',c('closePeriod',{code,cutoff:D(10)}).success,true);
const base=JSON.parse(rows('Settings').find(s=>s.Key==='Cost_Base').Value);
eq('base saved at cutoff',[base[cu].q,base[cu].avg,base[fe].q,base[fe].avg],[90,16,100,10]);
const p9=c('saveInvoice',{Type:'شراء',Date:D(12),Party:'أ',lines:[{Material_ID:cu,Qty:10,Unit_Price:26}]}).id;
const s9=c('saveInvoice',{Type:'بيع',Date:D(13),Party:'ع',lines:[{Material_ID:cu,Qty:50,Unit_Price:30}]}).id;
eq('after close avg 17',[mat(cu).Avg_Cost,sale(s9)],[17,[850]]);
c('saveInvoice',{ID:p9,Type:'شراء',Date:D(12),Party:'أ',lines:[{Material_ID:cu,Qty:10,Unit_Price:36}]});
eq('edit after close uses base: avg 18',[mat(cu).Avg_Cost,sale(s9)],[18,[900]]);
console.log(ok+' ok, '+fail+' failed');process.exit(fail?1:0);
