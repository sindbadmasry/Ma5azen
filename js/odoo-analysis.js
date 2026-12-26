/* المتابعة والتحليل بأسلوب باقي الشاشات: التسعير الذكي، المراجع الذكي، الفرز ونواتجه، كشف الخلطات، التصفيات، الشيكات، والفترات المقفلة،
 * وكروت لدفتر اليومية وسطور القيود والحضور وسجل الأسعار.
 * الحسابات في pricing.js و auditor.js و sorting.js و money.js */
(function () {
  const { F, N, S, T, A, up, kp, flt, by, goTo, day, red, pm, sum, egp, nm, seeAll, admin, ALL, DOC } = DO.repKit, M = DO.models, E = DO.esc, table = DO.table;
  const rows = () => DO.last.rows, count = f => rows().filter(z => f(z.r, z.c)).length;
  const user = F('user', 'المستخدم', r => r.User || '', { g: 1 }), notes = F('text', 'ملاحظات', r => r.Notes || '', { cls: 'o-muted' });

  /* ===================== التسعير الذكي ===================== */
  const PST = { none: ['مفيش تكلفة', 'n'], noprice: ['مفيش سعر بيع', 'r'], loss: ['بيتباع بخسارة', 'r'], thin: ['مش مغطي المصروفات', 'o'], low: ['أقل من المستهدف', 'o'], high: ['أعلى من المقترح', 'b'], ok: ['مظبوط', 'g'] };
  /* السعر الجديد: المدير يقدر يغيّره قبل ما يطبّق، واللي غيره يشوفه بس */
  const newPrice = (r, c) => !c.isAdmin || !r.cost ? '<b class="pr-new">' + (r.sug ? c.fmt(r.sug) : '—') + '</b>'
    : '<input type="number" step="any" min="0" inputmode="decimal" data-in class="inp pr-in" value="' + E(c.pricing.edits[r.id] !== undefined ? c.pricing.edits[r.id] : r.sug || '') + '" aria-label="السعر الجديد لـ ' + E(r.name) + '">';
  const lossText = (r, c) => 'اتباع بخسارة ' + r.sold.loss + ' مرة (' + c.fmt(r.sold.lossAmt) + ' ج)';
  M.pricing = {
    name: 'التسعير الذكي', single: 1, show: seeAll, rows: c => c.pricingAll, key: r => r.id, title: r => r.name, search: r => [r.name], input: (r, v, x) => { x.pricing.edits[r.id] = v; },
    fields: {
      Name: F('text', 'الصنف', r => r.name, { g: 1, cls: 'o-b' }), Pu: F('text', 'السعر لكل', r => r.pu), Stock: F('qty', 'الرصيد', r => ({ v: r.stock, u: r.unit })), Cost: F('money', 'التكلفة', (r, c) => c.round(r.full, 2)), Cur: F('money', 'الحالي', r => r.cur, { cls: 'o-b' }),
      Markup: F('pct', 'الربح', (r, c) => r.markup === null ? '' : c.round(r.markup, 1), { cls: r => r.markup < 0 ? 'o-red' : '' }), Sug: F('money', 'المقترح', (r, c) => c.pricingNew(r), { h: newPrice }), State: F('text', 'الموقف', r => r.st, { g: 1, map: PST }), Loss: F('money', 'خسارة البيع', r => r.sold.lossAmt, { sum: 1, cls: 'o-red' })
    },
    list: ['Name', 'Pu', 'Stock', 'Cost', 'Cur', 'Markup', 'Sug', 'State', 'Loss'], pivot: { r: ['State', 'Name'], c: [], m: ['__n', 'Loss'] },
    filters: [[{ id: 'need', l: 'محتاج تعديل', f: (r, c) => c.pricingNeed(r) }, { id: 'loss', l: 'بيخسر', f: r => r.st === 'loss' || r.st === 'thin' }, { id: 'high', l: 'أعلى من المقترح', f: r => r.st === 'high' }]],
    card: (r, c) => ({
      t: r.name, av: nm(r.name).slice(0, 1), s: 'الرصيد ' + c.qtyT(r.stock, r.unit) + (r.mix ? ' · خلطة فرز' : ''),
      lines: [['التكلفة', r.cost ? c.fmt(c.round(r.full, 2)) : '—'], ['السعر الحالي', r.cur ? c.fmt(r.cur) : '—'], r.markup === null ? 0 : [r.markup >= 0 ? 'الربح' : 'الخسارة', c.fmt(c.round(Math.abs(r.markup), 1)) + '%', r.markup < 0 ? 'o-red' : 'o-green'],
        { h: '<p class="pr-line"><span>المقترح' + (r.pu ? ' لل' + E(r.pu) : '') + '</span>' + newPrice(r, c) + '</p>' }, r.sold.loss ? { h: '<p class="pr-warn">' + E(lossText(r, c)) + '</p>' } : 0],
      b: [PST[r.st]]
    }),
    acts: [
      { id: 'why', l: 'ليه السعر ده؟', s: 'ليه؟', i: 'fa-circle-question', q: 1, show: r => !!r.cost, run: (r, x) => x.pricingAsk(r.id) }, { id: 'ok', l: 'طبّق السعر الجديد', s: 'طبّق', i: 'fa-check', q: 1, show: (r, c) => c.isAdmin && !!r.cost, run: (r, x) => x.pricingApplyOne(r) },
      { id: 'mv', l: 'حركة الصنف', s: 'الحركة', i: 'fa-arrows-left-right', q: 1, nav: 1, run: goTo('itemmoves', r => by('Material', r.name), { cg: '' }) }, { id: 'mat', l: 'صفحة الصنف', i: 'fa-box', nav: 1, run: (r, x) => x.pushRec('materials', r.id) }
    ]
  };
  A('pricing', { name: 'التسعير الذكي', model: 'pricing', icon: 'fa-wand-magic-sparkles', views: DOC, type: 'list', noPeriod: true, def: ['need'], chips: ['need', 'loss', 'high'], nil: { need: 'كل الأسعار عند المستهدف أو أعلى' }, graph: ['State'], ms: '__n', empty: 'مفيش أصناف',
    open: (r, x) => r.cost ? x.pricingAsk(r.id) : x.pushRec('materials', r.id), print: (c, L) => c.printPricing(L),
    btns: [Object.assign(N('ارفع كل اللي تحت المستهدف', 'fa-arrow-trend-up', x => x.pricingApplyNeed(), admin), { m: 'ارفع الكل' }), Object.assign(N('الهامش والمصروفات', 'fa-sliders', x => { x.prSet.show = true; }), { m: 'الهامش' })],
    kpis: x => { const n = x.pricingCounts, c = x.pricingCfg, set = () => { x.prSet.show = true; }; return [kp(x, 'محتاج تعديل', String(n.need), { c: n.need ? 'o-orange' : 'o-green', run: flt(x, 'need') }), kp(x, 'بيخسر', String(n.loss), { c: n.loss ? 'o-red' : '', run: flt(x, 'loss') }), kp(x, 'الهامش المستهدف', x.fmt(c.margin) + '%', { run: set }), kp(x, 'المصروفات على التكلفة', c.load ? '+' + x.fmt(x.round(x.pricingLoad.rate * 100, 1)) + '%' : 'مش محمّلة', { run: set })]; },
    alert: x => x.isAdmin ? null : { c: 'b', i: 'fa-eye', cls: 'pr-ro', s: 'عرض بس: تطبيق الأسعار وتغيير الهامش للمدير' },
    note: x => { const l = x.pricingLoad; return 'السعر المقترح = التكلفة المتوسطة' + (x.pricingCfg.load ? ' + نصيبها من المصروفات' : '') + ' + الهامش. آخر ' + l.days + ' يوم: مصروفات ' + x.fmt(l.opex) + ' ج على بضاعة اتباعت بتكلفة ' + x.fmt(l.cogs) + ' ج.'; } });

  /* ===================== المراجع الذكي ===================== */
  const LV = { r: ['مهم', 'r'], a: ['تحذير', 'o'], i: ['للعلم', 'b'] }, LC = { r: '#be123c', a: '#b45309', i: '#1d63c4' }, CATS = {};
  AUD_CATS.forEach(c => { CATS[c.id] = [c.n, 'n']; });
  M.audit = {
    name: 'المراجع الذكي', single: 1, show: seeAll, off: 'hid', key: r => r.id, title: r => r.f.t, search: r => [r.f.t, r.f.s, r.f.tip].concat(r.f.why),
    rows: c => { const h = c.reviewHideSet; return c.audAll.map(f => ({ id: f.key, f, hid: !!f.rk && h.has(f.rk) })); },
    fields: {
      Title: F('text', 'الملاحظة', r => r.f.t, { cls: 'o-b' }), Sub: F('text', 'التفاصيل', r => r.f.s || ''), Cat: F('text', 'الموضوع', r => r.f.cat, { g: 1, map: CATS }), Lvl: F('text', 'الأهمية', r => r.f.lvl, { g: 1, map: LV, ord: v => 'rai'.indexOf(v) }), Tip: F('text', 'المقترح', r => r.f.tip || '', { cls: 'o-muted' })
    },
    list: ['Lvl', 'Title', 'Sub', 'Cat'], pivot: { r: ['Cat'], c: ['Lvl'], m: ['__n'] },
    filters: [AUD_CATS.map(z => ({ id: z.id, l: z.n, f: r => r.f.cat === z.id && !r.hid })).concat([{ id: 'hid', l: 'اللي خفيته من المراجعة', f: r => r.hid }])],
    card: r => ({ t: r.f.t, av: 1, avi: r.f.icon, avc: LC[r.f.lvl], s: r.f.s, html: r.f.tip ? '<p class="au-line">' + DO.ic('fa-lightbulb') + '<span>' + E(r.f.tip) + '</span></p>' : '', b: [LV[r.f.lvl], CATS[r.f.cat]] })
  };
  A('auditor', { name: 'المراجع الذكي', model: 'audit', app: 'auditor', icon: 'fa-user-shield', views: DOC, type: 'kanban', noPeriod: true, secBy: 'Lvl', chips: AUD_CATS.map(z => z.id).concat(['hid']), chipBase: r => !r.hid, graph: ['Cat', 'Lvl'], ms: '__n', empty: 'كله تمام — مفيش ملاحظات دلوقتي', hint: 'البرنامج بيراجع الفلوس والأسعار والمخزون والعملاء والمصروفات والعمال مع كل حركة جديدة',
    open: (r, x) => x.audOpen(r.id), print: c => c.printAuditor(),
    kpis: x => x.audOverview.map(k => kp(x, k.l, k.v, { c: k.neg ? 'o-red' : '', s: k.note || '' })),
    alert: x => x.vw.flt.hid ? { c: 'b', cls: 'au-hidnote', s: 'دي تنبيهات انت خفيتها من كارت المراجعة، فمش بتتعد في الملاحظات. لو ظهرتها تاني من المراجعة هترجع هنا.' } : null });

  /* ===================== الفرز ===================== */
  const hasMix = x => x.sortSources.length > 0, STABS = [['sortrep', 'الفرز ونواتجه'], ['srcrep', 'كشف الخلطات'], ['settles', 'التصفيات']];
  const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
  /* سطر لكل ناتج، وسطر للهالك: نفس العملية بتتقري من ناحية الأصل أو من ناحية الناتج */
  M.sortout = {
    name: 'الفرز ونواتجه', show: seeAll, key: r => r.id, date: r => r.b.Date, wh: r => r.b.Warehouse_ID, title: r => r.b.raw.Material_Name + ' ← ' + r.name, sort: { k: 'Date', d: -1 }, search: r => [r.b.raw.Material_Name, r.name, r.b.Notes, r.b.User],
    rows: c => memo('do:sortout', c.data, () => c.sortBatches.flatMap(b => {
      const src = b.raw.Material_ID, su = c.unitOf(src), in1 = (q, u) => { const z = c.convQty(q, u, su); return z === null ? 0 : z; };
      const out = b.outputs.map((o, i) => { const u = c.unitOf(o.Material_ID), q = c.num(o.Qty); return { id: b.ID + '-' + i, b, name: o.Material_Name, mid: o.Material_ID, q, u, inQ: in1(q, u), v: c.num(o.Value) }; });
      return c.num(b.wasteQty) > 0 ? out.concat([{ id: b.ID + '-w', b, waste: 1, name: 'هالك', q: c.num(b.wasteQty), u: su, inQ: c.num(b.wasteQty), v: c.round(c.num(b.raw.Value) - b.outputValue) }]) : out;
    })),
    fields: {
      Date: F('date', 'التاريخ', r => r.b.Date, { g: 1 }), Src: F('text', 'اتفرز من', r => r.b.raw.Material_Name, { g: 1, cls: 'o-b' }), Out: F('text', 'طلع منه', r => r.name, { g: 1, cls: r => r.waste ? 'o-red' : '' }), Kind: F('text', 'النوع', r => r.waste ? 'هالك' : 'ناتج', { g: 1, map: { 'ناتج': ['ناتج', 'g'], 'هالك': ['هالك', 'r'] } }),
      Qty: F('qty', 'الكمية', r => ({ v: r.q, u: r.u }), { sum: 1 }), Pct: F('pct', 'من الأصل', (r, c) => pct(r.inQ, c.num(r.b.raw.Qty))), Price: F('price', 'السعر', (r, c) => ({ v: r.q ? c.round(r.v / r.q, 6) : 0, u: r.u })), Val: F('money', 'القيمة', r => r.v, { sum: 1 }), Wh: F('text', 'المخزن', (r, c) => c.whName(r.b.Warehouse_ID), { g: 1 }), User: F('user', 'المستخدم', r => r.b.User || '', { g: 1 })
    },
    list: ['Date', 'Src', 'Out', 'Qty', 'Pct', 'Price', 'Val', 'Wh'], pivot: { r: ['Src', 'Out'], c: [], m: ['Qty', 'Val'] }, filters: [[{ id: 'out', l: 'نواتج', f: r => !r.waste }, { id: 'waste', l: 'هالك', f: r => !!r.waste }]],
    card: (r, c) => ({ t: r.name, av: 1, avi: r.waste ? 'fa-dumpster-fire' : 'fa-box', avc: r.waste ? '#be123c' : '#0e7490', s: 'من ' + r.b.raw.Material_Name + ' · ' + c.fmtDate(r.b.Date), lines: [['الكمية', c.qtyT(r.q, r.u)], ['من الأصل', pct(r.inQ, c.num(r.b.raw.Qty)) + '%'], r.waste || !r.v ? 0 : ['السعر', c.perT(r.v / r.q, r.u)]], v: egp(c, r.v), vc: r.waste ? 'o-red' : '' })
  };
  const batches = L => [...new Map(L.map(z => [(z.co || '') + '|' + z.r.b.ID, z])).values()], bSum = (L, f) => batches(L).reduce((s, z) => s + (Number(f(z.r.b, z.c)) || 0), 0);
  /* كارت الأصل: كل ناتج طلع منه بكميته ونسبته، والهالك بالأحمر */
  const outLines = (n, x) => {
    const c = n.rows[0].c, raw = bSum(n.rows, b => b.raw.Qty), m = {};
    n.rows.forEach(({ r }) => { const o = m[r.name] || (m[r.name] = { q: 0, i: 0, u: r.u, w: r.waste }); o.q += r.q; o.i += r.inQ; });
    return Object.entries(m).sort((a, b) => !!a[1].w - !!b[1].w || b[1].q - a[1].q).map(([k, o]) => [k, c.qtyT(o.q, o.u) + (raw && o.i ? ' (' + pct(o.i, raw) + '%)' : ''), o.w ? 'o-red' : '']);
  };
  A('sortrep', { name: 'الفرز ونواتجه', model: 'sortout', app: 'reports', icon: 'fa-filter', views: ['kanban', 'list', 'pivot', 'graph', 'calendar', 'sheet'], type: 'kanban', tabs: STABS, graph: ['Out'], ms: 'Qty', chips: ['out', 'waste'], empty: 'مفيش عمليات فرز في الفترة دي', hint: 'كل عملية فرز بتظهر هنا: اتفرز إيه، وطلع منه إيه، والهالك كام',
    open: (r, x, co) => x.pushRec('sorts', 'S' + r.b.ID, co), print: (c, L) => c.printSortRep([...new Set(L.map(r => r.b))]), btns: [Object.assign(N('فرز جديد', 'fa-plus', x => x.openSort(), admin), { m: 'فرز' })],
    cards: { path: ['Src'], by: ['Src', 'Out', 'Wh', 'Date:month', ''], main: 'Val', m: ['Qty'], one: 'كل ناتج', n: 'سطر', s: (n, x) => { const b = batches(n.rows).length; return b === 1 ? 'عملية واحدة' : b === 2 ? 'عمليتين' : b + ' عملية'; }, ic: (n, g) => g === 'Src' ? { i: 'fa-filter', c: '#0e7490' } : g === 'Wh' ? { i: 'fa-warehouse' } : {}, x: (n, g, x) => g === 'Src' ? outLines(n, x) : [], vl: () => 'القيمة' },
    kpis: x => { const L = rows(), q = L.length && L.every(z => z.c.kgU(z.c.unitOf(z.r.b.raw.Material_ID))) ? bSum(L, b => b.raw.Qty) : 0, w = L.filter(z => z.r.waste), wq = w.reduce((s, z) => s + z.r.q, 0);
      return [kp(x, 'عمليات فرز', String(batches(L).length)), q ? kp(x, 'اتفرز', x.qtyT(q, 'كجم')) : null, w.length ? kp(x, 'الهالك', q ? x.qtyT(wq, 'كجم') : String(w.length), { c: 'o-red', s: q ? pct(wq, q) + '% من اللي اتفرز' : '', run: flt(x, 'waste') }) : null, w.length ? kp(x, 'قيمة الهالك', DO.sum(M.sortout.fields.Val, w), { c: 'o-red' }) : null]; } });

  /* ---------- كشف كل خلطة مخصصة للفرز: اتشرى كام، واتستخلص كام، واتصفى على إيه ---------- */
  const notBack = r => Math.max(r.remValue - r.pending.value + r.pending.gain, 0);
  M.srcrep = {
    name: 'كشف الخلطات', period: 1, show: seeAll, key: r => r.id, title: r => r.name, search: r => [r.name].concat(r.outputs.map(o => o.name)), rows: c => c.sortSources.map(m => Object.assign({ id: m.ID }, c.sortReportOf(m.ID))),
    fields: {
      Name: F('text', 'الخلطة', r => r.name, { g: 1, cls: 'o-b' }), Buy: F('qty', 'اتشرى', r => ({ v: r.buyQty || '', u: r.unit }), { sum: 1 }), BuyV: F('money', 'بكام', r => r.buyValue, { sum: 1 }), ExV: F('money', 'قيمة المستخلص', r => r.exValue, { sum: 1 }), StQ: F('qty', 'اتصفى', r => ({ v: r.stQty || '', u: r.unit }), { sum: 1 }),
      Pct: F('pct', 'استخراج', r => r.stQty ? r.pct : ''), Waste: F('qty', 'الهالك', r => ({ v: r.stQty ? r.waste : '', u: r.unit }), { sum: 1, cls: 'o-red' }), Rem: F('qty', 'لسه ما اتصفاش', r => ({ v: r.remQty || '', u: r.unit }), { sum: 1 }), Gain: F('money', 'مكسب الفرز', r => r.gain, { sum: 1, zero: 1, cls: r => 'o-b ' + pm(r.gain) })
    },
    list: ['Name', 'Buy', 'BuyV', 'ExV', 'StQ', 'Pct', 'Waste', 'Rem', 'Gain'], pivot: { r: ['Name'], c: [], m: ['BuyV', 'ExV', 'Gain'] },
    card: (r, c) => ({ t: r.name, av: 1, avi: 'fa-scale-unbalanced', avc: '#0e7490', s: r.exCount ? r.exCount + ' عملية استخلاص' : 'مفيش استخلاص في الفترة', lines: [r.buyQty ? ['اتشرى ' + c.qtyT(r.buyQty, r.unit), c.fmt(r.buyValue)] : 0, r.exValue ? ['المستخلص', c.fmt(r.exValue)] : 0, r.stQty ? ['نسبة الاستخراج', r.pct + '%'] : 0, r.stQty ? ['الهالك', c.qtyT(r.waste, r.unit) + ' (' + r.wastePct + '%)', 'o-red'] : 0, r.remQty ? ['لسه ما اتصفاش', c.qtyT(r.remQty, r.unit)] : 0], vl: r.gain >= 0 ? 'مكسب الفرز' : 'خسارة الفرز', v: egp(c, Math.abs(r.gain)), vc: pm(r.gain) }),
    acts: [{ id: 'st', l: 'تصفية الخلطة', s: 'تصفية', i: 'fa-broom', q: 1, show: (r, c) => c.isAdmin, run: (r, x) => x.openSettleModal(r.id) }, { id: 'print', l: 'طباعة الكشف', s: 'طباعة', i: 'fa-print', q: 1, run: (r, x) => x.printSortReport(r.id) }, { id: 'pdf', l: 'مشاركة PDF', s: 'PDF', i: 'fa-file-pdf', q: 1, run: (r, x) => x.asPdf(() => x.printSortReport(r.id)) }, { id: 'xl', l: 'تصدير Excel', i: 'fa-file-excel', run: (r, x) => x.exportSortReport(r.id) }],
    form: (r, c, x) => { const co = c.company.id, q = v => c.qtyT(v, r.unit), both = (l, a, b) => [l, a === '' ? '' : q(a), c.fmt(b)]; return {
      icon: 'fa-scale-unbalanced', nolog: 1, sub: 'كشف فرز · ' + x.periodText, badge: r.stQty ? [['استخراج ' + r.pct + '%', 'g'], ['هالك ' + r.wastePct + '%', 'r']] : [['بعد أول تصفية هتظهر نسبة الاستخراج', 'n']],
      smart: [{ i: 'fa-coins', v: egp(c, Math.abs(r.gain)), l: r.gain >= 0 ? 'مكسب الفرز' : 'خسارة الفرز' }, { i: 'fa-filter', v: String(r.exCount), l: 'عمليات الاستخلاص', run: () => x.pushAct('sorts', { fv: [by('Src', r.name)] }) }, { i: 'fa-box', v: q(r.remQty), l: 'صفحة الصنف', run: () => x.pushRec('materials', r.id, co) }],
      a: [['مشتريات', q(r.buyQty) + ' · ' + egp(c, r.buyValue)], ['المستخلص', egp(c, r.exValue)], r.sellQty ? ['بيع خلطة زي ما هي', q(r.sellQty) + ' · ' + egp(c, r.sellValue)] : 0, ['مكسب مبكر', egp(c, r.earlyGain)]],
      b: [['اتفرز في التصفيات', r.stQty ? q(r.stQty) : '—'], ['طلع منه', r.stQty ? q(r.stOut) : '—'], ['الهالك', r.stQty ? q(r.waste) + ' (' + r.wastePct + '%)' : '—'], ['مكسب / خسارة التصفيات', egp(c, r.stGain)]],
      tabs: [
        { l: 'الأصناف المستخلصة', h: () => table(['الصنف', ['الكمية'], ['القيمة']], r.outputs.map(o => [o.name, c.qtyT(o.qty, o.unit), c.fmt(o.value)]), r.outputs.length ? ['الإجمالي', '', c.fmt(r.exValue)] : null) },
        { l: 'الموقف دلوقتي', h: () => table(['البيان', ['الكمية'], ['القيمة']], [both('لسه ما اتصفاش', r.remQty, r.remValue), both('مستخلص من آخر تصفية', r.pending.qty, r.pending.value)], ['لسه ما رجعش', '', c.fmt(notBack(r))]) },
        { l: 'التصفيات', h: () => table(['التاريخ', ['اتفرز'], ['مستخلص'], ['استخراج'], ['هالك'], ['التكلفة'], ['القيمة'], ['مكسب / خسارة']], r.settlements.map(s => [c.fmtDate(s.Date), q(s.Qty), q(s.Out_Qty), c.stPct(s) + '%', q(c.num(s.Qty) - c.num(s.Out_Qty)), c.fmt(s.Cost), c.fmt(s.Out_Value), { h: '<b class="' + pm(s.Gain) + '">' + E(c.fmt(s.Gain)) + '</b>' }])) }
      ]
    }; }
  };
  A('srcrep', { name: 'كشف الخلطات', model: 'srcrep', app: 'reports', icon: 'fa-scale-unbalanced', views: DOC, type: 'kanban', tabs: STABS, may: hasMix, graph: ['Name'], ms: 'Gain', print: (c, L) => L.forEach(r => c.printSortReport(r.id)), empty: 'مفيش خلطة مخصصة للفرز', hint: 'من المخزون ← تعديل الصنف ← علّم «خلطة مخصصة للفرز»',
    kpis: x => [kp(x, 'مشتريات', S('BuyV')), kp(x, 'قيمة المستخلص', S('ExV')), kp(x, 'لسه ما اتصفاش', T('Rem') || '0'), kp(x, S('Gain') >= 0 ? 'مكسب الفرز' : 'خسارة الفرز', Math.abs(S('Gain')), { c: pm(S('Gain')) })] });

  M.settle = {
    name: 'التصفيات', show: seeAll, rows: c => c.data.Settlements || [], key: r => r.ID, date: r => r.Date, wh: r => r.Warehouse_ID, sheet: 'Settlements', title: r => 'تصفية ' + r.Source_Name, sort: { k: 'Date', d: -1 }, search: r => [r.Source_Name, r.Notes, r.User],
    fields: {
      Date: F('date', 'التاريخ', r => r.Date, { g: 1 }), Src: F('text', 'الخلطة', r => r.Source_Name, { g: 1, cls: 'o-b' }), Qty: F('qty', 'اتفرز', (r, c) => ({ v: r.Qty, u: c.unitOf(r.Source_ID) }), { sum: 1 }), OutQ: F('qty', 'مستخلص', (r, c) => ({ v: r.Out_Qty, u: c.unitOf(r.Source_ID) }), { sum: 1 }), Pct: F('pct', 'استخراج', (r, c) => c.stPct(r)),
      Waste: F('qty', 'هالك', (r, c) => ({ v: c.num(r.Qty) - c.num(r.Out_Qty), u: c.unitOf(r.Source_ID) }), { sum: 1, cls: 'o-red' }), Cost: F('money', 'التكلفة', r => r.Cost, { sum: 1 }), OutV: F('money', 'قيمة المستخلص', r => r.Out_Value, { sum: 1 }), Early: F('money', 'مكسب مبكر', r => r.Early_Gain, { sum: 1 }), Gain: F('money', 'مكسب / خسارة', r => r.Gain, { sum: 1, zero: 1, cls: r => 'o-b ' + pm(r.Gain) }),
      Wh: F('text', 'المخزن', (r, c) => c.whName(r.Warehouse_ID), { g: 1 }), Notes: notes, User: user
    },
    list: ['Date', 'Src', 'Qty', 'OutQ', 'Pct', 'Waste', 'Cost', 'OutV', 'Gain'], pivot: { r: ['Src'], c: ['Date:month'], m: ['Qty', 'Gain'] }, filters: [[{ id: 'win', l: 'بمكسب', f: r => r.Gain >= 0 }, { id: 'lose', l: 'بخسارة', f: r => r.Gain < -0.009 }]],
    card: (r, c) => { const q = v => c.qtyT(v, c.unitOf(r.Source_ID)); return { t: r.Source_Name, av: 1, avi: 'fa-broom', avc: '#0e7490', s: c.fmtDate(r.Date) + ' · ' + c.whName(r.Warehouse_ID), lines: [['اتفرز', q(r.Qty)], ['طلع منه', q(r.Out_Qty) + ' (' + c.stPct(r) + '%)'], ['هالك', q(c.num(r.Qty) - c.num(r.Out_Qty)), 'o-red'], ['التكلفة', c.fmt(r.Cost)], ['قيمة المستخلص', c.fmt(r.Out_Value)], r.Notes || 0], vl: r.Gain >= 0 ? 'مكسب' : 'خسارة', v: egp(c, Math.abs(r.Gain)), vc: pm(r.Gain) }; },
    acts: [{ id: 'src', l: 'كشف الخلطة', i: 'fa-scale-unbalanced', q: 1, nav: 1, run: (r, x, co) => x.pushRec('srcrep', r.Source_ID, co) }, { id: 'del', l: 'حذف التصفية', s: 'حذف', i: 'fa-trash', del: 1, show: (r, c) => c.isAdmin && c.isLastSettlement(r), run: (r, x) => x.confirmDelete('deleteSettlement', r.ID, 'حذف التصفية؟ الكمية هترجع للخلطة والاستخلاص يرجع مفتوح.') }]
  };
  A('settles', { name: 'التصفيات', model: 'settle', app: 'reports', icon: 'fa-broom', views: ALL, type: 'list', tabs: STABS, may: hasMix, graph: ['Src'], ms: 'Gain', empty: 'مفيش تصفيات في الفترة دي', hint: 'التصفية بتقفل الخلطة: بتقارن اللي اتفرز باللي طلع منه وبتحسب الهالك والمكسب',
    btns: [Object.assign(N('تصفية خلطة', 'fa-broom', x => x.openSettleModal(), admin), { m: 'تصفية' })], cards: { path: [], by: ['', 'Src', 'Wh', 'Date:month'], main: 'Gain', m: ['Qty', 'OutQ', 'Waste'], one: 'كل تصفية', n: 'تصفية' },
    kpis: x => [kp(x, 'تصفيات', String(rows().length)), kp(x, 'اتفرز', T('Qty') || '0'), kp(x, 'الهالك', T('Waste') || '0', { c: 'o-red' }), kp(x, S('Gain') >= 0 ? 'مكسب التصفيات' : 'خسارة التصفيات', Math.abs(S('Gain')), { c: pm(S('Gain')) })] });

  /* ===================== الشيكات ===================== */
  up('cheques', { views: ['list', 'kanban', 'calendar', 'pivot', 'graph', 'sheet'], chips: ['pend', 'late', 'week', 'done', 'back'], nil: { pend: 'مفيش شيكات معلقة' }, graph: ['Due:month', 'Dir'], ms: 'Amount', print: (c, L) => c.printCheques(L), hint: 'الشيك بيتخصم من حساب صاحبه من يوم ما يتسجل، والفلوس بتدخل الخزنة أو تخرج منها لما «يتصرف»',
    create: [N('شيك وارد (من عميل)', 'fa-arrow-down', x => x.newCheque('وارد', DO.face(x.vw, 'Party'))), N('شيك صادر (لمورد)', 'fa-arrow-up', x => x.newCheque('صادر', DO.face(x.vw, 'Party')), admin)],
    cards: { path: [], by: ['', 'Party', 'Dir', 'Status', 'Due:month'], main: 'Amount', n: 'شيك', one: 'كل شيك', ic: (n, g) => g === 'Dir' || g === 'Status' ? { i: 'fa-money-check' } : {} } });

  /* ===================== الفترات المقفلة ===================== */
  M.period = {
    name: 'الفترات المقفلة', show: seeAll, rows: c => c.periods, key: r => r.ID, title: (r, c) => 'فترة مقفلة حتى ' + c.fmtDate(r.Cutoff), search: (r, c) => [c.fmtDate(r.Cutoff), r.User],
    fields: {
      Cut: F('date', 'لحد يوم', r => r.Cutoff, { g: 1, cls: 'o-b' }), From: F('date', 'من يوم', r => r.s.from || ''), Sales: F('money', 'المبيعات', r => r.s.sales.total, { sum: 1 }), Buys: F('money', 'المشتريات', r => r.s.purchases.total, { sum: 1 }), Gross: F('money', 'مجمل الربح', r => r.s.sales.profit, { sum: 1 }), Exp: F('money', 'المصروفات', r => (r.s.expenses || {}).total, { sum: 1 }),
      Net: F('money', 'صافي الربح', r => r.s.netProfit, { sum: 1, zero: 1, cls: r => 'o-b ' + pm(r.s.netProfit) }), At: F('datetime', 'اتقفلت', r => r.Closed_At), User: F('user', 'قفلها', r => r.User || '', { g: 1 })
    },
    list: ['Cut', 'From', 'Sales', 'Buys', 'Gross', 'Exp', 'Net', 'At', 'User'], pivot: { r: ['Cut'], c: [], m: ['Sales', 'Buys', 'Net'] },
    card: (r, c) => ({ t: 'حتى ' + c.fmtDate(r.Cutoff), av: 1, avi: 'fa-lock', avc: '#475569', s: (r.s.from ? 'من ' + c.fmtDate(r.s.from) + ' · ' : '') + 'قفلها ' + (r.User || '—'), lines: [['المبيعات (' + (r.s.sales.count || 0) + ')', c.fmt(r.s.sales.total)], ['المشتريات (' + (r.s.purchases.count || 0) + ')', c.fmt(r.s.purchases.total)], r.s.expenses && r.s.expenses.total ? ['المصروفات', c.fmt(r.s.expenses.total)] : 0], vl: 'صافي الربح', v: egp(c, r.s.netProfit), vc: pm(r.s.netProfit) }),
    acts: [{ id: 'print', l: 'طباعة الملخص', s: 'طباعة', i: 'fa-print', q: 1, run: (r, x) => x.printPeriod(r) }, { id: 'pdf', l: 'مشاركة PDF', s: 'PDF', i: 'fa-file-pdf', q: 1, run: (r, x) => x.asPdf(() => x.printPeriod(r)) }, { id: 'xl', l: 'تصدير Excel', s: 'Excel', i: 'fa-file-excel', q: 1, run: (r, x) => x.asXls(() => x.printPeriod(r)) }],
    form: (r, c) => { const s = r.s, P = Object.entries((s.balances || {}).partners || {}); return {
      icon: 'fa-lock', nolog: 1, badge: [['مقفلة', 'n']], a: [['من', s.from ? c.fmtDate(s.from) : 'أول البرنامج'], ['إلى', c.fmtDate(r.Cutoff)]], b: [['اتقفلت', c.fmtDate(r.Closed_At, true)], ['قفلها', r.User || '—']],
      tabs: [
        { l: 'الملخص', h: () => table(['البند', 'التفاصيل', ['القيمة']], c.periodRows(s).map(z => [z.l, z.d, z.c ? { h: '<span class="o-red">' + E(z.v) + '</span>' } : z.v]), ['صافي الربح', '', c.fmt(s.netProfit)]) },
        { l: 'الأصناف', h: () => table(['الصنف', ['مشتريات'], ['مبيعات'], ['هالك'], ['قيمة الشراء'], ['قيمة البيع']], c.periodMats(s)) }, P.length ? { l: 'الشركاء والقروض', h: () => table(['الاسم', ['الرصيد']], P.map(([k, v]) => [k, c.partnerText(v)])) } : 0
      ]
    }; }
  };
  A('periods', { name: 'الفترات المقفلة', model: 'period', icon: 'fa-lock', views: DOC, type: 'kanban', noPeriod: true, graph: ['Cut'], ms: 'Net', print: (c, L) => L.forEach(p => c.printPeriod(p)), empty: 'مفيش فترات مقفلة', hint: 'إقفال فترة من الإعدادات بيحفظ ملخصها هنا',
    kpis: x => [kp(x, 'فترات مقفلة', String(rows().length)), kp(x, 'مبيعاتها', S('Sales')), kp(x, 'مشترياتها', S('Buys')), kp(x, 'صافي ربحها', S('Net'), { c: pm(S('Net')) })] });

  /* ===================== كروت لشاشات كانت قايمة بس ===================== */
  up('journal', { views: ALL, type: 'list', graph: ['Date:month', 'Kind'], ms: 'Amount', btns: [Object.assign(N('ميزان المراجعة', 'fa-scale-balanced', x => x.openLedgerReport()), { m: 'الميزان' })], empty: 'مفيش قيود في الفترة دي', hint: 'القيود بتتعمل لوحدها من الفواتير والسندات والمصروفات وباقي العمليات',
    cards: { path: [], by: ['', 'Kind', 'Date:month'], main: 'Amount', n: 'قيد', one: 'كل قيد' }, kpis: x => [kp(x, 'عدد القيود', String(rows().length)), kp(x, 'إجمالي الحركة', S('Amount'))] });
  M.je.views = ALL;
  const jeIc = { 'فاتورة': 'fa-file-invoice', 'سند': 'fa-money-bill-transfer', 'مصروف': 'fa-receipt', 'سلفة': 'fa-hand-holding-hand', 'عمال': 'fa-helmet-safety', 'شركاء': 'fa-handshake', 'مخزون': 'fa-dolly', 'فرز': 'fa-filter', 'استخلاص': 'fa-flask' };
  M.je.card = (r, c) => { const k = M.je.fields.Kind.v(r); return { t: r.desc, av: 1, avi: jeIc[k] || 'fa-book', s: c.fmtDate(r.day), lines: r.lines.map(l => { const t = (l[1] > 0 ? 'من ح/ ' : 'إلى ح/ ') + c.ledAccInfo(l[0]).name; return r.lines.filter(z => z[1] > 0 === l[1] > 0).length === 1 ? t : [t, c.fmt(Math.abs(l[1]))]; }), b: [[k, 'n']], v: egp(c, r.amt) }; };

  const sideT = (L, x) => x.ledSide(x.round(L.reduce((s, z) => s + z.r.v, 0)));
  Object.assign(M.jl.fields.Bal, { s: (v, r, c) => c.ledSide(v), tot: sideT });
  M.jl.fields.Group.ord = (s, r, c) => c.ledOrder.indexOf(s);
  M.jl.card = (r, c) => ({ t: r.acc.name, av: 1, avi: r.v > 0 ? 'fa-plus' : 'fa-minus', avc: r.v > 0 ? '#1d63c4' : '#b45309', s: r.desc + ' · ' + c.fmtDate(r.day), b: [[r.v > 0 ? 'مدين' : 'دائن', r.v > 0 ? 'b' : 'o']], v: c.fmt(Math.abs(r.v)) });
  M.jl.form = (r, c, x) => M.je.form(r.j, c, x);
  M.jl.filters = [[{ id: 'dr', l: 'مدين', f: r => r.v > 0 }, { id: 'cr', l: 'دائن', f: r => r.v < 0 }]];
  up('trial', { name: 'سطور القيود', icon: 'fa-table-list', views: ALL, type: 'pivot', graph: ['Group'], ms: 'Dr', chips: ['dr', 'cr'], empty: 'مفيش قيود', hint: 'كل سطر في كل قيد، تقدر تجمّعه بالحساب أو بالشهر أو بالنوع',
    cards: { path: ['Group', 'Acc'], by: ['Group', 'Acc', 'Type', 'Date:month', ''], main: 'Bal', m: ['Dr', 'Cr'], once: 1, n: 'سطر', one: 'كل سطر' }, kpis: x => [kp(x, 'مجموع المدين', S('Dr')), kp(x, 'مجموع الدائن', S('Cr'))] });

  M.att.card = (r, c) => ({ t: M.att.fields.Worker.v(r, c), av: String(M.att.fields.Worker.v(r, c)).slice(0, 1), s: c.fmtDate(r.Date) + ' · ' + (r.User || ''), b: [M.att.fields.Status.map[r.Status]] });
  up('attendance', { views: ['pivot', 'kanban', 'list', 'calendar', 'graph'], type: 'pivot', chips: ['t:حاضر', 't:نصف يوم', 't:غائب'],
    cards: { path: ['Worker'], by: ['Worker', 'Status', 'Date:month', ''], main: 'Days', n: 'يوم متسجل', one: 'كل يوم', vl: () => 'أيام', x: (n, g) => { const c = s => n.rows.filter(z => z.r.Status === s).length; return g === 'Status' ? [] : c('حاضر') === n.rows.length ? ['حاضر كل الأيام'] : [['حاضر', c('حاضر'), 'o-green'], ['نصف يوم', c('نصف يوم'), 'o-orange'], ['غائب', c('غائب'), 'o-red']].filter(l => l[1]).map(l => [l[0], l[1] + ' يوم', l[2]]); } },
    kpis: x => [kp(x, 'أيام الحضور', S('Days'), { c: 'o-green' }), kp(x, 'غياب', String(count(r => r.Status === 'غائب')), { c: count(r => r.Status === 'غائب') ? 'o-red' : '' }), kp(x, 'أنصاف أيام', String(count(r => r.Status === 'نصف يوم'))), kp(x, 'عمال', String(new Set(rows().map(z => z.co + z.r.Worker_ID)).size))] });

  /* المصروفات: كارت لكل بند (أو مخزن أو شهر) لما تختاره من «الكروت حسب» */
  DO.actions.expenses.cards = { path: [], by: ['', 'Cat', 'Wh', 'Src', 'Date:month'], main: 'Amount', share: 1, sub: g => g === 'Cat' ? 'Desc' : 'Cat', max: 4, n: 'مصروف', one: 'كل مصروف', ic: (n, g) => g === 'Wh' ? { i: 'fa-warehouse' } : g === 'Src' ? { i: 'fa-vault' } : {} };

  /* السلف والرواتب: كل نوع لوحده، لأن جمعهم على بعض ملوش معنى */
  const WTY = [['سلفة', 'سلف'], ['راتب', 'رواتب'], ['حافز', 'حوافز'], ['خصم', 'خصومات']], wsum = (L, t) => DO.sum(M.wtx.fields.Amount, L.filter(z => z.r.Type === t));
  Object.assign(DO.actions.workertx, {
    cards: { path: [], by: ['', 'Worker', 'Type', 'Date:month'], n: 'حركة', one: 'كل حركة', x: (n, g, x) => WTY.map(([t, l]) => [l, wsum(n.rows, t)]).filter(z => z[1]).map(([l, v]) => [l, x.fmt(v), 'o-b']) },
    kpis: x => WTY.map(([t, l]) => kp(x, l, wsum(rows(), t), { run: flt(x, 't:' + t) }))
  });

  const mname = (r, c) => (c.materialById(r.Material_ID) || {}).Name || '؟';
  M.price.views = ['list', 'kanban'];
  const plines = (r, c, last) => { const u = c.unitOf(r.Material_ID), p = v => c.num(v) ? c.fmt(c.kgU(u) ? c.rnd(c.num(v) * 1000, 2) : v) : '—'; return [['شراء', 'Buy_Price', 'o-green'], ['بيع', 'Sell_Price', 'o-blue']].map(([l, k, cl]) => [last + l + (c.kgU(u) ? ' الطن' : ''), p(r[k]), cl]); };
  M.price.card = (r, c) => ({ t: mname(r, c), av: nm(mname(r, c)).slice(0, 1), s: c.fmtDate(r.Date, true) + ' · ' + (r.User || ''), lines: plines(r, c, '') });
  up('prices', { views: ['list', 'kanban', 'calendar', 'pivot', 'graph'],
    cards: { path: [], by: ['', 'Material', 'User', 'Date:month'], n: 'تغيير', one: 'كل تغيير', x: (n, g) => { const at = z => new Date(z.r.Date).getTime(), z = n.rows.reduce((a, b) => at(b) >= at(a) ? b : a); return g === 'Material' ? plines(z.r, z.c, 'آخر ') : []; } },
    kpis: x => [kp(x, 'تغييرات الأسعار', String(rows().length)), kp(x, 'أصناف سعرها اتغير', String(new Set(rows().map(z => z.co + z.r.Material_ID)).size))],
    graph: ['Material'], ms: '__n', pivot: { r: ['Material'], c: ['Date:month'], m: ['__n'] }, empty: 'مفيش تغييرات أسعار في الفترة دي', hint: 'أي تغيير في سعر شراء أو بيع بيتسجل هنا بتاريخه ومين غيّره', open: (r, x, co) => x.pushRec('materials', r.Material_ID, co) });
})();
