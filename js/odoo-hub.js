/* شاشة «التقارير»: كل تقارير البرنامج ككروت عليها أرقامها دلوقتي، ببحث وأقسام وشكل عرض زي باقي الشاشات (كروت، قايمة، لوحة الأرقام).
 * التقرير: [الشاشة، بيوريك إيه، { o اختيارات الشاشة، n اسم غير اسم الشاشة، run أمر بدل الشاشة، live(x) → [الرقم، اللون]، show(x)، k كلمات زيادة للبحث }] */
(function () {
  const { F, N, A, kp, pm, seeAll, admin } = DO.repKit, M = DO.models;
  /* الأرقام على كل الشركات المعروضة، وأرقام الفترة بتتحسب مرة واحدة لكل فترة */
  const all = (x, f) => x.round(x.vwCos().filter(seeAll).reduce((s, c) => s + (Number(f(c)) || 0), 0));
  const stats = c => memo('do:stats:' + [c.filter.from, c.filter.to, c.filter.wh].join('|'), c.data, () => c.stats), per = (x, k) => all(x, c => stats(c)[k]);
  const egp = (k, f) => x => { const v = f(x); return Math.abs(v) > 0.009 ? [x.fmt(v) + ' ج', k === 'pm' ? pm(v) : k] : ['', '']; };
  const cnt = (v, one, cls) => v ? [v + ' ' + one, cls] : ['', ''];

  const G = [
    ['المتابعة', '#7e22ce', [
      ['auditor', 'بيراجع الفلوس والأسعار والمخزون والديون، ويقولك فين المشكلة وتعمل إيه', { live: x => { const c = x.audCounts, t = c.r + c.a + c.i; return c.r ? [c.r + ' مهم', 'o-red'] : t ? [t + ' ملاحظة', 'o-orange'] : ['كله تمام', 'o-green']; } }],
      ['budget', 'اتصرف كام من ميزانية كل بند في الشهر', { live: x => cnt(x.budgetNow.filter(r => r.pct >= 100).length, 'بند عدّى', 'o-red') }],
      ['auditlog', 'مين عدّل أو حذف إيه، وإمتى']
    ]],
    ['البيع والأسعار', '#c2410c', [
      ['salesan', 'المبيعات بالصنف والعميل والشهر، وربح كل واحد', { live: egp('', x => per(x, 'sellTotal')) }],
      ['custprofit', 'مين بيكسّبك ومين بيخسّرك، وبيسدد بعد قد إيه', { k: 'مين بيكسّبك' }],
      ['pricing', 'سعر بيع مقترح لكل صنف من تكلفته ومصروفاته', { live: x => { const n = x.pricingCounts.need; return n ? [n + ' محتاج تعديل', 'o-orange'] : ['الأسعار مظبوطة', 'o-green']; } }],
      ['discounts', 'خصم الوزن وخصم المبلغ في البيع والشراء'], ['prices', 'كل تغيير في سعر شراء أو بيع، بتاريخه'], ['', 'شراء وبيع كل صنف في شاشة واحدة، للتعديل والطباعة', { id: 'priceboard', n: 'أسعار اليوم', i: 'fa-tag', show: admin, run: x => x.openPriceBoard() }]
    ]],
    ['الشراء والموردين', '#15803d', [
      ['purchan', 'المشتريات بالصنف والمورد والشهر، ومتوسط الطن', { live: egp('', x => per(x, 'buyTotal')) }], ['supeval', 'مين بيبيعلك أرخص، ومين بضاعته فيها شوائب']
    ]],
    ['المخزون والفرز', '#6d28d9', [
      ['stocklines', 'رصيد كل صنف في كل مخزن وقيمته', { live: egp('', x => all(x, c => c.stockValue(c.filter.wh))) }], ['matsum', 'اتشرى كام واتباع كام وهالكه كام'], ['itemmoves', 'كل دخول وخروج بضاعة بتاريخه', { k: 'كارت الصنف' }],
      ['sortrep', 'اتفرز إيه، وطلع منه إيه، والهالك كام'], ['srcrep', 'كل خلطة: اتشرت بكام واتستخلص منها بكام', { k: 'كشف الفرز' }]
    ]],
    ['العملاء والفلوس', '#1d4ed8', [
      ['parties', 'افتح أي عميل أو مورد واطبع كشفه', { id: 'statement', n: 'كشف حساب', i: 'fa-file-lines' }], ['aging', 'مين عليه فلوس، ومن إمتى', { live: egp('', x => all(x, c => c.totalReceivable)), k: 'ديون متأخرات تحصيل' }],
      ['cheques', 'الشيكات الواردة والصادرة ومواعيد استحقاقها', { live: x => { const i = all(x, c => c.chequeTotals.in), o = all(x, c => c.chequeTotals.out); return i || o ? [[i ? 'وارد ' + x.fmt(i) : '', o ? 'صادر ' + x.fmt(o) : ''].filter(Boolean).join(' · '), ''] : ['مفيش معلق', 'o-muted']; } }],
      ['expenses', 'المصروفات مجمّعة بالبند', { id: 'expcat', n: 'المصروفات بالبنود', i: 'fa-receipt', o: { cg: 'Cat', type: 'kanban' }, live: egp('', x => per(x, 'expenses')) }], ['whprofit', 'مبيعات وربح ومصروفات كل مخزن'], ['fleetrep', 'تكلفة نقل الطن على كل عربية', { show: x => x.vehiclesOn }]
    ]],
    ['المحاسبة', '#0f766e', [
      ['ledtb', 'مدين ودائن ورصيد كل حساب', { live: x => x.vwCos().filter(seeAll).every(c => c.ledOk) ? ['متوازن', 'o-green'] : ['فيه فرق', 'o-red'], k: 'الميزان' }], ['ledpl', 'الإيرادات والتكاليف وصافي ربح الفترة', { live: egp('pm', x => per(x, 'netProfit')), k: 'أرباح وخسائر' }], ['ledcf', 'الفلوس دخلت منين وخرجت فين'], ['ledbs', 'اللي الشركة تملكه واللي عليها'],
      ['journal', 'كل القيود بترتيب الأيام'], ['trial', 'كل مدين ودائن سطر بسطر، مجمّع بالحساب أو بالشهر'], ['capital', 'رأس المال الداخل والخارج، والفلوس فين دلوقتي'], ['taxes', 'ضريبة المبيعات والمشتريات والمطلوب توريده', { k: 'ضرايب' }], ['periods', 'ملخص كل فترة اتقفلت', { show: x => x.periods.length > 0, live: x => [x.periods.length + (x.periods.length === 1 ? ' فترة' : ' فترات'), ''] }]
    ]],
    ['الشركاء والعمال', '#4338ca', [
      ['partnersrep', 'رصيد كل شريك وإيداعاته وسحوباته', { show: x => x.partners.length > 0 }], ['distrep', 'الأرباح اللي اتوزعت ونصيب كل شريك', { show: x => x.partnersOnly.length > 0 }], ['position', 'قيمة المشروع: اللي ليه واللي عليه'], ['attendance', 'أيام الحضور والغياب لكل عامل', { show: x => x.workers.length > 0 }], ['workertx', 'السلف والرواتب والحوافز', { show: x => x.workers.length > 0, live: egp('', x => per(x, 'salaries')) }]
    ]]
  ];
  const LIST = DO.reports = G.flatMap(([g, c, l], gi) => l.map(([act, s, o]) => Object.assign({ id: act, g, gi, c, act, s }, o)));
  const name = r => r.n || DO.actions[r.act].name, icon = r => r.i || DO.actions[r.act].icon, live = (r, c) => (r.live && r.live(c)) || ['', ''];
  M.report = {
    name: 'التقارير', single: 1, period: 1, whF: 1, show: seeAll, key: r => r.id, title: name, search: r => [name(r), r.s, r.g, r.k], rows: c => LIST.filter(r => (r.run || c.vwMay(r.act)) && (!r.show || r.show(c))),
    fields: {
      Name: F('text', 'التقرير', name, { h: r => '<span class="o-rn"><i class="fa-solid ' + icon(r) + '" style="color:' + r.c + '"></i><b>' + DO.esc(name(r)) + '</b></span>' }), Live: F('text', 'دلوقتي', (r, c) => live(r, c)[0], { cls: (r, c) => 'o-b ' + live(r, c)[1] }), Desc: F('text', 'بيوريك إيه', r => r.s, { cls: 'o-muted' }), Cat: F('text', 'القسم', r => r.g, { g: 1, ord: s => G.findIndex(z => z[0] === s) })
    },
    list: ['Name', 'Live', 'Desc'], filters: [G.map(([g], i) => ({ id: 'g' + i, l: g, f: r => r.gi === i }))],
    card: (r, c) => ({ t: name(r), av: 1, avi: icon(r), avc: r.c, s: r.s, side: live(r, c), flat: 1 })
  };
  A('reports', { name: 'التقارير', model: 'report', icon: 'fa-chart-column', views: ['kanban', 'list', 'dash'], type: 'kanban', nodoc: 1, secBy: 'Cat', lgrp: ['Cat'], openAll: 1, nofoot: 1, chips: G.map((z, i) => 'g' + i),
    open: (r, x) => r.run ? r.run(x) : x.pushAct(r.act, r.o ? Object.assign({}, r.o) : null), btns: [Object.assign(N('كل البيانات Excel', 'fa-file-excel', x => x.exportAllExcel()), { m: 'كل البيانات' })],
    kpis: x => { const t = k => per(x, k), to = (act, o) => () => x.pushAct(act, o); return [kp(x, 'المبيعات', t('sellTotal'), { run: to('salesan') }), kp(x, 'المشتريات', t('buyTotal'), { run: to('purchan') }), kp(x, 'مجمل ربح المبيعات', t('grossProfit'), { c: pm(t('grossProfit')), run: to('custprofit') }), kp(x, 'صافي الربح', t('netProfit'), { c: pm(t('netProfit')), run: to('ledpl') })]; } });
})();

window.KhordaParts.push(() => ({
  /* لوحة الأرقام: نفس اختيار «شكل العرض» بيرجّع للكروت أو القايمة، والتنقل بينهم مش خطوة في الرجوع */
  repType(t) { DO.mem.reports = Object.assign({}, DO.mem.reports, { type: t }); HIST.swap = true; this.openAct('reports', { type: t }); }
}));
