const fs=require('fs'),path=require('path');const {chromium}=require('playwright');const R=require('path').join(__dirname,'..');
let ok=0,fail=0;const eq=(n,a,b)=>{const q=JSON.stringify(a)===JSON.stringify(b);q?ok++:fail++;console.log((q?'✓ ':'✗ ')+n+(q?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
(async()=>{const b=await chromium.launch();const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://app/')){const f=path.join(R,decodeURIComponent(u.slice(11).split(/[?#]/)[0])||'index.html');return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill(require('./helpers/server').file(f)):r.fulfill({status:404});}return r.abort();});
 const app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 await p.goto('http://app/index.html');await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0].boot!=='loading');
 await app(async x=>{x.openWizard('offline');x.wizard.name='ص';x.wizard.pass='1234';x.wizard.pass2='1234';await x.createOffline();});await p.waitForTimeout(800);
 const r=await app(async x=>{const r=await x.callApi('uploadPhoto',{name:'t',data:'data:image/jpeg;base64,'+btoa('hello')});const u=await KhordaLocal.photo(r.id);const t=await (await fetch(u)).text();return [r.success,/^LOCAL-/.test(r.id),t];});
 eq('photo saved on device and readable',r,[true,true,'hello']);eq('logged in as admin',await app(x=>[x.isLoggedIn, x.user.username]),[true,'admin']);
 // re-login after reload (token/hash persisted)
 await p.reload();await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0].isLoggedIn,null,{timeout:8000}).catch(()=>{});eq('session survives reload',[await app(x=>x.isLoggedIn), await app(async x=>(await x.callApi('getAllData')).success)],[true,true]);eq('no page errors',errors,[]);
 console.log(`\n${ok} passed, ${fail} failed`);await b.close();})();
