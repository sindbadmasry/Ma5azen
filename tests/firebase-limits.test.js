// حدود Firestore: تقسيم الجداول الكبيرة لعدة مستندات، إزالة الصفوف المكررة، وعدّاد الاستهلاك اليومي
const {chromium}=require('playwright');
const P='demo-k';
let ok=0,fail=0;const eq=(n,a,b)=>{const p=JSON.stringify(a)===JSON.stringify(b);p?ok++:fail++;console.log((p?'✓ ':'✗ ')+n+(p?'':'  got='+JSON.stringify(a)+' want='+JSON.stringify(b)));};
const CFG={apiKey:'demo-key',projectId:P,authDomain:P+'.firebaseapp.com',emulator:{firestore:'127.0.0.1:8085',auth:'http://127.0.0.1:9099'}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async(fn,ms=8000)=>{const t=Date.now();while(Date.now()-t<ms){if(await fn())return true;await sleep(200);}return false;};
(async()=>{const srv=await require('./helpers/server')(5195);
 const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:400,height:850}});
 await ctx.addInitScript(c=>{window.KHORDA_CONFIG={firebase:null};if(!localStorage.getItem('khorda_fb_config'))localStorage.setItem('khorda_fb_config',c);},JSON.stringify(CFG));
 const A=await ctx.newPage();const errors=[];A.on('pageerror',e=>errors.push(e.message));
 const app=(fn,...a)=>A.evaluate(([f,a])=>{const x=document.body._x_dataStack[0];return new Function('x','a','return ('+f+')(x,...a)')(x,a)},[fn.toString(),a]);
 await A.goto('http://127.0.0.1:5195/index.html');await A.waitForFunction(()=>document.body._x_dataStack&&document.body._x_dataStack[0],null,{timeout:20000});await A.waitForTimeout(300);
 await app(async x=>{x.openWizard('cloud');x.wizard.name='شركة كبيرة';x.wizard.pass='secret1';x.wizard.pass2='secret1';await x.createCloud();});
 eq('logged in',await wait(()=>app(x=>x.isLoggedIn&&x.data.Settings.length>0)),true);

 // 40 عميل، كل واحد ملاحظاته ~40 ك.ب عربي = ~1.6 ميجا (أكبر من حد المستند الواحد)
 const notes='ملاحظة طويلة جداً '.repeat(1100);
 const res=await app(async (x,notes)=>{const out=[];for(let i=1;i<=40;i++){const r=await x.callApi('saveParty',{Name:'عميل '+i,Phone:'0100'+i,Notes:notes});out.push(r.success?1:r.error);}await x.fetchData();return out;},notes);
 eq('40 big parties saved',res.filter(v=>v===1).length,40);
 const info=()=>app(x=>{const e=x.cloudEngine();const ids=Object.keys(e.buckets).filter(id=>e.buckets[id].s==='Parties').sort();return {ids,sizes:ids.map(id=>e.buckets[id].size),count:x.data.Parties.length};});
 let s=await info();
 eq('Parties split into 3+ documents',s.ids.length>=3,true);
 eq('first document keeps its old id',s.ids[0],'Parties__all');
 eq('every document under 1MB',s.sizes.every(z=>z<=1000000),true);
 eq('all 40 parties visible once',s.count,40);

 // تعديل وحذف صف داخل جزء
 const p30=await app(x=>x.data.Parties.find(p=>p.Name==='عميل 30').ID);
 eq('edit in shard',(await app(async (x,id)=>(await x.callApi('saveParty',{ID:id,Name:'عميل 30 معدل',Phone:'999',Notes:'قصير'})).success,p30)),true);
 eq('delete in shard',(await app(async (x,id)=>(await x.callApi('deleteParty',{id})).success,(await app(x=>x.data.Parties.find(p=>p.Name==='عميل 5').ID)))),true);
 await app(x=>x.fetchData());
 eq('39 parties, edit applied once',await app(x=>[x.data.Parties.length,x.data.Parties.filter(p=>/^عميل 30/.test(p.Name)).map(p=>p.Name+'|'+p.Phone)]),[39,['عميل 30 معدل|999']]);

 // نسخة قديمة من التطبيق كتبت نفس الصف في Parties__all: الأحدث يكسب والقديم يتمسح مع أول حفظ
 const dupId=await app(x=>x.data.Parties.find(p=>p.Name==='عميل 35').ID);
 const where=await app(async (x,id)=>{const e=x.cloudEngine();const src=Object.keys(e.buckets).find(b=>e.buckets[b].s==='Parties'&&e.buckets[b].rows[id]);
   const all=Object.assign({},e.buckets['Parties__all'].rows);all[id]=Object.assign({},e.buckets[src].rows[id],{Phone:'من نسخة قديمة'});
   await e.store.doc('Parties__all').set({s:'Parties',v:e.counter+1,d:JSON.stringify(all)});return src;},dupId);
 eq('row was in a later shard',where!=='Parties__all',true);
 await sleep(800);await app(x=>x.fetchData());
 eq('duplicate shown once, newest wins',await app((x,id)=>x.data.Parties.filter(p=>p.ID===id).map(p=>p.Phone),dupId),['من نسخة قديمة']);
 eq('any save cleans the stale copy',(await app(async x=>(await x.callApi('saveParty',{Name:'عميل جديد'})).success)),true);
 eq('stale copy removed',await app((x,[id,src])=>!x.cloudEngine().buckets[src]||!x.cloudEngine().buckets[src].rows[id],[dupId,where]),true);

 // عدّاد الاستهلاك
 await app(x=>x.go('settings'));
 const u=await app(x=>x.fbUse);
 eq('usage: today ops & writes counted',[u.ops>=43,u.writes>u.ops],[true,true]);
 eq('usage: biggest doc under limit',u.biggest.bytes>0&&u.biggest.bytes<=1000000,true);
 eq('usage panel visible',await A.locator('text=استهلاك Firebase').first().isVisible(),true);

 // جهاز جديد يقرأ كل الأجزاء صح
 await A.reload();await A.waitForTimeout(500);
 eq('after reload: 40 parties',await wait(()=>app(x=>x.isLoggedIn&&x.data.Parties.length===40)),true);
 eq('no page errors',errors.filter(e=>!/Failed to load resource|offline/i.test(e)),[]);
 console.log(`\n${ok} passed, ${fail} failed`);await b.close();srv.close();process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
