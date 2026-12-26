/* الكشوف المحاسبية (ميزان المراجعة، قائمة الدخل، التدفقات، الميزانية، رأس المال، الشركاء) بأسلوب باقي الشاشات:
 * كارت لكل قسم جواه بنوده، والضغطة على البند بتفتح تفاصيله، ومعاهم قايمة ورسم وجدول محوري وكشف للطباعة.
 * سطر الكشف: { id, sec القسم, l البيان, v المبلغ, go(x, co) اللي بيتفتح منه }. الحسابات في ledger.js و capital.js و partners.js */
(function () {
  const { F, N, S, T, A, kp, by, egp, sum, seeAll, admin, DOC } = DO.repKit, M = DO.models;
  const TY = { A: 'أصول', L: 'خصوم', Q: 'حقوق ملكية', R: 'إيرادات', X: 'مصروفات' };
  const red = v => v < -0.009 ? 'o-red' : '', pm = v => v < -0.009 ? 'o-red' : 'o-green';
  /* رقم من كل الشركات المعروضة، والشركات اللي فيها مشكلة */
  const all = (x, f) => DO.last.cos.filter(seeAll).reduce((s, c) => s + (f(c) || 0), 0), bad = (D, f) => D.cos.filter(c => seeAll(c) && f(c));
  const names = (D, l, t) => l.map(c => t(c) + (D.multi ? ' (' + c.company.name + ')' : '')).join('، ');
  const acc = (key, name) => (x, co) => x.pushAct('ledacc', { acc: key, co: co || x.company.id, title: name });
  const grps = (title, ...g) => (x, co) => x.pushAct('ledtb', { title, cg: '', fv: g.map(z => by('Group', z)) });

  /* ---------- كشف من أقسام ---------- */
  const stmt = (id, o) => {
    const ic = o.ic || {};
    M[id] = Object.assign({
      name: o.name, show: seeAll, key: r => r.id, title: r => r.l, search: r => [r.l, r.sec],
      fields: { Sec: F('text', 'القسم', r => r.sec, { g: 1, ord: s => o.secs.indexOf(s) }), Name: F('text', 'البيان', r => r.l, { g: 1, cls: 'o-b', ord: (s, r) => r.i }), Val: F('money', 'المبلغ', r => r.v, { sum: 1, zero: 1, cls: r => red(r.v) }) },
      list: ['Name', 'Val'], pivot: { r: ['Sec', 'Name'], c: [], m: ['Val'] },
      card: (r, c) => ({ t: r.l, av: 1, avi: ic[r.sec] || 'fa-file-lines', s: r.sec, v: egp(c, r.v), vc: red(r.v) })
    }, o.m, { rows: c => o.m.rows(c).map((r, i) => Object.assign(r, { i })) });
    A(id, Object.assign({ name: o.name, model: id, icon: 'fa-scale-balanced', views: DOC, type: 'kanban', lgrp: ['Sec'], openAll: 1, can: r => !!r.go, open: (r, x, co) => r.go(x, co), graph: ['Name'], ms: 'Val',
      cards: Object.assign({ path: ['Sec'], by: ['Sec', ''], main: 'Val', sub: 'Name', max: 20, one: 'كل بند', n: 'بند', still: 1, ic: n => ({ i: ic[n.l] }) }, o.cards) }, o.a));
  };

  /* ===================== الميزان ===================== */
  const LTABS = [['ledtb', 'ميزان المراجعة'], ['ledpl', 'قائمة الدخل'], ['ledcf', 'التدفقات النقدية'], ['ledbs', 'الميزانية'], ['ledrc', 'المطابقة', x => x.sumCos(c => c.ledReconBad.length)]];
  const GI = { 'الخزائن': 'fa-vault', 'العُهد والسلف': 'fa-user-tie', 'العملاء والموردين': 'fa-users', 'الشيكات': 'fa-money-check', 'المخزون': 'fa-boxes-stacked', 'الأصول الثابتة': 'fa-truck-pickup', 'حسابات العمال': 'fa-helmet-safety', 'القروض': 'fa-hand-holding-dollar', 'حسابات الشركاء الجارية': 'fa-handshake', 'حقوق الملكية': 'fa-building-columns', 'الإيرادات': 'fa-arrow-trend-up', 'التكاليف': 'fa-cart-flatbed', 'المصروفات': 'fa-receipt', 'أخرى': 'fa-ellipsis' };
  const side = { s: (v, r, c) => c.ledSide(v) }, sideT = k => ({ sum: 1, s: side.s, tot: (rows, x) => x.ledSide(x.round(sum(rows, k))) });
  const keys = (x, rows, k) => x.vwNarrow ? rows.map(r => r[k]) : null;
  M.ledtb = {
    name: 'ميزان المراجعة', period: 1, show: seeAll, rows: c => c.ledGroups.flatMap(g => g.rows), key: r => r.key, title: r => r.name, search: r => [r.name, r.group, TY[r.type]],
    fields: {
      Acc: F('text', 'الحساب', r => r.name, { g: 1, cls: 'o-b' }), Group: F('text', 'المجموعة', r => r.group, { g: 1, ord: (s, r, c) => c.ledOrder.indexOf(s) }), Type: F('text', 'نوع الحساب', r => TY[r.type], { g: 1 }),
      Open: F('money', 'أول الفترة', r => r.open, Object.assign({ show: c => !!c.ledFrom }, sideT('open'))), Dr: F('money', 'مدين', r => r.dr, { sum: 1 }), Cr: F('money', 'دائن', r => r.cr, { sum: 1 }), Bal: F('money', 'الرصيد', r => r.bal, sideT('bal'))
    },
    list: ['Acc', 'Open', 'Dr', 'Cr', 'Bal'], pivot: { r: ['Type', 'Group', 'Acc'], c: [], m: ['Dr', 'Cr', 'Bal'] },
    card: (r, c) => ({ t: r.name, av: 1, avi: GI[r.group], s: r.group, lines: [r.open ? ['أول الفترة', c.ledSide(r.open)] : 0, r.dr ? ['مدين', c.fmt(r.dr)] : 0, r.cr ? ['دائن', c.fmt(r.cr)] : 0], vl: 'الرصيد', v: c.ledSide(r.bal) })
  };
  A('ledtb', { name: 'ميزان المراجعة', model: 'ledtb', icon: 'fa-scale-balanced', views: DOC, type: 'list', tabs: LTABS, lgrp: ['Group'], graph: ['Group'], ms: 'Dr', foot: 'الإجمالي', open: (r, x, co) => acc(r.key, r.name)(x, co), print: (c, rows, x) => c.printLed('tb', keys(x, rows, 'key')), xls: (x, rows) => x.exportLed('tb', keys(x, rows, 'key')), empty: 'مفيش قيود في الفترة دي',
    cards: { path: ['Group'], by: ['Group', 'Type', ''], main: 'Bal', m: ['Dr', 'Cr'], once: 1, sub: 'Acc', max: 5, one: 'كل حساب', n: 'حساب', ic: (n, g) => ({ i: g === 'Group' ? GI[n.l] : 'fa-layer-group' }) },
    alert: (x, D) => { const b = bad(D, c => !c.ledOk); return b.length ? { c: 'r', cls: 'lg-status bad', t: 'الميزان مش متوازن — فرق ' + names(D, b, c => c.fmt(Math.abs(c.ledTB.dr - c.ledTB.cr))) } : { c: 'g', cls: 'lg-status ok', t: 'الميزان متوازن: مجموع المدين = مجموع الدائن' }; },
    kpis: x => [kp(x, 'مجموع المدين', S('Dr')), kp(x, 'مجموع الدائن', S('Cr')), kp(x, 'حسابات عليها حركة أو رصيد', String(DO.last.rows.length))],
    note: 'مدين ودائن = حركة الفترة. الرصيد = لحد آخر يوم في الفترة. اضغط على أي مجموعة تفتح حساباتها، وعلى أي حساب تشوف قيوده.' });

  M.ledacc = {
    name: 'دفتر أستاذ', period: 1, show: seeAll, key: r => r.i, title: r => r.desc, search: r => [r.desc, r.day],
    rows: (c, v) => !v || !v.acc || (v.co && v.co !== c.company.id) ? [] : c.ledAccRows(v.acc).map((r, i) => Object.assign({ i }, r)),
    fields: {
      Date: F('date', 'التاريخ', r => r.day, { g: 1, s: (v, r, c) => v === '2000-01-01' ? 'افتتاحي' : c.fmtDate(v) }), Desc: F('text', 'البيان', r => r.desc, { cls: 'o-b' }),
      Dr: F('money', 'مدين', r => r.dr, { sum: 1 }), Cr: F('money', 'دائن', r => r.cr, { sum: 1 }), Bal: F('money', 'الرصيد', r => r.bal, { s: side.s, tot: (rows, x) => x.ledSide(rows.reduce((a, z) => z.r.i > a.r.i ? z : a).r.bal) })
    },
    list: ['Date', 'Desc', 'Dr', 'Cr', 'Bal'], pivot: { r: ['Date:month'], c: [], m: ['Dr', 'Cr'] }, filters: [[{ id: 'dr', l: 'مدين', f: r => r.dr > 0 }, { id: 'cr', l: 'دائن', f: r => r.cr > 0 }]],
    card: (r, c) => ({ t: r.desc, av: 1, avi: r.op ? 'fa-flag' : r.dr ? 'fa-plus' : 'fa-minus', avc: r.op ? '#475569' : r.dr ? '#1d63c4' : '#b45309', s: r.day === '2000-01-01' ? 'افتتاحي' : c.fmtDate(r.day), lines: r.op ? [] : [['الرصيد بعدها', c.ledSide(r.bal)]], b: [r.op ? 0 : [r.dr ? 'مدين' : 'دائن', r.dr ? 'b' : 'o']], v: r.op ? c.ledSide(r.bal) : c.fmt(r.dr || r.cr) })
  };
  const SORTS = { sort: 'S', ex: 'X' }, docOf = r => { const z = r.ref; return !z || !z.rec ? null : SORTS[z.type] ? ['sorts', SORTS[z.type] + (z.rec.Batch_ID || z.rec.ID)] : DO.ACT_OF[z.type] ? [DO.ACT_OF[z.type], z.rec.ID] : null; };
  A('ledacc', { name: 'دفتر أستاذ', model: 'ledacc', icon: 'fa-book', views: DOC, type: 'list', graph: ['Date:month'], ms: 'Dr', chips: ['dr', 'cr'], can: r => !!docOf(r), open: (r, x, co) => x.pushRec(...docOf(r), co), print: c => c.printLed('acc', c.vw.acc), xls: x => x.exportLed('acc', x.vw.acc), empty: 'مفيش قيود على الحساب ده في الفترة',
    kpis: x => { const L = DO.last.rows, end = L.length ? L.reduce((a, z) => z.r.i > a.r.i ? z : a) : null; return [kp(x, 'مدين', S('Dr')), kp(x, 'دائن', S('Cr')), end ? kp(x, 'الرصيد آخر الفترة', x.ledSide(end.r.bal)) : null]; } });

  stmt('ledpl', {
    name: 'قائمة الدخل', secs: ['الإيرادات', 'التكاليف والمصروفات'], ic: { 'الإيرادات': 'fa-arrow-trend-up', 'التكاليف والمصروفات': 'fa-arrow-trend-down' },
    m: { period: 1, rows: c => { const P = c.ledPL, row = sec => r => ({ id: r.key, sec, l: r.name, v: r.v, go: acc(r.key, r.name) }); return P.rev.map(row('الإيرادات')).concat(P.exp.map(row('التكاليف والمصروفات'))); } },
    a: { tabs: LTABS, foot: 'صافي الربح', print: c => c.printLed('pl'), xls: x => x.exportLed('pl'), empty: 'مفيش إيرادات ولا مصروفات في الفترة دي',
      kpis: x => { const n = all(x, c => c.ledPL.net); return [kp(x, 'الإيرادات', all(x, c => c.ledPL.revT)), kp(x, 'التكاليف والمصروفات', -all(x, c => c.ledPL.expT)), kp(x, 'مجمل الربح', all(x, c => c.ledPL.gross), { s: 'المبيعات − تكلفتها' }), kp(x, n >= 0 ? 'صافي الربح' : 'صافي الخسارة', Math.abs(n), { c: pm(n) })]; },
      alert: (x, D) => { const b = bad(D, c => Math.abs(c.ledPLCheck.diff) >= 1); return b.length ? { c: 'r', cls: 'lg-chk bad', t: 'فرق ' + names(D, b, c => c.fmt(c.ledPLCheck.diff) + ' عن تقرير الأرباح (' + c.fmt(c.ledPLCheck.app) + ')') } : { c: 'g', cls: 'lg-chk ok', t: 'نفس صافي الربح في تقرير الأرباح' }; } }
  });

  stmt('ledcf', {
    name: 'التدفقات النقدية', secs: ['أول الفترة', 'التشغيل', 'الاستثمار', 'التمويل'], ic: { 'أول الفترة': 'fa-flag', 'التشغيل': 'fa-gears', 'الاستثمار': 'fa-truck-pickup', 'التمويل': 'fa-handshake' },
    m: { period: 1, rows: c => { const C = c.ledCF, first = C.open || C.groups.length ? [{ id: 'open', sec: 'أول الفترة', l: 'النقدية أول الفترة', v: C.open }] : []; return first.concat(C.groups.flatMap(g => g.rows.map(([l, v], i) => ({ id: g.name + i, sec: g.name, l, v })))); } },
    cards: { vl: n => n.l === 'أول الفترة' ? '' : 'صافي ' + n.l },
    a: { tabs: LTABS, foot: 'النقدية آخر الفترة', print: c => c.printLed('cf'), xls: x => x.exportLed('cf'), empty: 'مفيش حركة على الخزن في الفترة دي',
      kpis: x => { const n = all(x, c => c.ledCF.net); return [kp(x, 'النقدية أول الفترة', all(x, c => c.ledCF.open)), kp(x, 'صافي التغير في النقدية', n, { c: pm(n) }), kp(x, 'النقدية آخر الفترة (كل الخزن)', all(x, c => c.ledCF.close))]; },
      alert: (x, D) => { const b = bad(D, c => !c.ledCF.ok); return b.length ? { c: 'r', cls: 'lg-chk bad', t: 'فيه فرق عن رصيد الخزن' + (D.multi ? ': ' + b.map(c => c.company.name).join('، ') : '') } : { c: 'g', cls: 'lg-chk ok', t: 'نفس رصيد الخزن في الميزان' }; } }
  });

  /* كل بند في الميزانية بيفتح حساباته في ميزان المراجعة */
  const BSG = { 'الخزائن': ['الخزائن'], 'العُهد مع الموظفين': ['العُهد والسلف'], 'العملاء (عليهم)': ['العملاء والموردين'], 'سلف العمال (عليهم)': ['حسابات العمال'], 'شيكات تحت التحصيل': ['الشيكات'], 'المخزون': ['المخزون'], 'الأصول الثابتة (بعد الإهلاك)': ['الأصول الثابتة'],
    'الموردين (لهم)': ['العملاء والموردين'], 'مستحقات العمال': ['حسابات العمال'], 'شيكات صادرة لسه ما اتصرفتش': ['الشيكات'], 'القروض': ['القروض'], 'صرف من جيبه (لموظفين)': ['العُهد والسلف'], 'رأس مال البداية (أرصدة افتتاحية)': ['حقوق الملكية'], 'حسابات الشركاء الجارية': ['حسابات الشركاء الجارية'], 'أرباح متراكمة': ['الإيرادات', 'التكاليف', 'المصروفات'], 'أرباح وزعت على الشركاء': ['حقوق الملكية'] };
  stmt('ledbs', {
    name: 'الميزانية', secs: ['الأصول (اللي عندنا)', 'الخصوم (اللي علينا)', 'حقوق الملكية'], ic: { 'الأصول (اللي عندنا)': 'fa-boxes-stacked', 'الخصوم (اللي علينا)': 'fa-file-invoice-dollar', 'حقوق الملكية': 'fa-building-columns' },
    m: { period: 1, rows: c => { const B = c.ledBS, row = sec => ([l, v], i) => ({ id: sec + i, sec, l, v, go: BSG[l] && grps(l, ...BSG[l]) }); return B.assets.map(row('الأصول (اللي عندنا)')).concat(B.liab.map(row('الخصوم (اللي علينا)')), B.equity.map(row('حقوق الملكية'))); } },
    cards: { vl: n => 'إجمالي ' + n.l.replace(/ \(.*/, '') },
    a: { tabs: LTABS, nofoot: 1, print: c => c.printLed('bs'), xls: x => x.exportLed('bs'), empty: 'مفيش أرصدة لحد اليوم ده', note: x => 'الأرصدة ' + x.ledPeriod('bs') + '. الأصول = الخصوم + حقوق الملكية.',
      kpis: x => [kp(x, 'إجمالي الأصول', all(x, c => c.ledBS.A)), kp(x, 'إجمالي الخصوم', all(x, c => c.ledBS.L)), kp(x, 'حقوق الملكية', all(x, c => c.ledBS.E))],
      alert: (x, D) => { const b = bad(D, c => Math.abs(c.ledBS.diff) >= 1); return b.length ? { c: 'r', cls: 'lg-chk bad', t: 'فرق ' + names(D, b, c => c.fmt(c.ledBS.diff)) } : { c: 'g', cls: 'lg-chk ok', t: 'الأصول = الخصوم + حقوق الملكية' }; } }
  });

  const RC = { 1: ['مطابق', 'g'], 0: ['فيه فرق', 'r'] };
  M.ledrc = {
    name: 'مطابقة الأرصدة', show: seeAll, rows: c => c.ledRecon, key: r => r.acc, title: r => r.name, search: r => [r.name], deco: r => r.ok ? '' : 'danger',
    fields: { Name: F('text', 'الحساب', r => r.name, { g: 1, cls: 'o-b' }), Book: F('money', 'في الميزان', r => r.book, { zero: 1 }), App: F('money', 'في البرنامج', r => r.app, { zero: 1 }), Diff: F('money', 'الفرق', r => r.ok ? 0 : r.diff, { sum: 1, cls: 'o-red' }), Ok: F('text', 'المطابقة', r => r.ok ? 1 : 0, { g: 1, map: RC }) },
    list: ['Name', 'Book', 'App', 'Diff', 'Ok'], pivot: { r: ['Ok', 'Name'], c: [], m: ['Diff'] }, filters: [[{ id: 'bad', l: 'فيه فرق', f: r => !r.ok }, { id: 'ok', l: 'مطابق', f: r => r.ok }]],
    card: (r, c) => ({ t: r.name, av: 1, avi: r.ok ? 'fa-check' : 'fa-triangle-exclamation', avc: r.ok ? '#15803d' : '#be123c', lines: [['في الميزان', c.fmt(r.book)], ['في البرنامج', c.fmt(r.app)]], b: [RC[r.ok ? 1 : 0]], vl: r.ok ? '' : 'الفرق', v: r.ok ? '' : c.fmt(r.diff), vc: 'o-red' })
  };
  A('ledrc', { name: 'مطابقة الأرصدة', model: 'ledrc', icon: 'fa-scale-balanced', views: ['kanban', 'list', 'sheet'], type: 'list', tabs: LTABS, noPeriod: true, chips: ['bad', 'ok'], open: (r, x, co) => acc(r.acc, r.name)(x, co), print: (c, rows, x) => c.printLed('rc', keys(x, rows, 'acc')), xls: (x, rows) => x.exportLed('rc', keys(x, rows, 'acc')), empty: 'مفيش أرصدة تتطابق',
    alert: (x, D) => { const n = D.cos.filter(seeAll).reduce((s, c) => s + c.ledReconBad.length, 0); return n ? { c: 'r', cls: 'lg-status bad', t: n + ' حساب رصيده في الميزان مختلف عن رصيده في البرنامج' } : { c: 'g', cls: 'lg-status ok', t: 'كل الحسابات مطابقة لأرصدة البرنامج' }; },
    note: 'المطابقة على أرصدة النهارده. الميزان بيتحسب من القيود، والبرنامج بيحسب كل رصيد بطريقته في شاشته. أي فرق معناه حركة ناقصة أو متسجلة غلط أو تكلفة محتاجة «إعادة حساب التكلفة».' });

  /* ===================== رأس المال ===================== */
  const PTABS = [['partnersrep', 'الشركاء والقروض'], ['position', 'مركز الشركة'], ['distrep', 'توزيع الأرباح'], ['capital', 'رأس المال']];
  const open = (a, o) => x => x.pushAct(a, o ? JSON.parse(JSON.stringify(o)) : null);
  const NOW = ['cashboxes', 'materials', 'assets', 'parties', 'holders', 'workers', 'partners', 'sorts', 'cheques'];
  const CS = ['المتوقع', 'الموجود فعلاً', 'حقوق الملكية متقسمة كده'], CV = { [CS[0]]: '= رأس المال المتوقع', [CS[1]]: '= حقوق الملكية الفعلية', [CS[2]]: 'حقوق الملكية' };
  const why = c => { const b = c.capital.exp.base; return ['رصيد افتتاحي لخزنة أو عميل أو مورد أو عامل أو مُقرض اتعدّل أو ناقص.', 'بضاعة مخزنها رصيدها بالسالب (البيع أكتر من الموجود).', 'إقفال فترة قبل التحديث ده.'].concat(b.auto ? ['بضاعة أول المدة أو أرصدة افتتاحية اتسجلت قبل التحديث ده (البرنامج مكانش بيحفظ قيمتها). لو متأكد من الأرصدة اعتمد البداية من الزرار فوق.'] : ['حركة اتسجلت أو اتعدلت بتاريخ ' + b.date + ' أو قبله بعد اعتماد البداية.']); };
  stmt('capital', {
    name: 'حركة رأس المال', secs: CS, ic: { [CS[0]]: 'fa-calculator', [CS[1]]: 'fa-vault', [CS[2]]: 'fa-chart-pie' },
    m: { rows: c => {
      const k = c.capital, r = c.capRows(), on = v => Math.abs(v) >= 0.01;
      return r.flow.map(([l, v], i) => ({ id: 'f' + i, sec: CS[0], l, v, go: i > 1 ? open('partnertx') : null })).filter((z, i) => i < 2 || on(z.v))
        .concat(r.now.map(([l, v], i) => ({ id: 'n' + i, sec: CS[1], l, v, go: open(NOW[i], NOW[i] === 'cheques' ? { flt: { pend: true } } : null) })).filter((z, i) => i < 2 || on(z.v)),
          [{ id: 'p0', sec: CS[2], l: 'أرصدة الشركاء الجارية (أرباح موزعة وإيداعات ومسحوبات)', v: k.partnersBal, go: open('partners') }, { id: 'p1', sec: CS[2], l: 'رأس المال والأرباح اللي ما اتوزعتش', v: k.retained }]);
    } },
    cards: { vl: n => CV[n.l] },
    a: { icon: 'fa-building-columns', tabs: PTABS, noPeriod: true, nofoot: 1, print: c => c.printCapReport(), xls: x => x.exportCapReport(), btns: [N('اعتماد الأرصدة الحالية كبداية', 'fa-stamp', x => x.certifyEquity(), admin)],
      kpis: x => { const d = all(x, c => c.capital.diff); return [kp(x, 'رأس المال المتوقع', all(x, c => c.capital.exp.value)), kp(x, 'الموجود فعلاً', all(x, c => c.capital.now.total)), kp(x, 'الفرق', x.capSign(d), { c: Math.abs(d) < 1 ? 'o-green' : 'o-orange' })]; },
      alert: (x, D) => D.cos.filter(seeAll).map(c => { const d = c.capital.diff, ok = Math.abs(d) < 1; return { c: ok ? 'g' : 'a', t: (D.multi ? c.company.name + ': ' : '') + (ok ? 'الحسابات متطابقة ✓' : 'فيه فرق مش متفسّر: ' + c.capSign(d)), s: ok ? 'رأس المال المتوقع من الأرباح وحركات الشركاء = الموجود فعلاً من الأصول والالتزامات' : d > 0 ? 'الموجود فعلاً أكتر من المتوقع' : 'الموجود فعلاً أقل من المتوقع', h: ok ? '' : '<details class="o-why"><summary>أسباب الفرق المحتملة</summary><ul>' + why(c).map(t => '<li>' + DO.esc(t) + '</li>').join('') + '</ul></details>' }; }),
      note: x => { const b = x.capital.exp.base; return b.auto ? 'بداية المراجعة: الأرصدة الافتتاحية.' : 'بداية المراجعة: نهاية ' + b.date + (b.closed ? ' (إقفال فترة)' : b.by ? ' — اعتمدها ' + b.by : '') + '.'; } }
  });

  /* ===================== الشركاء ===================== */
  const PK = { 'شريك': ['شريك', 'v'], 'مُقرض': ['قرض', 'o'] };
  const sm = (l, k, o) => F('money', l, r => r.s[k], Object.assign({ sum: 1 }, o || {}));
  M.partnersrep = {
    name: 'الشركاء والقروض', show: seeAll, rows: c => memo('do:partrep', c.data, () => c.partners.map(p => ({ id: p.ID, p, s: c.partnerSummary(p.ID), worth: p.Kind === 'شريك' ? c.round(c.partnerWorth(p)) : 0 }))), key: r => r.id, title: r => r.p.Name, search: r => [r.p.Name, r.p.Kind, r.p.Phone],
    fields: {
      Name: F('text', 'الاسم', r => r.p.Name, { g: 1, cls: 'o-b' }), Kind: F('text', 'النوع', r => r.p.Kind, { g: 1, map: PK }), Share: F('pct', 'النسبة', (r, c) => c.num(r.p.Share) || ''), Open: sm('رصيد سابق', 'opening'), Dep: sm('إيداعات', 'deposits'), Paid: sm('دفع عن الشركة', 'paidFor'), Prof: sm('أرباح', 'profits'), Wd: sm('سحب نقدي', 'withdrawals'), Coll: sm('تحصيل لحسابه', 'collected'), Goods: sm('بضاعة', 'goods'),
      Bal: F('money', 'الرصيد', r => r.s.balance, { sum: 1, s: (v, r, c) => c.partnerText(v), cls: r => 'o-b ' + red(r.s.balance), tot: (rows, x) => x.partnerText(rows.reduce((a, z) => a + z.r.s.balance, 0)) }), Worth: F('money', 'نصيبه من قيمة المشروع', r => r.worth, { sum: 1 })
    },
    list: ['Name', 'Kind', 'Share', 'Open', 'Dep', 'Paid', 'Prof', 'Wd', 'Coll', 'Goods', 'Bal', 'Worth'], pivot: { r: ['Kind', 'Name'], c: [], m: ['Dep', 'Prof', 'Wd', 'Bal'] }, filters: [[{ id: 'pr', l: 'شركاء', f: r => r.p.Kind === 'شريك' }, { id: 'ln', l: 'قروض', f: r => r.p.Kind !== 'شريك' }]],
    card: (r, c) => ({ t: r.p.Name, av: String(r.p.Name).slice(0, 1), s: r.p.Kind === 'شريك' ? 'نسبته ' + c.fmt(r.p.Share) + '%' : 'مُقرض', lines: [['رصيد سابق', 'opening'], ['إيداعات', 'deposits'], ['دفع عن الشركة', 'paidFor'], ['أرباح', 'profits'], ['سحب نقدي', 'withdrawals'], ['تحصيل لحسابه', 'collected'], ['بضاعة سحبها', 'goods']].filter(([l, k]) => Math.abs(r.s[k]) > 0.009).map(([l, k], i, L) => L.length === 1 && Math.abs(Math.abs(r.s[k]) - Math.abs(r.s.balance)) < 0.01 ? l + ' بس' : [l, c.fmt(r.s[k]), red(r.s[k])]).concat(r.worth ? [['نصيبه من قيمة المشروع', c.fmt(r.worth), 'o-b']] : []), vl: 'رصيده', v: c.partnerText(r.s.balance), vc: red(r.s.balance) }),
    acts: [{ id: 'led', l: 'كشف حساب', s: 'كشف', i: 'fa-file-lines', q: 1, run: (r, x) => x.openLedger('partner', r.id) }, { id: 'tx', l: 'حركاته', i: 'fa-list', q: 1, nav: 1, run: (r, x) => x.pushAct('partnertx', { fv: [by('Partner', r.p.Name)], all: 1 }) }]
  };
  A('partnersrep', { name: 'تقرير الشركاء', model: 'partnersrep', icon: 'fa-handshake', views: DOC, type: 'list', tabs: PTABS, noPeriod: true, graph: ['Name'], ms: 'Bal', chips: ['pr', 'ln'], open: (r, x, co) => x.pushRec('partners', r.id, co), print: c => c.printPartnersReport(), empty: 'لا يوجد شركاء أو قروض مسجلة',
    kpis: x => { const n = all(x, c => c.companyPosition.net); return [kp(x, 'صافي قيمة المشروع', n, { c: red(n), run: () => x.vwSeg('position') }), kp(x, 'أرباح لم توزع بعد', all(x, c => c.undistributed), { s: DO.last.multi ? '' : 'من ' + x.undistributedFrom, run: () => x.vwSeg('distrep') }), kp(x, 'القروض', all(x, c => c.companyPosition.loans))]; } });

  const PS = ['الأصول (ما تملكه الشركة)', 'الالتزامات (ما على الشركة)'];
  stmt('position', {
    name: 'مركز الشركة', secs: PS, ic: { [PS[0]]: 'fa-boxes-stacked', [PS[1]]: 'fa-file-invoice-dollar' },
    m: { rows: c => { const P = c.companyPosition, r = (id, s, l, v, go) => ({ id, sec: PS[s], l, v, go }); return [r('a0', 0, 'النقدية', P.cash, open('cashboxes')), r('a1', 0, 'البضاعة بالتكلفة', P.stock, open('materials')), r('a2', 0, 'على العملاء', P.receivable, open('parties', { flt: { debt: true } })), r('a3', 0, 'سلف وعهد وسلف عمال', P.advances + P.workerLoans, open('holders')),
      r('l0', 1, 'للموردين', -P.payable, open('parties', { flt: { credit: true } })), r('l1', 1, 'القروض', -P.loans, open('partners')), r('l2', 1, 'مستحقات العمال', -P.workersDue, open('workers'))].filter(z => Math.abs(z.v) > 0.009); } },
    cards: { vl: n => n.l === PS[0] ? 'إجمالي الأصول' : 'إجمالي الالتزامات' },
    a: { icon: 'fa-building', tabs: PTABS, noPeriod: true, foot: 'صافي قيمة المشروع', print: c => c.printPosition(), empty: 'مفيش أرصدة لسه',
      kpis: x => { const n = all(x, c => c.companyPosition.net); return [kp(x, 'إجمالي الأصول', all(x, c => c.companyPosition.assets)), kp(x, 'إجمالي الالتزامات', all(x, c => c.companyPosition.liabilities)), kp(x, 'صافي قيمة المشروع', n, { c: pm(n) })]; } }
  });

  /* ---------- توزيع الأرباح: سطر لكل شريك في كل توزيعة ---------- */
  const span = b => b.from + ' ← ' + b.to;
  M.distrep = {
    name: 'توزيع الأرباح', show: seeAll, rows: c => c.distTotals.batches.flatMap(b => b.rows.map(r => Object.assign({ id: b.id + ':' + r.pid, b }, r))), key: r => r.id, title: r => r.name + ' — ' + span(r.b), search: r => [r.name, r.b.notes, r.b.from, r.b.to],
    fields: {
      Batch: F('text', 'التوزيعة', r => span(r.b), { g: 1, cls: 'o-b', ord: (s, r) => -Number(String(r.b.to).replace(/-/g, '')) }), To: F('date', 'لحد يوم', r => r.b.to, { g: 1, nolist: 1 }), Name: F('text', 'الشريك', r => r.name, { g: 1 }), Share: F('pct', 'النسبة', r => r.share), Val: F('money', 'نصيبه', r => r.amount, { sum: 1, cls: r => 'o-b ' + red(r.amount) }),
      Profit: F('money', 'ربح الفترة', r => r.b.profit), Now: F('text', 'ملاحظات', (r, c) => [r.b.notes, r.b.changed ? 'الربح اتغير بعد التوزيع: ' + c.fmt(r.b.now) : ''].filter(Boolean).join(' — ')), User: F('user', 'وزّعها', r => r.b.user, { g: 1 })
    },
    list: ['Batch', 'Name', 'Share', 'Val', 'Profit', 'Now', 'User'], pivot: { r: ['Batch'], c: ['Name'], m: ['Val'] }, filters: [[{ id: 'chg', l: 'اتعدلت بعد التوزيع', f: r => !!r.b.changed }]],
    card: (r, c) => ({ t: r.name, av: String(r.name).slice(0, 1), s: span(r.b), lines: [['النسبة', c.fmt(r.share) + '%'], ['ربح الفترة', c.fmt(r.b.profit)]], vl: 'نصيبه', v: egp(c, r.amount), vc: red(r.amount) })
  };
  const part = (n, x) => { const z = n.rows[0]; return z.c.distTotals.parts.find(p => String(p.id) === String(z.r.pid)); };
  A('distrep', { name: 'توزيع الأرباح', model: 'distrep', icon: 'fa-hand-holding-dollar', views: DOC, type: 'kanban', tabs: PTABS, noPeriod: true, noform: 1, graph: ['Batch', 'Name'], ms: 'Val', print: c => c.printDistReport(), xls: x => x.exportDistReport(), btns: [N('توزيع الأرباح', 'fa-hand-holding-dollar', x => x.openDistribute(), admin), N('واتساب', 'fa-brands fa-whatsapp', x => x.waDistReport())], empty: 'لم يتم توزيع أرباح بعد', hint: 'التوزيع بيقسم صافي ربح الفترة على الشركاء حسب نسبهم',
    cards: { path: ['Batch'], by: ['Batch', 'Name', 'To:year'], main: 'Val', sub: g => g === 'Name' ? 'Batch' : 'Name', max: 12, still: 1, n: 'شريك', ic: (n, g) => g === 'Batch' ? { i: 'fa-calendar-check', c: '#4338ca' } : {}, vl: (n, g) => g === 'Batch' ? (n.rows[0].r.b.profit < 0 ? 'الخسارة' : 'الربح') : g === 'Name' ? 'إجمالي أرباحه' : 'اتوزع',
      s: (n, x, g) => { const b = n.rows[0].r.b; return g === 'Batch' ? 'اتوزعت ' + x.fmtDate(b.date) + (b.user ? ' · ' + b.user : '') : g === 'Name' ? 'نسبته ' + x.fmt(n.rows[0].r.share) + '%' : new Set(n.rows.map(z => z.r.b.id)).size + ' توزيعة'; },
      x: (n, g, x) => { const b = n.rows[0].r.b, p = g === 'Name' && part(n, x); return g === 'Batch' ? [b.notes || 0, b.changed ? 'تنبيه: الحركات اتعدلت بعد التوزيع — الربح المحسوب دلوقتي ' + x.fmt(b.now) + ' (فرق ' + x.fmt(b.changed) + '). لو عايز تصلحه امسح التوزيع وأعده.' : 0].filter(Boolean) : p ? [['سحب نقدي', x.fmt(p.withdrawals)], ['بضاعة', x.fmt(p.goods)], ['رصيده دلوقتي', x.partnerText(p.balance), red(p.balance)]] : []; },
      b: (n, x, g) => g === 'Batch' && n.rows[0].r.b.changed ? [['اتعدلت بعد التوزيع', 'o']] : [], q: [{ l: 'حذف التوزيع', i: 'fa-trash', show: (g, x, n) => g === 'Batch' && x.isAdmin && n.rows[0].co === x.company.id && n.rows[0].r.b.last, run: (x, n) => x.deleteDistribution(n.rows[0].r.b) }] },
    kpis: x => [kp(x, 'إجمالي الموزع', all(x, c => c.distTotals.total)), kp(x, 'عدد التوزيعات', String(all(x, c => c.distTotals.count))), DO.last.multi ? null : kp(x, 'آخر توزيع حتى', x.lastDistributed || '—'), kp(x, 'لم يوزع بعد', all(x, c => c.distTotals.undProfit), { c: red(all(x, c => c.distTotals.undProfit)) })],
    alert: (x, D) => D.cos.filter(c => seeAll(c) && c.distTotals.und && c.distTotals.undProfit).map(c => { const t = c.distTotals, mine = c.company.id === x.company.id; return { c: 'b', i: 'fa-hourglass-half', t: (D.multi ? c.company.name + ': ' : '') + 'أرباح لم توزع بعد من ' + c.undistributedFrom + ' إلى ' + c.today() + ': ' + c.capSign(t.undProfit),
      s: t.parts.filter(p => p.share > 0).map(p => 'نصيب ' + p.name + ' (' + c.fmt(p.share) + '%) ' + c.capSign(c.round(t.undProfit * p.share / 100))).join(' · '), h: '<details class="o-why"><summary>الربح ده جه منين</summary><ul class="o-kv">' + c.distBreakdown(t.und).filter(z => z[1]).map(([l, v]) => '<li><span>' + DO.esc(l) + '</span><b class="' + red(v) + '">' + DO.esc(c.capSign(v)) + '</b></li>').join('') + '</ul></details>', b: mine && x.isAdmin ? { l: 'توزيع الآن', run: () => x.openDistribute() } : null }; }) });
})();
