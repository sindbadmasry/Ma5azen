// الشيكات من الواجهة، حد الائتمان في فاتورة البيع، وتذكير واتساب
const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5206);const b=await chromium.launch();
const p=await b.newPage({viewport:{width:390,height:844}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
const W=ms=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:5206/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await W(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة',pass:'1234',pass2:'1234'});await x.createOffline();});await W(400);
const m=await app(async x=>{const A=(a,d)=>x.callApi(a,d);const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const m=(await A('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:10,Sell_Price:13})).id;
 await A('saveParty',{Name:'الصيني',Kind:'عميل',Phone:'01012345678',Credit_Limit:20000});
 await A('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'سيد',lines:[{Material_ID:m,Qty:10000,Unit_Price:10}]});
 await A('saveInvoice',{Type:'بيع',Date:d(100),Warehouse_ID:'WH-MAIN',Party:'الصيني',Paid:0,lines:[{Material_ID:m,Qty:1000,Unit_Price:13}]});
 await x.fetchData();return m;});
eq('limit saved',await app(x=>x.partyLimit('الصيني')),20000);
// فاتورة بيع هتعدّي الحد
eq('sale over limit warns',await app(async(x,m)=>{x.openTxModal('بيع');await new Promise(r=>setTimeout(r,100));const f=x.invForm;f.Party='الصيني';f.lines[0].Material_ID=m;x.setLineTon(f.lines[0],false);f.lines[0].Qty=1000;f.lines[0].Unit_Price=13;x.setPayMode('credit');
 const i=x.invLimitIssue;const r=[!!i,i&&/فوق حد الائتمان/.test(i.t),x.invAckNeeded];f.lines[0].Qty=100;const r2=!!x.invLimitIssue;x.invModal?x.invModal.show=false:0;x.txModal&&(x.txModal.show=false);return r.concat(r2);},m),[true,true,true,false]);
await app(x=>{x.closeAll&&x.closeAll();});
// تذكير واتساب
const wa=await app(x=>{let u='';const o=window.open;window.open=v=>{u=v;};x.waReminder('الصيني');window.open=o;return decodeURIComponent(u);});
eq('reminder text',[/wa\.me\/2?01012345678|wa\.me\/201012345678/.test(wa),/عليكم 13,000 ج/.test(wa),/منهم 13,000 ج من أكتر من 30 يوم/.test(wa)],[true,true,true]);
eq('alerts: >90 days debt',await app(x=>x.alerts.some(a=>a.k==='aged')),true);
// الشيكات من الواجهة
const V=require('./helpers/view')(p),chip=id=>p.click('.o-fch [data-chip="'+id+'"]');
await V.reports('الشيكات');
eq('cheques screen: pending first, as cards',await app(x=>[x.vw.act,x.vw.type,Object.keys(x.vw.flt)]),['cheques','kanban',['pend']]);
await p.locator('.o-new > button').click();await p.locator('.o-new .o-dd button:visible',{hasText:'شيك وارد'}).click();await W(150);
await app(x=>{const f=x.chq.form;f.Party='الصيني';f.Amount=5000;f.Number='777';const t=new Date();t.setDate(t.getDate()+2);f.Due_Date=x.dateKey(t);});
await p.click('.chq-save');await W(400);
eq('cheque saved, customer balance down',await app(x=>[x.cheques.length,x.partyBalance('الصيني'),x.chequeTotals.in]),[1,8000,5000]);
eq('due soon alert',await app(x=>x.alerts.some(a=>a.k==='chqsoon')),true);
const cash0=await app(x=>x.cashboxBalance(x.generalCb));eq('new cheque card shows',[await V.count(),await V.rec('الصيني').innerText().then(t=>['777','5,000','معلق'].every(s=>t.includes(s)))],[1,true]);
await V.rec('الصيني').locator('[data-act="ok"]').click();await W(150);
await p.click('.chq-ok');await W(400);
eq('cleared → cash in, pending 0',await app((x,c0)=>[x.cheques[0].Status,x.chequeTotals.in,x.cashboxBalance(x.generalCb)-c0],cash0),['اتصرف',0,5000]);
eq('ledger still balanced & reconciled',await app(x=>[x.ledOk,x.ledReconBad.length]),[true,0]);
eq('cleared cheque leaves the pending list',await V.count(),0);
await chip('done');await W(100);eq('…and is under cleared',await V.count(),1);
await V.act('الصيني','رجّعه معلق');await W(150);await app(x=>x.runConfirm());await W(400);
eq('back to pending',await app(x=>[x.cheques[0].Status,x.chequeTotals.in]),['معلق',5000]);
await chip('pend');await W(100);
await V.act('الصيني','مرتجع');await W(150);await app(x=>x.runConfirm());await W(400);
eq('bounced → back on customer',await app(x=>[x.cheques[0].Status,x.partyBalance('الصيني')]),['مرتجع',13000]);
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');
await b.close();srv.close();process.exit(fail?1:0);})();
