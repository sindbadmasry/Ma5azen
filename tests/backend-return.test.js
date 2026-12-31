// مرتجع الفواتير: بضاعة وحساب وتكلفة وضريبة، والحدود، والحذف، وإعادة حساب التكلفة، والإقفال
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d,t)=>B.call(a,d,t||T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id),st=id=>[mat(id).Stock,mat(id).Avg_Cost];
const inv=id=>rows('Transactions').filter(t=>t.Invoice_ID===id),f=(id,...k)=>inv(id).map(t=>k.map(x=>t[x]));
const D=n=>new Date(Date.UTC(2026,5,n,10)).toISOString();
const m=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:10,Sell_Price:30}).id;
const L=(q,p)=>[{Material_ID:m,Qty:q,Unit_Price:p}];
const p1=c('saveInvoice',{Type:'شراء',Date:D(1),Party:'مورد',Paid:0,lines:L(100,10)}).id;
const s1=c('saveInvoice',{Type:'بيع',Date:D(2),Party:'عميل',Paid:0,lines:L(40,30)}).id;
const ret=(of,q,x)=>c('saveReturn',Object.assign({Return_Of:of,Date:D(5),lines:[{Line:of+'-1',Qty:q}]},x));
// بيع
const p2=c('saveInvoice',{Type:'شراء',Date:D(3),Party:'مورد',Paid:0,lines:L(60,16)}).id;
eq('قبل المرتجع',st(m),[120,13]);
const r1=ret(s1,10);
eq('مرتجع بيع: دخل بتكلفته الأصلية وقيمته بالسالب',[r1.success,f(r1.id,'Qty','Total','Paid','Cost_Total','Return_Of'),st(m)],[true,[[-10,-300,0,-100,s1]],[130,12.769231]]);
eq('أكتر من الباقي يترفض',ret(s1,31).success,false);
eq('قيمة أكبر من الفاتورة تترفض',ret(s1,10,{lines:[{Line:s1+'-1',Qty:10,Total:301}]}).success,false);
eq('تاريخ قبل الفاتورة يترفض',ret(s1,1,{Date:D(1)}).success,false);
eq('الفاتورة اللي عليها مرتجع ماتتعدّلش ولا تتحذف',[c('saveInvoice',{ID:s1,Type:'بيع',Date:D(2),Party:'عميل',lines:L(40,31)}).success,c('deleteInvoice',{id:s1}).success],[false,false]);
eq('المرتجع مابيتعدّلش ولا بيرجع منه',[c('saveInvoice',{ID:r1.id,Type:'بيع',Date:D(5),Party:'عميل',lines:L(5,30)}).success,ret(r1.id,1).success],[false,false]);
const r2=ret(s1,30,{Paid:200,lines:[{Line:s1+'-1',Qty:30,Total:850}]});
eq('الباقي كله بقيمة أقل وجزء كاش',[r2.success,f(r2.id,'Total','Paid','Cost_Total'),mat(m).Stock],[true,[[-850,-200,-300]],160]);
eq('المتوسط رجع كأن مفيش بيع',Math.abs(mat(m).Avg_Cost-12.25)<0.0001,true);
eq('حذف المرتجع',[c('deleteInvoice',{id:r2.id}).success,mat(m).Stock,Math.abs(mat(m).Avg_Cost-12.769231)<0.0001],[true,130,true]);
// شراء
const r3=ret(p2,30);
eq('مرتجع شراء: خرج بسعر شرائه من غير ربح أو خسارة',[r3.success,f(r3.id,'Qty','Total','Cost_Total'),mat(m).Stock],[true,[[-30,-480,-480]],100]);
eq('المتوسط اتعدّل',mat(m).Avg_Cost,11.8);
const r4=ret(p1,60);
eq('مرتجع شراء كبير: خرج والمخزون سليم',[r4.success,mat(m).Stock,Math.abs(40*mat(m).Avg_Cost+f(r4.id,'Cost_Total')[0][0]*-1-1180)<0.01],[true,40,true]);
c('saveInvoice',{Type:'بيع',Date:D(6),Party:'عميل',Paid:0,lines:L(30,30)});
eq('مرتجع شراء أكتر من الموجود يترفض',ret(p1,20,{Date:D(7)}).success,false);
const v=()=>rows('Transactions').map(t=>[t.ID,t.Cost_Total]);const b4=[v(),st(m)];c('rebuildCosts',{});
eq('إعادة حساب التكلفة مابتغيّرش حاجة',[v(),st(m)],b4);
// شراء قديم بيغيّر تكلفة البيع، والمرتجع بيتبعه
c('saveInvoice',{Type:'شراء',Date:D(1),Party:'مورد',Paid:0,lines:L(100,20)});
eq('تكلفة المرتجع بتتبع تكلفة البيع',(()=>{const a=f(s1,'Cost_Total')[0][0]/40,b=-f(r1.id,'Cost_Total')[0][0]/10;return a>10&&Math.abs(a-b)<0.01;})(),true);
// نقدي + ضريبة + عبوات + كذا سطر
c('saveSetting',{key:'Tax_On',value:'نعم'});
const k=c('saveMaterial',{Name:'بطاريات',Unit:'قطعة',Buy_Price:5,Sell_Price:9,Packages:[{Name:'كرتونة',Factor:12,Buy_Price:60,Sell_Price:100}]}).id;
c('saveInvoice',{Type:'شراء',Date:D(8),Party:'مورد',Paid:0,lines:[{Material_ID:k,Qty:120,Unit_Price:5}]});
const s5=c('saveInvoice',{Type:'بيع',Date:D(9),Tax_Rate:14,lines:[{Material_ID:k,Pack_Name:'كرتونة',Pack_Qty:3,Unit_Price:100},{Material_ID:m,Qty:3,Unit_Price:33.33,Disc_Amount:1}]}).id;
eq('نقدي من غير اسم: لازم المبلغ كله يترد',ret(s5,12,{Date:D(9),Paid:0}).success,false);
const r5=ret(s5,12,{Date:D(9)});
eq('كرتونة رجعت كاش بضريبتها',[r5.success,f(r5.id,'Pack_Qty','Unit_Price','Total','Paid'),rows('Taxes').find(t=>t.Ref_ID===r5.id).Amount,rows('Taxes').find(t=>t.Ref_ID===r5.id).Paid],[true,[[-1,100,-100,-100]],-14,-14]);
const a=[1,2].map(()=>c('saveReturn',{Return_Of:s5,Date:D(9),lines:[{Line:s5+'-2',Qty:1}]}).id),z=c('saveReturn',{Return_Of:s5,Date:D(9),lines:[{Line:s5+'-2',Qty:1}]}).id;
eq('مجموع المرتجعات = قيمة السطر',Math.round(a.concat(z).reduce((s,i)=>s-f(i,'Total')[0][0],0)*100)/100,inv(s5)[1].Total);
eq('حذف مرتجع بيمسح ضريبته',[c('deleteInvoice',{id:r5.id}).success,rows('Taxes').some(t=>t.Ref_ID===r5.id)],[true,false]);
c('addUser',{username:'w',password:'1234',role:'worker'});const wt=B.call('login',{username:'w',password:'1234'}).token;
eq('الموظف مايعملش مرتجع',c('saveReturn',{Return_Of:s1,lines:[{Line:s1+'-1',Qty:1}]},wt).success,false);
// القفل والإقفال
const s6=c('saveInvoice',{Type:'بيع',Date:D(10),Party:'عميل',Paid:0,lines:L(10,30)}).id;
c('saveSetting',{key:'Lock_Date',value:'2026-06-12'});
eq('فترة مقفولة',[ret(s6,1,{Date:D(11)}).success,ret(s6,1,{Date:D(13)}).success],[false,true]);
c('saveSetting',{key:'Lock_Date',value:''});
const bal=()=>{const o={};rows('Parties').forEach(p=>{o[p.Name]=+p.Opening_Balance||0;});rows('Transactions').forEach(t=>{o[t.Party]=(o[t.Party]||0)+(t.Type==='بيع'?1:-1)*(t.Total-t.Paid);});return[Math.round(o['عميل']*100),Math.round(o['مورد']*100)];};
c('saveAdvance',{Type:'صرف',Holder:'سامي',Amount:500,Date:D(13)});
eq('رد فلوس من سلفة',ret(s6,2,{Date:D(14),Paid:60,Advance_Holder:'سامي'}).success,true);
const before=bal();const code=c('requestCode',{purpose:'close'}).code;const cl=c('closePeriod',{cutoff:D(20),code});
eq('الإقفال: أرصدة العملاء والموردين زي ما هي',[cl.success,bal()],[true,before]);
eq('السلفة نقصت برد الفلوس',rows('Advances').filter(x=>x.Holder==='سامي').reduce((s,x)=>s+(x.Type==='رد'?-1:1)*x.Amount,0),440);
console.log('\n'+ok+' passed, '+fail+' failed');process.exit(fail?1:0);
