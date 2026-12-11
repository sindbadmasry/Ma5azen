// قيمة ناتج الفرز لو فاضية: آخر سعر وحدة مسجل لنفس الصنف، ولو أول مرة: باقي تكلفة الخام موزعة بالكمية
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mix=c('saveMaterial',{Name:'خلطة',Unit:'كجم',Buy_Price:20,Sell_Price:25}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:0,Sell_Price:0}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:0,Sell_Price:0}).id;
const al=c('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Buy_Price:0,Sell_Price:0}).id;
c('saveInvoice',{Type:'شراء',Party:'مورد',Paid:0,lines:[{Material_ID:mix,Qty:1000,Unit_Price:20}]});
const batch=id=>rows('Sorts').filter(r=>r.Batch_ID===id);
const vals=id=>batch(id).map(r=>[r.Role,r.Material_Name,r.Value]);
const gain=id=>Math.round(batch(id).reduce((s,r)=>s+(r.Role==='خام'?-1:1)*r.Value,0)*100)/100;
// 1) أول مرة: لا يوجد سعر سابق → تكلفة الخام (100×20=2000) تتوزع بالكمية
const s1=c('saveSort',{Material_ID:mix,Qty:100,outputs:[{Material_ID:cu,Qty:30,Value:''},{Material_ID:fe,Qty:60}]});
eq('first time: cost split by qty',vals(s1.id),[['خام','خلطة',2000],['ناتج','نحاس',666.67],['ناتج','حديد',1333.33]]);
eq('first time: no gain / loss',gain(s1.id),0);
// 2) المدير يسجل قيم حقيقية: نحاس 200/كجم، حديد 15/كجم
const s2=c('saveSort',{Material_ID:mix,Qty:100,outputs:[{Material_ID:cu,Qty:30,Value:6000},{Material_ID:fe,Qty:60,Value:900}]});
eq('admin explicit values kept',vals(s2.id).slice(1),[['ناتج','نحاس',6000],['ناتج','حديد',900]]);
// 3) موظف بدون قيم → آخر سعر لكل صنف
c('addUser',{username:'w',password:'1',role:'worker',Warehouse_ID:'WH-MAIN'});const W=B.call('login',{username:'w',password:'1'}).token;
const s3=B.call('saveSort',{Warehouse_ID:'WH-MAIN',Material_ID:mix,Qty:50,outputs:[{Material_ID:cu,Qty:10,Value:''},{Material_ID:fe,Qty:20,Value:''}]},W);
eq('worker sort saved',s3.success,true);
eq('worker: last unit price used',vals(s3.id).slice(1),[['ناتج','نحاس',2000],['ناتج','حديد',300]]);
eq('worker: real gain (2300-1000)',gain(s3.id),1300);
// 4) خليط: صنف له سعر سابق + صنف جديد → الجديد ياخد باقي التكلفة
const s4=c('saveSort',{Material_ID:mix,Qty:100,outputs:[{Material_ID:fe,Qty:40,Value:''},{Material_ID:al,Qty:20,Value:''}]});
eq('mixed: last price + rest of cost',vals(s4.id).slice(1),[['ناتج','حديد',600],['ناتج','ألومنيوم',1400]]);
// 5) القيمة صفر صريحة تفضل صفر، والصفر لا يُعتبر "آخر سعر"
const s5=c('saveSort',{Material_ID:mix,Qty:10,outputs:[{Material_ID:cu,Qty:5,Value:0}]});
eq('explicit zero kept',vals(s5.id)[1][2],0);
const s6=c('saveSort',{Material_ID:mix,Qty:10,outputs:[{Material_ID:cu,Qty:5}]});
eq('zero row ignored as last price',vals(s6.id)[1][2],1000);
// 6) آخر سعر = الأحدث: المدير يعدّل سعر النحاس لـ 250
c('saveSort',{Material_ID:mix,Qty:10,outputs:[{Material_ID:cu,Qty:4,Value:1000}]});
const s7=B.call('saveSort',{Warehouse_ID:'WH-MAIN',Material_ID:mix,Qty:10,outputs:[{Material_ID:cu,Qty:2}]},W);
eq('latest price wins',vals(s7.id)[1][2],500);
eq('worker data still hides values','Value' in B.call('getAllData',{},W).Sorts[0],false);
console.log(`\n${ok} passed, ${fail} failed`);process.exit(fail?1:0);
