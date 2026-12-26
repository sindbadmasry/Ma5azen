/* التقارير بأسلوب باقي الشاشات: كروت وقايمة وجدول محوري ورسم بياني وكشف، ببحث وفلاتر وفترة وطباعة.
 * كل تقرير موديل وشاشة زي شاشات السجلات (js/odoo-models.js)، والحسابات نفسها في ملفاتها (ops, ledger, capital, partners, sorting, pricing…).
 *   M.period   الأرقام بتتحسب للفترة المختارة (this.filter)، من غير تاريخ لكل سطر
 *   A.cards    كروت مجمّعة (صنف، عميل، بند…)، والضغطة على الكارت بتفتح سطوره
 *   A.print    كشف التقرير: (الشركة، سطورها، التطبيق) — للطباعة و PDF وشكل «كشف»
 *   A.xls      ملف Excel للتقرير لو ليه شكل غير القايمة */
(function () {
  const M = DO.models, BUY = 'شراء', SELL = 'بيع';
  const F = (t, l, v, o) => Object.assign({ t, l, v }, o || {});
  const seeAll = x => x.seeAll, full = x => !x.limited, admin = x => x.isAdmin, write = x => x.canWrite;
  const N = (l, i, run, show) => ({ l, i, run, show });
  const egp = (c, v) => c.fmt(v) + ' ج', nm = s => String(s || '').trim();
  const kp = (x, l, v, o) => Object.assign({ l, v: typeof v === 'number' ? x.fmt(x.round(v)) : v }, o || {});
  const S = (k, f) => { const L = DO.last; return DO.sum(L.M.fields[k], f ? L.rows.filter(z => f(z.r, z.c)) : L.rows); };
  const T = k => { const x = document.body._x_dataStack[0], L = DO.last; return x.vwTot(L.M.fields[k], L.rows); };
  const flt = (x, id) => () => { const f = {}; if (!x.vw.flt[id]) f[id] = true; x.vw.flt = f; x.vw.page = 0; };
  const kg = v => ({ v, u: 'كجم' }), day = v => v === null || v === undefined || v === '' ? '' : v ? v + ' يوم' : 'في نفس اليوم';
  /* كمية من غير أصفار، ورصيد إجمالي بصيغة «عليه / له» */
  const q0 = v => Math.abs(Number(v) || 0) > 1e-6 ? v : '', balT = (rows, x) => { const b = x.round(sum(rows, 'bal')); return Math.abs(b) < 0.01 ? '' : x.balanceText(b); };
  const red = v => v < -0.009 ? 'o-red' : '', pm = v => v < -0.009 ? 'o-red' : 'o-green';
  const sum = (rows, k) => rows.reduce((s, x) => s + (Number(x.r[k]) || 0), 0);
  /* فتح شاشة على اسم معين: فلتر جاهز، والرجوع بيرجّع للتقرير */
  const by = (f, v, l) => ({ f, v: String(v), l: l === undefined ? String(v) : l });
  const goTo = (act, fv, o) => (r, x) => x.pushAct(act, Object.assign({ fv: [].concat(fv(r, x)) }, o || {}));
  const A = (id, o) => { DO.actions[id] = Object.assign({ id, app: 'reports', tab: 'reports', rep: 1 }, o); };
  /* تعديل شاشة موجودة عشان تبقى تقرير بنفس الأدوات */
  const up = (id, o) => { Object.assign(DO.actions[id], { rep: 1 }, o); };
  const ALL = ['kanban', 'list', 'pivot', 'graph'], DOC = ALL.concat('sheet');
  const months = DO.MONTHS, monthName = k => months[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);

  /* ===================== المبيعات والمشتريات وحركة الأصناف ===================== */
  M.line.views = ['graph', 'kanban', 'list', 'pivot'];
  M.line.card = (r, c) => {
    const f = M.line.fields, x = { r, c }, a = c.rootApp(), qty = a.vwText(f.Qty, x), sale = r.Type === SELL;
    return { t: r.Material_Name, av: nm(r.Material_Name).slice(0, 1), s: r.Party + ' · ' + c.fmtDate(r.Date),
      lines: [['الكمية', qty], ['السعر', c.fmt(c.txPrice(r))], c.seeAll && sale ? ['مجمل الربح', c.fmt(f.Profit.v(r, c)), pm(f.Profit.v(r, c))] : 0, c.limited || !f.Disc.v(r, c) ? 0 : ['خصومات', c.fmt(f.Disc.v(r, c))]], v: egp(c, r.Total) };
  };
  const invOf = (r, x, co) => x.pushRec('invoices', r.Invoice_ID || r.ID, co);
  /* الطرف في المبيعات «العميل» وفي المشتريات «المورد» */
  const whose = l => Object.assign({}, M.line, { fields: Object.assign({}, M.line.fields, { Party: Object.assign({}, M.line.fields.Party, { l }) }) });
  M.saleline = whose('العميل'); M.buyline = whose('المورد');
  up('salesan', { model: 'saleline',
    views: ['kanban', 'list', 'pivot', 'graph'], type: 'graph', open: invOf, hint: 'أول فاتورة بيع هتظهر هنا بالصنف والعميل والشهر',
    cards: { path: ['Material', 'Party'], by: ['Material', 'Party', 'Cat', 'Wh', 'Date:month', ''], main: 'Total', m: ['Qty', 'Profit', 'Disc'], share: 1, n: 'بيعة', one: 'كل بيعة',
      q: [{ g: 'Party', l: 'العملاء', i: 'fa-users' }, { g: 'Material', l: 'الأصناف', i: 'fa-boxes-stacked' }, { g: 'Date:month', l: 'الشهور', i: 'fa-calendar-days' }] },
    kpis: x => { const t = S('Total'), p = S('Profit'), all = DO.last.cos.every(seeAll); return [kp(x, 'المبيعات', t), kp(x, 'الكمية', T('Qty') || '0'), all ? kp(x, 'مجمل الربح', p, { c: pm(p) }) : null, all ? kp(x, 'هامش الربح', (t ? x.fmt(x.round(p / t * 100, 1)) : 0) + '%', { c: red(p) }) : null]; }
  });
  up('purchan', { model: 'buyline',
    views: ['kanban', 'list', 'pivot', 'graph'], type: 'graph', open: invOf, hint: 'أول فاتورة شراء هتظهر هنا بالصنف والمورد والشهر',
    cards: { path: ['Material', 'Party'], by: ['Material', 'Party', 'Cat', 'Wh', 'Date:month', ''], main: 'Total', m: ['Qty', 'Disc'], share: 1, n: 'توريد', one: 'كل توريد',
      q: [{ g: 'Party', l: 'الموردين', i: 'fa-users' }, { g: 'Material', l: 'الأصناف', i: 'fa-boxes-stacked' }, { g: 'Date:month', l: 'الشهور', i: 'fa-calendar-days' }] },
    kpis: x => { const t = S('Total'), ton = DO.last.rows.reduce((s, z) => s + (z.c.kgU(z.c.unitOf(z.r.Material_ID)) ? z.c.num(z.r.Qty) : 0), 0) / 1000, tv = DO.last.rows.reduce((s, z) => s + (z.c.kgU(z.c.unitOf(z.r.Material_ID)) ? z.c.num(z.r.Total) : 0), 0);
      return [kp(x, 'المشتريات', t), kp(x, 'الكمية', T('Qty') || '0'), ton > 0 ? kp(x, 'متوسط سعر الطن', tv / ton) : null, DO.last.cos.every(full) ? kp(x, 'خصومات', S('Disc')) : null]; }
  });

  M.itemmove.card = (r, c) => {
    const m = c.materialById(r.Material_ID) || {}, u = c.unitOf(r.Material_ID);
    return { t: m.Name || r.Material_Name || '؟', avi: r.q < 0 ? 'fa-arrow-up' : 'fa-arrow-down', av: 1, avc: r.q < 0 ? '#be123c' : '#15803d', s: r.kind + (r.Date ? ' · ' + c.fmtDate(r.Date) : ''), lines: [r.who ? ['البيان', r.who] : 0, ['المخزن', c.whName(r.wh)]], v: (r.q > 0 ? '+' : '') + c.qtyT(r.q, u), vc: r.q < 0 ? 'o-red' : 'o-green' };
  };
  up('itemmoves', {
    views: ['kanban', 'list', 'pivot', 'graph'], type: 'list', hint: 'كل دخول وخروج بضاعة: شراء وبيع ونقل وفرز وهالك وجرد', chips: ['in', 'out'],
    kpis: x => [kp(x, 'داخل', T('In') || '0', { c: 'o-green' }), kp(x, 'خارج', T('Out') || '0', { c: 'o-red' }), kp(x, 'الصافي', T('Net') || '0'), kp(x, 'أصناف اتحركت', String(new Set(DO.last.rows.map(z => z.co + z.r.Material_ID)).size))],
    open: (r, x, co) => r.ref ? x.pushRec(r.ref[0], r.ref[1], co) : x.pushRec('materials', r.Material_ID, co),
    cards: { path: ['Material'], by: ['Material', 'Kind', 'Wh', 'Cat', 'Date:month', ''], main: 'Net', m: ['In', 'Out'], once: ['In', 'Out'], n: 'حركة', one: 'كل حركة',
      q: [{ g: 'Kind', l: 'حسب الحركة', i: 'fa-shuffle' }, { g: 'Wh', l: 'المخازن', i: 'fa-warehouse' }, { l: 'الصنف', i: 'fa-box', show: g => g === 'Material', run: (x, n) => x.pushRec('materials', n.rows[0].r.Material_ID, n.rows[0].co) }] }
  });

  M.stockline.card = (r, c) => { const m = c.materialById(r.Material_ID) || {}; return { t: m.Name, av: nm(m.Name).slice(0, 1), s: c.whName(r.wh), lines: c.seeAll ? [['القيمة', c.fmt(M.stockline.fields.Value.v(r, c))]] : [], v: c.qtyT(r.q, m.Unit), vc: r.q < 0 ? 'o-red' : '' }; };
  up('stocklines', {
    views: ['kanban', 'list', 'pivot', 'graph'], type: 'pivot', open: (r, x, co) => x.pushRec('materials', r.Material_ID, co), hint: 'رصيد كل صنف في كل مخزن وقيمته',
    cards: { path: ['Material'], by: ['Material', 'Wh', 'Cat', ''], main: 'Qty', m: ['Value'], sub: g => g === 'Material' ? 'Wh' : g === 'Wh' || g === 'Cat' ? 'Material' : '', n: 'مخزن', one: 'كل رصيد', s: (n, x, g) => g === 'Material' ? nm(((n.rows[0].c.materialById(n.rows[0].r.Material_ID)) || {}).Category) || 'من غير تصنيف' : n.rows.length + ' رصيد', ic: (n, g) => g === 'Wh' ? { i: 'fa-warehouse' } : {} },
    kpis: x => [kp(x, 'أصناف ليها رصيد', String(new Set(DO.last.rows.map(z => z.co + z.r.Material_ID)).size)), kp(x, 'الكمية', T('Qty') || '0'), DO.last.cos.every(seeAll) ? kp(x, 'قيمة المخزون', S('Value')) : null]
  });

  /* ---------- ملخص الأصناف: اتشرى كام واتباع كام وهالكه كام ---------- */
  M.matsum = {
    name: 'شراء وبيع كل صنف', period: 1, whF: 1, show: seeAll, rows: c => c.materialReport, key: r => r.id, title: r => r.name, search: (r, c) => [r.name, (c.materialById(r.id) || {}).Category], sort: { k: 'OutV', d: -1 },
    fields: {
      Name: F('text', 'الصنف', r => r.name, { g: 1, cls: 'o-b' }), Cat: F('text', 'التصنيف', (r, c) => nm((c.materialById(r.id) || {}).Category), { g: 1 }),
      In: F('qty', 'اتشرى', (r, c) => ({ v: q0(r.inQty), u: c.unitOf(r.id) }), { sum: 1 }), InV: F('money', 'بكام', r => r.inValue, { sum: 1 }), Out: F('qty', 'اتباع', (r, c) => ({ v: q0(r.outQty), u: c.unitOf(r.id) }), { sum: 1 }), OutV: F('money', 'اتباع بكام', r => r.outValue, { sum: 1 }),
      Waste: F('qty', 'هالك وعجز', (r, c) => ({ v: q0(r.wasteQty), u: c.unitOf(r.id) }), { sum: 1, cls: 'o-red' })
    },
    list: ['Name', 'Cat', 'In', 'InV', 'Out', 'OutV', 'Waste'], views: ['list', 'kanban', 'pivot', 'graph'], pivot: { r: ['Name'], c: [], m: ['In', 'InV', 'Out', 'OutV'] },
    filters: [[{ id: 'sold', l: 'اتباع', f: r => r.outQty > 0 }, { id: 'bought', l: 'اتشرى', f: r => r.inQty > 0 }, { id: 'waste', l: 'فيه هالك', f: r => Math.abs(r.wasteQty) > 0.001 }]],
    card: (r, c) => {
      const q = v => c.qtyT(v, c.unitOf(r.id)), sold = r.outQty || r.outValue, main = sold ? ['اتباع ' + q(r.outQty) + ' بـ', r.outValue] : r.inQty ? ['اتشرى ' + q(r.inQty) + ' بـ', r.inValue] : 0;
      return { t: r.name, av: nm(r.name).slice(0, 1), s: nm((c.materialById(r.id) || {}).Category) || 'من غير تصنيف', lines: [sold && r.inQty ? ['اتشرى ' + q(r.inQty), c.fmt(r.inValue)] : 0, Math.abs(r.wasteQty) > 0.001 ? ['هالك وعجز', q(r.wasteQty), 'o-red'] : 0], vl: main ? main[0] : '', v: main ? egp(c, main[1]) : '' };
    },
    acts: [{ id: 'mv', l: 'حركة الصنف', s: 'الحركة', i: 'fa-arrows-left-right', q: 1, nav: 1, run: goTo('itemmoves', r => by('Material', r.name), { cg: '' }) }, { id: 'sl', l: 'مبيعاته', i: 'fa-file-invoice-dollar', q: 1, nav: 1, run: goTo('salesan', r => by('Material', r.name)) }, { id: 'by', l: 'مشترياته', i: 'fa-truck-ramp-box', q: 1, nav: 1, run: goTo('purchan', r => by('Material', r.name)) }]
  };
  A('matsum', { name: 'شراء وبيع كل صنف', model: 'matsum', icon: 'fa-boxes-packing', views: ALL, type: 'list', graph: ['Name'], ms: 'OutV', open: (r, x, co) => x.pushRec('materials', r.id, co), chips: ['sold', 'bought', 'waste'],
    kpis: x => [kp(x, 'مشتريات', S('InV')), kp(x, 'مبيعات', S('OutV')), kp(x, 'الهالك والعجز', T('Waste') || '0', { c: T('Waste') ? 'o-red' : '' })], empty: 'مفيش حركات في الفترة دي' });

  /* ===================== العملاء والموردين ===================== */
  const party = r => nm(r.name), openParty = (r, x, co) => x.pushRec('parties', party(r), co);
  const aLed = { id: 'led', l: 'كشف حساب', s: 'كشف', i: 'fa-file-lines', q: 1, run: (r, x) => x.openLedger('party', party(r)) };
  const aJard = { id: 'jard', l: 'جرد التعاملات', s: 'جرد', i: 'fa-clipboard-list', q: 1, run: (r, x) => x.openJard(party(r)) };
  const nameF = l => F('text', l, r => r.name, { g: 1, cls: 'o-b' });
  const cnt = F('num', 'الفواتير', r => r.count, { sum: 1 }), tonF = F('qty', 'أطنان', r => kg(r.kg), { sum: 1 });

  M.custprofit = {
    name: 'ربحية العملاء', period: 1, show: seeAll, rows: c => c.profitList('c'), key: r => r.name, title: r => r.name, search: r => [r.name], sort: { k: 'Net', d: -1 },
    fields: {
      Name: nameF('العميل'), Count: cnt, Qty: tonF, Total: F('money', 'المبيعات', r => r.total, { sum: 1 }), Cost: F('money', 'التكلفة', r => r.cost, { sum: 1 }), Gross: F('money', 'مجمل الربح', r => r.gross, { sum: 1 }), Wo: F('money', 'خصم وديون معدومة', r => r.wo, { sum: 1, cls: 'o-red' }),
      Net: F('money', 'صافي الربح', r => r.net, { sum: 1, zero: 1, cls: r => 'o-b ' + pm(r.net) }), Margin: F('pct', 'الهامش', r => r.margin, { cls: r => r.margin < 3 ? 'o-red' : '', tot: (rows, x) => { const t = sum(rows, 'total'); return (t ? x.fmt(x.round(sum(rows, 'net') / t * 100, 1)) : 0) + '%'; } }),
      Days: F('num', 'بيسدد بعد', r => r.days, { s: day }), Bal: F('money', 'رصيده دلوقتي', r => r.bal, { sum: 1, tot: balT, s: (v, r, c) => Math.abs(v) < 0.01 ? '' : c.balanceText(v) })
    },
    list: ['Name', 'Qty', 'Total', 'Wo', 'Net', 'Margin', 'Days', 'Bal'], pivot: { r: ['Name'], c: [], m: ['Total', 'Gross', 'Wo', 'Net'] },
    filters: [[{ id: 'loss', l: 'خسران معاه', f: r => r.net < -0.009 }, { id: 'thin', l: 'هامش أقل من 3%', f: r => r.net >= -0.009 && r.margin < 3 }, { id: 'slow', l: 'بيسدد بعد شهر أو أكتر', f: r => r.days >= 30 }, { id: 'owe', l: 'عليه فلوس', f: r => r.bal > 0.5 }]],
    card: (r, c) => ({ t: r.name, av: party(r).slice(0, 1), s: r.count + ' فاتورة' + (r.tons ? ' · ' + c.qfmt(r.tons) + ' طن' : ''), lines: [['المبيعات', c.fmt(r.total)], r.wo ? ['خصم وديون معدومة', c.fmt(r.wo), 'o-red'] : 0, ['الهامش', c.fmt(r.margin) + '%', r.margin < 3 ? 'o-red' : ''], r.days === null ? 0 : ['بيسدد بعد', day(r.days), r.days >= 30 ? 'o-orange' : ''], Math.abs(r.bal) > 0.5 ? ['رصيده دلوقتي', c.balanceText(r.bal)] : 0], vl: 'صافي الربح', v: egp(c, r.net), vc: pm(r.net) }),
    acts: [aLed, { id: 'inv', l: 'فواتير البيع', s: 'فواتيره', i: 'fa-file-invoice-dollar', q: 1, nav: 1, run: goTo('sales', r => by('Party', party(r))) }, aJard, { id: 'mat', l: 'الأصناف اللي اشتراها', i: 'fa-boxes-stacked', nav: 1, run: goTo('salesan', r => by('Party', party(r))) }]
  };
  const PROF = [['custprofit', 'ربحية العملاء'], ['supeval', 'تقييم الموردين']];
  A('custprofit', { name: 'ربحية العملاء', model: 'custprofit', icon: 'fa-sack-dollar', views: DOC, type: 'list', tabs: PROF, graph: ['Name'], ms: 'Net', open: openParty, chips: ['loss', 'thin', 'slow', 'owe'], print: (c, rows) => c.printProfit('c', rows), xls: (x, rows) => x.exportProfit('c', rows), empty: 'مفيش فواتير بيع في الفترة دي',
    kpis: x => [kp(x, 'المبيعات', S('Total')), kp(x, 'صافي الربح', S('Net'), { c: pm(S('Net')) }), kp(x, 'الهامش', T('Margin') || '0%'), kp(x, 'خصم وديون معدومة', S('Wo'), { c: S('Wo') > 0 ? 'o-red' : '' })],
    note: 'صافي الربح = المبيعات − تكلفتها − الخصم المسموح والديون المعدومة. «بيسدد بعد» = متوسط الأيام من الفاتورة لحد ما فلوسها اتحصلت.' });

  M.supeval = {
    name: 'تقييم الموردين', period: 1, show: seeAll, rows: c => c.profitList('s'), key: r => r.name, title: r => r.name, search: r => [r.name], sort: { k: 'Total', d: -1 },
    fields: {
      Name: nameF('المورد'), Count: cnt, Qty: tonF, Total: F('money', 'المشتريات', r => r.total, { sum: 1, cls: 'o-b' }), PerTon: F('money', 'متوسط الطن', r => r.perTon, { tot: (rows, x) => { const k = sum(rows, 'kg'); return k ? x.fmt(x.round(sum(rows, 'total') / (k / 1000))) : ''; } }),
      Idx: F('pct', 'قصاد الباقيين', r => r.idx === null ? '' : r.idx, { s: (v, r, c) => c.profIdx(r), cls: r => r.idx > 0 ? 'o-red' : r.idx < 0 ? 'o-green' : '' }), Imp: F('pct', 'شوائب', r => r.impurity, { cls: r => r.impurity > 3 ? 'o-red' : '' }), Tr: F('money', 'نقل الطن', r => r.trTon),
      Days: F('num', 'بندفع له بعد', r => r.days, { s: day }), Bal: F('money', 'رصيده دلوقتي', r => r.bal, { sum: 1, tot: balT, s: (v, r, c) => Math.abs(v) < 0.01 ? '' : c.balanceText(v) })
    },
    list: ['Name', 'Qty', 'Total', 'PerTon', 'Idx', 'Imp', 'Tr', 'Days', 'Bal'], pivot: { r: ['Name'], c: [], m: ['Qty', 'Total'] },
    filters: [[{ id: 'dear', l: 'أغلى من الباقيين', f: r => r.idx > 0 }, { id: 'cheap', l: 'أرخص من الباقيين', f: r => r.idx < 0 }, { id: 'dirty', l: 'شوائب أكتر من 3%', f: r => r.impurity > 3 }, { id: 'due', l: 'ليه فلوس عندنا', f: r => r.bal < -0.5 }]],
    card: (r, c) => ({ t: r.name, av: party(r).slice(0, 1), s: r.count + ' فاتورة' + (r.tons ? ' · ' + c.qfmt(r.tons) + ' طن' : ''), b: [r.idx ? [c.profIdx(r) + (r.idx > 0 ? ' من الباقيين' : ' من الباقيين'), r.idx > 0 ? 'r' : 'g'] : 0], lines: [r.perTon ? ['متوسط الطن', c.fmt(r.perTon)] : 0, ['شوائب', c.fmt(r.impurity) + '%', r.impurity > 3 ? 'o-red' : ''], r.trTon ? ['نقل الطن', c.fmt(r.trTon)] : 0, r.days === null ? 0 : ['بندفع له بعد', day(r.days)], Math.abs(r.bal) > 0.5 ? ['رصيده دلوقتي', c.balanceText(r.bal)] : 0], v: egp(c, r.total) }),
    acts: [aLed, { id: 'inv', l: 'فواتير الشراء', s: 'فواتيره', i: 'fa-truck-ramp-box', q: 1, nav: 1, run: goTo('purchases', r => by('Party', party(r))) }, aJard, { id: 'mat', l: 'الأصناف اللي وردها', i: 'fa-boxes-stacked', nav: 1, run: goTo('purchan', r => by('Party', party(r))) }]
  };
  A('supeval', { name: 'تقييم الموردين', model: 'supeval', icon: 'fa-star-half-stroke', views: DOC, type: 'list', tabs: PROF, graph: ['Name'], ms: 'Total', open: openParty, chips: ['dear', 'cheap', 'dirty', 'due'], print: (c, rows) => c.printProfit('s', rows), xls: (x, rows) => x.exportProfit('s', rows), empty: 'مفيش فواتير شراء في الفترة دي',
    kpis: x => [kp(x, 'المشتريات', S('Total')), kp(x, 'الكمية', T('Qty') || '0'), T('PerTon') ? kp(x, 'متوسط الطن', T('PerTon')) : null, kp(x, 'عدد الموردين', String(DO.last.rows.length))],
    note: '«قصاد الباقيين» = سعره قصاد متوسط سعر نفس الأصناف عند كل الموردين في الفترة. «شوائب» = خصم الوزن من بضاعته. مورد أرخص بشوائب أكتر ممكن يطلع أغلى في الحقيقة.' });

  /* ---------- الخصومات ---------- */
  M.disc = {
    name: 'الخصومات', show: full, rows: c => c.discList, key: r => r.t.ID, date: r => r.t.Date, wh: (r, c) => c.txWh(r.t), title: r => r.mat + ' — ' + r.party, search: r => [r.party, r.mat, r.t.Notes], sort: { k: 'Date', d: -1 },
    fields: {
      Date: F('date', 'التاريخ', r => r.t.Date, { g: 1 }), Party: F('text', 'الاسم', r => nm(r.party), { g: 1, cls: 'o-b' }), Type: F('text', 'النوع', r => r.type, { g: 1, map: { 'شراء': ['شراء', 'g'], 'بيع': ['بيع', 'b'] } }), Material: F('text', 'الصنف', r => r.mat, { g: 1 }), Wh: F('text', 'المخزن', (r, c) => c.whName(c.txWh(r.t)), { g: 1 }),
      Dq: F('qty', 'خصم وزن', r => ({ v: r.dq || '', u: r.unit }), { sum: 1 }), Dqv: F('money', 'قيمة الوزن', r => r.dqv, { sum: 1 }), Da: F('money', 'خصم مبلغ', r => r.da, { sum: 1 }), All: F('money', 'إجمالي الخصم', r => r.all, { sum: 1, cls: 'o-b' }), User: F('user', 'المستخدم', r => r.t.User || '', { g: 1 })
    },
    list: ['Date', 'Party', 'Type', 'Material', 'Dq', 'Dqv', 'Da', 'All'], pivot: { r: ['Party'], c: ['Type'], m: ['All'] }, filters: [[{ id: 'buy', l: 'شراء (لينا)', f: r => r.type === BUY }, { id: 'sell', l: 'بيع (علينا)', f: r => r.type === SELL }]],
    card: (r, c) => ({ t: r.party, avi: 'fa-scissors', av: 1, avc: r.type === SELL ? '#1d4ed8' : '#15803d', s: r.mat + ' · ' + c.fmtDate(r.t.Date), b: [[r.type, r.type === SELL ? 'b' : 'g']], lines: [r.dq ? ['خصم وزن', c.qtyT(r.dq, r.unit)] : 0, r.dq ? ['قيمة الوزن', c.fmt(r.dqv)] : 0, r.da ? ['خصم مبلغ', c.fmt(r.da)] : 0], v: egp(c, r.all) })
  };
  A('discounts', { name: 'الخصومات', model: 'disc', app: 'sales', icon: 'fa-scissors', views: DOC, type: 'list', graph: ['Party'], ms: 'All', open: (r, x, co) => x.pushRec('invoices', r.t.Invoice_ID || r.t.ID, co), chips: ['buy', 'sell'], print: (c, rows) => c.printDiscounts(rows), empty: 'مفيش خصومات في الفترة دي', hint: 'خصم الوزن وخصم المبلغ من سطور الفواتير',
    cards: { path: ['Party'], by: ['Party', 'Material', 'Type', 'Date:month', ''], main: 'All', m: ['Dq', 'Dqv', 'Da'], once: ['Dqv', 'Da'], n: 'سطر', one: 'كل خصم' },
    kpis: x => { const T2 = x.discTotals(DO.last.rows.map(z => z.r)), s = o => o.n + ' سطر' + (o.dq ? ' · وزن ' + x.fmt(o.dq) : '') + (o.da ? ' · مبلغ ' + x.fmt(o.da) : ''); return [kp(x, 'خصومات الشراء (لينا)', T2[BUY].all, { c: 'o-green', s: s(T2[BUY]) }), kp(x, 'خصومات البيع (علينا)', T2[SELL].all, { c: 'o-red', s: s(T2[SELL]) })]; } });

  /* ---------- أعمار الديون ---------- */
  const AGE = [['لحد 30 يوم', '#e9c46a'], ['من 31 لـ 60 يوم', '#e08e2b'], ['من 61 لـ 90 يوم', '#c4561c'], ['أكتر من 90 يوم', '#8f1d14']];
  const ageBar = r => '<span class="o-parts" aria-hidden="true">' + r.b.map((v, i) => v > 0 ? '<i style="flex-grow:' + Math.max(v / r.total, 0.015).toFixed(4) + ';background:' + AGE[i][1] + '"></i>' : '').join('') + '</span>';
  const overLim = (r, c) => { const l = c.partyLimit(r.name); return l > 0 && r.total > l + 0.01; };
  M.aging = {
    name: 'أعمار الديون', show: seeAll, rows: c => c.aging, key: r => r.name, title: r => r.name, search: (r, c) => [r.name, ((c.data.Parties || []).find(p => nm(p.Name) === r.name) || {}).Phone],
    fields: Object.assign({ Name: nameF('العميل') }, ...AGE.map(([l], i) => ({ ['B' + i]: F('money', l, r => r.b[i], { sum: 1, cls: i === 3 ? 'o-red' : i ? 'o-orange' : '' }) })), { Total: F('money', 'الإجمالي', r => r.total, { sum: 1, cls: 'o-b' }), Phone: F('text', 'الهاتف', (r, c) => ((c.data.Parties || []).find(p => nm(p.Name) === r.name) || {}).Phone || '') }),
    list: ['Name', 'B0', 'B1', 'B2', 'B3', 'Total'], pivot: { r: ['Name'], c: [], m: ['B0', 'B1', 'B2', 'B3', 'Total'] },
    filters: [[{ id: 'd30', l: 'متأخر أكتر من شهر', f: r => r.b[1] + r.b[2] + r.b[3] > 0.009 }, { id: 'd60', l: 'أكتر من شهرين', f: r => r.b[2] + r.b[3] > 0.009 }, { id: 'd90', l: 'أكتر من 3 شهور', f: r => r.b[3] > 0.009 }, { id: 'lim', l: 'عدّى حد الائتمان', f: overLim }]],
    card: (r, c) => {
      const on = AGE.map((a, i) => i).filter(i => r.b[i] > 0.009), old = on[on.length - 1] || 0, one = on.length < 2; // دين كله في مدة واحدة: المدة في السطر اللي تحت الاسم والمبلغ مرة واحدة
      return { t: r.name, av: party(r).slice(0, 1), s: one ? 'كله ' + ['في حدود شهر', 'من شهر لشهرين', 'من شهرين لـ 3 شهور', 'أكتر من 3 شهور'][old] : 'فيه ' + ['', 'أكتر من شهر', 'أكتر من شهرين', 'أكتر من 3 شهور'][old], top: ageBar(r), b: [overLim(r, c) ? ['عدّى حد الائتمان', 'r'] : 0],
        lines: one ? [] : on.map(i => [AGE[i][0], c.fmt(r.b[i]), i === 3 ? 'o-red' : '', 0, AGE[i][1]]), vl: 'عليه', v: egp(c, r.total), vc: old === 3 ? 'o-red' : '' };
    },
    acts: [{ id: 'rem', l: 'تذكير بالسداد واتساب', s: 'تذكير', i: 'fa-brands fa-whatsapp', q: 1, run: (r, x) => x.waReminder(party(r)) }, { id: 'pay', l: 'سند قبض', s: 'قبض', i: 'fa-arrow-down', q: 1, show: (r, c) => c.canWrite, run: (r, x) => x.openPaymentModal('قبض', party(r)) }, aLed, aJard]
  };
  A('aging', { name: 'أعمار الديون', model: 'aging', icon: 'fa-hourglass-half', views: DOC, type: 'list', noPeriod: true, graph: ['Name'], ms: 'Total', open: openParty, chips: ['d30', 'd60', 'd90', 'lim'], print: (c, rows) => c.printAging(rows), empty: 'مفيش ديون مستحقة', hint: 'لما عميل يبقى عليه فلوس هيظهر هنا بعمر كل مبلغ',
    kpis: x => [kp(x, 'مستحق لينا', S('Total')), kp(x, 'متأخر أكتر من شهر', S('B1') + S('B2') + S('B3'), { c: S('B1') + S('B2') + S('B3') > 0 ? 'o-orange' : '', run: flt(x, 'd30') }), kp(x, 'أكتر من 3 شهور', S('B3'), { c: S('B3') > 0 ? 'o-red' : '', run: flt(x, 'd90') }), kp(x, 'عدد العملاء', String(DO.last.rows.length))],
    note: 'اللي العميل بيدفعه بيتخصم من أقدم فاتورة الأول، والباقي بيتحسب عمره من يوم الفاتورة.' });

  /* ===================== المخازن والمصروفات والعربيات ===================== */
  M.whprofit = {
    name: 'الربح حسب المخزن', period: 1, show: seeAll, rows: c => c.whReport, key: r => r.id || 'gen', title: r => r.name, search: r => [r.name],
    fields: { Name: nameF('المخزن'), Sales: F('money', 'المبيعات', r => r.sales, { sum: 1 }), Gross: F('money', 'مجمل الربح', r => r.gross, { sum: 1 }), Exp: F('money', 'المصروفات', r => r.expenses, { sum: 1 }), Sal: F('money', 'الرواتب', r => r.salaries, { sum: 1 }), Waste: F('money', 'الهالك', r => r.waste, { sum: 1 }), Net: F('money', 'الصافي', r => r.net, { sum: 1, zero: 1, cls: r => 'o-b ' + pm(r.net) }) },
    list: ['Name', 'Sales', 'Gross', 'Exp', 'Sal', 'Waste', 'Net'], pivot: { r: ['Name'], c: [], m: ['Sales', 'Gross', 'Exp', 'Net'] },
    card: (r, c) => ({ t: r.name, av: 1, avi: r.id ? 'fa-warehouse' : 'fa-building', s: r.sales ? 'مبيعات ' + c.fmt(r.sales) : 'من غير مبيعات', lines: (L => L.length > 1 ? L.map(([l, v]) => [l, c.fmt(v), v < 0 ? 'o-red' : '']) : L.filter(l => l[1] !== r.gross).map(l => l[0] + ' بس'))([['مجمل الربح', r.gross], ['المصروفات', r.expenses], ['الرواتب', r.salaries], ['الهالك', r.waste]].filter(l => Math.abs(l[1]) > 0.009)), vl: 'الصافي', v: egp(c, r.net), vc: pm(r.net) }),
    acts: [{ id: 'sl', l: 'مبيعاته', i: 'fa-file-invoice-dollar', q: 1, nav: 1, show: r => !!r.id, run: goTo('salesan', r => by('Wh', r.name)) }, { id: 'ex', l: 'مصروفاته', i: 'fa-receipt', q: 1, nav: 1, run: goTo('expenses', r => by('Wh', r.id ? r.name : '', r.id ? r.name : 'من غير مخزن')) }, { id: 'st', l: 'بضاعته', i: 'fa-boxes-stacked', q: 1, nav: 1, show: r => !!r.id, run: goTo('stocklines', r => by('Wh', r.name)) }]
  };
  A('whprofit', { name: 'الربح حسب المخزن', model: 'whprofit', icon: 'fa-warehouse', views: ALL, type: 'list', graph: ['Name'], ms: 'Net', open: (r, x, co) => r.id ? x.pushRec('warehouses', r.id, co) : x.pushAct('expenses', { fv: [by('Wh', '', 'من غير مخزن')] }), empty: 'مفيش مخازن',
    kpis: x => [kp(x, 'مجمل الربح', S('Gross')), kp(x, 'مصروفات ورواتب وهالك', S('Exp') + S('Sal') + S('Waste')), kp(x, 'الصافي', S('Net'), { c: pm(S('Net')) })], note: x => {
      const L = x.vwCos().filter(seeAll).map(c => c.profitStats(c.filter.from, c.filter.to, ''));
      const P = [['مكسب الفرز', s => s.sortGain], ['بضاعة الشركاء', s => s.partnerGoods], ['فروق جرد الخزن', s => s.cashDiff], ['خصومات وديون معدومة', s => s.writeOffs], ['إهلاك الأصول', s => -s.depreciation], ['بيع الأصول', s => s.assetGain]].map(([l, f]) => [l, x.round(L.reduce((a, s) => a + (Number(f(s)) || 0), 0))]).filter(z => Math.abs(z[1]) > 0.009);
      return 'المصروفات والرواتب اللي متسجلة من غير مخزن بتظهر في كارت «عام».' + (P.length ? ' صافي ربح الشركة كله ' + x.capSign(x.round(L.reduce((a, s) => a + s.netProfit, 0))) + ' لأن فيه كمان: ' + P.map(z => z[0] + ' ' + x.capSign(z[1])).join('، ') + '.' : '');
    } });

  const BST = { over: ['عدّى الميزانية', 'r'], near: ['قرب يخلص', 'o'], ok: ['في الحدود', 'g'], none: ['من غير ميزانية', 'n'] }, bst = r => !r.budget ? 'none' : r.pct >= 100 ? 'over' : r.pct >= 80 ? 'near' : 'ok';
  M.budget = {
    name: 'ميزانية المصروفات', show: seeAll, rows: c => c.budgetRows(c.budMonth), key: r => r.cat, title: r => r.cat, search: r => [r.cat],
    fields: {
      Cat: F('text', 'البند', r => r.cat, { g: 1, cls: 'o-b' }), Spent: F('money', 'اتصرف', r => r.spent, { sum: 1, zero: 1 }), Budget: F('money', 'الميزانية', r => r.budget, { sum: 1 }),
      Pct: F('pct', 'نسبة الصرف', r => r.pct === null ? '' : r.pct, { h: (r, c) => r.budget ? prog(r, c) : '', tot: (rows, x) => { const b = sum(rows, 'budget'); return b ? x.fmt(Math.round(rows.filter(z => z.r.budget).reduce((s, z) => s + z.r.spent, 0) / b * 100)) + '%' : ''; } }),
      Left: F('money', 'فاضل', r => r.left === null ? '' : r.left, { sum: 1, cls: r => red(r.left) }), State: F('text', 'الموقف', bst, { g: 1, map: BST }), Text: F('text', 'التفاصيل', (r, c) => c.budgetText(r))
    },
    list: ['Cat', 'Spent', 'Budget', 'Pct', 'State', 'Text'], pivot: { r: ['State', 'Cat'], c: [], m: ['Spent', 'Budget'] }, deco: r => bst(r) === 'over' ? 'danger' : bst(r) === 'near' ? 'warn' : '',
    filters: [[{ id: 'over', l: 'عدّى الميزانية', f: r => bst(r) === 'over' }, { id: 'near', l: 'قرب يخلص', f: r => bst(r) === 'near' }, { id: 'ok', l: 'في الحدود', f: r => bst(r) === 'ok' }, { id: 'none', l: 'من غير ميزانية', f: r => bst(r) === 'none' }]],
    card: (r, c) => ({ t: r.cat, av: nm(r.cat).slice(0, 1), s: c.budgetText(r), top: r.budget ? prog(r, c) : '', b: [BST[bst(r)]], lines: r.budget ? [['الميزانية', c.fmt(r.budget)], r.pace && r.pace > r.budget && r.pct < 100 ? ['بالمعدل ده هيوصل', c.fmt(r.pace), 'o-orange'] : 0] : [], vl: 'اتصرف', v: egp(c, r.spent), vc: bst(r) === 'over' ? 'o-red' : '' })
  };
  const prog = (r, c) => '<span class="o-prog ' + (r.pct >= 100 ? 'r' : r.pct >= 80 ? 'a' : '') + '"><span><i style="width:' + Math.min(r.pct, 100) + '%"></i></span><b>' + c.fmt(r.pct) + '%</b></span>';
  A('budget', { name: 'ميزانية المصروفات', model: 'budget', icon: 'fa-chart-pie', views: DOC, type: 'list', noPeriod: true, month: 1, graph: ['Cat'], ms: 'Spent', chips: ['over', 'near', 'ok', 'none'], print: (c, rows) => c.printBudgets(rows), btns: [Object.assign(N('تعديل الميزانية', 'fa-pen', x => x.editBudgets(), admin), { m: 'تعديل' })], empty: 'مفيش مصروفات ولا ميزانية للشهر ده',
    open: (r, x) => x.pushAct('expenses', { fv: [by('Cat', r.cat), by('Date:month', x.budMonth, monthName(x.budMonth))], flt: { pl: true }, all: 1 }),
    kpis: x => { const b = S('Budget'), s = S('Spent'), w = DO.sum(DO.last.M.fields.Spent, DO.last.rows.filter(z => z.r.budget)), l = b - w; return [kp(x, 'اتصرف', s), kp(x, 'الميزانية', b, { s: b ? 'اتصرف منها ' + Math.round(w / b * 100) + '%' : 'لسه ما اتحطتش' }), b ? kp(x, l < 0 ? 'عدّى الميزانية بـ' : 'فاضل من الميزانية', Math.abs(l), { c: l < 0 ? 'o-red' : 'o-green' }) : null]; } });

  const OWN = { 'شركة': ['ملك الشركة', 'b'], 'خارجي': ['خارجية', 'o'], 'الطرف': ['على الطرف', 'n'], '': ['', 'n'] };
  M.fleetrep = {
    name: 'تقرير النقل', period: 1, show: seeAll, rows: c => c.vehicleReport.rows, key: r => r.id || 'none', title: r => r.name, search: (r, c) => [r.name, (c.vehicleById(r.id) || {}).Plate, (c.vehicleById(r.id) || {}).Driver], sort: { k: 'Qty', d: -1 },
    fields: {
      Name: nameF('العربية'), Owner: F('text', 'الملكية', r => r.owner, { g: 1, map: OWN }), Trips: F('num', 'نقلات', r => r.trips, { sum: 1 }), Qty: tonF, Cost: F('money', 'التكلفة', r => r.cost, { sum: 1 }), Fuel: F('money', 'سولار وصيانة', r => r.fuel, { sum: 1 }),
      Per: F('money', 'الطن بكام', r => r.perTon, { cls: 'o-b', tot: (rows, x) => { const k = sum(rows, 'kg'); return k ? x.fmt(x.round(sum(rows, 'cost') / (k / 1000))) : ''; } }), Vs: F('text', 'المقارنة', (r, c) => c.vehVs(r), { cls: r => r.vsExt > 0 ? 'o-red' : 'o-green' })
    },
    list: ['Name', 'Owner', 'Trips', 'Qty', 'Cost', 'Fuel', 'Per', 'Vs'], pivot: { r: ['Owner', 'Name'], c: [], m: ['Trips', 'Qty', 'Cost'] },
    filters: [[{ id: 'own', l: 'ملك الشركة', f: r => r.owner === 'شركة' }, { id: 'ext', l: 'خارجية', f: r => r.owner === 'خارجي' }]],
    card: (r, c) => ({ t: r.name, av: 1, avi: 'fa-truck', avc: r.owner === 'شركة' ? '#0e7490' : r.owner === 'خارجي' ? '#b45309' : '#64748b', s: r.trips + ' نقلة' + (r.tons ? ' · ' + c.qfmt(r.tons) + ' طن' : ''), b: [r.owner ? OWN[r.owner] : 0], lines: [['التكلفة', c.fmt(r.cost)], r.fuel ? Math.abs(r.fuel - r.cost) < 0.01 ? 'كلها سولار وصيانة' : ['منها سولار وصيانة', c.fmt(r.fuel)] : 0, r.vsExt !== null ? [r.vsExt > 0 ? 'أغلى من الخارجي بـ' : 'أوفر من الخارجي بـ', c.fmt(Math.abs(r.vsExt)), r.vsExt > 0 ? 'o-red' : 'o-green'] : 0], vl: r.perTon ? 'الطن بـ' : '', v: r.perTon ? egp(c, r.perTon) : '' }),
    acts: [{ id: 'tr', l: 'النقلات', i: 'fa-file-invoice', q: 1, nav: 1, show: r => !!r.id, run: goTo('invoices', r => by('Vehicle', r.id === 'SUP' ? 'على الطرف' : r.name, r.name)) }, { id: 'ex', l: 'مصاريفها', i: 'fa-receipt', q: 1, nav: 1, show: r => !!r.id && r.id !== 'SUP', run: goTo('expenses', r => by('Vehicle', r.name)) }]
  };
  A('fleetrep', { name: 'تقرير النقل', model: 'fleetrep', app: 'fleet', icon: 'fa-truck', views: DOC, type: 'list', graph: ['Name'], ms: 'Cost', noform: 1, chips: ['own', 'ext'], print: (c, rows) => c.printVehicles(rows), btns: [N('العربيات', 'fa-truck-moving', x => x.pushAct('vehicles'))], empty: 'مفيش نقلات في الفترة دي', hint: 'اختار العربية في الفاتورة وفي المصروف عشان تتحسب هنا',
    kpis: x => { const e = x.vehicleReport.extAvg; return [kp(x, 'نقلات', S('Trips')), kp(x, 'الكمية', T('Qty') || '0'), kp(x, 'تكلفة النقل', S('Cost'), { s: T('Per') ? 'الطن بـ ' + T('Per') : '' }), !DO.last.multi && e ? kp(x, 'متوسط الطن بالخارجي', e) : null]; },
    note: 'التكلفة = أجرة النقل في الفواتير + مصاريف العربية (سولار، سواق، صيانة) اللي اتسجلت عليها.' });

  /* ===================== الضريبة ===================== */
  up('taxes', {
    name: 'إقرار القيمة المضافة', views: DOC.concat('calendar'), type: 'list', hide: [], chips: ['out', 'in'], print: (c, rows, x) => c.printTaxReport(x.vwNarrow ? rows : null), xls: (x, rows) => x.exportTaxReport(x.vwNarrow ? rows : null), btns: [], empty: 'مفيش فواتير ضريبية في الفترة دي',
    cards: { path: [], by: ['', 'Kind', 'Party', 'Date:month'], main: 'Amount', m: ['Base', 'Paid'], n: 'فاتورة', one: 'كل فاتورة' },
    kpis: x => { const s = k => x.sumCos(c => c.taxReport[k]), n = s('net'); return [kp(x, 'ضريبة المبيعات', s('out'), { s: 'على ' + x.fmt(s('outBase')), run: flt(x, 'out') }), kp(x, 'ضريبة المشتريات', s('inp'), { s: 'على ' + x.fmt(s('inpBase')), run: flt(x, 'in') }), kp(x, n >= 0 ? 'المطلوب توريده عن الفترة' : 'رصيد دائن لصالح الشركة', Math.abs(n), { c: n >= 0 ? 'o-red' : 'o-green', s: 'اتورد في الفترة ' + x.fmt(s('paidAuth')) }), kp(x, s('bal') < 0 ? 'للشركة عند المصلحة دلوقتي' : 'على الشركة للمصلحة دلوقتي', Math.abs(s('bal')), { c: s('bal') < 0 ? 'o-green' : '', s: 'كل الفترات' })]; },
    note: 'التوريد: سند صرف لـ «مصلحة الضرائب». الأرقام دي للمراجعة؛ الإقرار الرسمي بيتقدم على بوابة المصلحة.'
  });

  /* ===================== سجل التعديلات ===================== */
  /* بيتحمّل من قاعدة البيانات لما الشاشة تتفتح، ومن جديد بس لو البيانات اتغيرت من آخر مرة (كل تحميل بيتحسب من حد القراءات المجاني) */
  const LOGS = DO.logs = {}, logKey = DO.logKey = c => c.user.username + '|' + c.company.id;
  const ACT = [['تعديل', 'b', 'fa-pen'], ['حذف', 'r', 'fa-trash'], ['إقفال فترة', 'o', 'fa-lock'], ['استرجاع نسخة', 'o', 'fa-clock-rotate-left'], ['موافقة', 'g', 'fa-check']];
  const actOf = r => ACT.find(z => z[0] === r.Action) || [r.Action, /^(حذف|إلغاء|تكهين)/.test(r.Action) ? 'r' : 'o', 'fa-file-pen'], BC = { b: '#1d63c4', r: '#be123c', o: '#b45309', g: '#15803d' };
  M.auditlog = {
    name: 'سجل التعديلات', show: seeAll, key: r => r.ID, title: r => r.Action, search: (r, c) => [r.User, r.Action, SHEET_AR[r.Sheet], r.Record_ID, c.auditLines(r).join(' ')], sort: { k: 'Date', d: -1 },
    rows: c => { const b = LOGS[logKey(c)]; if (!b) Promise.resolve().then(() => c.rootApp().loadAudit()); return b && b.rows || []; }, wait: c => !(LOGS[logKey(c)] || {}).rows,
    fields: {
      Date: F('datetime', 'التاريخ', r => r.Date, { g: 1 }), User: F('user', 'المستخدم', r => r.User, { g: 1 }), Action: F('text', 'العملية', r => r.Action, { g: 1, h: r => DO.badge(r.Action, actOf(r)[1]) }), Sheet: F('text', 'السجل', r => SHEET_AR[r.Sheet] || r.Sheet, { g: 1, cls: 'o-b' }),
      Text: F('text', 'التفاصيل', (r, c) => c.auditLines(r).join(' / '), { cls: 'o-lines', h: (r, c) => c.auditLines(r).map(l => '<small>' + DO.esc(l) + '</small>').join('') })
    },
    list: ['Date', 'User', 'Action', 'Sheet', 'Text'], pivot: { r: ['User'], c: ['Action'], m: ['__n'] },
    filters: [ACT.slice(0, 4).map(([k], i) => ({ id: 'a' + i, l: k, f: r => r.Action === k })).concat([{ id: 'ax', l: 'عمليات تانية', f: r => !ACT.slice(0, 4).some(z => z[0] === r.Action) }])],
    card: (r, c) => { const a = actOf(r); return { t: SHEET_AR[r.Sheet] || r.Sheet, av: 1, avi: a[2], avc: BC[a[1]], s: r.User + ' · ' + c.fmtDate(r.Date, true), html: '<div class="o-card-x">' + c.auditLines(r).map(l => '<p>' + DO.esc(l) + '</p>').join('') + '</div>', b: [[r.Action, a[1]]] }; }
  };
  A('auditlog', { name: 'سجل التعديلات', model: 'auditlog', icon: 'fa-clock-rotate-left', views: ['list', 'kanban', 'pivot', 'sheet'], type: 'list', noPeriod: true, noform: 1, load: x => x.loadAudit(), chips: ['a0', 'a1', 'a2', 'a3', 'ax'], print: (c, rows) => c.printAudit(rows), xls: (x, rows) => x.exportAudit(rows), empty: 'لا توجد سجلات', hint: 'أي تعديل أو حذف هيتسجل هنا: مين وإمتى وإيه اللي اتغير',
    kpis: x => { const L = DO.last.rows, from = n => { const d = new Date(); d.setDate(d.getDate() - n); return x.dateKey(d); }, since = n => { const k = from(n); return L.filter(z => x.dateKey(z.r.Date) >= k).length; }, del = L.filter(z => actOf(z.r)[1] === 'r').length; return [kp(x, 'النهارده', String(since(0))), kp(x, 'آخر 7 أيام', String(since(6))), kp(x, 'حذف وإلغاء', String(del), { c: del ? 'o-red' : '' }), kp(x, 'مستخدمين', String(new Set(L.map(z => z.r.User)).size))]; },
    note: 'معروض آخر 500 عملية.' });

  Object.assign(DO, { repKit: { F, N, S, T, A, up, kp, flt, by, goTo, kg, day, red, pm, sum, egp, nm, seeAll, full, admin, write, ALL, DOC, party, openParty, aLed, aJard, nameF, monthName } });
})();

