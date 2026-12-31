/* التطبيقات والقوايم والشاشات بأسلوب Odoo.
 * DO.actions: كل شاشة = موديل + فلتر + أزرار «جديد» والأدوات. DO.apps: التطبيقات اللي في شاشة البداية وقوايمها.
 * وتحتهم التنقل: شاشة التطبيقات، شريط المسار، البحث السريع (Ctrl+K)، الاختصارات، وزرار الرجوع. */
(function () {
  const BUY = 'شراء', SELL = 'بيع';
  const A = (id, o) => { DO.actions[id] = Object.assign({ id }, o); };
  const admin = x => x.isAdmin, seeAll = x => x.seeAll, write = x => x.canWrite, full = x => !x.limited;
  /* الشاشة مفتوحة من صفحة عميل أو صنف: «جديد» يبدأ بيه */
  const face = DO.face = (v, f) => { const z = v && v.fv.find(t => t.f === f); return z ? z.v : ''; };
  const all = (x, f) => x.vwCos().every(f);
  /* مجموع حقل على السجلات المعروضة */
  const S = (k, f) => { const L = DO.last; return DO.sum(L.M.fields[k], f ? L.rows.filter(z => f(z.r, z.c)) : L.rows); };
  const kp = (x, l, v, o) => Object.assign({ l, v: typeof v === 'number' ? x.fmt(x.round(v)) : v }, o || {});
  const flt = (x, id) => () => x.vwFlt(id);
  const newInv = t => (x, v) => {
    const m = face(v, 'Items'), mat = m ? x.materials.find(z => z.Name === m) : null, p = face(v, 'Party');
    x.openTxModal(t, mat || undefined);
    if (p && x.invModal.show && !x.invForm.Party) x.invForm.Party = p;
  };
  const pay = t => x => x.openPaymentModal(t, face(x.vw, 'Party'));
  const N = (l, i, run, show) => ({ l, i, run, show });

  /* ===================== الشاشات ===================== */
  const invKpis = (type, sign) => x => [
    kp(x, type === BUY ? 'إجمالي المشتريات' : 'إجمالي المبيعات', S('Total')), kp(x, type === BUY ? 'اتدفع' : 'اتحصّل', S('Paid'), { c: 'o-green' }), kp(x, 'لسه باقي', S('Rest'), { c: S('Rest') > 0.009 ? 'o-red' : '', run: flt(x, 'due') }),
    sign && all(x, seeAll) ? kp(x, 'مجمل الربح', S('Profit'), { c: S('Profit') < 0 ? 'o-red' : 'o-green' }) : null
  ];
  A('sales', { name: 'فواتير البيع', model: 'inv', app: 'sales', icon: 'fa-file-invoice-dollar', tab: 'moves', dom: r => r.Type === SELL, hide: ['Type', 'buy', 'sell'], list: ['Date', 'Party', 'Items', 'Qty', 'Wh', 'Total', 'Paid', 'Rest', 'State', 'User'], graph: ['Date:month'], pivot: { r: ['Party'], c: ['Date:month'], m: ['Total', 'Profit'] }, create: newInv(SELL), kpis: invKpis(SELL, true),
    empty: 'مفيش فواتير بيع', hint: 'سجّل أول فاتورة بيع، والمخزون وحساب العميل هيتحدثوا لوحدهم' });
  A('purchases', { name: 'فواتير الشراء', model: 'inv', app: 'purchase', icon: 'fa-truck-ramp-box', tab: 'moves', dom: r => r.Type === BUY, hide: ['Type', 'buy', 'sell', 'Cost', 'Profit', 'Margin'], list: ['Date', 'Party', 'Items', 'Qty', 'Wh', 'Total', 'Paid', 'Rest', 'State', 'User'], graph: ['Date:month'], create: newInv(BUY), kpis: invKpis(BUY),
    empty: 'مفيش فواتير شراء', hint: 'سجّل أول توريد بالميزان أو بالوزن الصافي', btns: [N('من الدفتر', 'fa-book-open', x => x.openBook(BUY), write)] });
  A('invoices', { name: 'كل الفواتير', model: 'inv', app: 'sales', icon: 'fa-right-left', tab: 'moves', graph: ['Date:month', 'Type'], pivot: { r: ['Party'], c: ['Type'], m: ['Total'] }, create: [N('فاتورة شراء', 'fa-truck-ramp-box', x => newInv(BUY)(x, x.vw)), N('فاتورة بيع', 'fa-file-invoice-dollar', x => newInv(SELL)(x, x.vw)), N('من الدفتر', 'fa-book-open', x => x.openBook())],
    kpis: x => [kp(x, 'مشتريات', S('Total', r => r.Type === BUY), { c: 'o-green', run: flt(x, 'buy') }), kp(x, 'مبيعات', S('Total', r => r.Type === SELL), { c: 'o-blue', run: flt(x, 'sell') }), kp(x, 'لسه باقي', S('Rest'), { c: 'o-red', run: flt(x, 'due') })],
    gear: [N('كل الحركات Excel (فواتير، مخزون، سندات، فرز)', 'fa-file-excel', x => { x.txFilter = 'all'; x.exportMoves(); }), N('كشف الخلطات', 'fa-scale-unbalanced', x => x.openSortReport(), x => x.seeAll && x.sortSources.length > 0)] });
  A('salesan', { name: 'تحليل المبيعات', model: 'line', app: 'sales', icon: 'fa-chart-column', tab: 'moves', dom: r => r.Type === SELL, hide: ['Type', 'buy', 'sell'], graph: ['Material'], pivot: { r: ['Material', 'Party'], c: ['Date:month'], m: ['Qty', 'Total', 'Profit'] }, ms: 'Total' });
  A('purchan', { name: 'تحليل المشتريات', model: 'line', app: 'purchase', icon: 'fa-chart-column', tab: 'moves', dom: r => r.Type === BUY, hide: ['Type', 'buy', 'sell', 'Cost', 'Profit'], graph: ['Material'], pivot: { r: ['Material', 'Party'], c: ['Date:month'], m: ['Qty', 'Total'] }, ms: 'Total' });

  A('materials', { name: 'الأصناف', model: 'mat', app: 'stock', icon: 'fa-boxes-stacked', tab: 'stock', create: x => x.openMaterialModal(), canNew: admin, graph: ['Cat'], ms: 'Qty',
    empty: 'مفيش أصناف', hint: 'ضيف الأصناف اللي بتشتغل فيها: حديد، نحاس، ألومنيوم…',
    kpis: x => [kp(x, 'أصناف', String(DO.last.rows.length)), all(x, seeAll) ? kp(x, 'قيمة المخزون', S('Value')) : null, kp(x, 'أقل من الحد الأدنى', String(DO.last.rows.filter(z => z.c.isLow(z.r)).length), { c: DO.last.rows.some(z => z.c.isLow(z.r)) ? 'o-red' : '', run: flt(x, 'low') })],
    btns: [N('نقل', 'fa-dolly', x => x.openMoveModal('نقل'), write), N('أسعار اليوم', 'fa-tags', x => x.openPriceBoard(), admin)],
    gear: [N('هالك', 'fa-dumpster-fire', x => x.openMoveModal('هالك'), write), N('جرد', 'fa-clipboard-check', x => x.openMoveModal('جرد'), admin), N('كشف جرد للطباعة', 'fa-clipboard-list', x => x.printStockCount()), N('كشف جرد PDF', 'fa-file-pdf', x => x.asPdf(() => x.printStockCount())), N('المخزون Excel (بالمخازن والعبوات)', 'fa-file-excel', x => x.exportStock()), N('التسعير الذكي', 'fa-wand-magic-sparkles', x => x.openPricing(), seeAll)] });
  A('stocklines', { name: 'المخزون بالمخزن', model: 'stockline', app: 'stock', icon: 'fa-table-cells', tab: 'stock', graph: ['Wh'], create: null });
  A('itemmoves', { name: 'حركة الأصناف', model: 'itemmove', app: 'stock', icon: 'fa-arrows-left-right', tab: 'stock', graph: ['Material'] });
  A('stockmoves', { name: 'نقل وهالك وجرد', model: 'move', app: 'stock', icon: 'fa-dolly', tab: 'moves', graph: ['Material', 'Type'], create: [N('نقل بين مخزنين', 'fa-dolly', x => x.openMoveModal('نقل')), N('هالك', 'fa-dumpster-fire', x => x.openMoveModal('هالك')), N('جرد', 'fa-clipboard-check', x => x.openMoveModal('جرد'), admin), N('إضافة مخزون من غير توريد', 'fa-square-plus', x => x.openSortInto(), admin)], empty: 'مفيش حركات مخزون' });
  A('warehouses', { name: 'المخازن', model: 'wh', app: 'stock', icon: 'fa-warehouse', tab: 'stock', create: x => x.openWarehouseModal(), canNew: admin });
  A('prices', { name: 'سجل الأسعار', model: 'price', app: 'stock', icon: 'fa-tags', tab: 'stock', btns: [N('أسعار اليوم', 'fa-tags', x => x.openPriceBoard(), admin)] });
  A('sorts', { name: 'الفرز والاستخلاص', model: 'sort', app: 'sorting', icon: 'fa-filter', tab: 'moves', graph: ['Src'], create: [N('فرز', 'fa-filter', x => x.openSort(), admin), N('استخلاص (خلطة قديمة)', 'fa-flask', x => x.openExtractModal(), x => x.sortSources.length > 0)], canNew: x => x.isAdmin || x.sortSources.length > 0,
    kpis: x => [kp(x, 'عمليات', String(DO.last.rows.length)), all(x, seeAll) ? kp(x, 'مكسب الفرز', S('Gain'), { c: S('Gain') < 0 ? 'o-red' : 'o-green' }) : null], empty: 'مفيش عمليات فرز', hint: 'الفرز بيحوّل الخلطة لأصناف نضيفة وبيحسب المكسب والهالك',
    btns: [N('تصفية خلطة', 'fa-broom', x => x.openSettleModal(), x => x.isAdmin && x.sortSources.length > 0)], gear: [N('الفرز ونواتجه', 'fa-chart-simple', x => x.openSortRep(), seeAll), N('كشف الخلطات', 'fa-scale-unbalanced', x => x.openSortReport(), x => x.seeAll && x.sortSources.length > 0)] });

  A('parties', { name: 'العملاء والموردين', model: 'party', app: 'contacts', icon: 'fa-address-book', tab: 'parties', graph: ['Kind'], ms: 'In', create: x => x.openPartyModal(), empty: 'مفيش عملاء أو موردين', hint: 'بيتضافوا لوحدهم من الفواتير، أو ضيفهم من هنا بأرقامهم',
    kpis: x => all(x, full) ? [kp(x, 'مستحق لنا (عليهم)', S('In'), { c: 'o-green', run: flt(x, 'debt') }), kp(x, 'مستحق علينا (لهم)', S('Out'), { c: 'o-red', run: flt(x, 'credit') })] : [],
    btns: [N('تحويل بين حسابين', 'fa-right-left', x => x.openPartyTransfer(), write)] });
  A('payments', { name: 'سندات القبض والصرف', model: 'pay', app: 'cash', icon: 'fa-money-bill-transfer', tab: 'moves', graph: ['Date:month', 'Type'], ms: 'Amount', create: [N('سند قبض', 'fa-arrow-down', pay('قبض')), N('سند صرف', 'fa-arrow-up', pay('صرف'))], kpis: x => [kp(x, 'قبض', S('In'), { c: 'o-green', run: flt(x, 'in') }), kp(x, 'صرف', S('Out'), { c: 'o-red', run: flt(x, 'out') })], empty: 'مفيش سندات' });
  A('expenses', { name: 'المصروفات', model: 'exp', app: 'expenses', icon: 'fa-receipt', tab: 'moves', graph: ['Cat'], create: x => x.openExpenseModal(), empty: 'مفيش مصروفات',
    kpis: x => [kp(x, 'إجمالي المصروفات', S('Amount'), { c: 'o-red' }), all(x, seeAll) ? kp(x, 'رواتب وأجور الفترة', x.sumCos(c => c.stats.salaries), { run: () => x.pushAct('workertx') }) : null],
    btns: [N('الميزانية', 'fa-chart-pie', x => x.openBudgets(), seeAll)], gear: [N('كشف المصروفات بالبنود', 'fa-print', x => x.printExpenses()), N('كشف المصروفات PDF', 'fa-file-pdf', x => x.asPdf(() => x.printExpenses()))] });
  A('cashboxes', { name: 'الخزن', model: 'cb', app: 'cash', icon: 'fa-vault', tab: 'cash', create: x => x.openCashboxModal(), canNew: admin, btns: [N('تحويل بين الخزن', 'fa-money-bill-transfer', x => x.openCashTransferModal(), write)], kpis: x => all(x, seeAll) ? [kp(x, 'إجمالي النقدية', S('Bal'), { c: S('Bal') < 0 ? 'o-red' : '' })] : [] });
  A('transfers', { name: 'تحويلات الخزن', model: 'ct', app: 'cash', icon: 'fa-money-bill-transfer', tab: 'cash', create: x => x.openCashTransferModal(), empty: 'مفيش تحويلات بين الخزن' });
  A('holders', { name: 'أصحاب العُهد', model: 'holder', app: 'cash', icon: 'fa-user-tie', tab: 'cash', create: [N('صرف سلفة', 'fa-hand-holding-dollar', x => x.openAdvanceModal('صرف'), admin), N('رد سلفة', 'fa-arrow-rotate-left', x => x.openAdvanceModal('رد'))], kpis: x => [kp(x, 'إجمالي السلف القائمة', S('Bal'))], empty: 'لا توجد سلف مسجلة', hint: 'السلفة مبلغ بيتسلّم لحد يمشّي بيه الشغل، وبيفضل عليه لحد ما يسوّيه بمصروفات أو يردّه' });
  A('advances', { name: 'حركات السلف والعُهد', model: 'adv', app: 'cash', icon: 'fa-hand-holding-hand', tab: 'cash', create: [N('صرف سلفة', 'fa-hand-holding-dollar', x => x.openAdvanceModal('صرف'), admin), N('رد سلفة', 'fa-arrow-rotate-left', x => x.openAdvanceModal('رد'))], empty: 'مفيش حركات عُهد' });
  A('partytransfers', { name: 'تحويلات بين حسابين', model: 'pt', app: 'contacts', icon: 'fa-right-left', tab: 'parties', create: x => x.openPartyTransfer(), empty: 'مفيش تحويلات بين الحسابات' });
  A('writeoffs', { name: 'الشطب والخصومات', model: 'wo', app: 'contacts', icon: 'fa-eraser', tab: 'parties', empty: 'مفيش شطب أو خصومات', hint: 'من صفحة العميل: شطب / خصم' });
  A('cashcounts', { name: 'جرد الخزن', model: 'cc', app: 'cash', icon: 'fa-calculator', tab: 'cash', create: x => x.openCashCount((x.generalCb || x.cashboxes[0] || {}).ID), canNew: admin, empty: 'مفيش فروق جرد', hint: 'عِدّ اللي في الخزنة وسجّله، والبرنامج يحسب الفرق' });
  A('cheques', { name: 'الشيكات', model: 'chq', app: 'cash', icon: 'fa-money-check', tab: 'cash', noPeriod: true, def: ['pend'],     kpis: x => [kp(x, 'وارد معلق', x.sumCos(c => c.chequeTotals.in), { c: 'o-green', run: flt(x, 'in') }), kp(x, 'صادر معلق', x.sumCos(c => c.chequeTotals.out), { c: 'o-red', run: flt(x, 'out') })], empty: 'مفيش شيكات' });
  A('taxes', { name: 'ضريبة القيمة المضافة', model: 'tax', app: 'cash', icon: 'fa-receipt', tab: 'cash', btns: [N('الإقرار', 'fa-file-lines', x => x.openTaxReport(), seeAll)], kpis: x => { const o = S('Amount', r => r.Kind === 'مبيعات'), i = S('Amount', r => r.Kind !== 'مبيعات'); return [kp(x, 'ضريبة مبيعات', o), kp(x, 'ضريبة مشتريات', i), kp(x, o >= i ? 'المستحق للضرايب' : 'رصيد لينا', Math.abs(o - i), { c: 'o-b' })]; }, empty: 'مفيش ضرايب مسجلة' });
  A('journal', { name: 'دفتر اليومية', model: 'je', app: 'cash', icon: 'fa-book', tab: 'cash', btns: [N('الميزان', 'fa-scale-balanced', x => x.openLedgerReport(), seeAll)] });
  A('trial', { name: 'ميزان المراجعة', model: 'jl', app: 'cash', icon: 'fa-scale-balanced', tab: 'cash', all: true });

  A('workers', { name: 'العمال', model: 'worker', app: 'hr', icon: 'fa-helmet-safety', tab: 'exp', def: ['on'], create: x => x.openWorkerModal(), canNew: admin, btns: [N('الحضور', 'fa-calendar-check', x => x.openAttendance(), write), N('كشف الرواتب', 'fa-money-check-dollar', x => x.openPayroll(), admin)],
    kpis: x => [kp(x, 'عمال شغالين', String(DO.last.rows.filter(z => z.r.Active !== 'لا').length)), all(x, full) ? kp(x, 'سلف قائمة على العمال', S('Loans'), { c: S('Loans') > 0 ? 'o-red' : '', run: flt(x, 'loan') }) : null], empty: 'مفيش عمال' });
  A('workertx', { name: 'السلف والرواتب', model: 'wtx', app: 'hr', icon: 'fa-money-bills', tab: 'exp', graph: ['Date:month', 'Type'], ms: 'Amount', create: [N('سلفة عامل', 'fa-hand-holding-dollar', x => x.openWtxModal(null, 'سلفة')), N('حافز / خصم', 'fa-award', x => x.openWtxModal(null, 'حافز'), admin), N('كشف الرواتب', 'fa-money-check-dollar', x => x.openPayroll(), admin)], empty: 'مفيش حركات عمال' });
  A('attendance', { name: 'سجل الحضور', model: 'att', app: 'hr', icon: 'fa-calendar-check', tab: 'exp', create: x => x.openAttendance(), graph: ['Worker', 'Status'], ms: 'Days', empty: 'مفيش حضور متسجل' });
  A('partners', { name: 'الشركاء والقروض', model: 'partner', app: 'partners', icon: 'fa-handshake', tab: 'cash', create: [N('شريك', 'fa-user-group', x => x.openPartnerModal(null, 'شريك')), N('مُقرض', 'fa-hand-holding-dollar', x => x.openPartnerModal(null, 'مُقرض'))], canNew: admin, btns: [N('توزيع الأرباح', 'fa-hand-holding-dollar', x => x.openDistribute(), admin)],
    kpis: x => [x.partnersOnly.length ? kp(x, 'أرباح لم توزع بعد (من ' + x.undistributedFrom + ')', x.undistributed) : null], gear: [N('تقرير الشركاء', 'fa-chart-pie', x => x.openRep('partnersrep')), N('مركز الشركة', 'fa-scale-unbalanced-flip', x => x.openRep('position')), N('تقرير التوزيع', 'fa-scale-balanced', x => x.openRep('distrep')), N('رأس المال', 'fa-building-columns', x => x.openRep('capital'))], empty: 'لا يوجد شركاء أو قروض مسجلة' });
  A('partnertx', { name: 'حركات الشركاء', model: 'ptx', app: 'partners', icon: 'fa-list', tab: 'cash', graph: ['Partner', 'Type'], create: [N('إيداع شريك', 'fa-circle-arrow-down', x => x.openPtxModal(null, 'إيداع')), N('سحب شريك', 'fa-circle-arrow-up', x => x.openPtxModal(null, 'سحب'))], canNew: admin, empty: 'مفيش حركات شركاء' });
  A('assets', { name: 'الأصول الثابتة', model: 'asset', app: 'assets', icon: 'fa-truck-pickup', tab: 'cash', noPeriod: true, create: x => x.openAssetModal(null), canNew: admin, kpis: x => [kp(x, 'التكلفة', x.sumCos(c => c.assetTotals.cost)), kp(x, 'الإهلاك المتراكم', x.sumCos(c => c.assetTotals.accum), { c: 'o-red' }), kp(x, 'القيمة الدفترية', x.sumCos(c => c.assetTotals.book)), kp(x, 'إهلاك الشهر', x.sumCos(c => c.assetTotals.monthly))], empty: 'لا توجد أصول مسجلة', hint: 'موازين، عربيات، ونش، مكابس… قيمتها بتقل كل شهر بالإهلاك، والإهلاك بيتخصم من الربح' });
  A('vehicles', { name: 'العربيات', model: 'veh', app: 'fleet', icon: 'fa-truck', create: x => x.newVehicle(), canNew: admin, btns: [N('تقرير النقل', 'fa-chart-simple', x => x.openVehicles('report'), seeAll)], empty: 'مفيش عربيات' });
  A('users', { name: 'المستخدمين', model: 'user', app: 'users', icon: 'fa-users', create: x => x.openUserModal(), canNew: admin, btns: [N('دعوة موظف (QR)', 'fa-qrcode', x => x.showInvite(), x => x.isAdmin && x.isCloud)] });
  A('approvals', { name: 'الموافقات', model: 'apr', app: 'approvals', icon: 'fa-user-check', def: ['pend'], noPeriod: true, empty: 'مفيش طلبات', hint: 'لما الموافقة تبقى شغالة، أي تعديل أو حذف من مدير تاني بيستنى موافقة صاحب الشركة' });
  ['partners', 'cashboxes', 'materials', 'parties', 'warehouses', 'workers', 'holders', 'users', 'vehicles', 'stocklines'].forEach(k => { DO.actions[k].noPeriod = true; });

  /* ===================== التطبيقات ===================== */
  const act = (l, id, o, show) => ({ l, act: id, o, show }), run = (l, f, show, i) => ({ l, run: f, show, i }), grp = (l, items, show) => ({ l, items, show });
  const tax = x => x.seeAll && (x.taxOn || (x.data.Taxes || []).length > 0);
  DO.apps = [
    { id: 'board', name: 'المتابعة', icon: 'fa-gauge-high', c: ['#714b67', '#a3698f'], go: 'home', badge: x => x.seeAll && !x.limited ? x.alertCount : 0, menus: [
      run('التنبيهات', x => x.openAlerts(), x => x.seeAll && !x.limited), act('المراجع الذكي', 'auditor', null, seeAll), run('تجهيز الشركة', x => x.openSetup(), admin)] },
    { id: 'book', name: 'الدفتر', icon: 'fa-book-open', c: ['#0b7285', '#22b8cf'], show: write, run: x => x.openBook(), badge: x => x.bookPendingAll, hint: 'سطر ورا سطر — شراء وبيع ومصروفات' },
    { id: 'sales', name: 'المبيعات', icon: 'fa-file-invoice-dollar', c: ['#c2410c', '#fb923c'], act: 'sales', menus: [
      grp('الفواتير', [act('فواتير البيع', 'sales'), act('بيع تحت المعاينة', 'holds', { flt: { pend: true, sell: true } }), act('مرتجع المبيعات', 'sales', { flt: { ret: true } }), act('كل الفواتير', 'invoices'), act('سندات القبض', 'payments', { flt: { in: true } }), act('ضريبة المبيعات', 'taxes', { flt: { out: true } }, tax)]),
      act('العملاء', 'parties', { flt: { cus: true } }),
      grp('الأصناف والأسعار', [act('الأصناف', 'materials'), run('أسعار اليوم', x => x.openPriceBoard(), admin), act('التسعير الذكي', 'pricing', null, seeAll), act('سجل الأسعار', 'prices', null, seeAll)]),
      grp('التقارير', [act('تحليل المبيعات', 'salesan'), act('ربحية العملاء', 'custprofit', null, seeAll), act('الخصومات', 'discounts', null, full)])] },
    { id: 'purchase', name: 'المشتريات', icon: 'fa-truck-ramp-box', c: ['#15803d', '#4ade80'], act: 'purchases', menus: [
      grp('التوريد', [act('فواتير الشراء', 'purchases'), act('شراء تحت المعاينة', 'holds', { flt: { pend: true, buy: true } }), act('مرتجع المشتريات', 'purchases', { flt: { ret: true } }), act('سندات الصرف', 'payments', { flt: { out: true } }), run('سجّل من الدفتر', x => x.openBook('شراء'), write)]),
      act('الموردين', 'parties', { flt: { sup: true } }), act('الأصناف', 'materials'),
      grp('التقارير', [act('تحليل المشتريات', 'purchan'), act('تقييم الموردين', 'supeval', null, seeAll), act('الخصومات', 'discounts', null, full)])] },
    { id: 'stock', name: 'المخزون', icon: 'fa-boxes-stacked', c: ['#6d28d9', '#a78bfa'], act: 'materials', menus: [
      act('الأصناف', 'materials'),
      grp('العمليات', [act('كل حركات المخزون', 'stockmoves'), run('نقل بين مخزنين', x => x.openMoveModal('نقل'), write), run('هالك', x => x.openMoveModal('هالك'), write), run('جرد', x => x.openMoveModal('جرد'), admin), run('إضافة من غير توريد', x => x.openSortInto(), admin), act('الفرز', 'sorts')]),
      act('المخازن', 'warehouses'),
      grp('التقارير', [act('المخزون بالمخزن', 'stocklines'), act('حركة الأصناف', 'itemmoves'), act('شراء وبيع كل صنف', 'matsum', null, seeAll), run('كشف جرد للطباعة', x => x.printStockCount()), run('المخزون Excel', x => x.exportStock()), act('سجل الأسعار', 'prices', null, seeAll)])] },
    { id: 'sorting', name: 'الفرز', icon: 'fa-filter', c: ['#0f766e', '#2dd4bf'], act: 'sorts', menus: [
      act('عمليات الفرز', 'sorts'), run('فرز جديد', x => x.openSort(), admin), run('استخلاص', x => x.openExtractModal(), x => x.canWrite && x.sortSources.length > 0), run('تصفية خلطة', x => x.openSettleModal(), x => x.isAdmin && x.sortSources.length > 0),
      grp('التقارير', [act('الفرز ونواتجه', 'sortrep', null, seeAll), act('كشف الخلطات', 'srcrep', null, seeAll), act('التصفيات', 'settles', null, seeAll)])] },
    { id: 'cash', name: 'الخزنة والحسابات', icon: 'fa-vault', c: ['#a16207', '#facc15'], go: 'cash', menus: [
      { l: 'لوحة الحسابات', go: 'cash' },
      grp('الخزن', [act('الخزن', 'cashboxes'), act('تحويلات الخزن', 'transfers'), act('جرد الخزن', 'cashcounts', null, seeAll)]),
      act('السندات', 'payments'), grp('العُهد', [act('أصحاب العُهد', 'holders'), act('حركات العُهد', 'advances')]), act('الشيكات', 'cheques'),
      grp('المحاسبة', [act('دفتر اليومية', 'journal', null, seeAll), act('ميزان المراجعة', 'ledtb', null, seeAll), act('قائمة الدخل', 'ledpl', null, seeAll), act('سطور القيود', 'trial', null, seeAll), act('إقرار القيمة المضافة', 'taxes', null, tax), act('رأس المال', 'capital', null, seeAll)], seeAll)] },
    { id: 'contacts', name: 'جهات الاتصال', icon: 'fa-address-book', c: ['#1d4ed8', '#60a5fa'], act: 'parties', menus: [
      act('الكل', 'parties'), act('العملاء', 'parties', { flt: { cus: true } }), act('الموردين', 'parties', { flt: { sup: true } }), act('تحويلات بين حسابين', 'partytransfers'), act('الشطب والخصومات', 'writeoffs', null, full)] },
    { id: 'expenses', name: 'المصروفات', icon: 'fa-receipt', c: ['#be123c', '#fb7185'], act: 'expenses', menus: [
      act('المصروفات', 'expenses'), act('حسب البند', 'expenses', { type: 'graph' }), act('الميزانية', 'budget', null, seeAll), run('كشف المصروفات', x => x.printExpenses())] },
    { id: 'hr', name: 'العمال', icon: 'fa-helmet-safety', c: ['#0369a1', '#38bdf8'], act: 'workers', menus: [
      act('العمال', 'workers'), grp('الحضور', [run('تسجيل الحضور', x => x.openAttendance(), write), act('سجل الحضور', 'attendance')]), act('السلف والرواتب', 'workertx'), run('كشف الرواتب', x => x.openPayroll(), admin)] },
    { id: 'partners', name: 'الشركاء', icon: 'fa-handshake', c: ['#4338ca', '#818cf8'], show: seeAll, act: 'partners', menus: [
      act('الشركاء والقروض', 'partners'), act('الحركات', 'partnertx'), run('توزيع الأرباح', x => x.openDistribute(), admin),
      grp('التقارير', [act('تقرير الشركاء', 'partnersrep'), act('مركز الشركة', 'position'), act('تقرير التوزيع', 'distrep'), act('رأس المال', 'capital')])] },
    { id: 'assets', name: 'الأصول', icon: 'fa-truck-pickup', c: ['#475569', '#94a3b8'], show: seeAll, act: 'assets', menus: [act('الأصول الثابتة', 'assets'), run('أصل جديد', x => x.openAssetModal(null), admin)] },
    { id: 'fleet', name: 'العربيات', icon: 'fa-truck', c: ['#0e7490', '#67e8f9'], show: x => x.vehiclesOn, act: 'vehicles', menus: [act('العربيات', 'vehicles'), act('تقرير النقل', 'fleetrep', null, seeAll), act('مصاريف العربيات', 'expenses', { grp: ['Vehicle'] })] },
    { id: 'reports', name: 'التقارير', icon: 'fa-chart-column', c: ['#7c2d12', '#f97316'], show: seeAll, act: 'reports', menus: [
      act('كل التقارير', 'reports'), { l: 'لوحة الأرقام', go: 'reports' },
      grp('التحليل', [act('المبيعات', 'salesan'), act('المشتريات', 'purchan'), act('المصروفات', 'expenses', { type: 'graph' }), act('شراء وبيع كل صنف', 'matsum'), act('حركة الأصناف', 'itemmoves'), act('ربحية العملاء', 'custprofit'), act('تقييم الموردين', 'supeval'), act('الخصومات', 'discounts', null, full), act('الربح حسب المخزن', 'whprofit'), act('أعمار الديون', 'aging')]),
      grp('المحاسبة', [act('ميزان المراجعة', 'ledtb'), act('قائمة الدخل', 'ledpl'), act('التدفقات النقدية', 'ledcf'), act('الميزانية العمومية', 'ledbs'), act('دفتر اليومية', 'journal'), act('سطور القيود', 'trial'), act('رأس المال', 'capital'), act('ميزانية المصروفات', 'budget'), act('إقرار القيمة المضافة', 'taxes', null, tax), act('الفترات المقفلة', 'periods', null, x => x.periods.length > 0)]),
      grp('المتابعة', [act('المراجع الذكي', 'auditor'), act('سجل التعديلات', 'auditlog'), run('كل البيانات Excel', x => x.exportAllExcel())])] },
    { id: 'auditor', name: 'المراجع الذكي', icon: 'fa-user-shield', c: ['#7e22ce', '#e879f9'], show: seeAll, act: 'auditor', badge: x => x.audCounts.r },
    { id: 'approvals', name: 'الموافقات', icon: 'fa-user-check', c: ['#b45309', '#fbbf24'], show: x => x.seeAll && (x.approvalOn || x.approvals.length > 0), act: 'approvals', badge: x => x.pendingApprovals.length, menus: [act('المستنية', 'approvals'), act('كل الطلبات', 'approvals', { flt: {} })] },
    { id: 'users', name: 'المستخدمين', icon: 'fa-users-gear', c: ['#334155', '#64748b'], show: admin, act: 'users', menus: [act('المستخدمين', 'users'), act('سجل التعديلات', 'auditlog'), run('دعوة موظف (QR)', x => x.showInvite(), x => x.isCloud)] },
    { id: 'settings', name: 'الإعدادات', icon: 'fa-gear', c: ['#64748b', '#cbd5e1'], go: 'settings', menus: [{ l: 'الإعدادات العامة', go: 'settings' }, act('المستخدمين', 'users', null, admin), act('المخازن', 'warehouses', null, admin), run('بيانات الشركة واللوجو', x => x.openCoEd(x.company), admin)] }
  ];
  const all2 = list => (list || []).flatMap(m => m.items ? m.items.map(z => Object.assign({ up: m }, z)) : [m]);
  DO.menuLeaves = all2;
})();

