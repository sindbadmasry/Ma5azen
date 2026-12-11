// الفرز المستمر: خلطة مخصصة للفرز ← استخلاص بسعر القائمة (مكسب متحفظ) ← تصفية يدوية (استخراج/هالك/مكسب أو خسارة)
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const st=id=>{const r=rows('Stock').find(s=>s.Material_ID===id&&s.Warehouse_ID==='WH-MAIN');return r?r.Qty:0};
const mat=id=>rows('Materials').find(m=>m.ID===id);
const gains=()=>rows('Extracts').reduce((a,r)=>a+r.Gain,0);
const mix=c('saveMaterial',{Name:'خلطة موتورات',Unit:'طن',Buy_Price:10000,Sell_Price:0,For_Sorting:true}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:0,Sell_Price:0,Extract_Price:400}).id;
const al=c('saveMaterial',{Name:'ألومنيوم',Unit:'كجم',Buy_Price:0,Sell_Price:0,Extract_Price:80}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:0,Sell_Price:0,Extract_Price:15}).id;
eq('sheets by migration',[B.sheets.Extracts.rows[0].length,B.sheets.Settlements.rows[0][0]],[17,'ID']);
eq('flags stored',[mat(mix).For_Sorting,mat(cu).Extract_Price,mat(mix).Extract_Price],['نعم',400,0]);
eq('source must be for sorting',c('saveExtract',{Source_ID:cu,outputs:[{Material_ID:fe,Qty:1}]}).error,'اختر خلطة مخصصة للفرز');
const mix2=c('saveMaterial',{Name:'خلطة كابلات',Unit:'طن',Buy_Price:5000,Sell_Price:0,For_Sorting:true}).id;
eq('output cannot be a mix',c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:mix2,Qty:1}]}).error,'الناتج لا يكون خلطة فرز (خلطة كابلات)');
eq('duplicate line rejected',c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:fe,Qty:1},{Material_ID:fe,Qty:2}]}).error,'الصنف مكرر، اجمع كميته في سطر واحد');
// يناير
c('saveInvoice',{Type:'شراء',Party:'مورد',Paid:0,lines:[{Material_ID:mix,Qty:100,Unit_Price:10000}]});
const e1=c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:cu,Qty:1500},{Material_ID:al,Qty:1000},{Material_ID:fe,Qty:6000}]});
eq('extract 1 value',rows('Extracts').map(r=>r.Value),[600000,80000,90000]);
eq('no early gain (770k < 1M)',e1.gain,0);
eq('stocks',[st(mix),st(cu),st(al),st(fe)],[100,1500,1000,6000]);
eq('output cost = list price',[mat(cu).Avg_Cost,mat(fe).Avg_Cost],[400,15]);
c('saveInvoice',{Type:'شراء',Party:'مورد',Paid:0,lines:[{Material_ID:mix,Qty:50,Unit_Price:10000}]});
eq('extract 2',c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:cu,Qty:1000},{Material_ID:al,Qty:500},{Material_ID:fe,Qty:4000}]}).gain,0);
eq('sell mix as is',c('saveInvoice',{Type:'بيع',Party:'تاجر',Paid:0,lines:[{Material_ID:mix,Qty:5,Unit_Price:11000}]}).success,true);
eq('mix sale profit 5000',rows('Transactions').filter(t=>t.Type==='بيع').map(t=>t.Total-t.Cost_Total),[5000]);
eq('unsettled 145 t',st(mix),145);
// تصفية 120 طن
eq('settle more than remaining',c('saveSettlement',{Source_ID:mix,Qty:200}).error,'المتبقي من خلطة موتورات في المخزن الرئيسي هو 145 طن فقط');
const s1=c('saveSettlement',{Source_ID:mix,Qty:120,Notes:'الدفعة الأولى'}).settlement;
eq('settlement 1',[s1.Cost,s1.Out_Qty,s1.Out_Value,s1.Early_Gain,s1.Gain],[1200000,14,1270000,0,70000]);
eq('extraction % and waste',[Math.round(s1.Out_Qty/s1.Qty*1000)/10,s1.Qty-s1.Out_Qty],[11.7,106]);
eq('remaining 25 t',st(mix),25);
eq('extracts linked',rows('Extracts').every(r=>r.Settle_ID===s1.ID),true);
eq('settled extract locked',c('deleteExtract',{id:e1.id}).error,'لا يمكن حذف استخلاص بعد تصفيته (احذف التصفية الأول)');
eq('settled extract no edit',c('saveExtract',{ID:e1.id,Source_ID:mix,outputs:[{Material_ID:fe,Qty:1}]}).error,'لا يمكن تعديل استخلاص بعد تصفيته');
// فبراير: مكسب مبكر
const e3=c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:cu,Qty:750}]});
eq('early gain 300k - 250k',e3.gain,50000);
const e4=c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:fe,Qty:1000}]});
eq('more early gain = full value',e4.gain,15000);
eq('edit recomputes gain',[c('saveExtract',{ID:e4.id,Source_ID:mix,outputs:[{Material_ID:fe,Qty:2000}]}).success,rows('Extracts').find(r=>r.Batch_ID===e4.id).Gain],[true,30000]);
eq('cannot unmark with pending',c('saveMaterial',{ID:mix,Name:'خلطة موتورات',Unit:'طن',For_Sorting:false}).error,'الخلطة عليها استخلاص لم يُصفَّ بعد، اعمل تصفية الأول');
const s2=c('saveSettlement',{Source_ID:mix,Qty:25}).settlement;
eq('settlement 2: no double gain',[s2.Cost,s2.Out_Value,s2.Early_Gain,s2.Gain],[250000,330000,80000,0]);
eq('total sorting gain',gains()+rows('Settlements').reduce((a,r)=>a+r.Gain,0),150000);
// حالة خسارة
c('saveInvoice',{Type:'شراء',Party:'مورد',Paid:0,lines:[{Material_ID:mix,Qty:120,Unit_Price:10000}]});
c('saveExtract',{Source_ID:mix,outputs:[{Material_ID:cu,Qty:2250}]});
const s3=c('saveSettlement',{Source_ID:mix,Qty:120}).settlement;
eq('loss settlement',[s3.Out_Value,s3.Gain,Math.round(s3.Out_Qty/s3.Qty*1000)/10],[900000,-300000,1.9]);
// حذف تصفية: آخر واحدة بس، وترجّع الرصيد والاستخلاص
eq('delete older settlement rejected',c('deleteSettlement',{id:s2.ID}).error,'احذف آخر تصفية للخلطة دي الأول');
eq('delete last settlement',c('deleteSettlement',{id:s3.ID}).success,true);
eq('restored',[st(mix),mat(mix).Avg_Cost,rows('Extracts').filter(r=>!r.Settle_ID).length,rows('Settlements').length],[120,10000,1,2]);
// موظف: يستخلص بسعر القائمة، بدون قيم، ولا يصفّي
c('addUser',{username:'w',password:'1',role:'worker',warehouse:'WH-MAIN'});const W=B.call('login',{username:'w',password:'1'}).token;
eq('worker extract',B.call('saveExtract',{Source_ID:mix,outputs:[{Material_ID:al,Qty:100,Price:999}]},W).success,true);
eq('worker uses list price',rows('Extracts').slice(-1)[0].Value,8000);
eq('worker cannot edit',B.call('saveExtract',{ID:e3.id,Source_ID:mix,outputs:[{Material_ID:al,Qty:1}]},W).error,'هذه العملية متاحة للمدير فقط');
const wd=B.call('getAllData',{},W);
eq('worker data hides money',['Value' in wd.Extracts[0],'Gain' in wd.Extracts[0],'Extract_Price' in wd.Materials[0],wd.Settlements.length],[false,false,false,0]);
eq('old batch sort removed',c('saveSort',{Material_ID:mix,Qty:1,outputs:[]}).success,false);
// حذف خامة مستخدمة ممنوع
eq('cannot delete used mix',/لا يمكن/.test(c('deleteMaterial',{id:mix}).error||''),true);
console.log(`\n${ok} passed, ${fail} failed`);process.exit(fail?1:0);
