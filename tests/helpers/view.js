// شاشات السجلات (قايمة على الكمبيوتر، كروت على الموبايل) زي ما المستخدم بيستعملها:
// كل أوامر السجل موجودة في قايمة ⋮ بتاعته، وأشهرها أيقونات في نفس السطر
module.exports=p=>{
 const all='.o-view .o-list tr.r:visible, .o-view .o-card:visible';
 const rec=text=>p.locator(all).filter({hasText:text}).first();
 const pop=p.locator('.o-rowpop:visible button');
 const menu=async text=>{await rec(text).locator('[data-keb]').click();await pop.first().waitFor();};
 return{rec,menu,
  count:()=>p.locator(all).count(),
  texts:()=>p.locator(all).allTextContents(),
  // أسماء الأوامر المتاحة للسجل
  items:async text=>{if(!await rec(text).locator('[data-keb]').count())return [];await menu(text);const t=(await pop.allTextContents()).map(s=>s.trim());await p.keyboard.press('Escape');await p.locator('.o-rowpop').waitFor({state:'hidden',timeout:2000}).catch(()=>{});return t;},
  // قايمة الأدوات (الترس) وأزرار الشاشة اللي فوق السجلات
  gear:async label=>{await p.locator('.o-gear > button').click();await p.locator('.o-gear .o-dd button:visible').filter({hasText:label}).first().click();},
  btn:label=>p.locator('.o-bar button:visible').filter({hasText:label}).first(),
  // شاشة «التقارير» من شاشة التطبيقات، وبعدها كارت (أو سطر) التقرير باسمه
  reports:async name=>{
   const eval1=(f,a)=>p.evaluate(f,a),row='.o-view .o-card:visible, .o-view .o-list tr.r:visible';
   await eval1(()=>document.body._x_dataStack[0].openLauncher());await p.locator('.o-app:visible').filter({hasText:'التقارير'}).click();await p.locator(row).first().waitFor();if(!name)return;
   // الاسم: كارت، أو تبويب جوه كارت (بالضغط على كارته وبعدين عليه)، أو شاشة شغل مش من التقارير
   const t=await eval1(n=>{const c=DO.repCards.find(r=>r.n===n);if(c)return {card:n};const t=DO.reports.find(r=>r.n===n||DO.actions[r.act].name===n);if(t)return {card:DO.repCards.find(r=>r.id===t.card).n,act:t.act,tab:t.n};return {op:Object.values(DO.actions).find(a=>a.name===n).id};},name);
   if(t.op)await eval1(a=>document.body._x_dataStack[0].pushAct(a),t.op);
   else{await p.locator(row).filter({has:p.locator('b',{hasText:new RegExp('^'+t.card+'$')})}).first().click();await p.waitForTimeout(200);if(t.act&&await eval1(a=>document.body._x_dataStack[0].vw.act!==a,t.act))await p.locator('.o-segs button:visible',{hasText:new RegExp('^\\s*'+t.tab)}).first().click();}
   await p.waitForTimeout(250);},
  // قوايم التطبيق في الشريط اللي فوق (على الكمبيوتر): القايمة ثم الأمر
  top:async(menu,item)=>{const m=p.locator('nav.o-menus .o-mi').filter({has:p.locator('> button',{hasText:menu})}).first();await m.locator('> button').click();if(item)await m.locator('.o-dd button:visible').filter({hasText:item}).first().click();},
  // نفّذ أمر من قايمة ⋮
  act:async(text,label)=>{await menu(text);await pop.filter({hasText:label}).first().click();await p.waitForTimeout(150);}};
};