window.KhordaParts.push(() => ({
  launcher: false, curAppId: 'board', navOpen: '', prefW: { show: false, home: 'apps' }, keysW: { show: false },
  apQ: '', palI: 0,

  /* ---------- التطبيقات ---------- */
  get apps() { return DO.apps.filter(a => !a.show || a.show(this)); },
  get appsFound() { const q = this.apQ.trim(); return q ? this.apps.filter(a => a.name.includes(q) || DO.menuLeaves(a.menus).some(m => m.l.includes(q) && (!m.show || m.show(this)))) : this.apps; },
  get curApp() { return DO.apps.find(a => a.id === this.curAppId) || DO.apps[0]; },
  appBadge(a) { try { return a.badge ? Number(a.badge(this)) || 0 : 0; } catch (e) { return 0; } },
  menuOk(m) { return (!m.show || m.show(this)) && (!m.act || !DO.actions[m.act].may || DO.actions[m.act].may(this)) && (!m.up || !m.up.show || m.up.show(this)) && (!m.act || !DO.models[DO.actions[m.act].model].show || this.vwCos().some(c => DO.models[DO.actions[m.act].model].show(c))); },
  get appMenus() { return (this.curApp.menus || []).filter(m => this.menuOk(m)).map(m => m.items ? Object.assign({}, m, { items: m.items.filter(z => this.menuOk(z)) }) : m).filter(m => !m.items || m.items.length); },
  menuOn(m) {
    if (m.items) return m.items.some(z => this.menuOn(z));
    if (m.go) return this.scr === m.go && !this.launcher;
    if (m.act && this.scr === 'view' && this.nav[0] && this.nav[0].act === m.act) { const f = m.o && m.o.flt, n = this.nav[0].flt || {}; return f ? Object.keys(f).every(k => n[k]) : !(this.curApp.menus || []).some(z => z !== m && z.act === m.act && z.o && z.o.flt && Object.keys(z.o.flt).every(k => n[k])); }
    return false;
  },
  openApp(a) {
    this.navOpen = ''; this.sideOpen = false; this.apQ = '';
    if (a.run) return a.run(this);
    this.curAppId = a.id;
    if (a.go) this.go(a.go); else this.openAct(a.act);
  },
  menuRun(m) {
    this.navOpen = ''; this.sideOpen = false;
    if (m.run) return m.run(this);
    const app = this.curAppId;
    if (m.go) { this.go(m.go); return; }
    this.openAct(m.act, m.o ? JSON.parse(JSON.stringify(m.o)) : null);
    this.curAppId = app; // القايمة بتفضل بتاعة نفس التطبيق
  },
  openLauncher() { this.closeForms(); this.launcher = true; this.navOpen = ''; this.sideOpen = false; this.vwMenu = ''; this.rowPop.show = false; this.apQ = ''; if (this.deskW) this.$nextTick(() => { const el = document.getElementById('apq'); if (el) el.focus(); }); },

  /* ---------- التنقل: الشاشات الخاصة (الرئيسية، الحسابات، التقارير، الإعدادات) أو العروض ---------- */
  go(id) {
    const mv = { 'شراء': 'purchases', 'بيع': 'sales', sort: 'sorts', stock: 'stockmoves', pay: 'payments', exp: 'expenses' };
    if (id === 'moves') {
      const a = mv[this.txFilter] || 'invoices', q = this.txSearch.trim(), row = this.openRow;
      this.txFilter = 'all'; this.txSearch = ''; this.openRow = '';
      const cat = a === 'expenses' && this.expFilter.cat ? { fv: [{ f: 'Cat', v: this.expFilter.cat, l: this.expFilter.cat }] } : {}; this.expFilter.cat = '';
      return this.openAct(a, Object.assign({ flt: {}, texts: q ? [q] : [] }, cat, row ? { rec: this.company.id + '|' + row } : {}));
    }
    if (id === 'stock') { const q = this.matSearch.trim(), cat = this.stockCat; this.matSearch = ''; this.stockCat = ''; return this.openAct('materials', { texts: q ? [q] : [], fv: cat ? [{ f: 'Cat', v: cat, l: cat }] : [] }); }
    if (id === 'parties') { const q = this.partySearch.trim(), f = { 'مورد': 'sup', 'عميل': 'cus', debt: 'debt', credit: 'credit' }[this.partyFilter]; this.partySearch = ''; this.partyFilter = 'all'; return this.openAct('parties', { texts: q ? [q] : [], flt: f ? { [f]: true } : {} }); }
    if (id === 'exp') return this.openAct('workers');
    if (id === 'settings') this.refreshUsage();
    this.closeForms();
    this.nav = []; this.scr = id; this.launcher = false; this.currentTab = id;
    if (!(this.curApp.go === id || DO.menuLeaves(this.curApp.menus).some(m => m.go === id))) this.curAppId = (DO.apps.find(a => a.go === id) || DO.apps.find(a => DO.menuLeaves(a.menus).some(m => m.go === id)) || DO.apps[0]).id;
    if (['parties', 'cash', 'exp'].includes(id)) this.accTab = id;
    this.sideOpen = false; this.newMenu = false; this.plusOpen = false; this.navOpen = ''; this.vwMenu = ''; this.rowPop.show = false;
    this.vwTop();
  },
  /* أول شاشة بعد الدخول: شاشة التطبيقات، أو التطبيق اللي المستخدم اختاره من «تفضيلاتي» */
  get homeAction() { return this.storageGet('khorda_home_action') || 'apps'; },
  landing() {
    const a = this.homeAction === 'apps' ? null : this.apps.find(z => z.id === this.homeAction && !z.run);
    this.go('home');
    if (a) this.openApp(a); else this.launcher = true;
  },
  openPrefs() { this.navOpen = ''; this.prefW = { show: true, home: this.homeAction }; },
  savePrefs() { this.storageSet('khorda_home_action', this.prefW.home); this.prefW.show = false; this.notify('اتحفظت تفضيلاتك على الجهاز ده'); },
  get inApp() { return this.isLoggedIn && !!this.company; },
  /* صفحة كاملة مفتوحة (فاتورة، تقرير…): الشريط العلوي يفضل بلون التطبيق حتى لو اتفتحت من شاشة التطبيقات */
  get pageOn() { return ['book', 'invModal', 'jrd', 'ledger', 'matModal', 'moveModal', 'payroll', 'priceBoard', 'priceHist', 'readW', 'sec', 'setupW', 'sortF', 'wm'].some(k => this[k] && this[k].show); },
  get atHome() { return this.launcher && !this.pageOn; },
  /* اسم الشاشة اللي تحت الصفحة المفتوحة: أول خطوة في المسار */
  get backTitle() { if (this.launcher) return 'التطبيقات'; const c = this.scr === 'view' ? this.vwCrumbs : []; return c.length ? c[c.length - 1].l : this.pageTitle || this.curApp.name; },
  get docTitle() {
    if (!this.inApp) return 'مخزن الخردة';
    const c = this.vwCrumbs, t = this.launcher ? 'التطبيقات' : this.scr === 'view' && c.length ? c[c.length - 1].l : this.pageTitle;
    return (t ? t + ' — ' : '') + this.company.name;
  },

  /* ---------- البحث السريع (Ctrl+K): تطبيقات وقوايم وأوامر وسجلات ---------- */
  openPal() { this.navOpen = ''; this.sideOpen = false; this.gq = ''; this.palI = 0; this.gMobile = false; this.gOpen = true; this.$nextTick(() => { const el = document.querySelector('.gsearch input'); if (el) el.focus(); }); },
  get palRows() {
    if (!this.gOpen) return [];
    const q = this.gq.trim(), out = [], has = s => this.matchText(q.toLowerCase(), s);
    if (q.length < 2) { this.apps.forEach(a => out.push({ g: 'التطبيقات', icon: 'fa-solid ' + a.icon, t: a.name, s: '', c: a.c, go: () => this.openApp(a) })); }
    else {
      this.gResults.forEach(r => out.push(r));
      this.apps.filter(a => has(a.name)).forEach(a => out.push({ g: 'التطبيقات', icon: 'fa-solid ' + a.icon, t: a.name, s: '', go: () => this.openApp(a) }));
      const seen = new Set();
      this.apps.forEach(a => DO.menuLeaves(a.menus).filter(m => this.menuOk(m) && (has(m.l) || has(a.name + ' ' + m.l))).forEach(m => { const k = m.l; if (seen.has(k)) return; seen.add(k); out.push({ g: 'الشاشات والتقارير', icon: 'fa-solid fa-arrow-left', t: m.l, s: a.name, go: () => { this.curAppId = a.id; this.menuRun(m); } }); }));
      this.plusGroups.forEach(g => g.items.filter(i => has(i.label) || has('جديد ' + i.label)).forEach(i => out.push({ g: 'تسجيل جديد', icon: i.icon, t: i.label, s: g.name, go: () => this.plusRun(i) })));
    }
    out.forEach((r, i) => { r.head = !i || out[i - 1].g !== r.g; });
    return out.slice(0, 40);
  },
  palKey(ev) {
    const n = this.palRows.length;
    if (ev.key === 'ArrowDown') { ev.preventDefault(); this.palI = n ? (this.palI + 1) % n : 0; }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); this.palI = n ? (this.palI + n - 1) % n : 0; }
    else if (ev.key === 'Enter') { ev.preventDefault(); const r = this.palRows[Math.min(this.palI, n - 1)]; if (r) this.gPick(r); return; }
    else return;
    this.$nextTick(() => { const el = document.querySelector('.gs-item.on'); if (el) el.scrollIntoView({ block: 'nearest' }); });
  },

  /* ---------- اختصارات لوحة المفاتيح ---------- */
  shortcuts: [['Ctrl + K', 'بحث سريع وأوامر'], ['Alt + H', 'شاشة التطبيقات'], ['Alt + N', 'سجل جديد في الشاشة المفتوحة'], ['Alt + S', 'حفظ النافذة المفتوحة'], ['Alt + Q', 'خانة البحث والفلاتر'], ['Alt + → / ←', 'السجل اللي قبله / اللي بعده'], ['Alt + 1…6', 'تغيير شكل العرض (قايمة، كروت، رسم…)'], ['Esc', 'قفل الشاشة المفتوحة أو الرجوع']],
  /* نافذة اتفتحت: المؤشر في أول خانة (كمبيوتر). ولما تتقفل يرجع مكانه */
  dlgFx(el, on) {
    if (!!on === !!el._on) return;
    el._on = !!on;
    if (on) { el._back = document.activeElement; Alpine.nextTick(() => { if (!el._on || window.innerWidth < 1024 || el.contains(document.activeElement)) return; const f = [...el.querySelectorAll('.o-dlg-b input:not([type=checkbox]):not([type=file]):not([type=date]):not([readonly]), .o-dlg-b select')].find(e => e.getClientRects().length && !e.disabled); if (f) f.focus({ preventScroll: true }); }); }
    else { const b = el._back; el._back = null; if (window.innerWidth >= 1024 && b && b.isConnected && b !== document.body && (document.activeElement === document.body || el.contains(document.activeElement))) b.focus({ preventScroll: true }); }
  },
  /* Esc بيقفل آخر نافذة أو صفحة مفتوحة: زرار القفل بتاعها عليه data-x (شاشات الإدخال الطويلة من غيره عشان المكتوب ما يضيعش) */
  escTop() {
    const t = this.topLayer(); if (!t) return false;
    const x = t.querySelector('[data-x]'); if (x) x.click();
    return true;
  },
  topLayer() {
    const z = e => +getComputedStyle(e).zIndex || 0, on = [...document.querySelectorAll('.o-dlg-bg, .o-page')].filter(e => e.getClientRects().length);
    return on.length ? on.reduce((a, b) => z(b) >= z(a) ? b : a) : null;
  },
  /* Alt+S: زرار الحفظ بتاع آخر نافذة أو صفحة مفتوحة (اللي اسمه بيبدأ بـ «حفظ» بس: مفيش صرف ولا حذف بالاختصار) */
  saveTop() {
    const t = this.topLayer(), b = t && [...t.querySelectorAll('button.o-pri')].find(e => e.getClientRects().length && /^\s*حفظ/.test(e.textContent));
    if (!b || b.disabled) return;
    const a = document.activeElement; if (a && t.contains(a)) a.blur();
    this.$nextTick(() => { if (b.isConnected && !b.disabled) b.click(); });
  },
  onKey(ev) {
    if (!this.inApp) { if (ev.key === 'Escape') this.escTop(); return; }
    const k = ev.key, c = ev.code, busy = !!(this.openForms.length || this.queueModal || this.confirmBox.show);
    if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && c === 'KeyK') { ev.preventDefault(); if (this.gOpen) this.gOpen = false; else if (!busy) this.openPal(); return; }
    if (k === 'Escape') {
      if (this.confirmBox.show) { this.cancelConfirm(); return; }
      if (this.gOpen) { this.gOpen = false; return; }
      if (this.rowPop.show || this.vwMenu || this.navOpen || this.sideOpen) { this.rowPop.show = false; this.vwMenu = ''; this.navOpen = ''; this.sideOpen = false; return; }
      if (this.escTop()) return;
      if (this.launcher && this.scr && !busy) { if (this.apQ) this.apQ = ''; else this.launcher = false; return; }
      if (!busy && !this.plusOpen && this.vwOn && (this.vw.rec || this.nav.length > 1) && !/^(INPUT|SELECT|TEXTAREA)$/.test((ev.target || {}).tagName || '')) this.vwClose();
      return;
    }
    if (!ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (c === 'KeyS' && busy && !this.confirmBox.show && !this.loading) { ev.preventDefault(); this.saveTop(); return; }
    if (busy) return;
    const on = f => { ev.preventDefault(); f(); };
    if (c === 'KeyH') on(() => { if (this.launcher) this.launcher = false; else this.openLauncher(); });
    else if (c === 'KeyN') on(() => { if (this.vwOn && this.vwCanNew) this.vwNew(); else if (this.canWrite) this.plusOpen = true; });
    else if (!this.vwOn) return;
    else if (c === 'KeyQ') on(() => { const el = document.getElementById('vwq'); if (el) el.focus(); });
    else if (/^Digit[1-7]$/.test(c)) on(() => { const t = this.vwTypesOf(this.vwA)[+c.slice(5) - 1]; if (t && !this.vw.rec) this.vwType(t); });
    else if (k === 'ArrowRight') on(() => this.vwPage(-1));
    else if (k === 'ArrowLeft') on(() => this.vwPage(1));
  },

  /* ---------- زرار الرجوع (الموبايل والمتصفح) ----------
     كل شاشة بتتفتح بتتسجل. الرجوع بيقفل النافذة المفتوحة الأول، وبعدها يرجّع الشاشة اللي قبلها، وفي الآخر شاشة التطبيقات */
  histKey() { return this.scr + '|' + this.launcher + '|' + this.nav.map(n => n.act + ':' + n.rec).join('>'); },
  histSnap() { return JSON.stringify({ scr: this.scr, tab: this.currentTab, app: this.curAppId, launcher: this.launcher, nav: this.nav.map(n => Object.assign({}, n, { open: {}, sel: {} })) }); },
  histInit() {
    if (HIST.on || !window.history || !history.pushState) return;
    try { history.replaceState({ d: 0 }, ''); } catch (e) { return; }
    HIST.on = true;
    window.addEventListener('popstate', ev => this.histBack(ev));
  },
  /* بيتنادى مع كل تغيير في الشاشة المفتوحة */
  histPush() {
    const h = HIST, key = this.histKey(), snap = this.histSnap();
    if (!h.on || !this.inApp) return;
    if (h.mute) { h.mute = false; return; }
    const top = h.list[h.i];
    const swap = h.swap; h.swap = false;
    // التقليب بين السجلات (السابق / التالي) نفس الخطوة: الرجوع منه يوصّل للقايمة على طول
    if (top && (top.key === key || swap)) { top.key = key; top.snap = snap; return; }
    h.list = h.list.slice(0, h.i + 1); h.list.push({ key, snap }); h.i = h.list.length - 1;
    try { history.pushState({ d: h.off + h.i + 1 }, ''); } catch (e) { /* */ }
  },
  get overlayOn() { return !!(this.gOpen || this.plusOpen || this.navOpen || this.sideOpen || this.vwMenu || this.rowPop.show || this.queueModal || this.confirmBox.show || this.openForms.length || this.permEd); },
  /* يقفل اللي مفتوح فوق الشاشة: القوايم الأول، وبعدها النوافذ */
  closeOverlay() {
    if (this.confirmBox.show) return this.cancelConfirm();
    if (this.gOpen || this.navOpen || this.sideOpen || this.vwMenu || this.rowPop.show || this.plusOpen) { this.gOpen = false; this.navOpen = ''; this.sideOpen = false; this.vwMenu = ''; this.rowPop.show = false; this.plusOpen = false; return; }
    this.closeForms();
  },
  histBack(ev) {
    const h = HIST, d = ev.state && typeof ev.state.d === 'number' ? ev.state.d : 0, i = d - 1 - h.off, back = i < h.i;
    if (!this.inApp) return;
    if (back && this.overlayOn) { this.closeOverlay(); try { history.pushState({ d: h.off + h.i + 1 }, ''); } catch (e) { /* */ } return; }
    const to = h.list[i];
    if (!to) {
      // قبل أول شاشة: شاشة التطبيقات، ولو هي المفتوحة يبقى خروج من البرنامج
      if (this.launcher || i >= 0) return i < 0 ? history.back() : undefined;
      h.off = d; h.list = []; h.i = -1; this.openLauncher();
      return;
    }
    h.i = i; h.mute = to.key !== this.histKey();
    const s = JSON.parse(to.snap);
    this.nav = s.nav; this.scr = s.scr; this.currentTab = s.tab; this.curAppId = s.app; this.launcher = s.launcher;
  },
  /* بعد التنقل بين الشركات: نفس الشاشة، لكن السجل المفتوح من شركة مش معروضة بيتقفل */
  navKeep() {
    const on = [this.company.id].concat(this.activeCos);
    this.nav = this.nav.map(n => n.rec && !on.includes(n.rec.slice(0, n.rec.indexOf('|'))) ? Object.assign({}, n, { rec: '', page: 0, sel: {} }) : Object.assign({}, n, { sel: {} }));
    if (this.scr === 'view' && this.vwA) { const A = this.vwA, app = DO.apps.find(a => a.id === A.app), M = DO.models[A.model]; if ((M.show && !M.show(this)) || (app && app.show && !app.show(this))) return this.go('home'); }
    if (this.scr === 'reports' && !this.seeAll) this.go('home');
  },
  navReset() { this.nav = []; this.scr = ''; this.launcher = false; this.currentTab = 'home'; this.curAppId = 'board'; this.navOpen = ''; this.sideOpen = false; this.gOpen = false; this.vwMenu = ''; HIST.off += HIST.i + 1; HIST.list = []; HIST.i = -1; }
}));
/* الشاشات اللي اتفتحت: برة الكائن التفاعلي عشان ما يعيدش الرسم. off = عدد الخطوات القديمة في تاريخ المتصفح */
const HIST = { on: false, mute: false, swap: false, list: [], i: -1, off: 0 };
