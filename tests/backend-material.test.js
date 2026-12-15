/* الصنف: الوحدة كلمة بس، وتغيير الوحدة لصنف عليه حركات محتاج تأكيد */
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mat=id=>rows('Materials').find(m=>m.ID===id);
const UNIT_ERR='الوحدة كلمة بس (كجم، طن، قطعة) — لو فيه وزن عبوة ضيفه في العبوات';

// ---------- الوحدة كلمة بس ----------
eq('digits in unit rejected',c('saveMaterial',{Name:'معادن',Unit:'كجم170'}).error,UNIT_ERR);
eq('digits before unit rejected',c('saveMaterial',{Name:'معادن',Unit:'20كجم'}).error,UNIT_ERR);
eq('arabic digits rejected',c('saveMaterial',{Name:'معادن',Unit:'كجم١٧٠'}).error,UNIT_ERR);
eq('nothing saved',rows('Materials').length,0);
const fe=c('saveMaterial',{Name:'خردة',Unit:'كجم',Buy_Price:16,Packages:[{Name:'شيكارة',Factor:170}]}).id;
eq('kg item with a package',[mat(fe).Unit,JSON.parse(mat(fe).Packages).map(p=>[p.Name,p.Factor])],['كجم',[['شيكارة',170]]]);
const li=c('saveMaterial',{Name:'زيت',Unit:'لتر'}).id;
eq('custom word unit ok',mat(li).Unit,'لتر');
eq('empty unit = كجم',mat(c('saveMaterial',{Name:'كرتون',Unit:''}).id).Unit,'كجم');

// ---------- تغيير الوحدة ----------
eq('unused item: unit change ok',c('saveMaterial',{ID:li,Name:'زيت',Unit:'قطعة'}).success,true);
c('saveInvoice',{Type:'شراء',Party:'طلبة',lines:[{Material_ID:fe,Qty:1000,Unit_Price:16.5}]});
const r=c('saveMaterial',{ID:fe,Name:'خردة',Unit:'طن',Buy_Price:16});
eq('used item: unit change needs ok',[r.success,r.error],[false,'الصنف ليه رصيد وحركات متسجلة بالـكجم — تغيير الوحدة مش بيحوّل الكميات']);
eq('unit unchanged after refusal',mat(fe).Unit,'كجم');
eq('same kind (كيلو) is not a change',c('saveMaterial',{ID:fe,Name:'خردة',Unit:'كيلو',Buy_Price:16}).success,true);
eq('confirmed change saved',[c('saveMaterial',{ID:fe,Name:'خردة',Unit:'طن',Buy_Price:16,Unit_OK:true}).success,mat(fe).Unit],[true,'طن']);
// بيانات قديمة: «كجم170» تتصلّح لـ«كجم» من غير تأكيد (نفس النوع)
const old=c('saveMaterial',{Name:'معادن',Unit:'كجم'}).id;
{ const sh=B.sheets.Materials,H=sh.rows[0];sh.rows.find(x=>x[H.indexOf('ID')]===old)[H.indexOf('Unit')]='كجم170';B.reset&&B.reset(); }
c('saveInvoice',{Type:'شراء',Party:'طلبة',lines:[{Material_ID:old,Qty:340,Unit_Price:30}]});
eq('legacy unit fixed without confirm',[c('saveMaterial',{ID:old,Name:'معادن',Unit:'كجم',Packages:[{Name:'شيكارة',Factor:170}]}).success,mat(old).Unit],[true,'كجم']);
eq('duplicate package names rejected',c('saveMaterial',{ID:old,Name:'معادن',Unit:'كجم',Packages:[{Name:'شيكارة',Factor:170},{Name:'شيكارة',Factor:50}]}).error,'يوجد عبوتان بنفس الاسم');

console.log(ok+' passed, '+fail+' failed');process.exit(fail?1:0);
