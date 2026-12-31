// فواتير تحت المعاينة: البضاعة بتتحرك على طول، والحسابات بتستنى الاعتماد بالسعر النهائي أو الرجوع
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d,t)=>B.call(a,d,t||T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id),st=id=>[mat(id).Stock,mat(id).Avg_Cost];
const hold=id=>rows('Holds').filter(h=>h.Hold_ID===id),inv=id=>rows('Transactions').filter(t=>t.Invoice_ID===id);
const D=n=>new Date(Date.UTC(2026,5,n,10)).toISOString();
const m=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:10,Sell_Price:30}).id;
c('saveInvoice',{Type:'شراء',Date:D(1),Party:'مورد',lines:[{Material_ID:m,Qty:100,Unit_Price:10}]});
const L=(q,p)=>[{Material_ID:m,Qty:q,Unit_Price:p}];

eq('لازم اسم العميل',c('saveHold',{Type:'بيع',Date:D(2),lines:L(10,'')}).success,false);
eq('أكتر من المتاح يترفض',c('saveHold',{Type:'بيع',Party:'عميل',Date:D(2),lines:L(101,'')}).success,false);
const s=c('saveHold',{Type:'بيع',Party:'عميل',Date:D(2),lines:L(40,'')}).id;
eq('بيع تحت المعاينة: البضاعة خرجت ومفيش فاتورة',[st(m),rows('Transactions').length,hold(s)[0].Value,hold(s)[0].Status],[[60,10],1,400,'معلق']);
eq('الموظف مايعتمدش',(()=>{c('addUser',{username:'w',password:'1234',role:'worker'});const t=B.call('login',{username:'w',password:'1234'}).token;return c('decideHold',{id:s,ok:false},t).success;})(),false);
eq('اعتماد بسعر صفر من غير تأكيد يترفض',c('decideHold',{id:s,ok:true,invoice:{Party:'عميل',Date:D(4),lines:L(40,'')}}).success,false);
eq('والمعلّقة زي ما هي',[st(m),hold(s)[0].Status],[[60,10],'معلق']);
const r=c('decideHold',{id:s,ok:true,invoice:{Party:'عميل',Date:D(4),Paid:0,lines:L(30,20)}});
eq('اعتماد 30 من 40 بسعر أقل: الباقي رجع',[r.success,st(m),inv(r.id).map(t=>[t.Qty,t.Total,t.Cost_Total]),hold(s)[0].Status,hold(s)[0].Invoice_ID===r.id],[true,[70,10],[[30,600,300]],'اعتمد',true]);
eq('مايتقررش مرتين',c('decideHold',{id:s,ok:false}).success,false);

const b=c('saveHold',{Type:'شراء',Party:'مورد',Date:D(5),lines:L(30,20)}).id;
eq('شراء تحت المعاينة: دخل بالقيمة المتوقعة',st(m),[100,13]);
eq('تعديل',[c('saveHold',{ID:b,Type:'شراء',Party:'مورد',Date:D(5),lines:L(30,'')}).success,st(m)],[true,[100,10]]);
const r2=c('decideHold',{id:b,ok:true,invoice:{Party:'مورد',Date:D(6),Paid:0,lines:L(30,12)}});
eq('اعتماد الشراء بالسعر النهائي',[r2.success,st(m),inv(r2.id)[0].Total],[true,[100,10.6],360]);

const b2=c('saveHold',{Type:'شراء',Party:'مورد',Date:D(7),lines:L(50,20)}).id;
eq('شراء رجع للمورد: كل حاجة زي الأول',[c('decideHold',{id:b2,ok:false,reason:'مش مطابق'}).success,st(m),hold(b2)[0].Status,hold(b2)[0].Reason],[true,[100,10.6],'رجع','مش مطابق']);
const s2=c('saveHold',{Type:'بيع',Party:'عميل',Date:D(8),lines:L(10,30)}).id;
eq('بيع رجع',[c('decideHold',{id:s2,ok:false}).success,st(m)],[true,[100,10.6]]);
const s3=c('saveHold',{Type:'بيع',Party:'عميل',Date:D(9),lines:L(10,30)}).id;
eq('تعديل شراء قديم بيعدّل تكلفة المعلّقة',(()=>{c('saveInvoice',{Type:'شراء',Date:D(1),Party:'مورد',lines:L(130,20)});const x=mat(m);return Math.abs(hold(s3)[0].Value-10*x.Avg_Cost)<0.02&&x.Avg_Cost>10.6;})(),true);
eq('حذف المعلّقة يرجّع البضاعة',[c('deleteHold',{id:s3}).success,mat(m).Stock,hold(s3).length],[true,230,0]);
const s4=c('saveHold',{Type:'بيع',Party:'عميل',Date:D(10),lines:L(5,30)}).id;
const code=c('requestCode',{purpose:'close'}).code;
eq('إقفال الفترة بيستنى المعلّق',/تحت المعاينة/.test(c('closePeriod',{cutoff:D(20),code}).error||''),true);
c('saveSetting',{key:'Lock_Date',value:'2026-06-15'});
eq('فترة مقفولة: مفيش معلّقة بتاريخ قديم',c('saveHold',{Type:'بيع',Party:'عميل',Date:D(11),lines:L(5,30)}).success,false);
eq('ولا اعتماد بتاريخ مقفول',c('decideHold',{id:s4,ok:true,invoice:{Party:'عميل',Date:D(12),lines:L(5,30)}}).success,false);
eq('والاعتماد بتاريخ بعدها ينفع',c('decideHold',{id:s4,ok:true,invoice:{Party:'عميل',Date:D(18),lines:L(5,30)}}).success,true);
console.log('\n'+ok+' passed, '+fail+' failed');process.exit(fail?1:0);
