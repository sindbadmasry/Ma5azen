const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const {makeBackend}=require('./helpers/mock');const R=require('path').join(__dirname,'..');const B=makeBackend(R+'/backend.js');
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const route=async r=>{const u=r.request().url();
  if(u.startsWith('http://app/')){const f=path.join(R,decodeURIComponent(u.slice(11).split(/[?#]/)[0])||'index.html');return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}
  return r.abort();};
(async()=>{const b=await chromium.launch();const errors=[];
 // phone-like browser with Web Share
 const ctx=await b.newContext({viewport:{width:400,height:850},acceptDownloads:true});
 await ctx.addInitScript(()=>{window.KHORDA_CONFIG={enableDriveSync:true};delete window.showDirectoryPicker;window.__shared=[];window.__abort=false;navigator.canShare=()=>true;navigator.share=async d=>{if(window.__abort)throw new DOMException('x','AbortError');window.__shared.push(d.files.map(f=>f.name+'|'+f.size));};});
 const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',route);
 const app=(pg,fn,...a)=>pg.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 await p.goto('http://app/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await p.waitForTimeout(300);
 await app(p,async x=>{x.openWizard('offline');x.wizard.name='مخزن الأمل';x.wizard.pass='1234';x.wizard.pass2='1234';await x.createOffline();});await p.waitForTimeout(800);
 eq('daily reminder for admin',await app(p,x=>x.backupReminder),'لم تأخذ أي نسخة على Google Drive الخاص بك بعد — خذ نسخة اليوم');
 eq('banner visible',await p.locator('button:has-text("نسخة الآن")').isVisible(),true);
 await p.screenshot({path:require('os').tmpdir()+'/drive_banner.png'});
 // user cancels share sheet
 await p.evaluate(()=>{window.__abort=true;});await p.click('button:has-text("نسخة الآن")');await p.waitForTimeout(1200);
 eq('cancel → reminder stays',(await app(p,x=>x.backupReminder)).length>0,true);
 await p.evaluate(()=>{window.__abort=false;});await p.click('button:has-text("نسخة الآن")');await p.waitForTimeout(1200);
 const sh=await p.evaluate(()=>window.__shared);
 eq('share sheet got xlsx + json',sh.length===1&&sh[0].length===2&&/\.xlsx\|/.test(sh[0][0])&&/\.json\|/.test(sh[0][1]),true);
 eq('reminder cleared for today',await app(p,x=>x.backupReminder),'');
 await p.click('.o-apps-b');await p.click('.o-app[data-app="settings"]');await p.waitForTimeout(300);
 eq('pairing UI removed, new button present',[await p.locator('text=النسخ على Google Drive لصاحب الشركة').count(),await p.locator('button:has-text("نسخة احتياطية على الجهاز")').count()],[0,1]);
 await p.screenshot({path:require('os').tmpdir()+'/drive_settings.png',fullPage:true});
 // desktop browser (no Web Share) → download fallback, online company
 const ctx2=await b.newContext({viewport:{width:1000,height:800},acceptDownloads:true});await ctx2.addInitScript(()=>{window.KHORDA_CONFIG={enableDriveSync:true};delete window.showDirectoryPicker;});
 await require('./helpers/nodeco')(ctx2,B);const q=await ctx2.newPage();q.on('pageerror',e=>errors.push(e.message));await q.route('**/*',route);
 await q.goto('http://app/index.html');await q.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await q.waitForTimeout(300);
 await app(q,async x=>{x.loginForm={username:'admin',password:'admin'};await x.login();});await q.waitForTimeout(800);
 eq('desktop admin also reminded',(await app(q,x=>x.backupReminder)).startsWith('لم تأخذ'),true);
 const dls=[];q.on('download',d=>dls.push(d.suggestedFilename()));
 await q.click('button:has-text("نسخة الآن")');await q.waitForTimeout(1500);
 eq('desktop: 2 files downloaded',dls.filter(n=>/khorda-backup-.*\.(xlsx|json)$/.test(n)).length,2);
 // staff user: no reminder
 B.call('addUser',{username:'emp',password:'1111',role:'worker'},B.call('login',{username:'admin',password:'admin'}).token);
 await app(q,async x=>{x.logout();x.loginForm={username:'emp',password:'1111'};await x.login();});await q.waitForTimeout(600);
 eq('no reminder for staff',[await app(q,x=>x.backupReminder),await q.locator('button:has-text("نسخة الآن")').isVisible()],['',false]);
 console.log('   page errors:',errors);console.log(`\n${ok} passed, ${fail} failed`);await b.close();})();
