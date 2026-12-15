const fs=require('fs'),path=require('path');const {chromium}=require('playwright');const R=require('path').join(__dirname,'..');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:400,height:850}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://app/')){const f=path.join(R,decodeURIComponent(u.slice(11).split(/[?#]/)[0])||'index.html');return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}return r.abort();});
 const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 await p.goto('http://app/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
 await app(async x=>{x.openWizard('offline');x.wizard.name='ورشة';x.wizard.pass='1234';x.wizard.pass2='1234';await x.createOffline();});await p.waitForTimeout(800);
 eq('week starts Saturday',await app(x=>[x.weekStart('2026-12-01'),x.weekStart('2026-11-28'),x.weekStart('2026-12-04'),x.periodLabel('W2026-11-28')]),['2026-11-28','2026-11-28','2026-11-28','أسبوع 11/28 إلى 12/04']);
 // add weekly worker via UI
 await p.click('nav.bottombar >> text=الحسابات');await p.click('.acc-hub >> text=مصروفات وعمال');await p.click('button:has-text("العمال والرواتب")');await p.click('button:has-text("إضافة عامل")');
 const wm=p.locator('div[x-show="workerModal.show"]');await wm.locator('input[type=text]').nth(0).fill('سعيد');
 await wm.locator('button:has-text("راتب أسبوعي")').click();
 eq('rate label weekly',await wm.locator('label:has-text("الراتب الأسبوعي")').count(),1);
 await wm.locator('input[type=number]').nth(0).fill('1200');await wm.locator('button:has-text("حفظ")').click();await p.waitForTimeout(600);
 const w=await app(x=>x.workers.find(w=>w.Name==='سعيد'));
 eq('weekly worker saved',[w.Pay_Type,w.Rate],['أسبوعي',1200]);
 eq('card label',(await p.locator('div.bg-white.p-4:has(span:text-is("سعيد"))').first().innerText()).includes('أسبوعي 1,200'),true);
 // loan 200 + 5 attendance days in the week of 2026-11-28
 await app(async (x,id)=>{await x.callApi('saveWorkerTx',{Worker_ID:id,Type:'سلفة',Amount:200});for(const d of ['2026-11-28','2026-11-29','2026-11-30','2026-12-01','2026-12-02'])await x.callApi('saveAttendance',{Day:d,items:[{Worker_ID:id,Status:'حاضر'}]});await x.callApi('saveAttendance',{Day:'2026-12-05',items:[{Worker_ID:id,Status:'حاضر'}]});await x.fetchData();},w.ID);
 eq('attendance in week (excludes next week day)',await app((x,id)=>x.attendanceDaysIn(id,'W2026-11-28'),w.ID),5);
 // salary modal for that week
 await app((x,id)=>{x.openSalaryModal(x.workerById(id));x.salForm.WeekDay='2026-12-01';x.salForm.Period=x.weekPeriod('2026-12-01');x.salFromAttendance();},w.ID);await p.waitForTimeout(200);
 eq('full week: gross 1200, pay 1000 after loan',await app(x=>[x.salForm.Period,x.salForm.Days,x.num(x.salForm.Gross),x.salForm.Amount]),['W2026-11-28',5,1200,1000]);
 await p.locator('div[x-show="salModal.show"] input[type=checkbox]').check();await p.waitForTimeout(100);
 eq('deduct absence: 1200/6*5=1000, pay 800',await app(x=>[x.num(x.salForm.Gross),x.salForm.Amount]),[1000,800]);
 await p.screenshot({path:require('os').tmpdir()+'/weekly_salary.png'});
 await p.locator('div[x-show="salModal.show"] button:has-text("حفظ")').click();await p.waitForTimeout(600);
 const tx=await app((x,id)=>x.workerTxs(id).find(t=>t.Type==='راتب'),w.ID);
 eq('salary saved with week period & days',[tx.Period,tx.Days,tx.Gross,tx.Amount],['W2026-11-28',5,1000,800]);
 eq('balance settled & last salary label',await app((x,id)=>[x.workerBalance(id),x.lastSalaryText(id)],w.ID),[0,'آخر راتب: أسبوع 11/28 إلى 12/04']);
 // payroll
 await app(async x=>{await x.callApi('saveWorker',{Name:'محمد',Pay_Type:'شهري',Rate:4000});await x.fetchData();});
 await app(x=>x.openPayroll());
 eq('monthly payroll excludes weekly worker',await app(x=>x.payroll.rows.map(r=>r.name)),['محمد']);
 await app(x=>{x.setPayrollKind('weekly');x.payroll.WeekDay='2026-11-30';x.payroll.Period=x.weekPeriod('2026-11-30');x.buildPayrollRows();});
 eq('weekly payroll: only weekly, already paid flagged',await app(x=>x.payroll.rows.map(r=>[r.name,r.days,r.gross,r.paid,r.on])),[['سعيد',5,1200,true,false]]);
 await app(x=>{x.payroll.WeekDay='2026-12-05';x.payroll.Period=x.weekPeriod('2026-12-05');x.buildPayrollRows();});
 eq('next week: 1 day attendance, not paid',await app(x=>x.payroll.rows.map(r=>[r.days,r.paid,r.on,r.amount])),[[1,false,true,1200]]);
 await p.screenshot({path:require('os').tmpdir()+'/weekly_payroll.png'});
 await app(async x=>{await x.savePayroll();});await p.waitForTimeout(500);
 eq('weekly payroll saved',await app((x,id)=>x.workerTxs(id).filter(t=>t.Type==='راتب').map(t=>t.Period).sort(),w.ID),['W2026-11-28','W2026-12-05']);
 console.log('   page errors:',errors);console.log(`\n${ok} passed, ${fail} failed`);await b.close();})();
