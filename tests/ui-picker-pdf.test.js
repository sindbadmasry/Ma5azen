const fs=require('fs');const {chromium}=require('playwright');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const srv=await require('./helpers/server')(5197);const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:400,height:850},acceptDownloads:true});
await ctx.addInitScript(()=>{window.__opened=[];window.open=()=>{const w={document:{_h:'',write(h){this._h+=h},close(){}}};window.__opened.push(w);return w;};});
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
await p.goto('http://127.0.0.1:5197/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
await app(async x=>{x.openWizard('offline');Object.assign(x.wizard,{name:'خردة النور',pass:'1234',pass2:'1234'});await x.createOffline();});
await app(x=>{x.priceTon=false;}); // الاختبار ده بأسعار الكيلو (الافتراضي بقى طن)

await p.waitForTimeout(500);
const ids=await app(async x=>{const r=[];for(const [n,c,pk] of [['نحاس أحمر','معادن',[]],['حديد خردة','معادن',[]],['ألومنيوم','معادن',[]],['كرتون','ورق',[{Name:'بالة',Factor:50,Buy_Price:'',Sell_Price:''}]]]){const s=await x.callApi('saveMaterial',{Name:n,Unit:'كجم',Buy_Price:10,Sell_Price:12,Category:c,Packages:pk});r.push(s.id);}await x.fetchData();return r;});
// picker
await p.click('.o-app[data-app="board"]');await p.click('.hm-act:has-text("شراء")');await p.waitForTimeout(300);
await p.click('button:has-text("عدة أصناف")');await p.waitForTimeout(200);
const pw=p.locator('div[x-show="pickW.show"]');
eq('picker lists all',await pw.locator('input[type=number]').count(),4);
await pw.locator('input[x-model="pickW.q"]').fill('نحاس');eq('search filters',await pw.locator('input[type=number]:visible').count(),1);
await pw.locator('input[type=number]:visible').fill('100');await pw.locator('input[x-model="pickW.q"]').fill('');
await pw.locator('input[type=number]').nth(1).fill('250');
await pw.locator('select:visible').first().selectOption('بالة');await pw.locator('input[type=number]').nth(3).fill('4');
await p.screenshot({path:require('os').tmpdir()+'/picker.png'});
await pw.locator('button:has-text("إضافة 3 صنف")').click();await p.waitForTimeout(300);
eq('lines added',await app(x=>x.invForm.lines.map(l=>[x.materialById(l.Material_ID).Name,l.Qty,l.Pack_Name,Number(l.Unit_Price)])),[['حديد خردة','250','',10],['نحاس أحمر','100','',10],['كرتون','4','بالة',500]]);
await p.click('div[x-show="invModal.show"] button:has-text("حفظ وقفل")');await p.waitForTimeout(600);
eq('stock after save',await app((x,i)=>i.map(id=>x.stockIn(id,'WH-MAIN')),ids),[100,250,0,200]);
// stock count print
await p.click('nav.bottombar >> text=المخازن');await p.waitForTimeout(200);
await p.click('.o-gear > button');await p.click('.o-gear .o-dd button:has-text("كشف جرد للطباعة")');
const h=await p.evaluate(()=>window.__opened.at(-1).document._h);
eq('count sheet',['كشف جرد','الجرد الفعلي','الفرق','نحاس أحمر','4 بالة','القائم بالجرد','td class="blank"','#714b67'].map(s=>h.includes(s)),Array(8).fill(true));
// PDF
await p.click('.o-gear > button');await p.click('.o-gear .o-dd button:has-text("كشف جرد PDF")');
await p.waitForSelector('div[x-show="pdfW.show"] >> text=ملف PDF جاهز',{timeout:30000});
await p.screenshot({path:require('os').tmpdir()+'/pdfmodal.png'});
const dl=p.waitForEvent('download');await p.click('div[x-show="pdfW.show"] button:has-text("تنزيل")');const d=await dl;await d.saveAs(require('os').tmpdir()+'/count.pdf');
eq('pdf saved',fs.statSync(require('os').tmpdir()+'/count.pdf').size>5000,true);
// invoice PDF from moves list + ledger
await app(x=>x.pdfW.show=false);await p.click('nav.bottombar >> text=الحركات');await p.waitForTimeout(200);
await p.locator('.o-card [data-act="pdf"]').first().click();
await p.waitForSelector('div[x-show="pdfW.show"] >> text=ملف PDF جاهز',{timeout:30000});
const dl2=p.waitForEvent('download');await p.click('div[x-show="pdfW.show"] button:has-text("تنزيل")');await (await dl2).saveAs(require('os').tmpdir()+'/inv.pdf');
eq('no errors',errs,[]);
console.log(ok+' ok, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);})().catch(e=>{console.error(e);process.exit(1)});
