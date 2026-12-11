const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {makeBackend}=require('./helpers/mock');const R=require('path').join(__dirname,'..');
const B=makeBackend(R+'/backend.js');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mix=c('saveMaterial',{Name:'خردة مخلوطة',Unit:'كجم',Buy_Price:20,Sell_Price:0}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:15,Sell_Price:18}).id;
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:400,height:850}});
 await ctx.addInitScript(()=>{window.__opened=[];window.open=(u)=>{const w={document:{_h:'',write(h){this._h+=h},close(){}},_url:u};window.__opened.push(w);return w;};});
 await require('./helpers/nodeco')(ctx,B);const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push('console: '+m.text())});
 await p.route('**/*',async r=>{const u=r.request().url();
  if(u.startsWith('http://app/')){const f=path.join(R,decodeURIComponent(u.slice(11).split('?')[0])||'index.html');return fs.existsSync(f)?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}
  return r.abort();});
 await p.goto('http://app/index.html');await p.waitForTimeout(800);
 await p.fill('input[placeholder="اسم المستخدم"] >> visible=true','admin');await p.fill('input[placeholder="كلمة المرور"] >> visible=true','admin');await p.click('button:text-is("دخول")');await p.waitForTimeout(700);
 const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 const M=s=>p.locator(`div[x-show="${s}.show"]`);
 // partners via UI
 await p.click('nav.bottombar >> text=الخزائن');await p.waitForTimeout(200);
 const pm=M('partnerModal');
 const addPartner=async(btn,name,share)=>{await p.click(`button:text-is("${btn}")`);await pm.locator('input[type=text]').first().fill(name);if(share)await pm.locator('input[type=number]').first().fill(String(share));await pm.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);};
 await addPartner('+ شريك','أحمد',60);await addPartner('+ شريك','محمود',40);await addPartner('+ مُقرض','الحاج علي');
 eq('partners saved',rows('Partners').map(x=>[x.Name,x.Kind,x.Share]),[['أحمد','شريك',60],['محمود','شريك',40],['الحاج علي','مُقرض',0]]);
 await p.screenshot({path:require('os').tmpdir()+'/partners_cash.png',fullPage:true});
 const A=rows('Partners')[0].ID,Mh=rows('Partners')[1].ID,L=rows('Partners')[2].ID;
 // purchase paid by partner
 await p.click('nav.bottombar >> text=الحركات');await p.click('button:text-is("+ شراء")');const im=M('invModal');
 await im.locator('input[list=partiesList]').first().fill('مورد خردة');
 const L0=im.locator('div.border-slate-200').nth(0);await L0.locator('select').first().selectOption(mix);
 await L0.locator('input[type=number]:visible').nth(0).fill('1000');await L0.locator('input[type=number]:visible').nth(1).fill('20');
 const opts=await im.locator('select[x-model="invForm.Source"] option').allTextContents();
 eq('invoice source has partner option',opts.includes('دفعها الشريك: أحمد'),true);
 eq('lender not offered',opts.some(o=>o.includes('الحاج علي')),false);
 await im.locator('select[x-model="invForm.Source"]').selectOption('PRT:'+A);
 await im.locator('button:has-text("حفظ الفاتورة")').click();await p.waitForTimeout(500);
 eq('invoice partner id',rows('Transactions')[0].Partner_ID,A);
 eq('card shows partner',await p.locator('div.tx-buy').first().textContent().then(t=>t.includes('الشريك أحمد')),true);
 // sorting via UI
 await p.click('button:text-is("+ فرز")');const sm=M('sortModal');
 await sm.locator('select[x-model="sortForm.Material_ID"]').selectOption(mix);
 await sm.locator('input[x-model="sortForm.Qty"]').fill('800');
 const out=i=>sm.locator('div.border-slate-200').nth(i);
 await out(0).locator('select').selectOption(cu);await out(0).locator('input').nth(0).fill('100');await out(0).locator('input').nth(1).fill('25000');
 await out(1).locator('select').selectOption(fe);await out(1).locator('input').nth(0).fill('500');await out(1).locator('input').nth(1).fill('7500');
 eq('auto waste & gain',await app(x=>[x.sortWaste,x.sortInputCost,x.sortOutValue]),[200,16000,32500]);
 await p.screenshot({path:require('os').tmpdir()+'/sort_modal.png'});
 await sm.locator('button:has-text("حفظ الفرز")').click();await p.waitForTimeout(500);
 eq('sort saved',rows('Sorts').length,3);
 eq('stock',await app((x,a,b,c)=>[x.stockIn(a,'WH-MAIN'),x.stockIn(b,'WH-MAIN'),x.stockIn(c,'WH-MAIN')],mix,cu,fe),[200,100,500]);
 await p.click('button.chip:text-is("فرز")');await p.waitForTimeout(200);
 const card=p.locator(`div[x-show="currentTab === 'moves'"] div.border-teal-500`).first();
 eq('sort card',await card.textContent().then(t=>['خردة مخلوطة 800','نحاس 100','ربح: 16,500','استخلاص 75%'].every(s=>t.includes(s))),true);
 await p.screenshot({path:require('os').tmpdir()+'/sort_list.png',fullPage:true});
 // edit sort via UI
 await card.locator('button:has-text("تعديل")').click();await p.waitForTimeout(200);
 eq('edit form loaded',await app(x=>[x.sortForm.Qty,x.sortForm.outputs.length,x.sortForm.outputs[0].Value,x.sortAvailable]),[800,2,25000,1000]);
 await sm.locator('input[x-model="sortForm.Qty"]').fill('900');await sm.locator('button:has-text("حفظ التعديل")').click();await p.waitForTimeout(500);
 eq('edited stock',await app((x,a)=>x.stockIn(a,'WH-MAIN'),mix),100);
 // expense paid by partner Mahmoud, sale collected by Ahmed
 c('saveInvoice',{Type:'بيع',Party:'مصنع',Partner_ID:A,lines:[{Material_ID:cu,Qty:50,Unit_Price:350}]});
 await app(x=>x.fetchData());await p.waitForTimeout(300);
 // partner tx: deposit, loan, goods
 await p.click('nav.bottombar >> text=الخزائن');await p.waitForTimeout(200);
 const pt=M('ptxModal');
 const pcard=n=>p.locator('div.bg-slate-50.rounded-2xl',{hasText:n}).filter({has:p.locator('button:has-text("كشف حساب")')}).first();
 await pcard('محمود').locator('button:text-is("إيداع")').click();await pt.locator('input[x-model="ptxForm.Amount"]').fill('10000');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 await pcard('الحاج علي').locator('button:text-is("استلام قرض")').click();await pt.locator('input[x-model="ptxForm.Amount"]').fill('50000');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 await pcard('محمود').locator('button:text-is("بضاعة")').click();await pt.locator('select[x-model="ptxForm.Material_ID"]').selectOption(fe);
 await pt.locator('input[x-model="ptxForm.Qty"]').fill('100');await pt.locator('input[x-model="ptxForm.Amount"]').fill('1600');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 eq('ptx saved',rows('PartnerTx').map(r=>[r.Type,r.Amount]),[['إيداع',10000],['إيداع',50000],['بضاعة',1600]]);
 // balances: Ahmed: +20000 purchase -17500 sale = 2500 ; Mahmoud: 10000-1600 = 8400 ; lender 50000
 eq('partner balances',await app((x,a,m,l)=>[x.partnerBalance(a),x.partnerBalance(m),x.partnerBalance(l),x.totalLoans],A,Mh,L),[2500,8400,50000,50000]);
 eq('general cashbox includes deposit+loan',await app(x=>x.cashboxBalance(x.generalCb)),60000);
 await p.screenshot({path:require('os').tmpdir()+'/partners_cash2.png',fullPage:true});
 // ledger
 await pcard('أحمد').locator('button:has-text("كشف حساب")').click();await p.waitForTimeout(200);
 eq('ledger rows',await app(x=>x.ledgerRows.map(r=>[r.a,r.b])),[[20000,0],[0,17500]]);
 eq('ledger title',await app(x=>x.ledgerTitle),'كشف حساب الشريك: أحمد');
 await p.screenshot({path:require('os').tmpdir()+'/partner_ledger.png'});
 await app(x=>{x.ledger.show=false});
 // stats
 eq('stats include sort & goods',await app(x=>[x.stats.sortGain,x.stats.partnerGoods]),[await app(x=>x.round(x.sortBatches[0].gain)),100]);
 // distribute
 await p.click('button:text-is("توزيع الأرباح")');await p.waitForTimeout(200);
 const profit=await app(x=>x.distProfit);
 eq('profit to distribute = stats',profit,await app(x=>x.round(x.profitStats('','','').netProfit)));
 await p.screenshot({path:require('os').tmpdir()+'/distribute.png'});
 await M('distW').locator('button:text-is("توزيع")').click();await p.waitForTimeout(150);await p.click('div[x-show="confirmBox.show"] button.bg-rose-600');await p.waitForTimeout(500);
 eq('distribution rows',rows('PartnerTx').filter(r=>r.Type==='أرباح').map(r=>r.Amount),[Math.round(profit*0.6*100)/100,Math.round(profit*0.4*100)/100]);
 eq('undistributed now 0',await app(x=>x.undistributed),0);
 // report
 await p.click('button:has-text("التقرير")');await p.waitForTimeout(300);
 const rep=await p.locator('div[x-show="partnersReport"]').textContent();
 eq('report shows sections',['أحمد','الحاج علي','صافي قيمة المشروع','نصيب كل شريك'].every(s=>rep.includes(s)),true);
 await p.screenshot({path:require('os').tmpdir()+'/partners_report.png',fullPage:false});
 const pos=await app(x=>x.companyPosition);
 eq('position: loans & net consistent',[pos.loans,Math.round(pos.assets-pos.liabilities)],[50000,Math.round(pos.net)]);
 await p.locator('div[x-show="partnersReport"] button:has(i.fa-print)').click();
 const ph=await p.evaluate(()=>window.__opened.pop().document._h);
 eq('print report',ph.includes('تقرير الشركاء والقروض')&&ph.includes('مركز الشركة'),true);
 await p.locator('div[x-show="partnersReport"] button:has(i.fa-xmark)').click();
 // staff does not see partners
 eq('staff money options no partner',await app(x=>{x.user.role='worker';const r=x.moneyOptions(true,'pay').some(o=>o.v.startsWith('PRT:'));x.user.role='admin';return r}),false);
 console.log('   page errors:',JSON.stringify(errors));
 console.log('\n'+ok+' passed, '+fail+' failed');await b.close();
})();
