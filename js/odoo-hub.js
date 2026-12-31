/* شاشة «التقارير»: كروت قليلة، كل كارت بيجمع التقارير القريبة من بعض تبويبات في شاشة واحدة، وعليه رقمه دلوقتي (كروت، قايمة، لوحة الأرقام).
 * مفيش كارت ولا تبويب بيستخبى عشان مش مستعمل: اللي بيحدد هو الصلاحية بس. */
(function () {
  const { F, N, A, kp, pm, seeAll } = DO.repKit, M = DO.models;
  /* الأرقام على كل الشركات المعروضة، وأرقام الفترة بتتحسب مرة واحدة لكل فترة */
  const all = (x, f) => x.round(x.vwCos().filter(seeAll).reduce((s, c) => s + (Number(f(c)) || 0), 0));
  const stats = c => memo('do:stats:' + [c.filter.from, c.filter.to, c.filter.wh].join('|'), c.data, () => c.stats), per = (x, k) => all(x, c => stats(c)[k]);
  const egp = (k, f) => x => { const v = f(x); return Math.abs(v) > 0.009 ? [x.fmt(v) + ' ج', k === 'pm' ? pm(v) : k] : ['', '']; };

  /* التبويب: [الشاشة، اسمه، بيوريك إيه، { o اختيارات الشاشة، b(x) رقم أحمر على التبويب، op شاشة شغل: تبويباتها بتظهر جوه التقارير بس، k كلمات زيادة للبحث }] */
  const G = [
    ['الأرباح والتجارة', '#c2410c', [
      { id: 'profit', n: 'الأرباح والخسائر', i: 'fa-scale-unbalanced-flip', live: egp('pm', x => per(x, 'netProfit')), tabs: [
        ['ledpl', 'قائمة الدخل', 'الإيرادات والتكاليف وصافي ربح الفترة', { k: 'أرباح وخسائر' }], ['whprofit', 'الربح حسب المخزن', 'مبيعات وربح ومصروفات كل مخزن']] },
      { id: 'sell', n: 'المبيعات', i: 'fa-file-invoice-dollar', live: egp('', x => per(x, 'sellTotal')), tabs: [
        ['salesan', 'تحليل المبيعات', 'المبيعات بالصنف والعميل والشهر، وربح كل واحد'], ['custprofit', 'ربحية العملاء', 'مين بيكسّبك ومين بيخسّرك، وبيسدد بعد قد إيه'], ['discounts', 'الخصومات', 'خصم الوزن وخصم المبلغ في البيع والشراء']] },
      { id: 'buy', n: 'المشتريات', i: 'fa-truck-ramp-box', live: egp('', x => per(x, 'buyTotal')), tabs: [
        ['purchan', 'تحليل المشتريات', 'المشتريات بالصنف والمورد والشهر، ومتوسط الطن'], ['supeval', 'تقييم الموردين', 'مين بيبيعلك أرخص، ومين بضاعته فيها شوائب']] },
      { id: 'spend', n: 'المصروفات', i: 'fa-receipt', live: egp('', x => per(x, 'expenses')), tabs: [
        ['expenses', 'المصروفات بالبنود', 'المصروفات مجمّعة بالبند', { op: 1, o: { cg: 'Cat', type: 'kanban' } }], ['budget', 'ميزانية المصروفات', 'اتصرف كام من ميزانية كل بند في الشهر', { b: x => x.budgetNow.filter(r => r.pct >= 100).length }], ['fleetrep', 'النقل والعربيات', 'تكلفة نقل الطن على كل عربية']] }
    ]],
    ['البضاعة والديون', '#6d28d9', [
      { id: 'stock', n: 'المخزون', i: 'fa-boxes-stacked', live: egp('', x => all(x, c => c.stockValue(c.filter.wh))), tabs: [
        ['stocklines', 'الأرصدة', 'رصيد كل صنف في كل مخزن وقيمته', { k: 'المخزون بالمخزن' }], ['matsum', 'شراء وبيع كل صنف', 'اتشرى كام واتباع كام وهالكه كام'], ['itemmoves', 'حركة الأصناف', 'كل دخول وخروج بضاعة بتاريخه', { k: 'كارت الصنف' }]] },
      { id: 'sorting', n: 'الفرز', i: 'fa-filter', tabs: [
        ['sortrep', 'الفرز ونواتجه', 'اتفرز إيه، وطلع منه إيه، والهالك كام'], ['srcrep', 'كشف الخلطات', 'كل خلطة: اتشرت بكام واتستخلص منها بكام', { k: 'كشف الفرز' }], ['settles', 'التصفيات', 'الخلطات اللي اتقفلت: الهالك والمكسب']] },
      { id: 'debts', n: 'الديون', i: 'fa-hourglass-half', live: egp('', x => all(x, c => c.totalReceivable)), tabs: [
        ['aging', 'أعمار الديون', 'مين عليه فلوس، ومن إمتى', { k: 'ديون متأخرات تحصيل' }], ['parties', 'كشف حساب', 'افتح أي عميل أو مورد واطبع كشفه', { op: 1 }]] }
    ]],
    ['المحاسبة والشركاء', '#0f766e', [
      { id: 'statements', n: 'القوايم المالية', i: 'fa-scale-balanced', live: x => x.vwCos().filter(seeAll).every(c => c.ledOk) ? ['متوازن', 'o-green'] : ['فيه فرق', 'o-red'], tabs: [
        ['ledtb', 'ميزان المراجعة', 'مدين ودائن ورصيد كل حساب', { k: 'الميزان' }], ['ledcf', 'التدفقات النقدية', 'الفلوس دخلت منين وخرجت فين'], ['ledbs', 'الميزانية العمومية', 'اللي الشركة تملكه واللي عليها', { k: 'المركز المالي' }], ['ledrc', 'المطابقة', 'أرصدة الدفتر قصاد أرصدة البرنامج', { b: x => x.sumCos(c => c.ledReconBad.length) }],
        ['taxes', 'الضريبة', 'ضريبة المبيعات والمشتريات والمطلوب توريده', { op: 1, k: 'ضرايب إقرار القيمة المضافة' }], ['periods', 'الفترات المقفلة', 'ملخص كل فترة اتقفلت']] },
      { id: 'entries', n: 'القيود', i: 'fa-book', tabs: [['journal', 'دفتر اليومية', 'كل القيود بترتيب الأيام'], ['trial', 'سطور القيود', 'كل مدين ودائن سطر بسطر، مجمّع بالحساب أو بالشهر']] },
      { id: 'owners', n: 'الشركاء ورأس المال', i: 'fa-handshake', tabs: [
        ['partnersrep', 'الشركاء والقروض', 'رصيد كل شريك وإيداعاته وسحوباته', { k: 'تقرير الشركاء' }], ['position', 'مركز الشركة', 'قيمة المشروع: اللي ليه واللي عليه'], ['distrep', 'توزيع الأرباح', 'الأرباح اللي اتوزعت ونصيب كل شريك'], ['capital', 'رأس المال', 'رأس المال الداخل والخارج، والفلوس فين دلوقتي']] }
    ]],
    ['المتابعة', '#7e22ce', [
      { id: 'audit', n: 'المراجع الذكي', i: 'fa-user-shield', live: x => { const c = x.audCounts, t = c.r + c.a + c.i; return c.r ? [c.r + ' مهم', 'o-red'] : t ? [t + ' ملاحظة', 'o-orange'] : ['كله تمام', 'o-green']; }, tabs: [['auditor', 'المراجع الذكي', 'بيراجع الفلوس والأسعار والمخزون والديون، ويقولك فين المشكلة وتعمل إيه']] },
      { id: 'log', n: 'سجل التعديلات', i: 'fa-clock-rotate-left', tabs: [['auditlog', 'سجل التعديلات', 'مين عدّل أو حذف إيه، وإمتى']] }
    ]]
  ];
  const CARDS = DO.repCards = G.flatMap(([g, c, l], gi) => l.map(r => Object.assign(r, { g, gi, c, tabs: r.tabs.map(([act, n, s, o]) => Object.assign({ act, n, s, card: r.id }, o)) })));
  /* كل التقارير تبويب تبويب: للبحث، وتبويبات كل شاشة جاية من هنا */
  DO.reports = CARDS.flatMap(r => r.tabs);
  CARDS.forEach(r => { if (r.tabs.length > 1) r.tabs.forEach(t => { DO.actions[t.act].tabs = r.tabs; }); });
  const words = t => [t.n, DO.actions[t.act].name, t.s, t.k], live = (r, c) => (r.live && r.live(c)) || ['', ''], desc = r => r.tabs.length > 1 ? r.tabs.map(t => t.n).join(' · ') : r.tabs[0].s;
  /* الكارت بيفتح أول تبويب، إلا لو البحث على تبويب معين جواه */
  const pick = (r, x) => {
    const L = r.tabs.filter(t => x.vwMay(t.act)), q = x.vw.texts.concat(x.vwQ).map(s => s.trim().toLowerCase()).filter(Boolean).pop();
    const has = l => l.some(s => String(s || '').toLowerCase().includes(q));
    return q && !r.n.includes(q) && (L.find(t => has(words(t).slice(0, 2))) || L.find(t => has(words(t)))) || L[0];
  };
  M.report = {
    name: 'التقارير', single: 1, period: 1, whF: 1, show: seeAll, key: r => r.id, title: r => r.n, search: r => [r.n, r.g].concat(r.tabs.flatMap(words)), rows: c => CARDS.filter(r => r.tabs.some(t => c.vwMay(t.act))),
    fields: {
      Name: F('text', 'التقرير', r => r.n, { h: r => '<span class="o-rn"><i class="fa-solid ' + r.i + '" style="color:' + r.c + '"></i><b>' + DO.esc(r.n) + '</b></span>' }), Live: F('text', 'دلوقتي', (r, c) => live(r, c)[0], { cls: (r, c) => 'o-b ' + live(r, c)[1] }), Desc: F('text', 'جواه إيه', desc, { cls: 'o-muted' }), Cat: F('text', 'القسم', r => r.g, { g: 1, ord: s => G.findIndex(z => z[0] === s) })
    },
    list: ['Name', 'Live', 'Desc'], filters: [G.map(([g], i) => ({ id: 'g' + i, l: g, f: r => r.gi === i }))],
    card: (r, c) => ({ t: r.n, av: 1, avi: r.i, avc: r.c, s: desc(r), side: live(r, c), flat: 1 })
  };
  A('reports', { name: 'التقارير', model: 'report', icon: 'fa-chart-column', views: ['kanban', 'list', 'dash'], type: 'kanban', nodoc: 1, secBy: 'Cat', lgrp: ['Cat'], openAll: 1, nofoot: 1, chips: G.map((z, i) => 'g' + i),
    open: (r, x) => { const t = pick(r, x); x.pushAct(t.act, t.o ? Object.assign({}, t.o) : null); }, btns: [Object.assign(N('كل البيانات Excel', 'fa-file-excel', x => x.exportAllExcel()), { m: 'كل البيانات' })],
    kpis: x => { const t = k => per(x, k), to = (act, o) => () => x.pushAct(act, o); return [kp(x, 'المبيعات', t('sellTotal'), { run: to('salesan') }), kp(x, 'المشتريات', t('buyTotal'), { run: to('purchan') }), kp(x, 'مجمل ربح المبيعات', t('grossProfit'), { c: pm(t('grossProfit')), run: to('custprofit') }), kp(x, 'صافي الربح', t('netProfit'), { c: pm(t('netProfit')), run: to('ledpl') })]; } });
})();

window.KhordaParts.push(() => ({
  /* لوحة الأرقام: نفس اختيار «شكل العرض» بيرجّع للكروت أو القايمة، والتنقل بينهم مش خطوة في الرجوع */
  repType(t) { DO.mem.reports = Object.assign({}, DO.mem.reports, { type: t }); HIST.swap = true; this.openAct('reports', { type: t }); }
}));