window.KhordaParts.push(() => ({
  /* فتح تقرير من أي مكان: من جوه شاشة بيتفتح فوقها والرجوع بيرجّع لها، ومن تنبيه أو لوحة بيتفتح لوحده */
  openRep(id, o) {
    if (!this.vwMay(id)) return;
    const over = this.scr === 'view' && !this.launcher && this.nav.length > 0, app = this.curAppId;
    if (over && this.vw.act === id && !this.vw.rec) { HIST.swap = true; this.nav = this.nav.slice(0, -1).concat([this.vwEntry(id, o)]); this.vwShow(); this.curAppId = app; return; }
    if (!over) return this.openAct(id, o);
    this.pushAct(id, o); this.curAppId = app;
  },
  loadAudit() {
    const L = DO.logs, k = c => DO.logKey(c), cos = this.vwCos().filter(c => c.seeAll);
    const need = cos.filter(c => { const b = L[k(c)]; return !b || (!b.busy && b.src !== c.data); });
    need.forEach(c => {
      const old = L[k(c)] || {}, main = c.company.id === this.company.id, box = L[k(c)] = { rows: old.rows, src: c.data };
      box.busy = (main ? this.callApi('getAudit', { limit: 500 }) : this.coRequest(c.company.id, 'getAudit', { limit: 500 })).then(res => {
        box.busy = null;
        if (res && res.success) box.rows = res.rows || [];
        else { box.rows = box.rows || []; box.src = null; this.notify(res && res.error || 'تعذر تحميل السجل', 'error'); }
        this.vwTick();
      });
    });
    return Promise.all(cos.map(c => (L[k(c)] || {}).busy).filter(Boolean));
  },
  /* الشاشة المفتوحة عليها فلتر أو بحث غير الفترة: المطبوع يبقى المعروض بس */
  get vwNarrow() { const v = this.vw; return !!v && !!(v.texts.length || this.vwQ.trim() || v.fv.length || (v.cf || []).length || Object.keys(v.flt).some(k => v.flt[k])); }
}));
