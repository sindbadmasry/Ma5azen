const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const R=require('path').join(__dirname,'..');const FS='http://127.0.0.1:8085',P='demo-k';
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const CFG={apiKey:'demo-key',projectId:P,authDomain:P+'.firebaseapp.com',emulator:{firestore:'127.0.0.1:8085',auth:'http://127.0.0.1:9099'}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function device(b,name){
  const ctx=await b.newContext({viewport:{width:400,height:850}});
  // يلغي إعدادات المشروع الحقيقي المدمجة في config.js: الاختبار يعمل على المحاكي فقط
  await ctx.addInitScript(c=>{window.KHORDA_CONFIG={firebase:null};if(!localStorage.getItem('khorda_fb_config'))localStorage.setItem('khorda_fb_config',c);},JSON.stringify(CFG));
  const p=await ctx.newPage();p.errors=[];
  p.on('pageerror',e=>p.errors.push(e.message));
  p.on('console',m=>{if(/FBDBG/.test(m.text()))console.log(name,m.text());if(m.type()==='error')p.errors.push(m.text())});

  p.app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
  p.api=(action,data)=>p.app((x,a,d)=>x.callApi(a,d||{}),action,data);
  return p;
}
const wait=async(fn,ms=6000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn().catch(()=>false))return true;await sleep(200);}return false;};
(async()=>{const srv=await require('./helpers/server')(5199);
 const b=await chromium.launch();
 const A=await device(b,'A');
 await A.goto('http://127.0.0.1:5199/index.html');await A.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await A.waitForTimeout(300);
 eq('first open → setup wizard',await wait(()=>A.app(x=>x.boot==='setup'&&x.wizard.show&&x.wizard.mode==='cloud')),true);
 const W=A.locator('div[x-show="wizard.show"]');
 await W.locator('input[x-model="wizard.name"]').fill('خردة السلام');
 await W.locator('input[x-model="wizard.pass"]').fill('secret1');await W.locator('input[x-model="wizard.pass2"]').fill('secret1');
 await W.locator('button:has-text("إنشاء الشركة")').click();
 eq('A logged in',await wait(()=>A.app(x=>x.isLoggedIn&&x.data.Settings.length>0)),true);
 eq('A user',await A.app(x=>[x.user.username,x.user.role,x.isCloud,x.shopName]),['admin','admin',true,'خردة السلام']);
 await A.screenshot({path:require('os').tmpdir()+'/fb_home.png'});
 const cu=(await A.api('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300,Sell_Price:350})).id;
 eq('material saved',!!cu,true);
 const r1=await A.app((x,m)=>x.run('saveInvoice',{Type:'شراء',Party:'مورد',lines:[{Material_ID:m,Qty:100,Unit_Price:300}]},'ok'),cu);
 eq('invoice via run',r1,true);
 eq('stock A',await A.app((x,m)=>x.stockIn(m,'WH-MAIN'),cu),100);
 eq('app link (no company id)',await A.app(x=>x.joinLink.includes('#')),false);
 // second device just opens the app → login screen of the same company
 const Bp=await device(b,'B');
 await Bp.goto('http://127.0.0.1:5199/index.html');
 eq('B sees login of main company',await wait(()=>Bp.app(x=>!!x.company&&x.company.name==='خردة السلام'&&x.boot===''&&!x.wizard.show)),true);
 eq('B no company switch button',await Bp.locator('button:has-text("تغيير الشركة")').count(),0);
 await Bp.fill('input[placeholder="اسم المستخدم"] >> visible=true','admin');await Bp.fill('input[placeholder="كلمة المرور"] >> visible=true','wrong12');await Bp.click('button:text-is("دخول")');
 await Bp.waitForTimeout(1500);eq('wrong pass rejected',await Bp.app(x=>x.isLoggedIn),false);
 await Bp.fill('input[placeholder="كلمة المرور"] >> visible=true','secret1');await Bp.click('button:text-is("دخول")');
await Bp.waitForTimeout(2500);console.log('BT',await Bp.app(x=>[x.toast.message,x.isLoggedIn,x.company&&x.company.id,x.loading]),Bp.errors); eq('B logged in',await wait(()=>Bp.app(x=>x.isLoggedIn&&x.data.Transactions.length===1)),true);
 // realtime: A adds, B sees
 await A.api('saveInvoice',{Type:'بيع',Party:'مصنع',lines:[{Material_ID:cu,Qty:30,Unit_Price:350}]});
 eq('B realtime update',await wait(()=>Bp.app((x,m)=>x.stockIn(m,'WH-MAIN')===70,cu)),true);
 // concurrent writes
 const [x1,x2]=await Promise.all([A.api('saveMaterial',{Name:'حديد',Unit:'كجم'}),Bp.api('saveMaterial',{Name:'ألومنيوم',Unit:'كجم'})]);
console.log('CC',JSON.stringify(x2)); eq('concurrent both ok',[x1.success,x2.success],[true,true]);
 await sleep(1500);
 eq('A sees 3 materials',await A.app(x=>{return x.callApi('getAllData').then(r=>r.Materials.map(m=>m.Name).sort())}),['ألومنيوم','حديد','نحاس'].sort());
 // refresh button: a dead listener must not leave stale data
 await A.app(x=>{const e=x.cloudEngine();e.stop();e.listenError={code:'unavailable'};});
 await Bp.api('saveInvoice',{Type:'بيع',Party:'مصنع',lines:[{Material_ID:cu,Qty:10,Unit_Price:350}]});
 await sleep(1500);
 eq('A stale before refresh',await A.app((x,m)=>x.stockIn(m,'WH-MAIN'),cu),70);
 await A.click('.o-user > button');await A.click('.o-ref-m');
 eq('A refreshed from server',await wait(()=>A.app((x,m)=>x.stockIn(m,'WH-MAIN')===60&&!x.loading,cu)),true);
 eq('listeners restarted',await A.app(x=>[x.cloudEngine().unsubs.length,!x.cloudEngine().listenError,x.toast.message]),[4,true,'تم تحديث البيانات']);
 await Bp.api('saveInvoice',{Type:'بيع',Party:'مصنع',lines:[{Material_ID:cu,Qty:5,Unit_Price:350}]});
 eq('A realtime again',await wait(()=>A.app((x,m)=>x.stockIn(m,'WH-MAIN')===55,cu)),true);
 // photo
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
 const ph=await A.api('uploadPhoto',{data:png,name:'t'});
 eq('photo uploaded',ph.success&&/^LOCAL-/.test(ph.id),true);
 eq('B reads photo',await Bp.evaluate(id=>KhordaLocal.photo(id).then(u=>!!u),ph.id),true);
 // users
 eq('short password',(await A.api('addUser',{username:'ali',password:'123',role:'worker'})).success,false);
 eq('add worker',(await A.api('addUser',{username:'ali',password:'ali123',role:'worker',warehouse:'WH-MAIN'})).success,true);
 eq('users list',await A.app(x=>x.callApi('getAllData').then(r=>r.Users.map(u=>u.Username+':'+u.Role).sort())),['admin:admin','ali:worker']);
 await Bp.app(x=>{x.logout();});await Bp.waitForTimeout(500);
 await Bp.fill('input[placeholder="اسم المستخدم"] >> visible=true','ali');await Bp.fill('input[placeholder="كلمة المرور"] >> visible=true','ali123');await Bp.click('button:text-is("دخول")');
 eq('worker login',await wait(()=>Bp.app(x=>x.isLoggedIn&&x.user.role==='worker')),true);
 eq('worker cannot add user',(await Bp.api('addUser',{username:'z',password:'zzzzzz'})).success,false);
 eq('worker can write invoice',(await Bp.api('saveInvoice',{Type:'شراء',Party:'م',Warehouse_ID:'WH-MAIN',lines:[{Material_ID:cu,Qty:5,Unit_Price:300}]})).success,true);
 // reset password then deactivate
 eq('reset pw',(await A.api('updateUser',{username:'ali',password:'newpw1',role:'worker',warehouse:'WH-MAIN'})).success,true);
 eq('old session kicked',await wait(()=>Bp.app(x=>!x.isLoggedIn)),true);
 await Bp.fill('input[placeholder="اسم المستخدم"] >> visible=true','ali');await Bp.fill('input[placeholder="كلمة المرور"] >> visible=true','newpw1');await Bp.click('button:text-is("دخول")');
 eq('login new pw',await wait(()=>Bp.app(x=>x.isLoggedIn)),true);
 await A.api('updateUser',{username:'ali',role:'worker',warehouse:'WH-MAIN',active:false});
 eq('deactivated kicked',await wait(()=>Bp.app(x=>!x.isLoggedIn)),true);
 // viewer (مراقب): يقرأ كل شيء، والقواعد نفسها ترفض أي كتابة منه حتى لو تخطّى التطبيق
 eq('add viewer',(await A.api('addUser',{username:'mona',password:'mona12',role:'viewer',warehouse:'WH-MAIN'})).success,true);
 eq('viewer member stored',await A.app(x=>x.callApi('getAllData').then(r=>r.Users.find(u=>u.Username==='mona')).then(u=>[u.Role,u.Warehouse_ID])),['viewer','']);
 await Bp.fill('input[placeholder="اسم المستخدم"] >> visible=true','mona');await Bp.fill('input[placeholder="كلمة المرور"] >> visible=true','mona12');await Bp.click('button:text-is("دخول")');
 eq('viewer login',await wait(()=>Bp.app(x=>x.isLoggedIn&&x.user.role==='viewer')),true);
 eq('viewer sees costs',await Bp.app(x=>x.callApi('getAllData').then(r=>[!r.limited,'Avg_Cost' in r.Materials[0]])),[true,true]);
 eq('viewer write refused by app',(await Bp.api('saveInvoice',{Type:'شراء',Party:'م',lines:[{Material_ID:cu,Qty:1,Unit_Price:1}]})).success,false);
 const direct=await Bp.evaluate(async()=>{const app=Object.values(firebase.apps).find(a=>a.name.startsWith('co-'));const db=app.firestore();
   const cid=document.body._x_dataStack[0].company.id;const st=db.collection('companies').doc(cid).collection('store');
   const r={};for(const [k,fn] of [['set',()=>st.doc('hack').set({x:1})],['meta',()=>st.doc('_meta').update({counter:firebase.firestore.FieldValue.increment(1)})],['file',()=>db.collection('companies').doc(cid).collection('files').doc('f1').set({d:'x'})]]){
     try{await fn();r[k]='ok'}catch(e){r[k]=e.code}}
   r.read=await st.get().then(q=>q.size>0?'ok':'empty').catch(e=>e.code);return r;});
 eq('rules: viewer direct writes denied, reads allowed',direct,{set:'permission-denied',meta:'permission-denied',file:'permission-denied',read:'ok'});
 await Bp.app(x=>{x.logout();});await Bp.waitForTimeout(500);
 // change own password
 eq('change pw',(await A.api('changePassword',{oldPassword:'secret1',newPassword:'secret2'})).success,true);
 // session survives reload
 await A.reload();await A.waitForTimeout(1500);console.log('RS',await A.app(x=>[x.isLoggedIn,x.data.Materials.length,x.toast.message,x.loading]));eq('A session restored',await wait(()=>A.app(x=>x.isLoggedIn&&x.data.Materials.length===3)),true);
 // a second company on the same project is refused
 const C=await device(b,'C');await C.goto('http://127.0.0.1:5199/index.html');await C.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await C.waitForTimeout(300);
 const dup=await C.evaluate(async()=>{try{await KhordaCloud.createCompany('شركة تانية','admin','secret9');return 'created';}catch(e){return e.code||e.message;}});
 eq('second company refused',dup,'company-exists');
 eq('main still first company',await C.evaluate(async()=>(await KhordaCloud.mainCompany()).name),'خردة السلام');
 // blocking: flag the company via emulator admin
 const cid=await A.app(x=>x.company.id);
 await fetch(`${FS}/v1/projects/${P}/databases/(default)/documents/companies/${cid}?updateMask.fieldPaths=blocked`,{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{blocked:{booleanValue:true}}})});
 const blk=await A.api('saveMaterial',{Name:'x'});
 eq('blocked write denied',blk.success,false);
 await A.app(x=>{x.logout()});await A.waitForTimeout(300);
 await A.fill('input[placeholder="اسم المستخدم"] >> visible=true','admin');await A.fill('input[placeholder="كلمة المرور"] >> visible=true','secret2');await A.click('button:text-is("دخول")');await A.waitForTimeout(2000);
 eq('blocked login refused',await A.app(x=>x.isLoggedIn),false);
 // rules: anonymous REST read denied
 const anon=await fetch(`${FS}/v1/projects/${P}/databases/(default)/documents/companies/${cid}/store/_meta`);
 eq('anon read denied',anon.status,403);
 const errs=[...A.errors,...Bp.errors].filter(e=>!/permission|Failed to load resource|PERMISSION|offline/i.test(e));
 eq('no page errors',errs,[]);
 console.log(ok+' ok, '+fail+' failed');await b.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
