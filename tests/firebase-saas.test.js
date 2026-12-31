// المشتركين: لوحة التحكم (أول حساب بس)، شركة جديدة بتجربة، عزل الشركات، انتهاء الاشتراك، طلب التفعيل وتفعيله، والإيقاف
const {chromium}=require('playwright');const os=require('os');
const P='demo-k',FS='http://127.0.0.1:8085/v1/projects/'+P+'/databases/(default)/documents';
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const CFG={apiKey:'demo-key',projectId:P,authDomain:P+'.firebaseapp.com',emulator:{firestore:'127.0.0.1:8085',auth:'http://127.0.0.1:9099'}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),wait=async(fn,ms=9000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn().catch(()=>false))return true;await sleep(150);}return false;};
const U='http://127.0.0.1:5219/';
const root=(path,fields,mask)=>fetch(FS+'/'+path+'?'+mask.map(m=>'updateMask.fieldPaths='+m).join('&'),{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields})}).then(r=>r.status);
(async()=>{const srv=await require('./helpers/server')(5219);const b=await chromium.launch();const errs=[];
 const open=async(url,w=400)=>{const ctx=await b.newContext({viewport:{width:w,height:850}});await ctx.addInitScript(c=>{window.KHORDA_CONFIG={firebase:null};if(!localStorage.getItem('khorda_fb_config'))localStorage.setItem('khorda_fb_config',c);},JSON.stringify(CFG));
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>errs.push(e.message));
  p.app=(fn,...a)=>p.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
  p.pn=(fn,...a)=>p.evaluate(([f,a])=>{const x=Alpine.$data(document.querySelector('.pn'));return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
  p.api=(action,data)=>p.app((x,a,d)=>x.callApi(a,d||{}),action,data);
  await p.goto(U+url);if(!/panel/.test(url))await p.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0]);return p;};
 const login=async(p,u,w)=>{await p.fill('#lg-u',u);await p.fill('#lg-p',w);await p.click('button:text-is("دخول")');};

 // ===== شركة صاحب المنصة قبل اللوحة: زي الأول بالظبط =====
 const A=await open('index.html');
 await wait(()=>A.app(x=>x.boot==='setup'&&x.wizard.show));
 await A.app(async x=>{Object.assign(x.wizard,{name:'شركتي',pass:'secret1',pass2:'secret1'});await x.createCloud();});
 eq('الشركة الأساسية: من غير اشتراك ولا تنبيه',[await wait(()=>A.app(x=>x.isLoggedIn&&!!x.coCode)),await A.app(x=>[x.subInfo.on,x.subWarn,x.coCode.length])],[true,[false,'',6]]);
 const B0=await open('index.html');eq('قبل فتح اللوحة: الرابط العادي على الشركة الأساسية',await wait(()=>B0.app(x=>x.company&&x.company.name==='شركتي'&&x.boot==='')),true);
 eq('قبل فتح اللوحة: مفيش تسجيل جديد',await B0.evaluate(()=>KhordaCloud.createCompany('غريب','admin','secret9').then(()=>'ok',e=>e.code)),'company-exists');

 // ===== لوحة التحكم: أول حساب بس =====
 const L=await open('panel.html',1100);
 eq('أول فتح: عمل الحساب',await wait(()=>L.locator('#p-p2').isVisible()),true);
 await L.fill('#p-u','boss');await L.fill('#p-p','123');await L.fill('#p-p2','123');await L.click('.lg button[type=submit]');await sleep(200);
 eq('باسورد قصير مرفوض',await L.pn(x=>[x.stage,/8/.test(x.msg)]),['claim',true]);
 const L2=await open('panel.html');await wait(()=>L2.locator('#p-p2').isVisible());
 await L.fill('#p-p','bosspass1');await L.fill('#p-p2','bosspass1');await L.click('.lg button[type=submit]');
 eq('اللوحة اتفتحت',await wait(()=>L.locator('.pn-h').isVisible()),true);
 // جهاز تاني كان فاتح صفحة عمل الحساب في نفس الوقت
 await L2.fill('#p-u','thief');await L2.fill('#p-p','thiefpass');await L2.fill('#p-p2','thiefpass');await L2.click('.lg button[type=submit]');
 eq('التاني اترفض وبقى قدامه الدخول بس',[await wait(()=>L2.pn(x=>x.stage==='login')),await L2.locator('#p-p2').isVisible()],[true,false]);
 await L2.fill('#p-u','thief');await L2.fill('#p-p','thiefpass');await L2.click('.lg button[type=submit]');await sleep(900);eq('حسابه مش بيدخل',await L2.pn(x=>x.stage),'login');
 await L2.fill('#p-u','boss');await L2.fill('#p-p','wrongpass');await L2.click('.lg button[type=submit]');await sleep(900);eq('باسورد غلط',await L2.pn(x=>[x.stage,x.msg]),['login','اسم المستخدم أو كلمة المرور غير صحيحة']);
 await L.reload();eq('الجلسة بتفضل بعد التحديث',await wait(()=>L.locator('.pn-h').isVisible()),true);
 await L.click('.pn-h nav button:has-text("الإعدادات")');await wait(()=>L.pn(x=>x.set.trialDays===14));
 await L.fill('#s-m','300');await L.fill('#s-y','3000');await L.fill('#s-p','فودافون كاش: 0100');await L.click('.pn-g button:text-is("حفظ")');
 eq('حفظ الأسعار',await wait(()=>L.pn(x=>x.msg==='اتحفظ')),true);

 // ===== مشترك جديد =====
 const B=await open('index.html');
 eq('الرابط العادي: كود أو شركة جديدة',await wait(()=>B.locator('#lg-c').isVisible()),true);
 eq('مش بيقول اسم شركة حد',(await B.locator('.lg').innerText()).includes('شركتي'),false);
 eq('التجربة والسعر مكتوبين',await B.locator('.lg').innerText().then(t=>/14 يوم/.test(t)&&/300 ج/.test(t)),true);
 await B.screenshot({path:os.tmpdir()+'/saas_start.png'});
 await B.click('.lg-new');await B.fill('#wz-name','خردة النور');await B.fill('#wz-ph','01001234567');await B.fill('#wz-p1','nour123');await B.fill('#wz-p2','nour123');await B.click('.o-dlg button.lg-go');
 eq('الشركة الجديدة دخلت',await wait(()=>B.app(x=>x.isLoggedIn&&x.shopName==='خردة النور'&&x.data.Settings.length>0)),true);
 eq('تجربة 14 يوم وليها كود',await B.app(x=>[x.subInfo.on,x.subInfo.trial,x.subInfo.left,x.subInfo.expired,x.coCode.length,x.joinLink.endsWith('?c='+x.coCode),!!x.subWarn,x.fbUse]),[true,true,14,false,6,true,true,null]);
 eq('شغالة عادي',(await B.api('saveMaterial',{Name:'نحاس',Unit:'كجم',Buy_Price:300})).success,true);
 await B.api('addUser',{username:'ali',password:'ali123',role:'worker'});
 const cid=await B.app(x=>x.company.id),code=await B.app(x=>x.coCode),mainId=await A.app(x=>x.company.id),mainCode=await A.app(x=>x.coCode);

 // ===== الموظف: بالرابط وبالكود =====
 const C=await open('index.html?c='+code);
 eq('رابط الدعوة بيفتح الشركة على طول',[await wait(()=>C.app(x=>x.company&&x.company.name==='خردة النور')),C.url().includes('?c=')],[true,false]);
 await login(C,'ali','ali123');eq('الموظف دخل، ومن غير تنبيه التجربة',[await wait(()=>C.app(x=>x.isLoggedIn&&x.data.Materials.length===1)),await C.app(x=>x.subWarn)],[true,'']);
 await C.reload();eq('الجهاز بيفتكر شركته',await wait(()=>C.app(x=>x.isLoggedIn&&x.company.name==='خردة النور')),true);
 const D=await open('index.html');await wait(()=>D.locator('#lg-c').isVisible());
 await D.fill('#lg-c','zzzzzz');await D.click('button:has-text("ادخل على شركتك")');await sleep(700);eq('كود غلط',await D.app(x=>[x.company,/مفيش شركة/.test(x.toast.message)]),[null,true]);
 await D.fill('#lg-c',U+'?c='+code.toUpperCase());await D.click('button:has-text("ادخل على شركتك")');eq('لصق الرابط في الخانة',await wait(()=>D.app(x=>x.company&&x.company.name==='خردة النور')),true);
 await login(D,'admin','secret1');await sleep(1200);eq('حساب شركة تانية مش بيدخل',await D.app(x=>x.isLoggedIn),false);
 await D.click('button:has-text("مش شركتك")');eq('الرجوع لاختيار الشركة',await wait(()=>D.locator('#lg-c').isVisible()),true);
 await D.fill('#lg-c',mainCode);await D.click('button:has-text("ادخل على شركتك")');await wait(()=>D.app(x=>x.company&&x.company.name==='شركتي'));await login(D,'admin','secret1');eq('الشركة الأساسية بالكود',await wait(()=>D.app(x=>x.isLoggedIn&&x.shopName==='شركتي')),true);
 await A.reload();eq('جهاز شركتي القديم زي ما هو',await wait(()=>A.app(x=>x.isLoggedIn&&x.company.name==='شركتي'&&x.boot==='')),true);

 // ===== العزل والقواعد: مدير الشركة الجديدة بيحاول يتخطى التطبيق =====
 const tryAll=await B.evaluate(async([cid,mainId])=>{const db=firebase.apps.find(a=>a.name==='co-'+cid).firestore(),T=firebase.firestore.Timestamp,far=T.fromMillis(Date.now()+9e10),r={};
  const co=db.collection('companies').doc(cid),pl=db.collection('config').doc('platform');
  for(const [k,f] of Object.entries({otherRead:()=>db.collection('companies').doc(mainId).collection('store').get(),otherCo:()=>db.collection('companies').doc(mainId).get(),listCos:()=>db.collection('companies').get(),extend:()=>co.update({paidUntil:far}),trial:()=>co.update({trialDays:9999}),drop:()=>co.update({startedAt:firebase.firestore.FieldValue.delete()}),
   recode:()=>co.update({code:'aaaaaa'}),price:()=>pl.update({priceMonth:1}),owner:()=>db.collection('config').doc('owner').set({uid:'x',at:''}),panelUser:()=>db.collection('names').doc('panel__boss').set({email:'x'}),log:()=>db.collection('paylog').add({cid,amount:1}),logs:()=>db.collection('paylog').get(),reqs:()=>db.collection('payreq').get(),
   otherReq:()=>db.collection('payreq').doc(mainId).get(),second:()=>{const u=firebase.apps.find(a=>a.name==='co-'+cid).auth().currentUser.uid;return db.collection('companies').doc('kfree').set({name:'x',createdBy:u,createdAt:'',blocked:false});},paidNew:()=>{const u=firebase.apps.find(a=>a.name==='co-'+cid).auth().currentUser.uid,bt=db.batch();bt.set(db.collection('companies').doc('kfree2'),{name:'x',phone:'',createdBy:u,createdAt:'',blocked:false,code:'bbbbbb',startedAt:firebase.firestore.FieldValue.serverTimestamp(),trialDays:300});bt.set(db.collection('codes').doc('bbbbbb'),{cid:'kfree2',name:'x'});return bt.commit();}})){try{await f();r[k]='ok';}catch(e){r[k]=e.code==='permission-denied'?'no':e.code||e.message;}}
  return Object.entries(r).filter(z=>z[1]!=='no');},[cid,mainId]);
 eq('كل محاولات التخطي مرفوضة',tryAll,[]);
 const peek=await L.evaluate(async([cid])=>{const db=firebase.apps.find(a=>a.name==='panel').firestore(),s=db.collection('companies').doc(cid).collection('store');const t=f=>f().then(()=>'ok',e=>e.code);return [await t(()=>s.doc('_meta').get()),await t(()=>s.get()),await t(()=>s.doc('Materials__all').get()),await t(()=>s.doc('x').set({a:1}))];},[cid]);
 eq('صاحب المنصة بيشوف العدّاد بس، مش بيانات العميل',peek,['ok','permission-denied','permission-denied','permission-denied']);

 // ===== انتهاء التجربة =====
 const old=new Date(Date.now()-20*864e5).toISOString();
 eq('التجربة خلصت',await root('companies/'+cid,{startedAt:{timestampValue:old}},['startedAt']),200);
 eq('وصلت للأجهزة المفتوحة لوحدها',[await wait(()=>B.app(x=>x.subInfo.expired)),await wait(()=>C.app(x=>/كلّم مدير/.test(x.subWarn)))],[true,true]);
 const w=await B.api('saveMaterial',{Name:'حديد',Unit:'كجم'});eq('التسجيل واقف برسالة واضحة',[w.success,w.expired,/الاشتراك خلص/.test(w.error)],[false,true,true]);
 eq('القراءة والنسخة الاحتياطية شغالين',await B.app(async x=>[(await x.callApi('getAllData')).Materials.length,(await x.callApi('exportAll')).success]),[1,true]);
 eq('والقواعد نفسها رافضة الكتابة',await B.evaluate(cid=>firebase.apps.find(a=>a.name==='co-'+cid).firestore().collection('companies').doc(cid).collection('store').doc('zz').set({s:'x',v:1,d:'{}'}).then(()=>'ok',e=>e.code),cid),'permission-denied');
 eq('شركتي مش متأثرة',(await A.api('saveMaterial',{Name:'ألومنيوم',Unit:'كجم'})).success,true);

 // ===== طلب التفعيل =====
 await B.app(x=>x.go('home'));await B.locator('.alert:visible button',{hasText:'اشترك'}).click();
 eq('شاشة الاشتراك بالأسعار وبيانات التحويل',await wait(async()=>{const t=await B.locator('.sb').innerText();return /300 ج/.test(t)&&/3,000 ج/.test(t)&&/فودافون كاش: 0100/.test(t);}),true);
 await B.click('.sb button[type=submit]');await sleep(200);eq('لازم رقم العملية أو الإيصال',await B.app(x=>x.subW.req),null);
 await B.click('.sb-pl button:has-text("سنوي")');await B.fill('#sb-m','فودافون كاش');await B.fill('#sb-r','TX-55');
 await B.locator('.sb input[type=file]').setInputFiles(require('path').join(__dirname,'..','icon-192.png'));await wait(()=>B.app(x=>!!x.subW.img));
 await B.screenshot({path:os.tmpdir()+'/saas_sub.png'});
 await B.click('.sb button[type=submit]');eq('الطلب اتبعت',await wait(()=>B.app(x=>!!x.subW.req)),true);
 await L.click('.pn-h nav button:has-text("الشركات")');
 eq('وصل اللوحة',await wait(()=>L.pn(x=>x.reqs.length===1&&x.reqs[0].amount===3000&&x.imgOk(x.reqs[0].img))),true);
 eq('الشركات وحالتها',await L.pn(x=>x.all.map(c=>[c.name,c.kind,c.phone])),[['شركتي','main',''],['خردة النور','end','01001234567']]);
 eq('آخر استخدام بيتحدّث، وكتابة النهارده',[await wait(()=>L.pn(x=>x.all.every(c=>c.last>0))),await L.pn(x=>x.writes>5)],[true,true]);
 await L.evaluate(()=>document.fonts.ready);await sleep(300);await L.screenshot({path:os.tmpdir()+'/saas_panel.png',fullPage:true});
 await L.click('.pn-r button:text-is("تفعيل")');await wait(()=>L.locator('#a-d').isVisible());
 eq('سنة بمبلغ الطلب',await L.pn(x=>{const d=new Date();d.setFullYear(d.getFullYear()+1);return [x.act.amount,x.act.method,Math.abs(new Date(x.act.until)-d)<2*864e5];}),[3000,'فودافون كاش',true]);
 await L.click('.o-dlg button[type=submit]');
 eq('اتفعّل وفتح عند العميل لوحده',await wait(()=>B.app(x=>!x.subInfo.expired&&!x.subInfo.trial&&x.subInfo.left>360)),true);
 eq('التسجيل رجع',(await B.api('saveMaterial',{Name:'حديد',Unit:'كجم'})).success,true);
 eq('الطلب اتمسح والتحصيل اتسجل',[await wait(()=>L.pn(x=>!x.reqs.length&&x.log.length===1)),await L.pn(x=>[x.log[0].amount,x.sumOf('month'),x.count('paid')])],[true,[3000,3000,1]]);
 await B.app(x=>x.openSub());eq('العميل شايف دفعته وطلبه اتقفل',await wait(()=>B.app(x=>!x.subW.busy&&x.subW.log.length===1&&x.subW.log[0].amount===3000&&!x.subW.req)),true);await B.app(x=>{x.subW.show=false;});
 // التمديد بيكمّل على اللي باقي
 await L.click('.pn-r button:has-text("تفعيل / تمديد")');eq('التمديد من آخر الاشتراك',await L.pn(x=>(new Date(x.act.until)-Date.now())/864e5>385),true);await L.pn(x=>{x.act=null;});

 // ===== تغيير الاسم، والإيقاف =====
 await B.app(async x=>{x.openCoEd();x.coEd.name='خردة النور الجديدة';await x.saveCoEd();});eq('الاسم الجديد في اللوحة وفي الرابط',[await wait(()=>L.pn(x=>x.list.some(c=>c.name==='خردة النور الجديدة'))),await D.evaluate(c=>KhordaCloud.byCode(c).then(r=>r.name),code)],[true,'خردة النور الجديدة']);
 await L.locator('.pn-r',{hasText:'خردة النور'}).locator('button:text-is("إيقاف")').click();await L.click('[role=alertdialog] button:text-is("إيقاف")');
 eq('الإيقاف بيخرّج أجهزتها',[await wait(()=>B.app(x=>!x.isLoggedIn)),await wait(()=>C.app(x=>!x.isLoggedIn))],[true,true]);
 await login(B,'admin','nour123');await sleep(1500);eq('ومش بتدخل',await B.app(x=>x.isLoggedIn),false);
 await L.locator('.pn-r',{hasText:'خردة النور'}).locator('button:text-is("شغّلها")').click();await wait(()=>L.pn(x=>x.count('off')===0));
 await login(B,'admin','nour123');eq('رجعت اشتغلت',await wait(()=>B.app(x=>x.isLoggedIn&&x.data.Materials.length===2)),true);

 // ===== قفل التسجيل =====
 await L.click('.pn-h nav button:has-text("الإعدادات")');await L.uncheck('.pn-ck input');await L.click('.pn-g button:text-is("حفظ")');await wait(()=>L.pn(x=>x.msg==='اتحفظ'));
 const E=await open('index.html');await wait(()=>E.locator('#lg-c').isVisible());eq('التسجيل مقفول',[await E.locator('.lg-new').count(),await E.evaluate(()=>KhordaCloud.createCompany('س','admin','secret9').then(()=>'ok',e=>e.code))],[0,'signup-closed']);
 await L.fill('#c-o','bosspass1');await L.fill('#c-n','bosspass2');await L.click('button:text-is("غيّر الباسورد")');eq('تغيير باسورد اللوحة',await wait(()=>L.pn(x=>x.msg==='اتغيّر الباسورد')),true);
 await L.click('.pn-out');await wait(()=>L.pn(x=>x.stage==='login'));await L.fill('#p-u','boss');await L.fill('#p-p','bosspass2');await L.click('.lg button[type=submit]');eq('الدخول بالجديد',await wait(()=>L.locator('.pn-h').isVisible()),true);
 eq('no page errors',errs.filter(e=>!/permission|PERMISSION|offline/i.test(e)),[]);
 console.log(ok+' passed, '+fail+' failed');await b.close();srv.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
