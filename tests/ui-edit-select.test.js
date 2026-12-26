// فتح فاتورة / نقل للتعديل: الصنف والعبوة لازم يظهروا مختارين في القوائم (مش «اختر الصنف»)
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5188);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5188/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'a',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const r=await app(async x=>{const A=(a,d)=>x.callApi(a,d);
 const m=(await A('saveMaterial',{Name:'خردة',Unit:'كجم',Packages:[{Name:'شيكارة',Factor:50}]})).id,m2=(await A('saveMaterial',{Name:'نحاس',Unit:'كجم'})).id;
 await A('saveWarehouse',{Name:'الكسارة'});
 const inv=await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'طلبة',Paid:0,lines:[{Material_ID:m2,Qty:500,Unit_Price:10},{Material_ID:m,Pack_Name:'شيكارة',Pack_Factor:50,Pack_Qty:4,Qty:'',Unit_Price:10}]});
 await x.fetchData();const w2=x.warehouses.find(w=>w.Name==='الكسارة').ID;
 const mv=await A('saveStockMove',{Type:'نقل',Material_ID:m,Pack_Name:'شيكارة',From_Warehouse:'WH-MAIN',To_Warehouse:w2,Qty_Sent:2,Qty_Received:2,Pack_Factor:50});
 await x.fetchData();x.go('moves');return [inv.success,inv.error||'',mv.success,mv.error||''];});
eq('seed',r,[true,'',true,'']);
const sel=s=>p.evaluate(s=>[...document.querySelectorAll(s)].filter(e=>e.offsetParent).map(e=>(e.selectedOptions[0]||{}).textContent.trim()),s);
for(const round of [1,2]){
 await app(x=>x.openEdit({type:'inv',rec:x.invoices[0]}));await p.waitForTimeout(400);
 eq('invoice items shown #'+round,(await sel('select[x-model="l.Material_ID"]')).map(t=>t.split(' (')[0]),['نحاس','خردة']);
 eq('invoice package shown #'+round,(await sel('select[x-model="l.Pack_Name"]')).map(t=>t.split(' (')[0]),['شيكارة']);
 await app(x=>{x.invModal.show=false;});await p.waitForTimeout(200);
}
await app(x=>x.openEdit({type:'move',rec:x.data.StockMoves[0]}));await p.waitForTimeout(400);
eq('move item shown',await sel('select[x-model="moveForm.Material_ID"]'),['خردة']);
eq('move package shown',(await sel('select[x-model="moveForm.Pack_Name"]')).map(t=>t.split(' (')[0]),['شيكارة']);
await app(x=>{x.moveModal.show=false;});
// تغيير الصنف من القائمة لسه شغال
await app(x=>x.openEdit({type:'inv',rec:x.invoices[0]}));await p.waitForTimeout(300);
await p.locator('select[x-model="l.Material_ID"]').first().selectOption({label:'خردة (متاح: 400 كجم)'},{timeout:500}).catch(async()=>{const v=await app(x=>x.materials.find(m=>m.Name==='خردة').ID);await p.locator('select[x-model="l.Material_ID"]').first().selectOption(v);});
eq('change still works',await app(x=>x.materialById(x.invForm.lines[0].Material_ID).Name),'خردة');
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
