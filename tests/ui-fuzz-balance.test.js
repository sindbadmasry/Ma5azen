const {chromium}=require('playwright');
// اختبار عشوائي: مئات العمليات من كل الأنواع بتواريخ قديمة وتعديل وحذف، وبعد كل واحدة الميزانية لازم تتوازن
const N=+process.env.N||120, SEEDS=[3,11];let fails=0;
(async()=>{const srv=await require('./helpers/server')(5181);const b=await chromium.launch();
await Promise.all(SEEDS.map(async SEED=>{const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5181/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'a',pass:'1234',pass2:'1234'});await x.createOffline();});await p.waitForTimeout(400);
const res=await app(async (x,[N,SEED])=>{
 let s=SEED;const R=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};const pick=a=>a[Math.floor(R()*a.length)];const ri=(a,b)=>a+Math.floor(R()*(b-a+1));
 let last=[];const A=async(a,d)=>{last.push([a,JSON.parse(JSON.stringify(d))]);try{return await x.callApi(a,d);}catch(e){return {error:String(e)}}};
 const d=n=>{const t=new Date();t.setDate(t.getDate()-n);return x.dateKey(t);};
 const cb=x.data.Cashboxes[0];await A('saveCashbox',{ID:cb.ID,Name:cb.Name,Opening_Balance:500000});
 const pa=(await A('savePartner',{Name:'أحمد',Kind:'شريك',Share:60})).id;await A('savePartner',{Name:'محمود',Kind:'شريك',Share:40});
 const wh2=(await A('saveWarehouse',{Name:'الكسارة'})).id;
 const mats=[];for(const n of ['نحاس','حديد','ألومنيوم','خلطة','بلاستيك'])mats.push((await A('saveMaterial',{Name:n,Unit:'كجم'})).id);
 const w=(await A('saveWorker',{Name:'رضا',Pay_Type:'شهري',Rate:4000})).id;
 const parties=['مصنع','تاجر','سيد','الصيني'];const WH=['WH-MAIN',wh2];
 await x.fetchData();
 const log=[],bad=[];const cnt={};let okN=0;
 const ops={
  buy:()=>A('saveInvoice',{Type:'شراء',Date:d(ri(0,60)),Warehouse_ID:pick(WH),Party:pick(parties),Paid:pick([0,'',ri(0,5000)]),lines:[{Material_ID:pick(mats),Qty:ri(50,2000),Unit_Price:ri(5,200),...(R()<.4?{Disc_Qty:ri(1,40),Disc_Amount:pick([0,ri(1,100)])}:{})}]}),
  sell:()=>A('saveInvoice',{Type:'بيع',Date:d(ri(0,60)),Warehouse_ID:pick(WH),Party:pick(parties),Paid:pick([0,'',ri(0,5000)]),lines:[{Material_ID:pick(mats),Qty:ri(10,500),Unit_Price:ri(5,250),...(R()<.4?{Disc_Qty:ri(1,9),Disc_Amount:pick([0,ri(1,50)])}:{})}]}),
  pay:()=>A('savePayment',{Type:pick(['قبض','صرف']),Date:d(ri(0,60)),Party:pick(parties),Amount:ri(100,8000)}),
  exp:()=>A('saveExpense',{Category:pick(['نقل','كهرباء','إيجار']),Amount:ri(50,3000),Date:d(ri(0,60)),Warehouse_ID:pick(WH)}),
  waste:()=>A('saveStockMove',{Type:'هالك',Material_ID:pick(mats),From_Warehouse:pick(WH),Waste_Qty:ri(1,30),Date:d(ri(0,60))}),
  add:()=>{const src=pick(mats),to=pick(mats.filter(m=>m!==src));return A('saveSort',{Source_ID:src,Warehouse_ID:pick(WH),Date:d(ri(0,60)),outputs:[{Material_ID:to,Qty:ri(1,50),Price:Math.round(x.matAvg(src)*100)/100}]});},
  move:()=>{const f=pick(WH);const q=ri(10,300);return A('saveStockMove',{Type:'نقل',Material_ID:pick(mats),From_Warehouse:f,To_Warehouse:WH.find(v=>v!==f),Qty_Sent:q,Qty_Received:q-ri(0,5),Date:d(ri(0,60)),...(R()<.3?{Transport:{Mode:'fixed',Amount:ri(50,500)}}:{})});},
  count:()=>{const m=pick(mats),wh=pick(WH);return A('saveStockMove',{Type:'جرد',Material_ID:m,From_Warehouse:wh,Actual_Qty:Math.max(0,Math.round(x.stockIn(m,wh)-ri(-20,40)))});},
  sort:()=>{const src=pick(mats),wh=pick(WH),st=x.stockIn(src,wh),av=x.matAvg(src);if(st<20)return {error:'skip'};const outs=[...new Set([pick(mats),pick(mats)])].filter(v=>v!==src).map(m=>({Material_ID:m,Qty:Math.round(st*R()*0.3),Price:Math.round(av*R()*1.1*100)/100}));return A('saveSort',{Source_ID:src,Warehouse_ID:wh,Date:d(ri(0,60)),Waste_Qty:Math.round(st*0.05),outputs:outs});},
  ptx:()=>A('savePartnerTx',{Partner_ID:pa,Type:pick(['إيداع','سحب']),Amount:ri(500,20000),Date:d(ri(0,60))}),
  goods:()=>A('savePartnerTx',{Partner_ID:pa,Type:'بضاعة',Material_ID:pick(mats),Qty:ri(1,30),Amount:ri(10,3000),Warehouse_ID:'WH-MAIN',Date:d(ri(0,60))}),
  wtx:()=>A('saveWorkerTx',{Worker_ID:w,Type:pick(['حافز','خصم','سلفة','صرف']),Amount:ri(50,1500),Date:d(ri(0,60))}),
  adv:()=>A('saveAdvance',{Type:pick(['صرف','رد']),Holder:'مندوب',Amount:ri(100,2000),Date:d(ri(0,60))}),
  ctr:()=>A('saveCashTransfer',{From_Cashbox:'CB-MAIN',To_Cashbox:'CB-GENERAL',Amount:ri(100,3000),Date:d(ri(0,60))}),
  wo:()=>A('saveWriteOff',{Party:pick(parties),Type:'خصم مسموح',Amount:ri(10,300),Date:d(ri(0,60))}),
  cc:()=>A('saveCashCount',{Cashbox_ID:'CB-MAIN',Type:pick(['زيادة','عجز']),Amount:ri(10,300),Date:d(ri(0,60))}),
  ptr:()=>A('savePartyTransfer',{From_Party:'مصنع',To_Party:'تاجر',Amount:ri(10,900),Date:d(ri(0,60))}),
  del:async()=>{const k=pick([['Transactions','deleteInvoice','Invoice_ID'],['StockMoves','deleteStockMove','ID'],['Sorts','deleteSort','Batch_ID'],['Payments','deletePayment','ID'],['Expenses','deleteExpense','ID']]);const rows=x.data[k[0]]||[];if(!rows.length)return {error:'skip'};const r=pick(rows);return A(k[1],{id:r[k[2]]||r.ID});},
  editSort:async()=>{const bs=x.sortBatches;if(!bs.length)return {error:'skip'};const bt=pick(bs);return A('saveSort',{ID:bt.ID,Source_ID:bt.raw.Material_ID,Warehouse_ID:bt.raw.Warehouse_ID,Date:x.dateKey(bt.Date),Waste_Qty:0,outputs:bt.outputs.map(o=>({Material_ID:o.Material_ID,Qty:Math.round(x.num(o.Qty)*0.8),Price:Math.round(x.num(o.Value)/x.num(o.Qty)*100)/100}))});},
  editInv:async()=>{const inv=x.invoices.filter(i=>i.lines.length);if(!inv.length)return {error:'skip'};const i=pick(inv);return A('saveInvoice',{ID:i.ID,Type:i.Type,Date:d(ri(0,60)),Warehouse_ID:x.txWh(i),Party:i.Party,Paid:i.Paid,lines:i.lines.map(l=>({Material_ID:l.Material_ID,Qty:x.num(l.Qty)+(i.Type==='شراء'?x.num(l.Disc_Qty):0)+ri(-5,5),Unit_Price:x.num(l.Unit_Price)+ri(-2,2),Disc_Qty:R()<.5?ri(0,4):'',Disc_Amount:''}))});},
 };
 const W=['buy','buy','buy','sell','sell','sell','pay','exp','waste','add','move','count','sort','sort','ptx','goods','wtx','adv','ctr','wo','cc','ptr','del','editSort','editInv'];
 const H=[];for(let i=0;i<N;i++){const k=pick(W);last=[];const pre=JSON.parse(JSON.stringify(x.capital.now));const r=await ops[k]();await x.fetchData();
  const c=x.capital;const neg=x.materials.flatMap(m=>WH.map(wh=>[m.Name,wh,x.stockIn(m.ID,wh)])).filter(v=>v[2]<-0.001);const navg=x.materials.filter(m=>x.matAvg(m.ID)<0).map(m=>m.Name);
  if(r&&r.success){okN++;cnt[k]=(cnt[k]||0)+1;}
  if(Math.abs(c.diff)>=3||neg.length||navg.length){const led=x.materials.map(m=>{const id=m.ID,n=v=>x.num(v);let L=0;
   (x.data.Transactions||[]).filter(t=>t.Material_ID===id).forEach(t=>{L+=t.Type==='شراء'?(t.Cost_Total===''||t.Cost_Total==null?n(t.Total):n(t.Cost_Total)):-n(t.Cost_Total);});
   (x.data.StockMoves||[]).filter(t=>t.Material_ID===id).forEach(t=>{L-=n(t.Cost_Value);});
   (x.data.PartnerTx||[]).filter(t=>t.Material_ID===id&&t.Type==='بضاعة').forEach(t=>{L-=n(t.Cost_Value);});
   (x.data.Sorts||[]).filter(t=>t.Material_ID===id).forEach(t=>{L+=(t.Role==='خام'?-1:1)*n(t.Value);});
   const tr=(x.data.StockMoves||[]).filter(t=>t.Material_ID===id&&t.Type==='نقل');
   const act=x.round(x.matQty(m)*x.matAvg(id));return [m.Name,x.round(L),act,x.round(act-L),x.matQty(m),x.matAvg(id)];}).filter(r=>Math.abs(r[3])>=1);
  const dry=await A('rebuildCosts',{dry:true});await A('rebuildCosts',{});await x.fetchData();const after=x.capital.diff;
  const lm=led.length?x.materials.find(m=>m.Name===led[0][0]).ID:null;const pick2=(o,ks)=>Object.fromEntries(ks.map(k=>[k,o[k]]));
  const rows=lm?[].concat((x.data.Transactions||[]).filter(t=>t.Material_ID===lm).map(t=>['T',x.dateKey(t.Date),t.Type,t.Qty,t.Total,t.Cost_Total,t.Disc_Qty,t.Warehouse_ID])).concat((x.data.StockMoves||[]).filter(t=>t.Material_ID===lm).map(t=>['M',x.dateKey(t.Date),t.Type,t.Qty_Sent,t.Qty_Received,t.Waste_Qty,t.Cost_Value,t.From_Warehouse,t.To_Warehouse])).concat((x.data.PartnerTx||[]).filter(t=>t.Material_ID===lm).map(t=>['P',x.dateKey(t.Date),t.Type,t.Qty,t.Cost_Value])).concat((x.data.Sorts||[]).filter(t=>t.Material_ID===lm).map(t=>['S',x.dateKey(t.Date),t.Role,t.Qty,t.Value,t.Waste_Qty,t.Batch_ID])).concat((x.data.Transport||[]).filter(t=>t.Material_ID===lm).map(t=>['TR',JSON.stringify(t)])).sort((a,b)=>a[1]<b[1]?-1:1):[];
  bad.push({rows,dry,after,led,i,k,ok:!!(r&&r.success),err:r&&r.error,diff:c.diff,neg,navg,last,pre,now:c.now,hist:H.slice(-4)});break;}
  H.push([k,r&&r.success,JSON.stringify(last).slice(0,400)]);
 }
 const aud=(x.audit&&x.audit.items)||x.audItems||null;
 x.setAll();const lg={ok:x.ledOk,dr:x.ledTB.dr,cr:x.ledTB.cr,bad:x.ledReconBad.map(r=>[r.name,r.book,r.app]),pl:x.ledPLCheck.diff,bs:x.ledBS.diff};
 return {lg,okN,cnt,bad,capital:{now:x.capital.now.total,exp:x.capital.exp.value,diff:x.capital.diff},profit:x.round(x.profitStats('','','').netProfit)};
},[N,SEED]);
const okLed=res.lg.ok&&!res.lg.bad.length&&Math.abs(res.lg.pl)<1&&Math.abs(res.lg.bs)<1;
const okRun=okLed&&!res.bad.length&&Math.abs(res.capital.diff)<1&&!errs.length&&res.okN>N/3;if(!okRun)fails++;
console.log((okRun?'✓ ':'✗ ')+'seed '+SEED+': '+res.okN+' عملية ناجحة، فرق الميزانية '+res.capital.diff+(okRun?'':' '+JSON.stringify(res.lg)+' '+JSON.stringify(res.bad[0]||errs).slice(0,3000)));await p.close();}));
console.log((SEEDS.length-fails)+' ok, '+fails+' failed');await b.close();srv.close();process.exit(fails?1:0);})();
