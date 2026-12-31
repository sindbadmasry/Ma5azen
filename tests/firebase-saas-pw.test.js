// باسورد جديد من لوحة التحكم لمدير أو موظف: مؤقت، القديم بيقف وأجهزته بتخرج، ومديرين الشركة بيعرفوا
const {chromium}=require('playwright');const os=require('os');
const P='demo-k',FS='http://127.0.0.1:8085/v1/projects/'+P+'/databases/(default)/documents';
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const CFG={apiKey:'demo-key',projectId:P,authDomain:P+'.firebaseapp.com',emulator:{firestore:'127.0.0.1:8085',auth:'http://127.0.0.1:9099'}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),wait=async(fn,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn().catch(()=>false))return true;await sleep(150);}return false;};
const U='http://127.0.0.1:5220/';
(async()=>{const srv=await require('./helpers/server')(5220);const b=await chromium.launch();const errs=[];
 const open=async(url,w=400)=>{const ctx=await b.newContext({viewport:{width:w,height:850}});await ctx.addInitScript(c=>{window.KHORDA_CONFIG={firebase:null};if(!localStorage.getItem('khorda_fb_config'))localStorage.setItem('khorda_fb_config',c);},JSON.stringify(CFG));
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errs.push(e.message));
  p.app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
  p.pn=(fn,...a)=>p.evaluate(([f,a])=>{const x=Alpine.$data(document.querySelector('.pn'));return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
  p.api=(action,data)=>p.app((x,a,d)=>x.callApi(a,d||{}),action,data);
  await p.goto(U+url);if(!/panel/.test(url))await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0]);return p;};
 const login=async(p,u,w)=>{await p.fill('#lg-u',u);await p.fill('#lg-p',w);await p.click('button:text-is("دخول")');};

 // ===== التجهيز: شركة أساسية، لوحة، ومشترك عنده موظف =====
 const A=await open('index.html');await wait(()=>A.app(x=>x.boot==='setup'&&x.wizard.show));
 await A.app(async x=>{Object.assign(x.wizard,{name:'شركتي',pass:'secret1',pass2:'secret1'});await x.createCloud();});await wait(()=>A.app(x=>x.isLoggedIn&&!!x.coCode));
 const L=await open('panel.html',1100);await wait(()=>L.locator('#p-p2').isVisible());await L.fill('#p-u','boss');await L.fill('#p-p','bosspass1');await L.fill('#p-p2','bosspass1');await L.click('.lg button[type=submit]');await wait(()=>L.pn(x=>x.set.trialDays===14));await L.click('.pn-h nav button:has-text("الشركات")');
 const B=await open('index.html');await wait(()=>B.locator('.lg-new').isVisible());await B.click('.lg-new');await B.fill('#wz-name','خردة النور');await B.fill('#wz-ph','01001234567');await B.fill('#wz-p1','nour123');await B.fill('#wz-p2','nour123');await B.click('.o-dlg button.lg-go');
 eq('التجهيز',await wait(()=>B.app(x=>x.isLoggedIn&&!!x.coCode&&x.data.Settings.length>0)),true);
 for(const Name of ['نحاس','حديد'])await B.api('saveMaterial',{Name,Unit:'كجم'});await B.api('addUser',{username:'ali',password:'ali123',role:'worker'});
 const cid=await B.app(x=>x.company.id),code=await B.app(x=>x.coCode),mainId=await A.app(x=>x.company.id);await A.context().close();
 const C=await open('index.html?c='+code);await wait(()=>C.app(x=>!!x.company));

 // ===== باسورد جديد من اللوحة =====
 const row=n=>L.locator('.pn-r',{hasText:n});
 await L.pn(x=>{x.set.whatsapp='01005556677';return x.saveSet();});
 await login(C,'ali','ali123');await wait(()=>C.app(x=>x.isLoggedIn));
 const denied=await L.evaluate(async cid=>{const db=firebase.apps.find(a=>a.name==='panel').firestore(),co=db.collection('companies').doc(cid),ts=firebase.firestore.FieldValue.serverTimestamp(),r=[];
  const go=async(k,f)=>{const bt=db.batch();f(bt);await bt.commit().then(()=>r.push(k),()=>{});};
  await go('من غير تسجيل',b=>b.update(db.collection('names').doc(cid+'__admin'),{email:'x@x.x'}));
  await go('ترقية موظف',b=>{b.update(co,{lastReset:{user:'ali',at:ts}});b.update(co.collection('members').doc('ali'),{Role:'admin'});});
  await go('حساب مدير من عنده',b=>{b.update(co,{lastReset:{user:'ali',at:ts}});b.set(db.collection('logins').doc('fake1'),{cid,username:'ali',role:'admin',warehouse:'',active:true,temp:true});});
  await go('تاريخ قديم',b=>b.update(co,{lastReset:{user:'ali',at:new Date(0)}}));
  await go('مستخدم جديد',b=>{b.update(co,{lastReset:{user:'zz',at:ts}});b.set(co.collection('members').doc('zz'),{Role:'admin',uid:'q'});});return r;},cid);
 eq('صاحب اللوحة مايقدرش يغيّر من غير تسجيل ولا يرقّي حد',denied,[]);
 eq('ومدير شركة مايقدرش على شركة تانية',await B.evaluate(m=>firebase.apps.find(a=>a.name.startsWith('co-')).firestore().collection('names').doc(m+'__admin').update({email:'x'}).then(()=>'ok',e=>e.code),mainId),'permission-denied');
 await row('خردة النور').locator('button:has-text("الباسوردات")').click();
 eq('المستخدمين: المدير الأول',[await wait(()=>L.pn(x=>x.pw.users.length===2)),await L.pn(x=>x.pw.users.map(z=>z.u))],[true,['admin','ali']]);
 const reset=async u=>{const r=L.locator('.o-dlg .pn-r',{hasText:u});await r.locator('button:visible').click();await r.locator('button:visible',{hasText:'أكيد'}).click();await wait(()=>L.pn(x=>!!x.pw.done));return L.pn(x=>x.pw.done.pass);};
 const np=await reset('admin');await L.screenshot({path:os.tmpdir()+'/saas_pw.png'});
 eq('باسورد مؤقت ورسالته',[np.length,await L.pn((x,c,p)=>x.pw.done.text.includes('?c='+c)&&x.pw.done.text.includes(p)&&x.pwWa().startsWith('https://wa.me/201001234567?'),code,np)],[8,true]);
 eq('المدير خرج من جهازه، والموظف مكمّل',[await wait(()=>B.app(x=>!x.isLoggedIn)),await C.app(x=>x.isLoggedIn)],[true,true]);
 await login(B,'admin','nour123');await sleep(1200);eq('القديم مش شغال',await B.app(x=>x.isLoggedIn),false);
 await B.click('button:has-text("نسيت الباسورد")');eq('نسيت الباسورد: رسالة جاهزة لإدارة البرنامج',await wait(()=>B.app((x,c)=>x.forgotW.wa.startsWith('https://wa.me/201005556677')&&decodeURIComponent(x.forgotW.wa).includes(c)&&/admin/.test(x.forgotW.wa),code)),true);await B.screenshot({path:os.tmpdir()+'/saas_forgot.png'});await B.app(x=>{x.forgotW.show=false;});await sleep(200);
 await login(B,'admin',np);eq('المؤقت شغال وبيطلب التغيير',[await wait(()=>B.app(x=>x.isLoggedIn&&x.tempPw&&x.pwForm.show)),await B.app(x=>[x.user.role,x.data.Materials.length,/«admin»/.test(x.resetNote)])],[true,['admin',2,true]]);
 await B.fill('#pw-old',np);await B.fill('#pw-new',np);await B.click('.o-dlg button:text-is("تغيير")');await sleep(700);eq('مش بيقبل نفس المؤقت',await B.app(x=>x.tempPw),true);
 await B.fill('#pw-new','nour789');await B.click('.o-dlg button:text-is("تغيير")');eq('اتغيّر والتنبيه راح',await wait(()=>B.app(x=>!x.tempPw&&!x.pwForm.show)),true);
 await B.app(x=>x.resetSeen());eq('تنبيه المديرين بيتقفل',await B.app(x=>x.resetNote),'');
 await L.pn(x=>{x.pw=null;});await row('خردة النور').locator('button:has-text("الباسوردات")').click();await wait(()=>L.pn(x=>x.pw.users.length===2));const wp=await reset('ali');
 eq('الموظف خرج، والمدير وصله تنبيه',[await wait(()=>C.app(x=>!x.isLoggedIn)),await wait(()=>B.app(x=>/«ali»/.test(x.resetNote)))],[true,true]);
 await login(C,'ali',wp);eq('الموظف دخل بنفس دوره',[await wait(()=>C.app(x=>x.isLoggedIn&&x.tempPw)),await C.app(x=>[x.user.role,x.resetNote])],[true,['worker','']]);
 await L.pn(x=>{x.pw=null;});
 eq('مدير الشركة لسه بيعمل باسورد لموظفه',(await B.api('updateUser',{username:'ali',password:'ali456',role:'worker'})).success,true);
 // في الآخر: محاكي Firebase بيعلّق أول حفظ لحسابات الموظفين من صفحة اتعملها تحديث (نفس الحفظ بطلب REST مباشر بينجح)
 await B.reload();eq('بعد التحديث: من غير طلب تاني',[await wait(()=>B.app(x=>x.isLoggedIn&&x.data.Materials.length===2)),await sleep(900).then(()=>B.app(x=>[x.tempPw,x.pwForm.show]))],[true,[false,false]]);

 eq('no page errors',errs.filter(e=>!/permission|PERMISSION|offline/i.test(e)),[]);
 console.log(ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
