const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {makeBackend}=require('./helpers/mock');const R=require('path').join(__dirname,'..');
const B=makeBackend(R+'/backend.js');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const T=B.call('login',{username:'admin',password:'admin'}).token;const c=(a,d)=>B.call(a,d,T);
const rows=n=>{const h=B.sheets[n].rows[0];return B.sheets[n].rows.slice(1,B.sheets[n].getLastRow()).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])))};
const mix=c('saveMaterial',{Name:'خردة مخلوطة',Unit:'كجم',Buy_Price:20,Sell_Price:0}).id;
const cu=c('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350}).id;
const fe=c('saveMaterial',{Name:'حديد',Unit:'كجم',Buy_Price:15,Sell_Price:18}).id;
c('saveMaterial',{ID:mix,Name:'خردة مخلوطة',Unit:'كجم',Buy_Price:20,Sell_Price:0,For_Sorting:true});
(async()=>{
 const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:400,height:850}});
 await ctx.addInitScript(()=>{window.__opened=[];window.open=(u)=>{const w={document:{_h:'',write(h){this._h+=h},close(){}},_url:u};window.__opened.push(w);return w;};});
 await require('./helpers/nodeco')(ctx,B);const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push('console: '+m.text())});
 await p.route('**/*',async r=>{const u=r.request().url();
  if(u.startsWith('http://app/')){const f=path.join(R,decodeURIComponent(u.slice(11).split('?')[0])||'index.html');return fs.existsSync(f)?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}
  return r.abort();});
 await p.goto('http://app/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
 await p.fill('input[placeholder="اسم المستخدم"] >> visible=true','admin');await p.fill('input[placeholder="كلمة المرور"] >> visible=true','admin');await p.click('button:text-is("دخول")');await p.waitForTimeout(700);
 const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 await app(x=>{x.priceTon=false;}); // بأسعار الكيلو (الافتراضي بقى طن)
 const M=s=>p.locator(`div[x-show="${s}.show"]`),V=require('./helpers/view')(p);
 // partners via UI
 await p.click('nav.bottombar >> text=الحسابات');await p.click('.acc-hub >> text=خزائن وشركاء');await p.waitForTimeout(200);
 const pm=M('partnerModal');
 const addPartner=async(btn,name,share)=>{await p.click(`button:text-is("${btn}")`);await pm.locator('input[type=text]').first().fill(name);if(share)await pm.locator('input[type=number]').first().fill(String(share));await pm.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);};
 await addPartner('شريك جديد','أحمد',60);await addPartner('شريك جديد','محمود',40);await addPartner('مُقرض جديد','الحاج علي');
 eq('partners saved',rows('Partners').map(x=>[x.Name,x.Kind,x.Share]),[['أحمد','شريك',60],['محمود','شريك',40],['الحاج علي','مُقرض',0]]);
 await p.screenshot({path:require('os').tmpdir()+'/partners_cash.png',fullPage:true});
 const A=rows('Partners')[0].ID,Mh=rows('Partners')[1].ID,L=rows('Partners')[2].ID;
 // purchase paid by partner
 await p.click('nav.bottombar >> text=الرئيسية');await p.click('.o-app[data-app="board"]');await p.click('.hm-act:has-text("شراء")');const im=M('invModal');
 await im.locator('#inv-party').fill('مورد خردة');
 const L0=im.locator('div.line-card').nth(0);await L0.locator('select').first().selectOption(mix);
 await L0.locator('input[type=number]:visible').nth(0).fill('1000');await L0.locator('input[type=number]:visible').nth(1).fill('20');
 const opts=await im.locator('select[x-model="invForm.Source"] option').allTextContents();
 eq('invoice source has partner option',opts.includes('دفعها الشريك: أحمد'),true);
 eq('lender not offered',opts.some(o=>o.includes('الحاج علي')),false);
 await im.locator('select[x-model="invForm.Source"]').selectOption('PRT:'+A);
 await im.locator('button:has-text("حفظ وقفل")').click();await p.waitForTimeout(500);
 eq('invoice partner id',rows('Transactions')[0].Partner_ID,A);
 await p.click('nav.bottombar >> text=الحركات');await p.waitForTimeout(200);
 eq('card shows partner',await V.rec('مورد خردة').textContent().then(t=>t.includes('الشريك أحمد')),true);
 // extraction price list via the prices board
 await app(x=>x.openPriceBoard());await p.waitForTimeout(200);
 const pb=M('priceBoard');
 eq('price board: mix has no extract price',await pb.locator('tr',{hasText:'خردة مخلوطة'}).textContent().then(t=>t.includes('خلطة فرز')),true);
 await pb.locator('tr',{hasText:'نحاس'}).locator('input[x-model="r.ex"]').fill('250');await pb.locator('tr',{hasText:'حديد'}).locator('input[x-model="r.ex"]').fill('15');
 await pb.locator('button:has-text("حفظ الأسعار")').click();await p.waitForTimeout(500);
 eq('extract prices saved',[rows('Materials').find(m=>m.ID===cu).Extract_Price,rows('Materials').find(m=>m.ID===fe).Extract_Price],[250,15]);
 // extraction via UI
 await p.click('nav.bottombar >> text=الرئيسية');await p.click('.o-app[data-app="board"]');await p.click('.nb-plus');await p.click('.ps-it:has-text("استخلاص")');const xm=M('exModal');
 eq('single mix preselected',await app(x=>x.exForm.Source_ID),mix);
 const out=i=>xm.locator('.ex-out').nth(i);
 await out(0).locator('select').selectOption(cu);await out(0).locator('input').nth(0).fill('100');
 await out(1).locator('select').selectOption(fe);await out(1).locator('input').nth(0).fill('500');
 eq('list price placeholder & value',[await out(0).locator('input').nth(1).getAttribute('placeholder'),await app(x=>x.exValue)],['القائمة: 250',32500]);
 await p.screenshot({path:require('os').tmpdir()+'/extract_modal.png'});
 await xm.locator('button:has-text("حفظ الاستخلاص")').click();await p.waitForTimeout(500);
 eq('extract saved',rows('Extracts').map(r=>[r.Material_Name,r.Qty,r.Value]),[['نحاس',100,25000],['حديد',500,7500]]);
 eq('stock (mix untouched)',await app((x,a,b,c)=>[x.stockIn(a,'WH-MAIN'),x.stockIn(b,'WH-MAIN'),x.stockIn(c,'WH-MAIN')],mix,cu,fe),[1000,100,500]);
 await p.click('.o-apps-b');await p.click('.o-app[data-app="sorting"]');await p.waitForTimeout(200);
 const card=V.rec('خردة مخلوطة');
 eq('extract card',await card.innerText().then(t=>t.replace(/\s+/g,' ')).then(t=>['استخلاص','نحاس 0.1 طن','قيمة الناتج 32,500','ربح 12,500'].filter(s=>!t.includes(s))),[]);
 await p.screenshot({path:require('os').tmpdir()+'/extract_list.png',fullPage:true});
 // edit via UI
 await V.act('خردة مخلوطة','تعديل');await p.waitForTimeout(200);
 eq('edit form loaded',await app(x=>[x.exForm.outputs.length,x.exForm.outputs[0].Qty,x.exForm.outputs[0].Price]),[2,100,250]);
 await out(0).locator('input').nth(0).fill('120');await xm.locator('button:has-text("حفظ التعديل")').click();await p.waitForTimeout(500);
 eq('edited',[await app((x,a)=>x.stockIn(a,'WH-MAIN'),cu),rows('Extracts').reduce((a,r)=>a+r.Gain,0)],[120,17500]);
 // settlement from the sorting report
 await V.gear('كشف الخلطات');await p.waitForTimeout(250);
 const rp=p.locator('.o-view .o-card:visible',{hasText:'خردة مخلوطة'}),SR=()=>app(x=>x.sortReportOf(x.sortSources[0].ID));
 eq('report before settlement',await SR().then(r=>[r.exValue,r.remQty,r.pending.qty,r.stQty]),[37500,1000,620,0]);
 eq('report card before settlement',(await rp.innerText()).split('\n').filter(Boolean).slice(0,7),['خردة مخلوطة','1 عملية استخلاص','اتشرى 1 طن','20,000','المستخلص','37,500','لسه ما اتصفاش']);
 await rp.locator('[data-act="st"]').click();await p.waitForTimeout(200);
 const sm=M('stModal');
 eq('settle default = all unsettled',await app(x=>x.stForm.Qty),1000);
 await sm.locator('input[x-model="stForm.Qty"]').fill('800');
 eq('settle preview',await app(x=>{const s=x.stPreview;return [s.cost,s.out.qty,s.pct,s.waste,s.wastePct,s.gain]}),[16000,620,77.5,180,22.5,4000]);
 await p.screenshot({path:require('os').tmpdir()+'/settle_modal.png'});
 await sm.locator('button:has-text("تأكيد التصفية")').click();await p.waitForTimeout(500);
 eq('settlement saved',rows('Settlements').map(r=>[r.Qty,r.Out_Qty,r.Gain]),[[800,620,4000]]);
 eq('report after',await SR().then(r=>[r.pct,r.wastePct,r.gain,r.remQty]),[77.5,22.5,21500,200]);
 eq('report card shows it',await rp.innerText().then(t=>['77.5%','(22.5%)','مكسب الفرز','21,500 ج'].every(s=>t.includes(s))),true);
 await rp.locator('.o-card-t').click();await p.waitForTimeout(250);await p.locator('.o-tabs button:has-text("التصفيات")').click();await p.waitForTimeout(150);
 eq('report row',await p.locator('.o-tabp tbody tr',{hasText:'77.5%'}).count(),1);
 await p.screenshot({path:require('os').tmpdir()+'/sort_report.png',fullPage:true});
 await p.goBack();await p.waitForTimeout(250);await p.goBack();await p.waitForTimeout(250);
 eq('settled card locked',[(await card.innerText()).includes('اتصفى'),(await V.items('خردة مخلوطة')).filter(t=>/تعديل|حذف/.test(t))],[true,[]]);
 // expense paid by partner Mahmoud, sale collected by Ahmed
 c('saveInvoice',{Type:'بيع',Party:'مصنع',Partner_ID:A,lines:[{Material_ID:cu,Qty:50,Unit_Price:350}]});
 await app(x=>x.fetchData());await p.waitForTimeout(300);
 // partner tx: deposit, loan, goods
 await p.click('nav.bottombar >> text=الحسابات');await p.click('.acc-hub >> text=خزائن وشركاء');await p.waitForTimeout(200);
 const pt=M('ptxModal');
 const prow=n=>p.locator('.o-pn tr.go:visible',{hasText:n}).first(),pact=async(n,l)=>{await prow(n).locator('button[title="أوامر"]').click();await p.locator('.o-rowpop:visible button').filter({hasText:l}).first().click();await p.waitForTimeout(150);};
 await pact('محمود','إيداع');await pt.locator('input[x-model="ptxForm.Amount"]').fill('10000');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 await pact('الحاج علي','استلام قرض');await pt.locator('input[x-model="ptxForm.Amount"]').fill('50000');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 await pact('محمود','بضاعة');await pt.locator('select[x-model="ptxForm.Material_ID"]').selectOption(fe);
 await pt.locator('input[x-model="ptxForm.Qty"]').fill('0.1');await pt.locator('input[x-model="ptxForm.Amount"]').fill('1600');await pt.locator('button:text-is("حفظ")').click();await p.waitForTimeout(400);
 eq('ptx saved',rows('PartnerTx').map(r=>[r.Type,r.Amount]),[['إيداع',10000],['إيداع',50000],['بضاعة',1600]]);
 // balances: Ahmed: +20000 purchase -17500 sale = 2500 ; Mahmoud: 10000-1600 = 8400 ; lender 50000
 eq('partner balances',await app((x,a,m,l)=>[x.partnerBalance(a),x.partnerBalance(m),x.partnerBalance(l),x.totalLoans],A,Mh,L),[2500,8400,50000,50000]);
 eq('general cashbox includes deposit+loan',await app(x=>x.cashboxBalance(x.generalCb)),60000);
 await p.screenshot({path:require('os').tmpdir()+'/partners_cash2.png',fullPage:true});
 // ledger
 await prow('أحمد').click();await p.waitForTimeout(200);
 eq('ledger rows',await app(x=>x.ledgerRows.map(r=>[r.a,r.b])),[[20000,0],[0,17500]]);
 eq('ledger title',await app(x=>x.ledgerTitle),'كشف حساب الشريك: أحمد');
 await p.screenshot({path:require('os').tmpdir()+'/partner_ledger.png'});
 await app(x=>{x.ledger.show=false});
 // stats
 eq('stats include sort & goods',await app(x=>[x.stats.sortGain,x.stats.partnerGoods]),[21500,100]);
 // distribute
 await p.click('button:text-is("توزيع الأرباح")');await p.waitForTimeout(200);
 const profit=await app(x=>x.distProfit);
 eq('profit to distribute = stats',profit,await app(x=>x.round(x.profitStats('','','').netProfit)));
 await p.screenshot({path:require('os').tmpdir()+'/distribute.png'});
 await M('distW').locator('button:text-is("توزيع")').click();await p.waitForTimeout(150);await p.click('div[x-show="confirmBox.show"] button.bg-rose-600');await p.waitForTimeout(500);
 eq('distribution rows',rows('PartnerTx').filter(r=>r.Type==='أرباح').map(r=>r.Amount),[Math.round(profit*0.6*100)/100,Math.round(profit*0.4*100)/100]);
 eq('undistributed now 0',await app(x=>x.undistributed),0);
 // report
 await p.click('button:has-text("تقرير الشركاء")');await p.waitForTimeout(300);
 eq('partners report opens as cards on the phone',await app(x=>[x.vw.act,x.vw.type]),['partnersrep','kanban']);
 const rep=await p.locator('.o-view').textContent();
 eq('report cards',['أحمد','محمود','الحاج علي','صافي قيمة المشروع','نصيبه من قيمة المشروع'].filter(s=>!rep.includes(s)),[]);
 await app(x=>x.vwType('sheet'));await p.waitForTimeout(250);const sh=await p.locator('.o-view .o-paper').textContent();
 eq('report shows sections',['أحمد','الحاج علي','صافي قيمة المشروع','نصيب كل شريك'].filter(s=>!sh.includes(s)),[]);
 await p.screenshot({path:require('os').tmpdir()+'/partners_report.png',fullPage:false});
 const pos=await app(x=>x.companyPosition);
 eq('position: loans & net consistent',[pos.loans,Math.round(pos.assets-pos.liabilities)],[50000,Math.round(pos.net)]);
 await p.locator('.o-repb button[title="طباعة"]').click();
 const ph=await p.evaluate(()=>window.__opened.pop().document._h);
 eq('print report',ph.includes('تقرير الشركاء والقروض')&&ph.includes('مركز الشركة'),true);
 await p.goBack();await p.waitForTimeout(200);eq('back to the cash screen',await app(x=>[x.scr,x.nav.length]),['cash',0]);
 // staff does not see partners
 eq('staff money options no partner',await app(x=>{x.user.role='worker';const r=x.moneyOptions(true,'pay').some(o=>o.v.startsWith('PRT:'));x.user.role='admin';return r}),false);
 console.log('   page errors:',JSON.stringify(errors));
 console.log('\n'+ok+' passed, '+fail+' failed');await b.close();
})();
