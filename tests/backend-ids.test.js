// أرقام السجلات: سجلات كتير في نفس الثانية (حضور كل العمال، رواتب، نسخ أصناف وعملاء) عمرها ما تاخد نفس الرقم
const {makeBackend}=require('./helpers/mock');const B=makeBackend(require('path').join(__dirname,'..','backend.js'));
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token,c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])));};
const ids=n=>rows(n).map(r=>r.ID).filter(Boolean),dup=n=>{const l=ids(n);return l.length-new Set(l).size;};

// أصناف وعملاء كتير ورا بعض (كله في ثانية أو اتنين)
const N=600;let okAll=true;for(let i=0;i<N;i++){okAll=c('saveMaterial',{Name:'صنف '+i,Unit:'كجم',Buy_Price:i+1,Sell_Price:i+2}).success&&c('saveParty',{Name:'عميل '+i,Kind:'عميل'}).success&&okAll;}
eq('copied',[okAll,rows('Materials').filter(m=>/^صنف \d+$/.test(m.Name)).length,rows('Parties').filter(p=>/^عميل \d+$/.test(p.Name)).length],[true,N,N]);
eq('every material and customer has its own number',[dup('Materials'),dup('Parties'),dup('Prices')],[0,0,0]);
eq('each one keeps its own price',rows('Materials').filter(m=>/^صنف \d+$/.test(m.Name)).every(m=>Number(m.Buy_Price)===Number(m.Name.split(' ')[1])+1),true);

// حضور ورواتب كل العمال مرة واحدة
const W=150;for(let i=0;i<W;i++)c('saveWorker',{Name:'عامل '+i,Pay_Type:'شهري',Rate:3000,Warehouse_ID:'WH-MAIN',Active:'نعم'});
const ws=rows('Workers');eq('workers',[ws.length,dup('Workers')],[W,0]);
const att=c('saveAttendance',{Day:'2025-03-10',items:ws.map(w=>({Worker_ID:w.ID,Status:'حاضر'}))});
eq('attendance of everybody in one save',[att.success,rows('Attendance').length,dup('Attendance')],[true,W,0]);
const pay=c('payPayroll',{Period:'2025-03',Date:'2025-03-31T12:00:00.000Z',Cashbox_ID:'CB-MAIN',items:ws.map(w=>({Worker_ID:w.ID,Gross:3000,Amount:3000}))});
eq('salaries of everybody in one save',[pay.success,rows('WorkerTx').length,dup('WorkerTx')],[true,W,0]);
eq('nothing repeated anywhere',Object.keys(B.sheets).filter(n=>B.sheets[n].rows[0]&&B.sheets[n].rows[0].includes('ID')&&dup(n)),[]);

// الشكل: البادئة والوقت زي ما هم (ترتيب التكلفة بيقرا الوقت من الرقم)
eq('format',ids('Parties').slice(-3).every(i=>/^C-\d{12}-\d{6}$/.test(i)),true);
const inv=c('saveInvoice',{Type:'شراء',Warehouse_ID:'WH-MAIN',Party:'مورد',Paid:0,lines:[{Material_ID:ids('Materials')[0],Qty:10,Unit_Price:5},{Material_ID:ids('Materials')[1],Qty:20,Unit_Price:6}]});
eq('invoice number and its lines',[/^P-\d{12}-\d{6}$/.test(inv.id),new Set(rows('Transactions').map(t=>t.ID)).size],[true,2]);
console.log(ok+' passed, '+fail+' failed');process.exit(fail?1:0);
