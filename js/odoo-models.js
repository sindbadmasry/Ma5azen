/* الموديلات: كل نوع سجل (فاتورة، صنف، عميل، سند...) بحقوله وفلاتره وأوامره وشكل الكارت وصفحة السجل.
 * r = السجل، c = الشركة صاحبة السجل (سياقها)، x = التطبيق (لتنفيذ الأوامر بعد الانتقال لشركة السجل).
 * الصلاحيات هنا هي نفس صلاحيات الشاشات القديمة: المدير بيعدّل ويحذف، المراقب بيشوف كل حاجة، والموظف من غير تكلفة ولا أرباح. */
(function () {
  const F = (t, l, v, o) => Object.assign({ t, l, v }, o || {});
  const E = DO.esc, B = DO.badge, BUY = 'شراء', SELL = 'بيع', yes = v => v === 'نعم';
  const seeAll = c => c.seeAll, full = c => !c.limited, admin = (r, c) => c.isAdmin, write = (r, c) => c.canWrite;
  const edited = r => r.Edited_By ? ' <span class="edited">معدّل</span>' : '';
  const flag = (map, k, r) => { const m = map[k]; return (m ? B(m[0], m[1]) : E(k)) + edited(r); };
  const egp = (c, v) => c.fmt(v) + ' ج';
  const link = (t, f) => t ? '<a class="o-lnk" role="button" tabindex="0"' + DO.fn(f) + '>' + E(t) + '</a>' : '';
  const L = (t, f) => ({ h: link(t, f) });
  const nm = s => String(s || '').trim();
  /* جدول داخل صفحة السجل: [عنوان، رقم؟] والخلية نص أو {h: HTML}
     على الموبايل السطر الطويل بيتقسم: الاسم والرقم المهم فوق، والباقي تحتهم بعناوينه (stk) */
  const LEAD = ['الرصيد', 'القيمة', 'مدين', 'دائن'], PLAIN = ['التاريخ', 'البيان', 'المخزن', 'النوع', 'الرصيد', 'القيمة'];
  const table = DO.table = (heads, rows, foot) => {
    const num = heads.map(h => Array.isArray(h)), lb = heads.map((h, i) => num[i] ? h[0] : h);
    const stk = heads.length > 3 && !num[0] && num.filter(n => !n).length > 1, nm = lb[0] === 'التاريخ' ? 1 : 0;
    let lead = lb.map((l, i) => num[i] && LEAD.includes(l)); if (!lead.includes(true)) lead = num.map((n, i) => n && i === num.lastIndexOf(true));
    const at = heads.map((h, i) => { const c = [num[i] ? 'n' : '', stk && i === nm ? 'nm' : '', stk && lead[i] ? 'ld' : ''].filter(Boolean).join(' '); return (c ? ' class="' + c + '"' : '') + (stk && i !== nm && !PLAIN.includes(lb[i]) ? ' data-l="' + E(lb[i]) + '"' : ''); });
    const line = r => '<tr>' + r.map((v, i) => '<td' + at[i] + '>' + (v && v.h !== undefined ? v.h : E(v)) + '</td>').join('') + '</tr>';
    return '<div class="o-sub-wrap"><table class="o-sub' + (stk ? ' stk' : '') + '"><thead><tr>' + lb.map((h, i) => '<th' + (num[i] ? ' class="n"' : '') + '>' + E(h) + '</th>').join('') + '</tr></thead><tbody>'
      + (rows.length ? rows.map(line).join('') : '<tr><td colspan="' + heads.length + '" class="o-none">مفيش سطور</td></tr>') + '</tbody>' + (foot ? '<tfoot>' + line(foot) + '</tfoot>' : '') + '</table></div>';
  };
  /* كمية كل صنف بوحدته: مجموع الكيلو (بيتعرض طن)، ولو الفاتورة كلها بوحدة واحدة مجموعها */
  const linesQty = (c, lines) => {
    const u = {}; lines.forEach(l => { const un = c.unitOf(l.Material_ID), k = c.kgU(un) ? 'كجم' : un; u[k] = (u[k] || 0) + c.num(l.Qty); });
    const ks = Object.keys(u); return ks.length === 1 ? { v: u[ks[0]], u: ks[0] } : u['كجم'] ? { v: u['كجم'], u: 'كجم' } : { v: '', u: '' };
  };
  const edit = type => ({ id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.openEdit({ type, rec: r }) });
  const del = (action, msg, show, key) => ({ id: 'del', l: 'حذف', i: 'fa-trash', del: 1, show: (r, c) => c.isAdmin && (!show || show(r, c)), run: (r, x) => x.confirmDelete(action, r.ID, typeof msg === 'function' ? msg(r, x) : msg, key || 'id') });
  const party = (r, c, x, name) => L(nm(name), () => x.pushRec('parties', nm(name), c.company.id));
  const mat = (c, x, id, name) => c.materialById(id) ? L(name, () => x.pushRec('materials', id, c.company.id)) : (name || '');
  const src = (r, c) => c.sourceLabel(r);
  const user = F('user', 'المستخدم', r => r.User || '', { g: 1 });
  const notes = F('text', 'ملاحظات', r => r.Notes || '', { cls: 'o-muted' });
  const date = (l, t) => F(t || 'datetime', l || 'التاريخ', r => r.Date, { g: 1 });
  const M = DO.models;
  /* شيتات تفاصيل الإكسل: عمود الشركة بيظهر لما يكون معروض أكتر من شركة */
  const xh = (x, head) => x.multiCo ? ['الشركة'].concat(head) : head, xr = (x, c, row) => x.multiCo ? [c.company.name].concat(row) : row;

  /* ===================== الفواتير ===================== */
  const PAY_ST = { paid: ['مدفوعة', 'g'], part: ['مدفوع جزء', 'o'], due: ['آجل', 'r'], zero: ['بسعر صفر', 'n'], ret: ['مرتجع', 'o'] };
  const paySt = r => r.Return_Of ? 'ret' : r.Total <= 0 ? 'zero' : r.Total - r.Paid <= 0.009 ? 'paid' : r.Paid > 0.009 ? 'part' : 'due';
  const TYPES = { 'شراء': ['شراء', 'g'], 'بيع': ['بيع', 'b'] };
  M.inv = {
    name: 'الفواتير', rows: c => c.invoices, key: r => r.ID, date: r => r.Date, wh: (r, c) => c.txWh(r), sheet: 'Transactions', type: 'inv',
    title: r => (r.Return_Of ? 'مرتجع ' : 'فاتورة ') + r.Type + ' — ' + (r.Party || '-'), sort: { k: 'Date', d: -1 },
    search: (r, c) => [r.Party, r.Notes, r.Truck_No, r.Driver, r.ID, r.User].concat(r.lines.map(l => l.Material_Name)),
    fields: {
      Date: date(), Type: F('text', 'النوع', r => r.Type, { g: 1, map: TYPES, h: r => flag(TYPES, r.Type, r) + (r.Return_Of ? ' ' + B('مرتجع', 'o') : '') }),
      Party: F('text', 'العميل / المورد', r => r.Party, { g: 1, cls: 'o-b' }),
      Items: F('many', 'الأصناف', r => r.lines.map(l => l.Material_Name), { g: 1, cls: 'o-muted' }),
      Qty: F('qty', 'الكمية', (r, c) => linesQty(c, r.lines), { sum: 1 }),
      Wh: F('text', 'المخزن', (r, c) => c.whName(c.txWh(r)), { g: 1 }),
      Total: F('money', 'الإجمالي', r => r.Total, { sum: 1, cls: 'o-b' }), Paid: F('money', 'المدفوع', r => r.Paid, { sum: 1 }),
      Rest: F('money', 'المتبقي', (r, c) => r.Return_Of ? c.round(r.Total - r.Paid) : Math.max(0, c.round(r.Total - r.Paid)), { sum: 1, cls: (r) => r.Total - r.Paid > 0.009 ? 'o-red' : '' }),
      State: F('text', 'حالة الدفع', paySt, { g: 1, map: PAY_ST }),
      Cost: F('money', 'التكلفة', r => r.Type === SELL ? r.Cost : '', { sum: 1, show: seeAll }),
      Profit: F('money', 'مجمل الربح', (r, c) => r.Type === SELL ? c.round(r.Total - r.Cost) : '', { sum: 1, show: seeAll, cls: r => r.Type === SELL && r.Total < r.Cost - 0.009 ? 'o-red' : '' }),
      Margin: F('pct', 'الهامش', (r, c) => r.Type === SELL && r.Total ? c.rnd((r.Total - r.Cost) / r.Total * 100, 1) : '', { show: seeAll }),
      Tax: F('money', 'الضريبة', (r, c) => { const t = c.invTaxRec(r.ID); return t ? c.num(t.Amount) : ''; }, { sum: 1, show: c => c.taxOn }),
      Src: F('text', 'الخزنة / العهدة', (r, c) => r.Paid ? src(r, c) : '', { g: 1 }),
      Truck: F('text', 'رقم العربية', r => r.Truck_No || '', { g: 1 }), Driver: F('text', 'السواق', r => r.Driver || '', { g: 1 }),
      Vehicle: F('text', 'العربية', (r, c) => c.vehicleName((r.lines[0] || {}).Vehicle_ID), { g: 1, show: c => c.vehiclesOn }),
      Notes: notes, User: user
    },
    list: ['Date', 'Type', 'Party', 'Items', 'Qty', 'Wh', 'Total', 'Paid', 'Rest', 'User'], xl: ['Type', 'Src', 'Truck', 'Driver', 'Notes', 'User'],
    xls: (x, rows) => [{ name: 'أصناف الفواتير', head: xh(x, ['التاريخ', 'النوع', 'العميل / المورد', 'الصنف', 'الكمية', 'الوحدة', 'السعر', 'القيمة']), rows: rows.flatMap(({ c, r }) => r.lines.map(l => { const u = c.unitOf(l.Material_ID); return xr(x, c, [c.xd(r.Date), r.Type, r.Party, l.Material_Name, c.xq(l.Qty, u), c.unitT(u), c.xp(l.Unit_Price, u), c.xn(l.Total)]); })) }],
    wa: (r, c) => ({ t: (r.Return_Of ? '↩️ مرتجع ' + r.Type : r.Type === BUY ? '🟢 شراء' : '🟠 بيع') + ' — ' + r.Party + ': ' + c.invSummary(r) + ' = ' + egp(c, r.Total) + (r.Total - r.Paid > 0.009 ? ' (باقي ' + c.fmt(r.Total - r.Paid) + ')' : ''), k: r.Type, v: r.Total }),
    filters: [
      [{ id: 'buy', l: 'شراء', f: r => r.Type === BUY }, { id: 'sell', l: 'بيع', f: r => r.Type === SELL }],
      [{ id: 'paid', l: 'مدفوعة', f: r => paySt(r) === 'paid' }, { id: 'part', l: 'مدفوع جزء', f: r => paySt(r) === 'part' }, { id: 'due', l: 'عليها باقي', f: r => r.Total - r.Paid > 0.009 }, { id: 'ret', l: 'مرتجع', f: r => !!r.Return_Of }],
      [{ id: 'photo', l: 'فيها صور', f: (r, c) => c.photoIds(r.Photos).length > 0 }, { id: 'ticket', l: 'بالميزان', f: r => r.lines.some(l => l.Gross) }, { id: 'disc', l: 'فيها خصم', f: (r, c) => r.lines.some(l => c.num(l.Disc_Qty) || c.num(l.Disc_Amount)) }, { id: 'zero', l: 'فيها سعر صفر', f: (r, c) => r.lines.some(l => !c.num(l.Unit_Price)) }, { id: 'loss', l: 'تحت التكلفة', show: seeAll, f: r => r.Type === SELL && r.Total < r.Cost - 0.009 }, { id: 'edited', l: 'معدّلة', f: r => !!r.Edited_By }]
    ],
    pivot: { r: ['Party'], c: ['Date:month'], m: ['Total'] },
    cal: (r, c) => ({ t: r.Party || r.Type, v: c.fmt(r.Total), c: r.Type === BUY ? 'g' : 'b' }),
    card: (r, c) => ({
      t: r.Party || '-', s: c.fmtDate(r.Date, true) + ' · ' + c.whName(c.txWh(r)) + ' · ' + r.User + (r.Truck_No ? ' · عربية ' + r.Truck_No : ''), av: r.Type, avi: r.Type === BUY ? 'fa-truck-ramp-box' : 'fa-file-invoice-dollar', avc: r.Type === BUY ? '#15803d' : '#1d63c4',
      lines: r.lines.slice(0, 4).map(l => [l.Material_Name + (l.Gross ? ' (قائم ' + c.qtyT(l.Gross, c.unitOf(l.Material_ID)) + ' − فارغ ' + c.qtyT(l.Tare, c.unitOf(l.Material_ID)) + ')' : ''), c.txQtyText(l) + ' × ' + c.fmt(c.txPrice(l))]).concat(r.lines.length > 4 ? ['+' + (r.lines.length - 4) + ' أصناف كمان'] : [], r.Paid > 0 ? [[r.Type === BUY ? 'دُفع من' : 'استُلم في', src(r, c)]] : [], paySt(r) === 'part' ? [['المتبقي', c.fmt(r.Total - r.Paid), 'o-red']] : [], r.Notes ? [r.Notes] : []),
      b: [TYPES[r.Type], PAY_ST[paySt(r)], !r.Return_Of && c.returnsOf(r.ID).length ? [c.retAll(r) ? 'رجعت كلها' : 'رجع جزء', 'o'] : 0, r.Edited_By ? ['معدّل', 'n'] : 0], v: egp(c, r.Total)
    }),
    acts: [
      { id: 'print', l: 'طباعة', i: 'fa-print', q: 1, run: (r, x) => x.printInvoice(r) },
      { id: 'pdf', l: 'PDF', i: 'fa-file-pdf', q: 1, run: (r, x) => x.asPdf(() => x.printInvoice(r)) },
      { id: 'wa', l: 'واتساب', i: 'fa-brands fa-whatsapp', q: 1, run: (r, x) => x.waInvoice(r) },
      { id: 'ret', l: 'مرتجع', i: 'fa-rotate-left', show: (r, c) => c.isAdmin && !r.Return_Of && !c.retAll(r), run: (r, x) => x.openReturn(r) },
      { id: 'dn', l: 'إذن تسليم / استلام', s: 'إذن', i: 'fa-truck-fast', show: r => !r.Return_Of, run: (r, x) => x.printDelivery(r) },
      Object.assign(edit('inv'), { show: (r, c) => c.isAdmin && !r.Return_Of && !c.returnsOf(r.ID).length }),
      { id: 'pay', l: 'سجّل دفعة', i: 'fa-money-bill-transfer', show: (r, c) => c.canWrite && c.can('pay') && r.Total - r.Paid > 0.009, run: (r, x) => x.openPaymentModal(r.Type === BUY ? 'صرف' : 'قبض', r.Party, Math.min(x.round(r.Total - r.Paid), x.limited ? Infinity : Math.max(0.01, Math.abs(x.partyBalance(r.Party))))) },
      { id: 'ticket', l: 'تذكرة ميزان', i: 'fa-ticket', show: r => r.Truck_No || r.lines.some(l => l.Gross), run: (r, x) => x.printTicket(r) },
      { id: 'taxinv', l: 'فاتورة ضريبية', i: 'fa-receipt', show: (r, c) => c.taxOn && !r.Return_Of && !!c.invTaxRec(r.ID), run: (r, x) => x.printTaxInvoice(r) },
      { id: 'einv', l: 'فاتورة إلكترونية', i: 'fa-file-code', show: (r, c) => c.eInvOn && !r.Return_Of, run: (r, x) => x.exportEInvoice(r) },
      del('deleteInvoice', r => r.Return_Of ? 'حذف المرتجع؟ البضاعة والحساب هيرجعوا زي ما كانوا قبله.' : 'حذف الفاتورة بالكامل؟ سيتم تعديل المخزون تلقائياً.', (r, c) => r.Return_Of || !c.returnsOf(r.ID).length)
    ],
    del: 'deleteInvoice',
    form: (r, c, x) => {
      const ret = r.Return_Of, R = ret ? [] : c.returnsOf(r.ID); if (ret) r = c.posInv(r);
      const buy = r.Type === BUY, p = nm(r.Party), rest = Math.max(0, c.round(r.Total - r.Paid)), tax = c.invTaxRec(r.ID), tr = (c.data.Expenses || []).filter(e => String(e.Ref_ID) === String(r.ID)), co = c.company.id;
      const scale = r.lines.some(l => l.Gross), disc = r.lines.some(l => c.num(l.Disc_Qty) || c.num(l.Disc_Amount)), ph = c.photoIds(r.Photos), u = l => c.unitOf(l.Material_ID);
      const heads = ['الصنف'].concat(scale ? [['قائم'], ['فارغ']] : [], [['الكمية'], ['السعر']], disc ? [['خصم']] : [], [['القيمة']]);
      const rows = r.lines.map(l => [mat(c, x, l.Material_ID, l.Material_Name)].concat(scale ? [l.Gross ? c.qtyT(l.Gross, u(l)) : '', l.Gross ? c.qtyT(l.Tare, u(l)) : ''] : [], [c.txQtyText(l), c.fmt(c.txPrice(l))], disc ? [[c.num(l.Disc_Qty) ? c.qtyT(l.Disc_Qty, u(l)) : '', c.num(l.Disc_Amount) ? egp(c, l.Disc_Amount) : ''].filter(Boolean).join(' + ')] : [], [{ h: '<b>' + E(c.fmt(l.Total)) + '</b>' }]));
      const tot = (l, v, cls) => '<p class="' + (cls || '') + '"><span>' + E(l) + '</span><b>' + E(v) + '</b></p>';
      return {
        icon: buy ? 'fa-truck-ramp-box' : 'fa-file-invoice-dollar', sub: r.ID,
        steps: ret ? [['مرتجع']] : [['متسجلة'], ['مدفوع جزء'], ['مدفوعة']], cur: ret ? 0 : r.Total - r.Paid <= 0.009 ? 2 : r.Paid > 0.009 ? 1 : 0,
        smart: [
          c.limited || !p ? 0 : { i: 'fa-scale-balanced', v: c.balanceText(c.partyBalance(p)), l: 'حساب ' + (buy ? 'المورد' : 'العميل'), run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('party', p), M.inv) },
          ret ? { i: 'fa-file-invoice', v: ret, l: 'الفاتورة الأصلية', run: () => x.pushRec('invoices', ret, co) } : 0,
          R.length ? { i: 'fa-rotate-left', v: egp(c, -R.reduce((s, i) => s + i.Total, 0)), l: 'مرتجع', run: () => x.pushRec('invoices', R[0].ID, co) } : 0,
          c.seeAll && !buy && !ret ? { i: 'fa-chart-line', v: egp(c, c.round(r.Total - r.Cost)), l: 'مجمل الربح' + (r.Total ? ' (' + c.rnd((r.Total - r.Cost) / r.Total * 100, 1) + '%)' : '') } : 0,
          tr.length ? { i: 'fa-truck', v: egp(c, tr.reduce((s, e) => s + c.num(e.Amount), 0)), l: 'مصاريف النقل', run: () => x.pushRec('expenses', tr[0].ID, co) } : 0,
          tax ? { i: 'fa-receipt', v: egp(c, tax.Amount), l: 'ضريبة ' + tax.Rate + '%' } : 0
        ],
        a: [[buy ? 'المورد' : 'العميل', party(r, c, x, p)], ['المخزن', c.whName(c.txWh(r))], r.Paid > 0 ? [ret ? (buy ? 'اترد في' : 'اترد من') : buy ? 'اتدفعت من' : 'اتحصلت في', src(r, c)] : 0, r.Notes ? ['ملاحظات', r.Notes] : 0],
        b: [['التاريخ', c.fmtDate(r.Date, true)], r.Truck_No ? ['العربية', r.Truck_No] : 0, r.Driver ? ['السواق', r.Driver] : 0, c.vehiclesOn && (r.lines[0] || {}).Vehicle_ID ? ['النقل', c.vehicleName(r.lines[0].Vehicle_ID)] : 0, ['سجّلها', r.User]],
        tabs: [
          { l: 'الأصناف', h: () => table(heads, rows) + '<div class="o-totals">' + tot('الإجمالي', egp(c, r.Total), 'big') + (tax ? tot('ضريبة ' + tax.Rate + '%', egp(c, Math.abs(tax.Amount))) + tot('شامل الضريبة', egp(c, c.round(r.Total + Math.abs(c.num(tax.Amount))))) : '') + tot(ret ? 'اترد فلوس' : 'المدفوع', egp(c, r.Paid)) + (rest > 0.009 ? tot(ret ? 'اتخصم من الحساب' : 'الباقي', egp(c, rest), ret ? '' : 'red') : '') + '</div>' },
          R.length ? { l: 'المرتجع (' + R.length + ')', h: () => table(['التاريخ', 'الأصناف', ['القيمة'], ['اترد فلوس']], R.map(c.posInv, c).map(i => [c.fmtDate(i.Date), L(c.invSummary(i), () => x.pushRec('invoices', i.ID, co)), c.fmt(i.Total), c.fmt(i.Paid)])) } : 0,
          tr.length ? { l: 'النقل', h: () => table(['البيان', 'على حساب', ['المبلغ'], 'محمّل على التكلفة'], tr.map(e => [e.Description || e.Category, src(e, c), c.fmt(e.Amount), yes(e.In_Cost) ? 'أيوه' : 'لأ'])) } : 0,
          ph.length ? { l: 'الصور (' + ph.length + ')', h: () => '<div class="o-photos">' + ph.map(id => '<a href="' + E(c.photoUrl(id)) + '" target="_blank" rel="noopener"><img src="' + E(c.photoThumb(id)) + '" alt="صورة" loading="lazy"></a>').join('') + '</div>' } : 0
        ]
      };
    }
  };

  /* سطور الفواتير: لتحليل المبيعات والمشتريات بالصنف والعميل والشهر */
  M.line = {
    name: 'تحليل الفواتير', rows: c => c.transactions, key: r => r.ID, date: r => r.Date, wh: (r, c) => c.txWh(r), title: r => r.Material_Name + ' — ' + r.Party, sort: { k: 'Date', d: -1 },
    search: r => [r.Party, r.Material_Name, r.Notes, r.Truck_No],
    fields: {
      Date: date('التاريخ', 'date'), Type: F('text', 'النوع', r => r.Type, { g: 1, map: TYPES }), Party: F('text', 'العميل / المورد', r => r.Party, { g: 1, cls: 'o-b' }), Material: F('text', 'الصنف', r => r.Material_Name, { g: 1 }),
      Cat: F('text', 'التصنيف', (r, c) => (c.materialById(r.Material_ID) || {}).Category || '', { g: 1 }), Wh: F('text', 'المخزن', (r, c) => c.whName(c.txWh(r)), { g: 1 }),
      Qty: F('qty', 'الكمية (طن)', (r, c) => ({ v: c.num(r.Qty), u: c.unitOf(r.Material_ID) }), { sum: 1 }), Price: F('money', 'السعر', (r, c) => c.txPrice(r)),
      Total: F('money', 'القيمة', r => r.Total, { sum: 1, cls: 'o-b' }), Cost: F('money', 'التكلفة', r => r.Type === SELL ? r.Cost_Total : '', { sum: 1, show: seeAll }),
      Profit: F('money', 'مجمل الربح', (r, c) => r.Type === SELL ? c.round(c.num(r.Total) - c.num(r.Cost_Total)) : '', { sum: 1, show: seeAll }),
      Disc: F('money', 'الخصومات', (r, c) => { const b = c.num(r.Unit_Price) / (c.num(r.Pack_Factor) || 1); return c.round(c.num(r.Disc_Qty) * b + c.num(r.Disc_Amount)) || ''; }, { sum: 1, show: full }), User: user
    },
    list: ['Date', 'Type', 'Party', 'Material', 'Qty', 'Price', 'Total', 'Profit'],
    filters: [[{ id: 'buy', l: 'شراء', f: r => r.Type === BUY }, { id: 'sell', l: 'بيع', f: r => r.Type === SELL }], [{ id: 'disc', l: 'فيها خصم', f: (r, c) => c.num(r.Disc_Qty) || c.num(r.Disc_Amount) }]],
    views: ['graph', 'pivot', 'list'], pivot: { r: ['Material'], c: ['Date:month'], m: ['Qty', 'Total'] }
  };

  /* ===================== الأصناف ===================== */
  const ST = { ok: ['متوفر', 'g'], low: ['قليل', 'o'], out: ['خلص', 'n'], neg: ['بالسالب', 'r'] };
  const mst = (r, c) => { const q = c.matQty(r); return q < -0.001 ? 'neg' : c.isLow(r) ? 'low' : q <= 0.0001 ? 'out' : 'ok'; };
  const per = (k, l, o) => F('price', l, r => ({ v: r[k], u: r.Unit }), o);
  M.mat = {
    name: 'الأصناف', rows: c => c.sortedMaterials, key: r => r.ID, sheet: 'Materials', title: r => r.Name, whKey: 'stockWh',
    search: r => [r.Name, r.Category, r.Notes],
    fields: {
      Name: F('text', 'الصنف', r => r.Name, { cls: 'o-b', h: (r, c) => E(r.Name) + (yes(r.For_Sorting) ? ' ' + B('للفرز', 't') : '') + (c.isLow(r) ? ' ' + DO.ic('fa-triangle-exclamation', 'o-red') : '') + c.shownPacks(r).map(p => '<small class="o-pk">' + E(p.Name + ' (' + c.fmt(p.Factor) + ' ' + r.Unit + ')') + '</small>').join('') }),
      Cat: F('text', 'التصنيف', r => nm(r.Category), { g: 1, cls: 'o-muted' }),
      Qty: F('qty', 'الرصيد (طن)', (r, c) => ({ v: c.matQty(r), u: r.Unit }), { sum: 1, cls: (r, c) => 'o-b' + (c.matQty(r) <= 0 ? ' o-red' : ''), h: (r, c) => E(c.qfmt(c.numT(c.matQty(r), r.Unit)) + ' ' + c.unitT(r.Unit)) + (c.packText(r, c.matQty(r)) ? '<small class="o-pk">' + E(c.packText(r, c.matQty(r))) + '</small>' : '') }),
      Whs: F('many', 'حسب المخزن', (r, c) => c.stockBreakdown(r.ID).map(s => c.whName(s.wh) + ': ' + c.qfmt(c.numT(s.qty, r.Unit))), { show: c => c.warehouses.length > 1, cls: 'o-muted' }),
      Buy: per('Buy_Price', 'شراء / طن', { cls: 'o-green' }), Sell: per('Sell_Price', 'بيع / طن', { cls: 'o-blue' }), Avg: per('Avg_Cost', 'متوسط / طن', { show: seeAll }),
      Value: F('money', 'القيمة', (r, c) => c.round(c.matQty(r) * c.num(r.Avg_Cost)), { sum: 1, cls: 'o-b', show: seeAll }),
      Min: F('qty', 'الحد الأدنى', r => ({ v: Number(r.Min_Stock) ? r.Min_Stock : '', u: r.Unit })), State: F('text', 'الحالة', mst, { g: 1, map: ST }),
      Ex: per('Extract_Price', 'سعر الاستخلاص', { show: seeAll }), Unit: F('text', 'الوحدة', r => r.Unit, { g: 1 }), Sorting: F('bool', 'للفرز', r => yes(r.For_Sorting), { g: 1 }), Notes: notes
    },
    list: ['Name', 'Cat', 'Qty', 'Whs', 'Buy', 'Sell', 'Avg', 'Value'],
    deco: (r, c) => c.isLow(r) ? 'low' : '',
    filters: [[{ id: 'has', l: 'له رصيد', f: (r, c) => c.matQty(r) > 0.0001 }, { id: 'low', l: 'أقل من الحد الأدنى', f: (r, c) => c.isLow(r) }, { id: 'out', l: 'خلص', f: (r, c) => Math.abs(c.matQty(r)) <= 0.0001 }, { id: 'neg', l: 'بالسالب', f: (r, c) => c.matQty(r) < -0.001 }], [{ id: 'mix', l: 'للفرز', f: r => yes(r.For_Sorting) }, { id: 'noprice', l: 'من غير سعر بيع', f: (r, c) => !c.num(r.Sell_Price) }]],
    pivot: { r: ['Cat'], c: ['State'], m: ['Qty', 'Value'] },
    card: (r, c) => {
      // رصيد كل مخزن: لو الصنف كله في مخزن واحد بيتكتب اسم المخزن بس (الكمية مكتوبة تحته)، ولو في كذا مخزن كل واحد بكميته وتحتهم «الإجمالي»
      const pk = c.packText(r, c.matQty(r)), wh = !c.stockWh && c.warehouses.length > 1 ? c.stockBreakdown(r.ID) : [], one = wh.length === 1 && Math.abs(wh[0].qty - c.matQty(r)) < 0.001;
      return {
      t: r.Name, av: r.Name.slice(0, 1), avi: yes(r.For_Sorting) ? 'fa-filter' : 'fa-cube', s: nm(r.Category), b: [yes(r.For_Sorting) ? ['للفرز — ما اتصفاش', 't'] : 0, mst(r, c) !== 'ok' ? ST[mst(r, c)] : 0],
      lines: [['شراء / ' + c.unitT(r.Unit), c.fmt(c.kgU(r.Unit) ? c.rnd(c.num(r.Buy_Price) * 1000, 2) : r.Buy_Price), 'o-green'], ['بيع / ' + c.unitT(r.Unit), c.fmt(c.kgU(r.Unit) ? c.rnd(c.num(r.Sell_Price) * 1000, 2) : r.Sell_Price), 'o-blue'], c.seeAll ? ['متوسط التكلفة', c.perT(r.Avg_Cost, r.Unit)] : 0].concat(c.shownPacks(r).map(p => p.Name + ' (' + c.fmt(p.Factor) + ' ' + r.Unit + '): بيع ' + c.fmt(p.Sell_Price) + (c.num(p.Buy_Price) ? ' / شراء ' + c.fmt(p.Buy_Price) : ''))),
      html: wh.length ? '<div class="o-tags">' + wh.map(s => '<span>' + E(c.whName(s.wh) + (one ? '' : ': ' + c.qtyT(s.qty, r.Unit))) + '</span>').join('') + '</div>' : '',
      vl: wh.length && !one ? 'الإجمالي' : '', v: c.qtyT(c.matQty(r), r.Unit) + (pk ? ' · ' + pk : ''), vc: c.matQty(r) <= 0 ? 'o-red' : ''
      };
    },
    acts: [
      { id: 'buy', l: 'شراء', i: 'fa-truck-ramp-box', ic: 'text-emerald-600', q: 1, show: write, run: (r, x) => x.openTxModal(BUY, r) },
      { id: 'sell', l: 'بيع', i: 'fa-hand-holding-dollar', ic: 'text-blue-600', q: 1, show: write, run: (r, x) => x.openTxModal(SELL, r) },
      { id: 'move', l: 'نقل لمخزن تاني', s: 'نقل', i: 'fa-dolly', ic: 'text-violet-600', q: 1, show: write, run: (r, x) => x.openMoveModal('نقل', r) },
      { id: 'waste', l: 'هالك', i: 'fa-dumpster-fire', ic: 'text-rose-600', show: write, run: (r, x) => x.openMoveModal('هالك', r) },
      { id: 'sort', l: 'فرز الصنف', i: 'fa-filter', ic: 'text-teal-600', show: admin, run: (r, x) => x.openSort(r) },
      { id: 'into', l: 'إضافة مخزون (من غير توريد)', i: 'fa-square-plus', ic: 'text-emerald-600', show: admin, run: (r, x) => x.openSortInto(r) },
      { id: 'count', l: 'جرد الصنف', i: 'fa-clipboard-check', show: admin, run: (r, x) => x.openMoveModal('جرد', r) },
      { id: 'hist', l: 'سجل الأسعار', i: 'fa-chart-line', q: 1, show: seeAllRow, run: (r, x) => x.openPriceHistory(r) },
      { id: 'edit', l: 'تعديل الصنف', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.openMaterialModal(r) },
      del('deleteMaterial', r => 'حذف الصنف ' + r.Name + '؟')
    ],
    del: 'deleteMaterial',
    form: (r, c, x) => {
      const co = c.company.id, inv = c.invoices.filter(i => i.lines.some(l => String(l.Material_ID) === String(r.ID))), n = t => inv.filter(i => i.Type === t), q = t => c.transactions.filter(l => l.Type === t && String(l.Material_ID) === String(r.ID)).reduce((s, l) => s + c.num(l.Qty), 0);
      const pr = (l, v) => [l + ' / ' + c.unitT(r.Unit), c.fmt(c.kgU(r.Unit) ? c.rnd(c.num(v) * 1000, 2) : v)], only = { fv: [{ f: 'Items', v: r.Name, l: r.Name }] };
      return {
        icon: 'fa-cube', sub: nm(r.Category), badge: [ST[mst(r, c)], yes(r.For_Sorting) ? ['للفرز', 't'] : 0],
        smart: [
          { i: 'fa-warehouse', v: c.qtyT(c.num(r.Stock), r.Unit), l: 'الرصيد', run: () => x.pushAct('stocklines', { fv: [{ f: 'Material', v: r.Name, l: r.Name }], all: 1 }) },
          { i: 'fa-arrows-left-right', v: 'الحركة', l: 'داخل وخارج', run: () => x.pushAct('itemmoves', { fv: [{ f: 'Material', v: r.Name, l: r.Name }], all: 1 }) },
          { i: 'fa-truck-ramp-box', v: c.qtyT(q(BUY), r.Unit), l: n(BUY).length + ' فاتورة شراء', run: () => x.pushAct('purchases', Object.assign({ all: 1 }, only)) },
          { i: 'fa-file-invoice-dollar', v: c.qtyT(q(SELL), r.Unit), l: n(SELL).length + ' فاتورة بيع', run: () => x.pushAct('sales', Object.assign({ all: 1 }, only)) },
          c.seeAll ? { i: 'fa-coins', v: egp(c, c.round(Math.max(c.num(r.Stock), 0) * c.matAvg(r.ID))), l: 'قيمة المخزون' } : 0
        ],
        a: [pr('سعر الشراء', r.Buy_Price), pr('سعر البيع', r.Sell_Price), c.seeAll ? pr('متوسط التكلفة', r.Avg_Cost) : 0, c.seeAll && c.num(r.Extract_Price) ? pr('سعر الاستخلاص', r.Extract_Price) : 0],
        b: [['الوحدة', r.Unit], ['التصنيف', nm(r.Category) || '—'], c.num(r.Min_Stock) ? ['الحد الأدنى', c.qtyT(r.Min_Stock, r.Unit)] : 0, r.Notes ? ['ملاحظات', r.Notes] : 0],
        tabs: [
          { l: 'حسب المخزن', h: () => table(['المخزن', ['الرصيد'], ...(c.seeAll ? [['القيمة']] : [])], c.stockBreakdown(r.ID).map(s => [c.whName(s.wh), c.qtyT(s.qty, r.Unit)].concat(c.seeAll ? [c.fmt(c.round(Math.max(s.qty, 0) * c.matAvg(r.ID)))] : []))) },
          c.shownPacks(r).length ? { l: 'العبوات', h: () => table(['العبوة', ['الوزن'], ['شراء'], ['بيع']], c.shownPacks(r).map(p => [p.Name, c.fmt(p.Factor) + ' ' + r.Unit, c.fmt(p.Buy_Price), c.fmt(p.Sell_Price)])) } : 0,
          { l: 'آخر الحركات', h: () => { const l = DO.matMoves(c).filter(m => String(m.Material_ID) === String(r.ID)).slice(-12).reverse(); return table(['التاريخ', 'الحركة', 'المخزن', ['الكمية']], l.map(m => [m.Date ? c.fmtDate(m.Date) : '—', m.kind + (m.who ? ' — ' + m.who : ''), c.whName(m.wh), { h: '<b class="' + (m.q < 0 ? 'o-red' : 'o-green') + '">' + E((m.q > 0 ? '+' : '−') + c.qtyT(Math.abs(m.q), r.Unit)) + '</b>' }])); } }
        ]
      };
    }
  };
  function seeAllRow(r, c) { return c.seeAll; }

  /* كل داخل وخارج لكل صنف في كل مخزن. الفرق عن الرصيد الحالي = رصيد أول المدة */
  DO.matMoves = c => memo('do:matmoves', c.data, () => {
    const out = [], sum = {}, d = c.data, num = c.num.bind(c);
    const add = (id, date, mid, wh, q, kind, o) => { if (!q) return; const k = mid + '|' + wh; sum[k] = (sum[k] || 0) + q; out.push(Object.assign({ ID: id, Date: date, Material_ID: mid, wh, q, kind }, o)); };
    c.transactions.forEach(t => add('T' + t.ID, t.Date, t.Material_ID, c.txWh(t), (t.Type === BUY ? 1 : -1) * num(t.Qty), t.Return_Of ? 'مرتجع ' + t.Type : t.Type, { who: t.Party, User: t.User, ref: ['invoices', t.Invoice_ID || t.ID] }));
    c.pendingHolds.forEach(h => h.lines.forEach(t => add('H' + t.ID, t.Date, t.Material_ID, c.txWh(t), (t.Type === BUY ? 1 : -1) * num(t.Qty), 'تحت المعاينة', { who: t.Party, User: t.User, ref: ['holds', h.ID] })));
    (d.StockMoves || []).forEach(m => {
      const o = { User: m.User, ref: ['stockmoves', m.ID] };
      if (m.Type === 'نقل') { add('M' + m.ID, m.Date, m.Material_ID, m.From_Warehouse, -num(m.Qty_Sent), 'نقل', Object.assign({ who: 'إلى ' + c.whName(m.To_Warehouse) }, o)); add('N' + m.ID, m.Date, m.Material_ID, m.To_Warehouse, num(m.Qty_Received), 'نقل', Object.assign({ who: 'من ' + c.whName(m.From_Warehouse) }, o)); }
      else add('M' + m.ID, m.Date, m.Material_ID, m.From_Warehouse, -num(m.Waste_Qty), m.Type, Object.assign({ who: m.Notes || '' }, o));
    });
    (d.Sorts || []).forEach(r => add('S' + r.ID, r.Date, r.Material_ID, r.Warehouse_ID, (r.Role === 'خام' ? -1 : 1) * num(r.Qty), 'فرز', { User: r.User, ref: ['sorts', 'S' + r.Batch_ID] }));
    (d.Extracts || []).forEach(r => add('X' + r.ID, r.Date, r.Material_ID, r.Warehouse_ID, num(r.Qty), 'استخلاص', { who: 'من ' + r.Source_Name, User: r.User, ref: ['sorts', 'X' + r.Batch_ID] }));
    (d.Settlements || []).forEach(r => add('E' + r.ID, r.Date, r.Source_ID, r.Warehouse_ID, -num(r.Qty), 'تصفية فرز', { User: r.User }));
    (d.PartnerTx || []).filter(r => r.Type === 'بضاعة').forEach(r => add('P' + r.ID, r.Date, r.Material_ID, r.Warehouse_ID, -num(r.Qty), 'سحب شريك', { who: c.partnerName(r.Partner_ID), User: r.User, ref: ['partnertx', r.ID] }));
    out.sort((a, b) => new Date(a.Date) - new Date(b.Date));
    const open = [], seen = {};
    (d.Stock || []).forEach(s => { const k = s.Material_ID + '|' + s.Warehouse_ID; seen[k] = 1; const v = Math.round((num(s.Qty) - (sum[k] || 0)) * 10000) / 10000; if (Math.abs(v) > 0.001) open.push({ ID: 'O' + k, Date: '', Material_ID: s.Material_ID, wh: s.Warehouse_ID, q: v, kind: 'رصيد أول المدة' }); });
    Object.keys(sum).forEach(k => { if (seen[k] || Math.abs(sum[k]) <= 0.001) return; const [m, w] = k.split('|'); open.push({ ID: 'O' + k, Date: '', Material_ID: m, wh: w, q: -Math.round(sum[k] * 10000) / 10000, kind: 'رصيد أول المدة' }); });
    return open.concat(out);
  });
  const matF = F('text', 'الصنف', (r, c) => (c.materialById(r.Material_ID) || {}).Name || r.Material_Name || '؟', { g: 1, cls: 'o-b' });
  const catF = F('text', 'التصنيف', (r, c) => nm((c.materialById(r.Material_ID) || {}).Category), { g: 1 });
  M.itemmove = {
    name: 'حركة الأصناف', rows: DO.matMoves, key: r => r.ID, date: r => r.Date || '2000-01-01', wh: r => r.wh, title: r => r.kind, sort: { k: 'Date', d: -1 }, search: (r, c) => [(c.materialById(r.Material_ID) || {}).Name, r.kind, r.who],
    fields: {
      Date: F('datetime', 'التاريخ', r => r.Date, { g: 1 }), Material: matF, Cat: catF, Wh: F('text', 'المخزن', (r, c) => c.whName(r.wh), { g: 1 }), Kind: F('text', 'الحركة', r => r.kind, { g: 1 }), Who: F('text', 'البيان', r => r.who || '', { cls: 'o-muted' }),
      In: F('qty', 'داخل', (r, c) => ({ v: r.q > 0 ? r.q : '', u: c.unitOf(r.Material_ID) }), { sum: 1, cls: 'o-green' }), Out: F('qty', 'خارج', (r, c) => ({ v: r.q < 0 ? -r.q : '', u: c.unitOf(r.Material_ID) }), { sum: 1, cls: 'o-red' }),
      Net: F('qty', 'الصافي', (r, c) => ({ v: r.q, u: c.unitOf(r.Material_ID) }), { sum: 1 }), User: user
    },
    list: ['Date', 'Material', 'Kind', 'Who', 'Wh', 'In', 'Out', 'Net'], filters: [[{ id: 'in', l: 'داخل', f: r => r.q > 0 }, { id: 'out', l: 'خارج', f: r => r.q < 0 }]],
    views: ['list', 'pivot', 'graph'], pivot: { r: ['Material'], c: ['Kind'], m: ['Net'] }
  };
  M.stockline = {
    name: 'المخزون بالمخزن', rows: c => memo('do:sl', c.data, () => (c.data.Stock || []).filter(s => Math.abs(c.num(s.Qty)) > 0.0001 && c.materialById(s.Material_ID)).map(s => ({ ID: s.Material_ID + '@' + s.Warehouse_ID, Material_ID: s.Material_ID, wh: s.Warehouse_ID, q: c.num(s.Qty) }))),
    key: r => r.ID, wh: r => r.wh, title: (r, c) => (c.materialById(r.Material_ID) || {}).Name, search: (r, c) => [(c.materialById(r.Material_ID) || {}).Name, c.whName(r.wh)], sort: { k: 'Qty', d: -1 },
    fields: {
      Material: matF, Cat: catF, Wh: F('text', 'المخزن', (r, c) => c.whName(r.wh), { g: 1 }), Qty: F('qty', 'الكمية (طن)', (r, c) => ({ v: r.q, u: c.unitOf(r.Material_ID) }), { sum: 1, cls: 'o-b' }),
      Avg: F('price', 'متوسط / طن', (r, c) => ({ v: c.matAvg(r.Material_ID), u: c.unitOf(r.Material_ID) }), { show: seeAll }), Value: F('money', 'القيمة', (r, c) => c.round(Math.max(r.q, 0) * c.matAvg(r.Material_ID)), { sum: 1, show: seeAll })
    },
    list: ['Material', 'Cat', 'Wh', 'Qty', 'Avg', 'Value'], views: ['pivot', 'list', 'graph'], pivot: { r: ['Material'], c: ['Wh'], m: ['Qty'] }
  };
  const AWAY = '<small>في حساباته</small>', whItems = (r, c) => (c.data.Stock || []).filter(s => String(s.Warehouse_ID) === String(r.ID) && c.num(s.Qty) > 0.0001).length, whWorkers = (r, c) => c.activeWorkers.filter(w => w.Warehouse_ID === r.ID).length;
  M.wh = {
    name: 'المخازن', rows: c => c.whListAll, key: r => r.ID, sheet: 'Warehouses', title: r => r.Name, search: r => [r.Name, r.Location, r.Notes],
    fields: {
      Name: F('text', 'المخزن', r => r.Name, { cls: 'o-b', h: (r, c) => E(r.Name) + (c.isPrivateWh(r.ID) ? ' ' + B('خاص', 'v') : '') + (c.isClosedWh(r.ID) ? ' ' + B('مقفول', 'r') : '') }), Location: F('text', 'المكان', r => r.Location || ''), Cb: F('text', 'الخزنة', (r, c) => r.Cashbox_ID ? c.cbName(r.Cashbox_ID) : 'بدون خزنة'),
      Items: F('num', 'أصناف', whItems, { h: (r, c) => c.whAway(r.ID) ? AWAY : String(whItems(r, c)) }), Value: F('money', 'قيمة البضاعة', (r, c) => c.round(c.stockValue(r.ID)), { sum: 1, show: seeAll, cls: 'o-b', h: (r, c) => c.whAway(r.ID) ? AWAY : E(c.fmt(c.stockValue(r.ID))) }),
      Workers: F('num', 'عمال', whWorkers, { h: (r, c) => c.whAway(r.ID) ? AWAY : String(whWorkers(r, c)) }), Notes: notes
    },
    list: ['Name', 'Location', 'Cb', 'Items', 'Value'], views: ['kanban', 'list'],
    card: (r, c) => ({ t: r.Name, avi: c.isClosedWh(r.ID) ? 'fa-box-archive' : c.isPrivateWh(r.ID) ? 'fa-lock' : 'fa-warehouse', av: 'م', s: [c.isClosedWh(r.ID) ? 'مقفول' : '', c.isPrivateWh(r.ID) ? 'خاص — حساباته منفصلة' : '', r.Location || ''].filter(Boolean).join(' · '), lines: [['الخزنة', r.Cashbox_ID ? c.cbName(r.Cashbox_ID) : 'بدون خزنة'], ['أصناف', c.whAway(r.ID) ? 'في حساباته' : String(whItems(r, c))]], v: c.seeAll && !c.whAway(r.ID) ? egp(c, c.stockValue(r.ID)) : '' }),
    acts: [
      { id: 'stock', l: 'الأصناف اللي فيه', s: 'الأصناف', i: 'fa-boxes-stacked', q: 1, run: (r, x) => { x.pushAct('materials', { flt: { has: true } }); x.stockWh = r.ID; } },
      { id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.openWarehouseModal(r) }, del('deleteWarehouse', r => 'حذف ' + r.Name + '؟'),
      // المخزن الخاص والإقفال (js/books.js)
      { id: 'book', l: 'افتح حساباته', i: 'fa-lock-open', show: (r, c) => c.isPrivateWh(r.ID) && c.whBook !== String(r.ID) && !c.bookLocked && c.seeAll, run: (r, x) => x.switchBook(r.ID) },
      { id: 'privon', l: 'خليه مخزن خاص', i: 'fa-lock', show: (r, c) => c.isOwner && !c.whBook && !c.isPrivateWh(r.ID) && !c.isClosedWh(r.ID), run: (r, x) => x.openPrivW(r, 'private', true) },
      { id: 'privoff', l: 'دمج حساباته مع الشركة', i: 'fa-code-merge', show: (r, c) => c.isOwner && c.isPrivateWh(r.ID), run: (r, x) => x.openPrivW(r, 'private', false) },
      { id: 'close', l: 'إنهاء عمل المخزن وإخفاؤه', i: 'fa-box-archive', show: (r, c) => c.isOwner && !c.isClosedWh(r.ID), run: (r, x) => x.openPrivW(r, 'close', true) },
      { id: 'reopen', l: 'رجّعه للشغل', i: 'fa-rotate-left', show: (r, c) => c.isOwner && c.isClosedWh(r.ID), run: (r, x) => x.openPrivW(r, 'close', false) }
    ], del: 'deleteWarehouse'
  };
  const MV = { 'نقل': ['نقل', 'v'], 'هالك': ['هالك', 'r'], 'جرد': ['جرد', 'n'], 'إضافة': ['إضافة', 'g'] };
  const mvQty = (r, c) => r.Type === 'نقل' ? c.moveQtyText(r, r.Qty_Sent) + ' ← ' + c.moveQtyText(r, r.Qty_Received) : r.Type === 'جرد' ? c.qtyT(r.Qty_Sent, c.unitOf(r.Material_ID)) + ' ← ' + c.qtyT(r.Qty_Received, c.unitOf(r.Material_ID)) : r.Type === 'إضافة' ? '+' + c.moveQtyText(r, r.Qty_Received) : c.moveQtyText(r, r.Waste_Qty);
  const onlyWaste = (r, c) => r.Type === 'هالك' && c.num(r.Waste_Qty) > 0; // سطر «هالك / عجز» لوحده كفاية: الكمية هي نفسها
  M.move = {
    name: 'حركات المخزون', rows: c => c.data.StockMoves || [], key: r => r.ID, date: r => r.Date, wh: r => [r.From_Warehouse, r.To_Warehouse], sheet: 'StockMoves', type: 'move', title: r => r.Type + ' — ' + r.Material_Name, sort: { k: 'Date', d: -1 }, search: r => [r.Material_Name, r.Notes, r.Type],
    fields: {
      Date: date(), Type: F('text', 'الحركة', r => r.Type, { g: 1, map: MV, h: (r, c) => flag(MV, r.Type, r) + (r.Type === 'إضافة' && c.isAdmin ? ' ' + B('من غير مصدر', 'o') : '') }), Material: F('text', 'الصنف', r => r.Material_Name, { g: 1, cls: 'o-b' }),
      From: F('text', 'من مخزن', (r, c) => c.whName(r.From_Warehouse), { g: 1 }), To: F('text', 'إلى مخزن', (r, c) => r.To_Warehouse ? c.whName(r.To_Warehouse) : '', { g: 1 }), QtyT: F('text', 'الكمية', mvQty, { cls: 'n' }),
      Sent: F('qty', 'المرسل', (r, c) => ({ v: r.Type === 'نقل' ? c.num(r.Qty_Sent) : '', u: c.unitOf(r.Material_ID) }), { sum: 1, nolist: 1 }), Waste: F('qty', 'هالك / فرق', (r, c) => ({ v: c.num(r.Waste_Qty) || '', u: c.unitOf(r.Material_ID) }), { sum: 1, cls: (r, c) => c.num(r.Waste_Qty) > 0 ? 'o-red' : c.num(r.Waste_Qty) < 0 ? 'o-green' : '' }),
      Value: F('money', 'القيمة', (r, c) => c.num(r.Cost_Value), { sum: 1, show: seeAll }), Notes: notes, User: user
    },
    xl: ['Notes', 'User'], wa: (r, c) => ({ t: '⚪ ' + r.Type + ' ' + r.Material_Name + ' ' + mvQty(r, c) + (r.Type === 'نقل' ? ' من ' + c.whName(r.From_Warehouse) + ' إلى ' + c.whName(r.To_Warehouse) : ' — ' + c.whName(r.From_Warehouse)) }),
    list: ['Date', 'Type', 'Material', 'From', 'To', 'QtyT', 'Waste', 'Value', 'User'], filters: [['نقل', 'هالك', 'جرد', 'إضافة'].map(t => ({ id: 't:' + t, l: t, f: r => r.Type === t })), [{ id: 'waste', l: 'فيها هالك أو عجز', f: (r, c) => c.num(r.Waste_Qty) > 0 }, { id: 'edited', l: 'معدّلة', f: r => !!r.Edited_By }]],
    pivot: { r: ['Material'], c: ['Type'], m: ['Waste', 'Value'] }, cal: (r, c) => ({ t: r.Material_Name, v: r.Type, c: r.Type === 'هالك' ? 'r' : 'p' }),
    card: (r, c) => ({ t: r.Material_Name, av: r.Type, avi: r.Type === 'نقل' ? 'fa-dolly' : r.Type === 'هالك' ? 'fa-dumpster-fire' : r.Type === 'جرد' ? 'fa-clipboard-check' : 'fa-square-plus', avc: r.Type === 'نقل' ? '#6d28d9' : r.Type === 'هالك' ? '#be123c' : '#475569', s: c.fmtDate(r.Date, true) + ' · ' + r.User, lines: [r.Type === 'نقل' ? c.whName(r.From_Warehouse) + ' ← ' + c.whName(r.To_Warehouse) : c.whName(r.From_Warehouse), onlyWaste(r, c) ? 0 : ['الكمية', mvQty(r, c)], c.num(r.Waste_Qty) ? [c.num(r.Waste_Qty) > 0 ? 'هالك / عجز' : 'زيادة', c.moveQtyText(r, Math.abs(r.Waste_Qty)), c.num(r.Waste_Qty) > 0 ? 'o-red' : 'o-green'] : 0, r.Notes || 0], b: [MV[r.Type], r.Edited_By ? ['معدّل', 'n'] : 0, r.Type === 'إضافة' ? ['من غير مصدر', 'o'] : 0], v: c.seeAll && c.num(r.Cost_Value) ? egp(c, r.Cost_Value) : '' }),
    acts: [
      { id: 'print', l: 'طباعة', i: 'fa-print', q: 1, run: (r, x) => x.printMove(r) }, { id: 'pdf', l: 'PDF', i: 'fa-file-pdf', q: 1, run: (r, x) => x.asPdf(() => x.printMove(r)) }, edit('move'),
      { id: 'src', l: 'حدد المصدر (تتحسب فرز)', s: 'حدد المصدر', i: 'fa-filter', q: 1, show: (r, c) => c.isAdmin && r.Type === 'إضافة', run: (r, x) => x.openSortFromAdd(r) },
      del('deleteStockMove', 'حذف هذه الحركة؟ سيتم عكس أثرها على المخزون.')
    ], del: 'deleteStockMove',
    form: (r, c, x) => ({
      icon: 'fa-dolly', sub: r.ID, badge: [MV[r.Type]], a: [['الصنف', mat(c, x, r.Material_ID, r.Material_Name)], [r.Type === 'نقل' ? 'من مخزن' : 'المخزن', c.whName(r.From_Warehouse)], r.To_Warehouse ? ['إلى مخزن', c.whName(r.To_Warehouse)] : 0, r.Notes ? ['ملاحظات', r.Notes] : 0],
      b: [['التاريخ', c.fmtDate(r.Date, true)], onlyWaste(r, c) ? 0 : [r.Type === 'جرد' ? 'دفتري ← فعلي' : r.Type === 'نقل' ? 'مرسل ← مستلم' : 'الكمية', mvQty(r, c)], c.num(r.Waste_Qty) ? [c.num(r.Waste_Qty) > 0 ? 'هالك / عجز' : 'زيادة', { h: '<b class="' + (c.num(r.Waste_Qty) > 0 ? 'o-red' : 'o-green') + '">' + E(c.moveQtyText(r, Math.abs(r.Waste_Qty))) + '</b>' }] : 0, c.seeAll && c.num(r.Cost_Value) ? ['القيمة', egp(c, r.Cost_Value)] : 0, ['سجّلها', r.User]]
    })
  };

  /* ===================== الفرز والاستخلاص ===================== */
  const SK = { 'فرز': ['فرز', 't'], 'استخلاص': ['استخلاص', 'b'] };
  M.sort = {
    name: 'الفرز', rows: c => memo('do:sort', c.data, () => c.sortBatches.map(b => ({ ID: 'S' + b.ID, kind: 'فرز', b, Date: b.Date, wh: b.Warehouse_ID, User: b.User, Notes: b.Notes, Edited_By: b.Edited_By, src: b.raw.Material_Name, srcId: b.raw.Material_ID, qty: c.num(b.raw.Qty), outs: b.outputs, waste: b.wasteQty, value: b.outputValue, gain: b.gain, yield: c.sortYield(b) }))
      .concat(c.extractBatches.map(b => ({ ID: 'X' + b.ID, kind: 'استخلاص', b, Date: b.Date, wh: b.Warehouse_ID, User: b.User, Notes: b.Notes, Edited_By: b.Edited_By, src: b.Source_Name, srcId: b.Source_ID, qty: '', outs: b.lines, waste: '', value: b.value, gain: b.gain, yield: '', settled: !!b.Settle_ID })))),
    key: r => r.ID, date: r => r.Date, wh: r => r.wh, sheet: 'Sorts', ids: r => [r.b.ID], title: r => r.kind + ' — ' + r.src, sort: { k: 'Date', d: -1 }, search: r => [r.src, r.Notes].concat(r.outs.map(o => o.Material_Name)),
    fields: {
      Date: date(), Kind: F('text', 'النوع', r => r.kind, { g: 1, map: SK, h: r => flag(SK, r.kind, r) + (r.settled ? ' ' + B('اتصفى', 'n') : '') }), Src: F('text', 'الصنف الأصلي', r => r.src, { g: 1, cls: 'o-b' }), Qty: F('qty', 'الكمية', (r, c) => ({ v: r.qty, u: c.unitOf(r.srcId) }), { sum: 1 }),
      Outs: F('many', 'طلع منه', (r, c) => r.outs.map(o => o.Material_Name + ' ' + c.qtyT(o.Qty, c.unitOf(o.Material_ID))), { cls: 'o-muted' }), Waste: F('qty', 'الهالك', (r, c) => ({ v: r.waste, u: c.unitOf(r.srcId) }), { sum: 1, cls: 'o-red' }), Yield: F('pct', 'نسبة الاستخراج', r => r.yield),
      Value: F('money', 'قيمة الناتج', (r, c) => c.round(r.value), { sum: 1, show: seeAll }), Gain: F('money', 'المكسب', (r, c) => c.round(r.gain), { sum: 1, show: seeAll, cls: r => r.gain < -0.009 ? 'o-red' : 'o-green' }), Wh: F('text', 'المخزن', (r, c) => c.whName(r.wh), { g: 1 }), Notes: notes, User: user
    },
    xl: ['Value', 'Notes', 'User'],
    xls: (x, rows) => {
      const money = rows.every(z => z.c.seeAll), src = new Set(rows.map(z => z.co + '|' + z.r.srcId));
      const st = money ? x.viewCos.flatMap(c => (c.data.Settlements || []).filter(s => src.has(c.company.id + '|' + s.Source_ID) && c.inRange(s.Date) && c.inWh(s.Warehouse_ID)).sort(c.byDateDesc).map(s => xr(x, c, c.settleRow(s)))) : [];
      return [{ name: 'الأصناف المستخلصة', head: xh(x, ['التاريخ', 'المخزن', 'العملية', 'الخلطة', 'الصنف', 'الكمية', 'الوحدة'].concat(money ? ['السعر', 'القيمة', 'مكسب مبكر'] : [], ['الحالة', 'ملاحظات', 'المستخدم'])),
        rows: rows.flatMap(({ c, r }) => r.outs.map(o => { const u = c.unitOf(o.Material_ID), q = c.num(o.Qty); return xr(x, c, [c.xd(r.Date), c.whName(r.wh), r.kind, r.src, o.Material_Name, c.xq(q, u), c.unitT(u)].concat(money ? [c.xp(q ? c.num(o.Value) / q : 0, u), c.xn(o.Value), r.kind === 'استخلاص' ? c.xn(o.Gain) : ''] : [], [r.kind === 'فرز' ? '' : r.settled ? 'اتصفى' : 'مفتوح', r.Notes || '', r.User || ''])); })) },
        st.length ? { name: 'التصفيات', head: xh(x, x.settleHead()), rows: st } : null];
    },
    wa: (r, c) => { const o = r.outs.map(l => l.Material_Name + ' ' + c.qtyT(l.Qty, c.unitOf(l.Material_ID))).join('، '), v = c.seeAll ? r.value : 0; return { t: '🔵 ' + (r.kind === 'فرز' ? 'فرز ' + r.src + ' ' + c.qtyT(r.qty, c.unitOf(r.srcId)) + ': ' + o + (c.num(r.waste) ? '، هالك ' + c.qtyT(r.waste, c.unitOf(r.srcId)) : '') : 'استخلاص من ' + r.src + ': ' + o) + (v ? ' = ' + egp(c, v) : ''), k: r.kind, v }; },
    list: ['Date', 'Kind', 'Src', 'Qty', 'Outs', 'Waste', 'Yield', 'Gain', 'Wh', 'User'], filters: [[{ id: 'k1', l: 'فرز', f: r => r.kind === 'فرز' }, { id: 'k2', l: 'استخلاص', f: r => r.kind === 'استخلاص' }], [{ id: 'loss', l: 'بخسارة', show: seeAll, f: r => r.gain < -0.009 }, { id: 'open', l: 'استخلاص ما اتصفاش', f: r => r.kind === 'استخلاص' && !r.settled }]], pivot: { r: ['Src'], c: ['Date:month'], m: ['Qty', 'Gain'] },
    card: (r, c) => ({ t: r.src + (r.qty ? ' ' + c.qtyT(r.qty, c.unitOf(r.srcId)) : ''), av: 'ف', avi: 'fa-filter', avc: '#0e7490', s: c.fmtDate(r.Date, true) + ' · ' + c.whName(r.wh) + ' · ' + r.User, lines: r.outs.map(o => [o.Material_Name, c.qtyT(o.Qty, c.unitOf(o.Material_ID)) + (c.seeAll ? ' · ' + c.fmt(o.Value) + ' ج' : '')]).concat(c.seeAll && r.outs.length > 1 ? [['قيمة الناتج', egp(c, r.value)]] : []).concat(r.kind === 'فرز' ? [['هالك ' + c.qtyT(r.waste, c.unitOf(r.srcId)), 'استخراج ' + r.yield + '%', 'o-red']] : []).concat(r.Notes ? [r.Notes] : []), b: [SK[r.kind], r.settled ? ['اتصفى', 'n'] : 0], v: c.seeAll && Math.abs(r.gain) > 0.009 ? (r.gain >= 0 ? 'ربح ' : 'خسارة ') + c.fmt(Math.abs(r.gain)) : '', vc: r.gain < 0 ? 'o-red' : 'o-green' }),
    acts: [
      { id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: (r, c) => c.isAdmin && !r.settled, run: (r, x) => r.kind === 'فرز' ? x.openSort(null, r.b) : x.openEdit({ type: 'ex', rec: r.b }) },
      { id: 'del', l: 'حذف', i: 'fa-trash', del: 1, show: (r, c) => c.isAdmin && !r.settled, run: (r, x) => r.kind === 'فرز' ? x.confirmDelete('deleteSort', r.b.ID, 'حذف عملية الفرز؟ الكميات والقيمة هترجع للأصل.') : x.confirmDelete('deleteExtract', r.b.ID, 'حذف الاستخلاص؟ الأصناف هتتشال من المخزون.') }
    ],
    form: (r, c, x) => ({
      icon: 'fa-filter', sub: r.b.ID, badge: [SK[r.kind], r.settled ? ['اتصفى', 'n'] : 0], byId: r.b.ID, a: [['الصنف الأصلي', mat(c, x, r.srcId, r.src)], r.qty !== '' ? ['الكمية', c.qtyT(r.qty, c.unitOf(r.srcId))] : 0, ['المخزن', c.whName(r.wh)], r.Notes ? ['ملاحظات', r.Notes] : 0],
      b: [['التاريخ', c.fmtDate(r.Date, true)], r.waste !== '' ? ['الهالك', c.qtyT(r.waste, c.unitOf(r.srcId))] : 0, r.yield !== '' ? ['نسبة الاستخراج', r.yield + '%'] : 0, c.seeAll ? [r.gain >= 0 ? 'المكسب' : 'الخسارة', egp(c, Math.abs(c.round(r.gain)))] : 0, ['سجّلها', r.User]],
      tabs: [{ l: 'اللي طلع منه', h: () => table(['الصنف', ['الكمية'], ...(c.seeAll ? [['القيمة']] : [])], r.outs.map(o => [mat(c, x, o.Material_ID, o.Material_Name), c.qtyT(o.Qty, c.unitOf(o.Material_ID))].concat(c.seeAll ? [c.fmt(o.Value)] : []))) }]
    })
  };

  /* ===================== العملاء والموردين ===================== */
  const PS = { d: ['عليه', 'g'], c: ['له', 'r'], z: ['خالص', 'n'] };
  const ps = r => r.balance > 0.001 ? 'd' : r.balance < -0.001 ? 'c' : 'z';
  const lastOf = c => memo('do:last', c.data, () => { const m = {}, see = (n, d, k) => { n = nm(n); const o = m[n] || (m[n] = { last: '', buy: 0, sell: 0, n: 0 }); if (!o.last || new Date(d) > new Date(o.last)) o.last = d; if (k) { o[k[0]] += k[1]; o.n++; } }; c.invoices.forEach(i => see(i.Party, i.Date, [i.Type === BUY ? 'buy' : 'sell', i.Total])); (c.data.Payments || []).forEach(p => see(p.Party, p.Date)); return m; });
  const pl = (r, c) => lastOf(c)[nm(r.Name)] || { last: '', buy: 0, sell: 0, n: 0 };
  M.party = {
    name: 'العملاء والموردين', rows: c => memo('do:parties', c.data, () => c.allParties), key: r => nm(r.Name), sheet: 'Parties', ids: r => [r.ID], title: r => r.Name, sort: { k: 'Abs', d: -1 }, search: r => [r.Name, r.Phone, r.Kind, r.Tax_No, r.Notes],
    fields: {
      Name: F('text', 'الاسم', r => r.Name, { cls: 'o-b' }), Kind: F('text', 'النوع', r => r.Kind || '', { g: 1 }), Phone: F('text', 'الهاتف', r => r.Phone || '', { h: r => r.Phone ? '<a class="o-lnk" dir="ltr" href="tel:' + E(r.Phone) + '">' + E(r.Phone) + '</a>' : '' }),
      Bal: F('money', 'الرصيد', (r, c) => c.round(Math.abs(r.balance)), { show: full, cls: r => 'o-b ' + (ps(r) === 'd' ? 'o-green' : ps(r) === 'c' ? 'o-red' : '') }), State: F('text', 'الحالة', ps, { g: 1, map: PS, show: full }),
      In: F('money', 'مستحق لنا', (r, c) => r.balance > 0 ? c.round(r.balance) : 0, { sum: 1, show: full }), Out: F('money', 'مستحق علينا', (r, c) => r.balance < 0 ? c.round(-r.balance) : 0, { sum: 1, show: full }), Abs: F('num', 'الرصيد', r => Math.abs(r.balance), { nolist: 1 }),
      Buy: F('money', 'مشترياتنا منه', (r, c) => c.round(pl(r, c).buy), { sum: 1, show: full }), Sell: F('money', 'مبيعاتنا له', (r, c) => c.round(pl(r, c).sell), { sum: 1, show: full }), Last: F('date', 'آخر تعامل', (r, c) => pl(r, c).last),
      Limit: F('money', 'حد الائتمان', (r, c) => c.num(r.Credit_Limit), { show: full }), Tax: F('text', 'الرقم الضريبي', r => r.Tax_No || '', { show: c => c.taxOn }), Notes: notes
    },
    xl: ['In', 'Out', 'Buy', 'Sell', 'Limit', 'Tax', 'Notes'], list: ['Name', 'Kind', 'Phone', 'Bal', 'State', 'Last'], deco: (r, c) => c.partyLimit(r.Name) && r.balance > c.partyLimit(r.Name) + 0.5 ? 'warn' : '',
    filters: [
      [{ id: 'sup', l: 'موردين', f: r => String(r.Kind).includes('مورد') }, { id: 'cus', l: 'عملاء', f: r => String(r.Kind).includes('عميل') }],
      [{ id: 'debt', l: 'عليهم رصيد', show: full, f: r => r.balance > 0.001 }, { id: 'credit', l: 'لهم رصيد', show: full, f: r => r.balance < -0.001 }, { id: 'zero', l: 'خالصين', show: full, f: r => Math.abs(r.balance) <= 0.001 }],
      [{ id: 'over', l: 'عدّى حد الائتمان', show: full, f: (r, c) => { const l = c.partyLimit(r.Name); return l && r.balance > l + 0.5; } }, { id: 'old', l: 'من غير تعامل 60 يوم', f: (r, c) => { const d = pl(r, c).last; return !d || Date.now() - new Date(d) > 60 * 864e5; } }, { id: 'nophone', l: 'من غير تليفون', f: r => !r.Phone }]
    ],
    pivot: { r: ['Kind'], c: ['State'], m: ['In', 'Out'] },
    card: (r, c) => ({ t: r.Name, av: nm(r.Name).slice(0, 1), s: [r.Kind, r.Phone].filter(Boolean).join(' · '), b: [c.limited ? 0 : PS[ps(r)], c.partyLimit(r.Name) && r.balance > c.partyLimit(r.Name) + 0.5 ? ['فوق الحد', 'o'] : 0], v: c.limited ? '' : egp(c, Math.abs(r.balance)), vc: ps(r) === 'd' ? 'o-green' : ps(r) === 'c' ? 'o-red' : '', lines: pl(r, c).last ? [['آخر تعامل', c.fmtDate(pl(r, c).last)]] : [] }),
    acts: [
      { id: 'led', l: 'كشف حساب', i: 'fa-file-lines', q: 1, show: (r, c) => !c.limited, run: (r, x) => x.openLedger('party', r.Name) },
      { id: 'pay', l: 'سداد / تحصيل', s: 'سداد', i: 'fa-money-bill-transfer', q: 1, show: write, run: (r, x) => x.openPaymentModal(r.balance < 0 ? 'صرف' : 'قبض', r.Name, Math.abs(r.balance)) },
      { id: 'wa', l: 'إرسال الكشف واتساب', s: 'واتساب', i: 'fa-brands fa-whatsapp', q: 1, show: (r, c) => !c.limited, run: (r, x) => x.waStatement(r.Name) },
      { id: 'jard', l: 'جرد التعاملات', i: 'fa-boxes-stacked', show: (r, c) => !c.limited, run: (r, x) => x.openJard(r.Name) },
      { id: 'rem', l: 'تذكير بالسداد واتساب', i: 'fa-bell', show: (r, c) => !c.limited && r.balance > 0.5, run: (r, x) => x.waReminder(r.Name) },
      { id: 'call', l: 'اتصال', i: 'fa-phone', show: r => !!r.Phone, run: r => { location.href = 'tel:' + r.Phone; } },
      { id: 'pt', l: 'تحويل لحساب تاني', i: 'fa-right-left', show: write, run: (r, x) => x.openPartyTransfer(r.Name) },
      { id: 'chq', l: 'شيك', i: 'fa-money-check', show: write, run: (r, x) => x.newCheque(r.balance < 0 ? 'صادر' : 'وارد', r.Name) },
      { id: 'wo', l: 'شطب / خصم', i: 'fa-eraser', show: (r, c) => c.isAdmin && Math.abs(r.balance) > 0.009, run: (r, x) => x.openWriteOff(r.Name) },
      { id: 'edit', l: 'تعديل البيانات', i: 'fa-pen', q: 1, show: (r, c) => !!r.ID && c.canWrite, run: (r, x) => x.openPartyModal(r) },
      del('deleteParty', r => 'حذف ' + r.Name + ' من القائمة؟ (لن تُحذف حركاته)', r => !!r.ID)
    ], del: 'deleteParty', canDel: r => !!r.ID,
    form: (r, c, x) => {
      const n = nm(r.Name), co = c.company.id, inv = c.invoices.filter(i => nm(i.Party) === n), pays = (c.data.Payments || []).filter(p => nm(p.Party) === n), chq = (c.data.Cheques || []).filter(q => nm(q.Party) === n && q.Status === 'معلق'), led = c.limited ? [] : c.partyRows(n);
      const by = { fv: [{ f: 'Party', v: n, l: n }], all: 1 }, ag = c.limited ? null : c.aging.find(a => nm(a.name) === n);
      return {
        icon: 'fa-user', sub: r.Kind || '', badge: [c.limited ? 0 : PS[ps(r)]],
        smart: [
          c.limited ? 0 : { i: 'fa-scale-balanced', v: c.balanceText(r.balance), l: 'كشف الحساب', run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('party', n), M.party) },
          { i: 'fa-file-invoice-dollar', v: String(inv.filter(i => i.Type === SELL).length), l: 'فواتير بيع', run: () => x.pushAct('sales', by) }, { i: 'fa-truck-ramp-box', v: String(inv.filter(i => i.Type === BUY).length), l: 'فواتير شراء', run: () => x.pushAct('purchases', by) },
          { i: 'fa-money-bill', v: String(pays.length), l: 'سندات', run: () => x.pushAct('payments', by) }, chq.length ? { i: 'fa-money-check', v: String(chq.length), l: 'شيكات معلقة', run: () => x.pushAct('cheques', { fv: by.fv }) } : 0
        ],
        a: [['الهاتف', r.Phone ? { h: '<a class="o-lnk" dir="ltr" href="tel:' + E(r.Phone) + '">' + E(r.Phone) + '</a>' } : '—'], ['النوع', r.Kind || '—'], c.taxOn || r.Tax_No ? ['الرقم الضريبي', r.Tax_No || '—'] : 0, r.Notes ? ['ملاحظات', r.Notes] : 0],
        b: c.limited ? [['آخر تعامل', c.fmtDate(pl(r, c).last)]] : [['آخر تعامل', c.fmtDate(pl(r, c).last)], ['مبيعاتنا له', egp(c, pl(r, c).sell)], ['مشترياتنا منه', egp(c, pl(r, c).buy)], c.partyLimit(n) ? ['حد الائتمان', egp(c, c.partyLimit(n))] : 0, c.num(r.Opening_Balance) ? ['رصيد أول المدة', c.balanceText(c.num(r.Opening_Balance))] : 0],
        tabs: [
          c.limited ? 0 : { l: 'آخر الحركات', h: () => table(['التاريخ', 'البيان', ['عليه'], ['له'], ['الرصيد']], led.slice(-12).reverse().map(z => [z.opening ? 'أول المدة' : c.fmtDate(z.date), z.desc, z.a ? c.fmt(z.a) : '', z.b ? c.fmt(z.b) : '', c.balanceText(z.balance)])) },
          ag ? { l: 'أعمار الدين', h: () => table([['حتى 30 يوم'], ['31 – 60'], ['61 – 90'], ['أكتر من 90'], ['الإجمالي']], [ag.b.map(v => v ? c.fmt(v) : '—').concat([c.fmt(ag.total)])]) } : 0,
          { l: 'الأصناف اللي بيتعامل فيها', h: () => { const m = {}; inv.forEach(i => i.lines.forEach(l => { const k = l.Material_Name + '|' + i.Type, o = m[k] || (m[k] = { n: l.Material_Name, t: i.Type, q: 0, v: 0, u: c.unitOf(l.Material_ID), last: '' }); o.q += c.num(l.Qty); o.v += c.num(l.Total); if (!o.last || new Date(i.Date) > new Date(o.last)) { o.last = i.Date; o.p = c.txPrice(l); } })); return table(['الصنف', 'النوع', ['الكمية'], ['القيمة'], ['آخر سعر']], Object.values(m).sort((a, b) => b.v - a.v).slice(0, 15).map(o => [o.n, { h: B(o.t, TYPES[o.t] && TYPES[o.t][1]) }, c.qtyT(o.q, o.u), c.fmt(o.v), c.fmt(o.p)])); } }
        ]
      };
    }
  };

  /* ===================== الفلوس ===================== */
  const PT = { 'قبض': ['قبض', 'g'], 'صرف': ['صرف', 'r'] };
  M.pay = {
    name: 'السندات', rows: c => c.data.Payments || [], key: r => r.ID, date: r => r.Date, sheet: 'Payments', type: 'pay', title: r => 'سند ' + r.Type + ' — ' + r.Party, sort: { k: 'Date', d: -1 }, search: r => [r.Party, r.Notes, r.User],
    fields: {
      Date: date(), Type: F('text', 'السند', r => r.Type, { g: 1, map: PT, h: r => flag(PT, r.Type, r) }), Party: F('text', 'العميل / المورد', r => r.Party, { g: 1, cls: 'o-b' }), Src: F('text', 'الخزنة / العهدة', src, { g: 1 }),
      In: F('money', 'قبض', (r, c) => r.Type === 'قبض' ? c.num(r.Amount) : 0, { sum: 1, cls: 'o-green' }), Out: F('money', 'صرف', (r, c) => r.Type === 'صرف' ? c.num(r.Amount) : 0, { sum: 1, cls: 'o-red' }), Amount: F('money', 'المبلغ', r => r.Amount, { nolist: 1, sum: 1 }), Notes: notes, User: user
    },
    xl: ['Notes', 'User'], wa: (r, c) => ({ t: (r.Type === 'قبض' ? '⬇️ قبض من ' : '⬆️ صرف إلى ') + r.Party + ': ' + egp(c, r.Amount), k: r.Type, v: r.Amount }),
    list: ['Date', 'Type', 'Party', 'Src', 'In', 'Out', 'Notes', 'User'], filters: [[{ id: 'in', l: 'قبض', f: r => r.Type === 'قبض' }, { id: 'out', l: 'صرف', f: r => r.Type === 'صرف' }], [{ id: 'edited', l: 'معدّلة', f: r => !!r.Edited_By }]], pivot: { r: ['Party'], c: ['Date:month'], m: ['In', 'Out'] }, cal: (r, c) => ({ t: r.Party, v: c.fmt(r.Amount), c: r.Type === 'قبض' ? 'g' : 'r' }),
    card: (r, c) => ({ t: r.Party, av: r.Type, avi: r.Type === 'قبض' ? 'fa-arrow-down' : 'fa-arrow-up', avc: r.Type === 'قبض' ? '#15803d' : '#be123c', s: c.fmtDate(r.Date, true) + ' · ' + src(r, c) + ' · ' + r.User, lines: r.Notes ? [r.Notes] : [], b: [PT[r.Type], r.Edited_By ? ['معدّل', 'n'] : 0], v: egp(c, r.Amount), vc: r.Type === 'قبض' ? 'o-green' : 'o-red' }),
    acts: [{ id: 'print', l: 'طباعة', i: 'fa-print', q: 1, run: (r, x) => x.printPayment(r) }, { id: 'pdf', l: 'PDF', i: 'fa-file-pdf', q: 1, run: (r, x) => x.asPdf(() => x.printPayment(r)) }, edit('pay'), { id: 'led', l: 'كشف حساب الطرف', i: 'fa-file-lines', show: (r, c) => !c.limited, run: (r, x) => x.openLedger('party', nm(r.Party)) }, del('deletePayment', 'حذف السند؟')], del: 'deletePayment',
    form: (r, c, x) => { const co = c.company.id; return { icon: 'fa-money-bill', sub: r.ID, badge: [PT[r.Type]], smart: [c.limited ? 0 : { i: 'fa-scale-balanced', v: c.balanceText(c.partyBalance(r.Party)), l: 'حساب الطرف', run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('party', nm(r.Party)), M.pay) }], a: [[r.Type === 'قبض' ? 'قبضنا من' : 'دفعنا لـ', party(r, c, x, r.Party)], ['المبلغ', { h: '<b class="o-big">' + E(egp(c, r.Amount)) + '</b>' }], r.Notes ? ['ملاحظات', r.Notes] : 0], b: [['التاريخ', c.fmtDate(r.Date, true)], [r.Type === 'قبض' ? 'دخلت' : 'خرجت من', src(r, c)], ['سجّله', r.User]] }; }
  };
  const lbl = (r, c) => nm(r.Category) || 'غير مصنف';
  M.exp = {
    name: 'المصروفات', rows: c => c.data.Expenses || [], key: r => r.ID, date: r => r.Date, wh: r => r.Warehouse_ID, sheet: 'Expenses', type: 'exp', title: r => 'مصروف — ' + (r.Description || r.Category || ''), sort: { k: 'Date', d: -1 }, search: r => [r.Description, r.Notes, r.Category, r.Party, r.User],
    fields: {
      Date: date('التاريخ', 'date'), Cat: F('text', 'البند', lbl, { g: 1, h: (r, c) => B(lbl(r, c), 'n') + edited(r) }), Desc: F('text', 'البيان', r => r.Description !== r.Category ? r.Description || '' : '', { cls: 'o-b' }), Src: F('text', 'اتدفع من', src, { g: 1 }), Wh: F('text', 'المخزن', (r, c) => r.Warehouse_ID ? c.whName(r.Warehouse_ID) : '', { g: 1 }),
      Amount: F('money', 'المبلغ', r => r.Amount, { sum: 1, cls: 'o-b' }), Vehicle: F('text', 'العربية', (r, c) => c.vehicleName(r.Vehicle_ID), { g: 1, show: c => c.vehiclesOn }), InCost: F('bool', 'محمّل على التكلفة', r => yes(r.In_Cost), { g: 1 }), Credit: F('bool', 'آجل', r => yes(r.Credit), { g: 1 }), Party: F('text', 'الطرف', r => r.Party || '', { g: 1 }), Notes: notes, User: user
    },
    xl: ['Notes', 'User'], wa: (r, c) => ({ t: '🔴 مصروف ' + (r.Category || '') + (r.Description && r.Description !== r.Category ? ' — ' + r.Description : '') + ': ' + egp(c, r.Amount), k: 'مصروفات', v: r.Amount }),
    list: ['Date', 'Cat', 'Desc', 'Src', 'Wh', 'Amount', 'Notes', 'User'], filters: [[{ id: 'pl', l: 'مصروفات بس (من غير المحمّل على التكلفة)', f: r => !yes(r.In_Cost) }, { id: 'ship', l: 'نقل فواتير', f: r => !!r.Ref_ID }], [{ id: 'credit', l: 'آجل', f: r => yes(r.Credit) }, { id: 'edited', l: 'معدّلة', f: r => !!r.Edited_By }]], pivot: { r: ['Cat'], c: ['Date:month'], m: ['Amount'] }, cal: (r, c) => ({ t: lbl(r), v: c.fmt(r.Amount), c: 'r' }),
    card: (r, c) => ({ t: r.Description || r.Category || '', av: 'م', avi: 'fa-receipt', avc: '#b45309', s: c.fmtDate(r.Date) + ' · ' + src(r, c) + ' · ' + r.User, lines: [r.Warehouse_ID ? c.whName(r.Warehouse_ID) : 0, r.Notes || 0], b: [[lbl(r), 'r'], yes(r.In_Cost) ? ['على تكلفة البضاعة', 'n'] : 0, r.Edited_By ? ['معدّل', 'n'] : 0], v: egp(c, r.Amount), vc: 'o-red' }),
    acts: [edit('exp'), del('deleteExpense', 'حذف المصروف؟', r => !r.Ref_ID)], del: 'deleteExpense', canDel: r => !r.Ref_ID,
    form: (r, c, x) => { const i = r.Ref_ID ? c.invoices.find(z => z.ID === r.Ref_ID) : null, mv = r.Ref_ID && !i ? (c.data.StockMoves || []).find(z => z.ID === r.Ref_ID) : null; return { icon: 'fa-receipt', sub: r.ID, badge: [[lbl(r), 'r'], yes(r.In_Cost) ? ['محمّل على تكلفة البضاعة', 'n'] : 0], smart: [i ? { i: 'fa-file-invoice', v: i.Party, l: 'فاتورة ' + i.Type, run: () => x.pushRec('invoices', i.ID, c.company.id) } : 0, mv ? { i: 'fa-dolly', v: mv.Material_Name, l: 'حركة ' + mv.Type, run: () => x.pushRec('stockmoves', mv.ID, c.company.id) } : 0], a: [['البيان', r.Description || '—'], ['المبلغ', { h: '<b class="o-big">' + E(egp(c, r.Amount)) + '</b>' }], ['اتدفع من', src(r, c)], r.Notes ? ['ملاحظات', r.Notes] : 0], b: [['التاريخ', c.fmtDate(r.Date)], r.Warehouse_ID ? ['المخزن', c.whName(r.Warehouse_ID)] : 0, r.Vehicle_ID ? ['العربية', c.vehicleName(r.Vehicle_ID)] : 0, ['سجّله', r.User]] }; }
  };
  M.cb = {
    name: 'الخزن', rows: c => c.cashboxes, key: r => r.ID, sheet: 'Cashboxes', title: r => r.Name, search: r => [r.Name, r.Notes],
    fields: { Name: F('text', 'الخزنة', r => r.Name, { cls: 'o-b', h: r => E(r.Name) + (yes(r.Is_General) ? ' ' + B('عامة', 'v') : '') }), Of: F('text', 'تابعة لـ', (r, c) => r.Warehouse_ID ? c.whName(r.Warehouse_ID) : yes(r.Is_General) ? 'الخزنة الرئيسية للشركة' : 'خزنة مستقلة', { g: 1 }), Bal: F('money', 'الرصيد', (r, c) => c.cashboxBalance(r.ID), { sum: 1, zero: 1, show: seeAll, cls: (r, c) => 'o-b' + (c.cashboxBalance(r.ID) < 0 ? ' o-red' : '') }), Open: F('money', 'رصيد أول المدة', r => r.Opening_Balance, { show: seeAll }), Notes: notes },
    list: ['Name', 'Of', 'Bal', 'Notes'], views: ['kanban', 'list'],
    card: (r, c) => ({ t: r.Name, av: 'خ', avi: 'fa-vault', s: r.Warehouse_ID ? 'تابعة لـ ' + c.whName(r.Warehouse_ID) : yes(r.Is_General) ? 'الخزنة الرئيسية للشركة' : 'خزنة مستقلة', b: [yes(r.Is_General) ? ['عامة', 'v'] : 0], v: c.seeAll ? egp(c, c.cashboxBalance(r.ID)) : '', vc: c.seeAll && c.cashboxBalance(r.ID) < 0 ? 'o-red' : '' }),
    acts: [
      { id: 'led', l: 'كشف الخزنة', s: 'كشف', i: 'fa-file-lines', q: 1, show: (r, c) => c.seeAll, run: (r, x) => x.openLedger('cashbox', r.ID) }, { id: 'count', l: 'جرد الخزنة', s: 'جرد', i: 'fa-calculator', q: 1, show: admin, run: (r, x) => x.openCashCount(r.ID) },
      { id: 'ct', l: 'تحويل لخزنة تانية', s: 'تحويل', i: 'fa-money-bill-transfer', q: 1, show: write, run: (r, x) => { x.openCashTransferModal(); x.ctForm.From_Cashbox = r.ID; } }, { id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.openCashboxModal(r) }, del('deleteCashbox', r => 'حذف ' + r.Name + '؟', r => !yes(r.Is_General))
    ], del: 'deleteCashbox', canDel: r => !yes(r.Is_General),
    form: (r, c, x) => { const rows = c.seeAll ? c.cashboxRows(r.ID) : [], co = c.company.id; return { icon: 'fa-vault', badge: [yes(r.Is_General) ? ['عامة', 'v'] : 0], smart: [c.seeAll ? { i: 'fa-coins', v: egp(c, c.cashboxBalance(r.ID)), l: 'كشف الخزنة', run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('cashbox', r.ID), M.cb) } : 0], a: [['تابعة لـ', r.Warehouse_ID ? c.whName(r.Warehouse_ID) : yes(r.Is_General) ? 'الشركة كلها' : 'مستقلة'], c.seeAll ? ['رصيد أول المدة', egp(c, r.Opening_Balance)] : 0], b: [r.Notes ? ['ملاحظات', r.Notes] : 0], tabs: [c.seeAll ? { l: 'آخر الحركات', h: () => table(['التاريخ', 'البيان', ['وارد'], ['منصرف'], ['الرصيد']], rows.slice(-15).reverse().map(z => [z.opening ? 'أول المدة' : c.fmtDate(z.date), z.desc, z.a ? c.fmt(z.a) : '', z.b ? c.fmt(z.b) : '', c.fmt(z.balance)])) } : 0] }; }
  };
  /* حركات بسيطة: تاريخ + حقول + مبلغ */
  const simple = (key, o) => { M[key] = Object.assign({ key: r => r.ID, date: r => r.Date, sort: { k: 'Date', d: -1 }, cal: (r, c) => ({ t: M[key].title(r, c), v: c.fmt(r.Amount) }), card: (r, c) => ({ t: M[key].title(r, c), av: o.name.slice(0, 1), avi: o.icon, s: c.fmtDate(r.Date) + ' · ' + (r.User || ''), lines: [r.Notes || 0], b: o.badge ? [o.badge(r, c)] : [], v: egp(c, r.Amount) }), del: o.delAct, acts: [edit(o.type), del(o.delAct, 'حذف هذه الحركة؟')] }, o); };
  const amount = F('money', 'المبلغ', r => r.Amount, { sum: 1, cls: 'o-b' });
  simple('ct', { name: 'تحويلات الخزن', icon: 'fa-money-bill-transfer', type: 'ct', sheet: 'CashTransfers', delAct: 'deleteCashTransfer', rows: c => c.data.CashTransfers || [], title: (r, c) => c.cbName(r.From_Cashbox) + ' ← ' + c.cbName(r.To_Cashbox), search: (r, c) => [c.cbName(r.From_Cashbox), c.cbName(r.To_Cashbox), r.Notes], fields: { Date: date(), From: F('text', 'من خزنة', (r, c) => c.cbName(r.From_Cashbox), { g: 1 }), To: F('text', 'إلى خزنة', (r, c) => c.cbName(r.To_Cashbox), { g: 1 }), Amount: amount, Notes: notes, User: user }, list: ['Date', 'From', 'To', 'Amount', 'Notes', 'User'] });
  const AT = { 'صرف': ['صرف سلفة', 'o'], 'رد': ['رد سلفة', 'g'], 'افتتاحي': ['رصيد مرحّل', 'n'] };
  simple('adv', { name: 'السلف والعُهد', icon: 'fa-hand-holding-hand', type: 'adv', sheet: 'Advances', delAct: 'deleteAdvance', rows: c => c.data.Advances || [], title: r => (AT[r.Type] || [r.Type])[0] + ' — ' + r.Holder, badge: r => AT[r.Type], search: r => [r.Holder, r.Notes], fields: { Date: date(), Type: F('text', 'النوع', r => r.Type, { g: 1, map: AT, h: r => flag(AT, r.Type, r) }), Holder: F('text', 'صاحب العهدة', r => r.Holder, { g: 1, cls: 'o-b' }), Cb: F('text', 'الخزنة', (r, c) => r.Type === 'افتتاحي' ? '' : c.cbName(r.Cashbox_ID), { g: 1 }), Amount: amount, Notes: notes, User: user }, list: ['Date', 'Type', 'Holder', 'Cb', 'Amount', 'Notes', 'User'], filters: [[{ id: 'out', l: 'صرف', f: r => r.Type === 'صرف' }, { id: 'back', l: 'رد', f: r => r.Type === 'رد' }]] });
  M.adv.acts[0].show = (r, c) => c.isAdmin && r.Type !== 'افتتاحي';
  M.holder = {
    name: 'أصحاب العُهد', rows: c => memo('do:holders', c.data, () => c.holders.map(h => ({ ID: h, Name: h }))), key: r => r.ID, title: r => r.Name, search: r => [r.Name],
    fields: { Name: F('text', 'الاسم', r => r.Name, { cls: 'o-b' }), Bal: F('money', 'اللي عليه', (r, c) => c.holderBalance(r.ID), { sum: 1, zero: 1 }), Text: F('text', 'الحالة', (r, c) => c.holderText(c.holderBalance(r.ID))) }, list: ['Name', 'Bal', 'Text'], views: ['kanban', 'list'],
    card: (r, c) => ({ t: r.Name, av: r.Name.slice(0, 1), v: egp(c, c.holderBalance(r.ID)), vc: c.holderBalance(r.ID) < -0.001 ? 'o-red' : '', s: c.holderText(c.holderBalance(r.ID)) }),
    acts: [{ id: 'led', l: 'كشف حساب', s: 'كشف', i: 'fa-file-lines', q: 1, run: (r, x) => x.openLedger('holder', r.ID) }, { id: 'exp', l: 'مصروف منها', s: 'مصروف', i: 'fa-receipt', q: 1, show: write, run: (r, x) => x.openExpenseModal('ADV:' + r.ID) }, { id: 'back', l: 'رد', i: 'fa-arrow-rotate-left', q: 1, show: write, run: (r, x) => x.openAdvanceModal('رد', r.ID, Math.max(x.holderBalance(r.ID), 0)) }, { id: 'more', l: 'زيادة السلفة', s: 'زيادة', i: 'fa-plus', q: 1, show: admin, run: (r, x) => x.openAdvanceModal('صرف', r.ID) }]
  };
  simple('pt', { name: 'تحويلات بين حسابين', icon: 'fa-right-left', type: 'pt', sheet: 'PartyTransfers', delAct: 'deletePartyTransfer', rows: c => c.data.PartyTransfers || [], title: r => r.From_Party + ' ← ' + r.To_Party, search: r => [r.From_Party, r.To_Party, r.Notes], fields: { Date: date(), From: F('text', 'من حساب (له)', r => r.From_Party, { g: 1, cls: 'o-b' }), To: F('text', 'إلى حساب (عليه)', r => r.To_Party, { g: 1, cls: 'o-b' }), Amount: amount, Notes: notes, User: user }, list: ['Date', 'From', 'To', 'Amount', 'Notes', 'User'] });
  const WO = { 'خصم مسموح': ['خصم مسموح', 'o'], 'دين معدوم': ['دين معدوم', 'r'], 'خصم مكتسب': ['خصم مكتسب', 'g'] };
  simple('wo', { name: 'الشطب والخصومات', icon: 'fa-eraser', type: 'wo', sheet: 'WriteOffs', delAct: 'deleteWriteOff', show: full, rows: c => c.data.WriteOffs || [], title: r => r.Type + ' — ' + r.Party, badge: r => WO[r.Type], search: r => [r.Party, r.Type, r.Notes], fields: { Date: date('التاريخ', 'date'), Type: F('text', 'النوع', r => r.Type, { g: 1, map: WO }), Party: F('text', 'الطرف', r => r.Party, { g: 1, cls: 'o-b' }), Amount: amount, Notes: notes, User: user }, list: ['Date', 'Type', 'Party', 'Amount', 'Notes', 'User'] });
  const CC = { 'زيادة': ['زيادة', 'g'], 'عجز': ['عجز', 'r'] };
  simple('cc', { name: 'جرد الخزن', icon: 'fa-calculator', type: 'cc', sheet: 'CashCounts', delAct: 'deleteCashCount', show: seeAll, rows: c => c.data.CashCounts || [], title: (r, c) => 'جرد ' + c.cbName(r.Cashbox_ID) + ' — ' + r.Type, badge: r => CC[r.Type], search: (r, c) => [c.cbName(r.Cashbox_ID), r.Notes], fields: { Date: date('التاريخ', 'date'), Cb: F('text', 'الخزنة', (r, c) => c.cbName(r.Cashbox_ID), { g: 1, cls: 'o-b' }), Type: F('text', 'الفرق', r => r.Type, { g: 1, map: CC }), Book: F('money', 'الدفتري', r => r.Book, { zero: 1 }), Actual: F('money', 'الموجود فعلاً', r => r.Actual, { zero: 1 }), Amount: amount, Notes: notes, User: user }, list: ['Date', 'Cb', 'Type', 'Book', 'Actual', 'Amount', 'Notes', 'User'] });
  const TK = { 'مبيعات': ['مبيعات', 'b'], 'مشتريات': ['مشتريات', 'g'] };
  /* ضريبة المبيعات والمشتريات عكس بعض، فالإجمالي بيظهر لما المعروض نوع واحد */
  const oneKind = k => (rows, x) => new Set(rows.map(z => z.r.Kind)).size > 1 ? '' : x.fmt(x.round(rows.reduce((s, z) => s + x.num(z.r[k]), 0)));
  simple('tax', { name: 'ضريبة القيمة المضافة', icon: 'fa-receipt', type: 'tax', sheet: 'Taxes', show: c => c.seeAll && (c.taxOn || (c.data.Taxes || []).length > 0), rows: c => c.data.Taxes || [], title: r => 'ضريبة ' + r.Kind + ' — ' + r.Party, badge: r => TK[r.Kind], search: r => [r.Party, r.Kind, r.Ref_ID], fields: { Date: date('التاريخ', 'date'), Kind: F('text', 'النوع', r => r.Kind, { g: 1, map: TK }), Party: F('text', 'الطرف', r => r.Party, { g: 1, cls: 'o-b' }), TaxNo: F('text', 'رقم التسجيل', (r, c) => c.partyTaxNo(r.Party)), Base: F('money', 'القيمة', r => r.Base, { sum: 1, tot: oneKind('Base') }), Rate: F('pct', 'النسبة', r => r.Rate), Amount: F('money', 'الضريبة', r => r.Amount, { sum: 1, cls: 'o-b', tot: oneKind('Amount') }), Paid: F('money', 'اتدفع مع الفاتورة', r => r.Paid, { sum: 1, tot: oneKind('Paid') }), User: user }, list: ['Date', 'Kind', 'Party', 'TaxNo', 'Base', 'Rate', 'Amount', 'Paid'], filters: [[{ id: 'out', l: 'مبيعات', f: r => r.Kind === 'مبيعات' }, { id: 'in', l: 'مشتريات', f: r => r.Kind === 'مشتريات' }]], pivot: { r: ['Kind'], c: ['Date:month'], m: ['Base', 'Amount'] } });
  M.tax.acts = [{ id: 'inv', l: 'افتح الفاتورة', i: 'fa-file-invoice', q: 1, run: (r, x) => x.pushRec('invoices', r.Ref_ID) }]; M.tax.del = '';
  const CS = { 'معلق': ['معلق', 'o'], 'اتصرف': ['اتصرف', 'g'], 'مرتجع': ['مرتجع', 'r'] }, CD = { 'وارد': ['وارد', 'g'], 'صادر': ['صادر', 'r'] }, dir = r => r.Direction === 'صادر' ? 'صادر' : 'وارد';
  M.chq = {
    name: 'الشيكات', rows: c => c.cheques, key: r => r.ID, date: r => r.Date, calDate: r => r.Due_Date, sheet: 'Cheques', title: r => 'شيك ' + dir(r) + ' — ' + r.Party, search: r => [r.Party, r.Number, r.Bank, r.Notes], sort: { k: 'Due', d: 1 },
    fields: { Dir: F('text', 'النوع', dir, { g: 1, map: CD, h: r => flag(CD, dir(r), r) }), Party: F('text', 'الطرف', r => r.Party, { g: 1, cls: 'o-b' }), Number: F('text', 'رقم الشيك', r => r.Number || ''), Bank: F('text', 'البنك', r => r.Bank || '', { g: 1 }), Due: F('date', 'تاريخ الاستحقاق', r => r.Due_Date, { g: 1 }), Left: F('text', 'المتبقي', (r, c) => c.chequeDueText(r), { cls: (r, c) => c.chequeCls(r) === 'no' ? 'o-red' : c.chequeCls(r) === 'pend' ? 'o-orange' : '' }), Amount: amount, Status: F('text', 'الحالة', r => r.Status, { g: 1, map: CS }), Date: date('تاريخ التسجيل', 'date'), Cb: F('text', 'الخزنة', (r, c) => r.Cashbox_ID ? c.cbName(r.Cashbox_ID) : '', { g: 1 }), Notes: notes, User: user },
    list: ['Dir', 'Party', 'Number', 'Bank', 'Due', 'Left', 'Amount', 'Status'], deco: (r, c) => c.chequeCls(r) === 'no' && r.Status === 'معلق' ? 'danger' : '',
    filters: [[{ id: 'pend', l: 'معلق', f: r => r.Status === 'معلق' }, { id: 'done', l: 'اتصرف', f: r => r.Status === 'اتصرف' }, { id: 'back', l: 'مرتجع', f: r => r.Status === 'مرتجع' }], [{ id: 'in', l: 'وارد', f: r => dir(r) === 'وارد' }, { id: 'out', l: 'صادر', f: r => dir(r) === 'صادر' }], [{ id: 'late', l: 'متأخر', f: (r, c) => r.Status === 'معلق' && c.chequeDays(r) < 0 }, { id: 'week', l: 'مستحق خلال أسبوع', f: (r, c) => r.Status === 'معلق' && c.chequeDays(r) >= 0 && c.chequeDays(r) <= 7 }]], pivot: { r: ['Status'], c: ['Due:month'], m: ['Amount'] }, views: ['list', 'kanban', 'calendar', 'pivot', 'graph'],
    cal: (r, c) => ({ t: r.Party, v: c.fmt(r.Amount), c: dir(r) === 'وارد' ? 'g' : 'r' }), card: (r, c) => ({ t: r.Party, av: 'ش', avi: 'fa-money-check', avc: dir(r) === 'وارد' ? '#15803d' : '#be123c', s: 'مستحق ' + c.fmtDate(r.Due_Date) + (r.Number ? ' · رقم ' + r.Number : '') + (r.Bank ? ' · ' + r.Bank : ''), lines: [c.chequeDueText(r)], b: [CD[dir(r)], CS[r.Status]], v: egp(c, r.Amount) }),
    acts: [{ id: 'ok', l: 'اتصرف', i: 'fa-check', q: 1, show: (r, c) => c.canWrite && r.Status === 'معلق', run: (r, x) => x.settleCheque(r, 'اتصرف') }, { id: 'back', l: 'رجع (مرتجع)', s: 'مرتجع', i: 'fa-rotate-left', q: 1, show: (r, c) => c.canWrite && r.Status === 'معلق', run: (r, x) => x.settleCheque(r, 'مرتجع') }, { id: 'undo', l: 'رجّعه معلق', i: 'fa-arrow-rotate-left', show: (r, c) => c.isAdmin && r.Status !== 'معلق', run: (r, x) => x.settleCheque(r, 'معلق') }, { id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: (r, c) => c.isAdmin && r.Status === 'معلق', run: (r, x) => x.editCheque(r) }, del('deleteCheque', 'حذف الشيك؟')], del: 'deleteCheque'
  };
  /* القيود المحاسبية (بتتحسب من العمليات) */
  const RT = { inv: 'فاتورة', pay: 'سند', exp: 'مصروف', adv: 'سلفة', ct: 'تحويل خزن', pt: 'تحويل حسابات', wtx: 'عمال', ptx: 'شركاء', move: 'مخزون', sort: 'فرز', ex: 'استخلاص' };
  const ACT_OF = DO.ACT_OF = { inv: 'invoices', pay: 'payments', exp: 'expenses', adv: 'advances', ct: 'transfers', pt: 'partytransfers', wtx: 'workertx', ptx: 'partnertx', move: 'stockmoves' };
  const journal = c => memo('do:je', c.data, () => c.ledJournal([c.today()]).map((j, i) => ({ ID: String(i + 1), Date: j.date, day: j.day, desc: j.desc, ref: j.ref, by: j.by, lines: j.lines, amt: j.lines.reduce((s, l) => s + Math.max(0, l[1]), 0) })));
  M.je = {
    name: 'دفتر اليومية', rows: journal, key: r => r.ID, date: r => r.day, show: seeAll, title: r => r.desc, sort: { k: 'Date', d: -1 }, search: (r, c) => [r.desc].concat(r.lines.map(l => c.ledAccInfo(l[0]).name)),
    fields: { Date: F('date', 'التاريخ', r => r.day, { g: 1 }), Kind: F('text', 'النوع', r => r.ref ? RT[r.ref.type] || 'تسوية' : 'تسوية', { g: 1 }), Desc: F('text', 'البيان', r => r.desc, { cls: 'o-b' }), Dr: F('text', 'مدين', (r, c) => r.lines.filter(l => l[1] > 0).map(l => c.ledAccInfo(l[0]).name).join('، ')), Cr: F('text', 'دائن', (r, c) => r.lines.filter(l => l[1] < 0).map(l => c.ledAccInfo(l[0]).name).join('، ')), Amount: F('money', 'المبلغ', (r, c) => c.round(r.amt), { sum: 1, cls: 'o-b' }) },
    list: ['Date', 'Kind', 'Desc', 'Dr', 'Cr', 'Amount'], views: ['list', 'pivot'], pivot: { r: ['Kind'], c: ['Date:month'], m: ['Amount'] },
    card: (r, c) => ({ t: r.desc, av: 'ق', avi: 'fa-book', s: c.fmtDate(r.day), lines: r.lines.map(l => [c.ledAccInfo(l[0]).name, (l[1] > 0 ? 'مدين ' : 'دائن ') + c.fmt(Math.abs(l[1]))]) }),
    form: (r, c, x) => ({ icon: 'fa-book', nolog: 1, smart: [r.ref && ACT_OF[r.ref.type] ? { i: 'fa-arrow-up-right-from-square', v: 'المستند', l: RT[r.ref.type], run: () => x.pushRec(ACT_OF[r.ref.type], r.ref.rec.ID, c.company.id) } : 0], a: [['التاريخ', c.fmtDate(r.day)]], b: [['المبلغ', egp(c, r.amt)]], tabs: [{ l: 'سطور القيد', h: () => DO.jeTable(c, [r]) }] })
  };
  DO.jeTable = (c, js) => table(['الحساب', 'البيان', ['مدين'], ['دائن']], js.flatMap(j => j.lines.map(l => { const a = c.ledAccInfo(l[0]); return [a.sub ? a.group + ' / ' + a.name : a.name, j.desc, l[1] > 0 ? c.fmt(l[1]) : '', l[1] < 0 ? c.fmt(-l[1]) : '']; })), ['الإجمالي', '', c.fmt(js.reduce((s, j) => s + j.lines.reduce((t, l) => t + Math.max(0, l[1]), 0), 0)), c.fmt(js.reduce((s, j) => s + j.lines.reduce((t, l) => t + Math.max(0, -l[1]), 0), 0))]);
  /* قيود سجل واحد (تبويب القيد المحاسبي) */
  DO.entriesOf = (c, ids) => { const s = new Set(ids.map(String)); return journal(c).filter(j => j.by && (s.has(String(j.by.ID)) || (j.by.Batch_ID && s.has(String(j.by.Batch_ID))) || (j.by.Ref_ID && s.has(String(j.by.Ref_ID))))); };
  const TY = { A: 'أصول', L: 'خصوم', Q: 'حقوق ملكية', R: 'إيرادات', X: 'مصروفات' };
  M.jl = {
    name: 'سطور القيود', rows: c => memo('do:jl', c.data, () => journal(c).flatMap(j => j.lines.map((l, i) => ({ ID: j.ID + '-' + i, day: j.day, desc: j.desc, acc: c.ledAccInfo(l[0]), v: l[1], j })))), key: r => r.ID, date: r => r.day, show: seeAll, title: r => r.desc, sort: { k: 'Date', d: -1 }, search: r => [r.desc, r.acc.name, r.acc.group],
    fields: { Date: F('date', 'التاريخ', r => r.day, { g: 1 }), Type: F('text', 'نوع الحساب', r => TY[r.acc.type], { g: 1 }), Group: F('text', 'المجموعة', r => r.acc.group, { g: 1 }), Acc: F('text', 'الحساب', r => r.acc.name, { g: 1, cls: 'o-b' }), Desc: F('text', 'البيان', r => r.desc), Dr: F('money', 'مدين', r => r.v > 0 ? r.v : 0, { sum: 1 }), Cr: F('money', 'دائن', r => r.v < 0 ? -r.v : 0, { sum: 1 }), Bal: F('money', 'الرصيد', r => r.v, { sum: 1 }) },
    list: ['Date', 'Acc', 'Desc', 'Dr', 'Cr'], views: ['pivot', 'list', 'graph'], pivot: { r: ['Type', 'Group', 'Acc'], c: [], m: ['Dr', 'Cr', 'Bal'] }
  };

  /* ===================== العمال ===================== */
  const wt = (r, c) => c.workerName(r.Worker_ID) || '؟';
  M.worker = {
    name: 'العمال', rows: c => c.workers, key: r => r.ID, sheet: 'Workers', wh: r => r.Warehouse_ID, title: r => r.Name, search: r => [r.Name, r.Job, r.Phone], sort: { k: 'Name', d: 1 },
    fields: {
      Name: F('text', 'الاسم', r => r.Name, { cls: 'o-b' }), Job: F('text', 'الوظيفة', r => r.Job || 'عامل', { g: 1 }), Wh: F('text', 'المخزن', (r, c) => r.Warehouse_ID ? c.whName(r.Warehouse_ID) : '', { g: 1 }), Pay: F('text', 'نظام القبض', (r, c) => c.payTypeLabel(r.Pay_Type), { g: 1 }), Rate: F('money', 'الأجر', r => r.Rate), Phone: F('text', 'الهاتف', r => r.Phone || '', { h: r => r.Phone ? '<a class="o-lnk" dir="ltr" href="tel:' + E(r.Phone) + '">' + E(r.Phone) + '</a>' : '' }),
      Days: F('num', 'حضور الشهر', (r, c) => c.attendanceDays(r.ID, c.curPayPeriod), { sum: 1 }), Bal: F('money', 'الرصيد', (r, c) => c.workerBalance(r.ID), { sum: 1, show: full, cls: (r, c) => c.workerBalance(r.ID) < -0.001 ? 'o-red' : 'o-green' }), Loans: F('money', 'سلف عليه', (r, c) => Math.max(-c.workerBalance(r.ID), 0), { sum: 1, show: full }), Left: F('money', 'الباقي له بالشهر', (r, c) => c.workerMonthRemain(r), { sum: 1, show: full }), Active: F('text', 'الحالة', r => r.Active === 'لا' ? 'لا' : 'نعم', { g: 1, map: { 'نعم': ['شغال', 'g'], 'لا': ['موقوف', 'n'] } }), Notes: notes
    },
    list: ['Name', 'Job', 'Wh', 'Pay', 'Rate', 'Days', 'Bal', 'Left', 'Active'], deco: r => r.Active === 'لا' ? 'mute' : '', views: ['kanban', 'list', 'pivot', 'graph'], filters: [[{ id: 'on', l: 'شغالين', f: r => r.Active !== 'لا' }, { id: 'off', l: 'موقوفين', f: r => r.Active === 'لا' }], [{ id: 'loan', l: 'عليهم سلف', show: full, f: (r, c) => c.workerBalance(r.ID) < -0.001 }]], pivot: { r: ['Job'], c: ['Wh'], m: ['Rate'] },
    card: (r, c) => ({ t: r.Name, av: r.Name.slice(0, 1), s: (r.Job || 'عامل') + (r.Warehouse_ID ? ' · ' + c.whName(r.Warehouse_ID) : ''), b: [r.Active === 'لا' ? ['موقوف', 'n'] : 0], lines: [[c.payTypeLabel(r.Pay_Type), egp(c, r.Rate)], ['حضور الشهر', c.fmt(c.attendanceDays(r.ID, c.curPayPeriod)) + ' يوم']].concat(c.limited ? [] : [[c.workerMonthRemain(r) < -0.009 ? 'عليه بعد الشهر' : 'الباقي له بالشهر', c.fmt(Math.abs(c.workerMonthRemain(r))), c.workerMonthRemain(r) < -0.009 ? 'o-red' : ''], c.lastSalaryText(r.ID)]), v: c.limited ? '' : c.workerText(c.workerBalance(r.ID)), vc: c.workerBalance(r.ID) < -0.001 ? 'o-red' : 'o-green' }),
    acts: [
      { id: 'adv', l: 'سلفة', i: 'fa-hand-holding-dollar', q: 1, show: write, run: (r, x) => x.openWtxModal(r, 'سلفة') }, { id: 'bonus', l: 'حافز / خصم', i: 'fa-award', q: 1, show: admin, run: (r, x) => x.openWtxModal(r, 'حافز') }, { id: 'sal', l: 'صرف راتب', i: 'fa-money-check-dollar', q: 1, show: admin, run: (r, x) => x.openSalaryModal(r) },
      { id: 'month', l: 'حساب الشهر', i: 'fa-calculator', q: 1, show: (r, c) => !c.limited, run: (r, x) => x.openWorkerMonth(r) }, { id: 'led', l: 'كشف حساب', i: 'fa-file-lines', show: (r, c) => !c.limited, run: (r, x) => x.openLedger('worker', r.ID) }, { id: 'edit', l: 'تعديل', i: 'fa-pen', show: admin, run: (r, x) => x.openWorkerModal(r) }
    ],
    form: (r, c, x) => { const co = c.company.id, by = { fv: [{ f: 'Worker', v: r.Name, l: r.Name }], all: 1 }; return { icon: 'fa-helmet-safety', sub: r.Job || 'عامل', badge: [r.Active === 'لا' ? ['موقوف', 'n'] : ['شغال', 'g']], smart: [c.limited ? 0 : { i: 'fa-scale-balanced', v: c.workerText(c.workerBalance(r.ID)), l: 'كشف الحساب', run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('worker', r.ID), M.worker) }, { i: 'fa-calendar-check', v: c.fmt(c.attendanceDays(r.ID, c.curPayPeriod)) + ' يوم', l: 'حضور الشهر', run: () => x.pushAct('attendance', { fv: by.fv }) }, { i: 'fa-list', v: String(c.workerTxs(r.ID).length), l: 'حركات', run: () => x.pushAct('workertx', by) }, c.limited ? 0 : { i: 'fa-calculator', v: egp(c, Math.abs(c.workerMonthRemain(r))), l: c.workerMonthRemain(r) < -0.009 ? 'عليه بعد الشهر' : 'الباقي له بالشهر', run: () => x.coRun({ c, r, co }, (z, y) => y.openWorkerMonth(z), M.worker) }], a: [['المخزن', r.Warehouse_ID ? c.whName(r.Warehouse_ID) : '—'], ['الهاتف', r.Phone || '—'], r.Notes ? ['ملاحظات', r.Notes] : 0], b: [['نظام القبض', c.payTypeLabel(r.Pay_Type)], ['الأجر', egp(c, r.Rate)], c.limited ? 0 : ['آخر راتب', c.lastSalaryText(r.ID)]], tabs: [c.limited ? 0 : { l: 'آخر الحركات', h: () => table(['التاريخ', 'البيان', ['له'], ['عليه'], ['الرصيد']], c.workerRows(r.ID).slice(-12).reverse().map(z => [z.opening ? 'أول المدة' : c.fmtDate(z.date), z.desc, z.a ? c.fmt(z.a) : '', z.b ? c.fmt(z.b) : '', c.workerText(z.balance)])) }] }; }
  };
  const WT = { 'سلفة': ['سلفة', 'r'], 'راتب': ['راتب', 'b'], 'حافز': ['حافز', 'g'], 'خصم': ['خصم', 'o'] };
  M.wtx = {
    name: 'حركات العمال', rows: c => c.data.WorkerTx || [], key: r => r.ID, date: r => r.Date, wh: r => r.Warehouse_ID, sheet: 'WorkerTx', type: 'wtx', title: (r, c) => r.Type + ' — ' + wt(r, c), sort: { k: 'Date', d: -1 }, search: (r, c) => [wt(r, c), r.Type, r.Notes, r.Period],
    fields: { Date: date(), Type: F('text', 'النوع', r => r.Type, { g: 1, map: WT, h: r => flag(WT, r.Type, r) }), Worker: F('text', 'العامل', wt, { g: 1, cls: 'o-b' }), Period: F('text', 'الفترة', (r, c) => r.Period ? c.periodLabel(r.Period) : '', { g: 1 }), Gross: F('money', 'المستحق', r => r.Gross, { sum: 1, show: full }), Amount: F('money', 'المبلغ', r => r.Amount, { sum: 1, cls: 'o-b' }), Src: F('text', 'الخزنة', (r, c) => r.Type === 'سلفة' || r.Type === 'راتب' ? src(r, c) : '', { g: 1 }), Notes: notes, User: user },
    list: ['Date', 'Type', 'Worker', 'Period', 'Gross', 'Amount', 'Src', 'Notes', 'User'], filters: [Object.keys(WT).map(t => ({ id: 't:' + t, l: t, f: r => r.Type === t }))], pivot: { r: ['Worker'], c: ['Type'], m: ['Amount'] }, cal: (r, c) => ({ t: wt(r, c), v: c.fmt(r.Amount), c: r.Type === 'حافز' ? 'g' : 'p' }),
    card: (r, c) => ({ t: wt(r, c), av: 'ع', avi: 'fa-helmet-safety', s: c.fmtDate(r.Date) + ' · ' + r.User, b: [WT[r.Type]], lines: [r.Period ? c.periodLabel(r.Period) : 0, r.Notes || 0], v: egp(c, r.Amount) }), acts: [edit('wtx'), del('deleteWorkerTx', 'حذف هذه الحركة؟')], del: 'deleteWorkerTx'
  };
  const AS = { 'حاضر': ['حاضر', 'g'], 'نصف يوم': ['نصف يوم', 'o'], 'غائب': ['غائب', 'r'] };
  M.att = {
    name: 'الحضور', rows: c => c.data.Attendance || [], key: r => r.ID, date: r => r.Date, title: (r, c) => wt(r, c), sort: { k: 'Date', d: -1 }, search: (r, c) => [wt(r, c), r.Status],
    fields: { Date: date('اليوم', 'date'), Worker: F('text', 'العامل', wt, { g: 1, cls: 'o-b' }), Status: F('text', 'الحالة', r => r.Status, { g: 1, map: AS }), Days: F('num', 'أيام', r => STATUS_DAYS[r.Status] || 0, { sum: 1 }), User: user }, list: ['Date', 'Worker', 'Status', 'Days', 'User'], filters: [Object.keys(AS).map(t => ({ id: 't:' + t, l: t, f: r => r.Status === t }))], views: ['pivot', 'list', 'calendar', 'graph'], pivot: { r: ['Worker'], c: ['Date:day'], m: ['Days'] },
    cal: (r, c) => ({ t: wt(r, c), c: r.Status === 'حاضر' ? 'g' : r.Status === 'غائب' ? 'r' : 'p' }), card: (r, c) => ({ t: wt(r, c), av: 'ح', s: c.fmtDate(r.Date), b: [AS[r.Status]] })
  };

  /* ===================== الشركاء والأصول ===================== */
  const PK = { 'شريك': ['شريك', 'v'], 'مُقرض': ['قرض', 'o'] };
  M.partner = {
    name: 'الشركاء والمُقرضين', rows: c => c.partners, key: r => r.ID, sheet: 'Partners', show: seeAll, title: r => r.Name, search: r => [r.Name, r.Phone, r.Notes],
    fields: { Name: F('text', 'الاسم', r => r.Name, { cls: 'o-b' }), Kind: F('text', 'النوع', r => r.Kind, { g: 1, map: PK }), Share: F('pct', 'النسبة', r => r.Kind === 'شريك' ? r.Share : ''), Bal: F('money', 'الرصيد', (r, c) => c.partnerBalance(r.ID), { sum: 1, zero: 1 }), Text: F('text', 'الحالة', (r, c) => c.partnerText(c.partnerBalance(r.ID))), Phone: F('text', 'الهاتف', r => r.Phone || ''), Open: F('money', 'رصيد سابق', r => r.Opening_Balance), Notes: notes },
    list: ['Name', 'Kind', 'Share', 'Bal', 'Text', 'Phone'], views: ['kanban', 'list'], filters: [[{ id: 'p', l: 'شركاء', f: r => r.Kind === 'شريك' }, { id: 'l', l: 'قروض', f: r => r.Kind !== 'شريك' }]],
    card: (r, c) => ({ t: r.Name, av: r.Name.slice(0, 1), s: r.Kind === 'شريك' ? 'شريك ' + c.fmt(r.Share) + '%' : 'مُقرض', b: [PK[r.Kind]], v: c.partnerText(c.partnerBalance(r.ID)), vc: c.partnerBalance(r.ID) < -0.001 ? 'o-red' : '' }),
    acts: [{ id: 'led', l: 'كشف حساب', s: 'كشف', i: 'fa-file-lines', q: 1, run: (r, x) => x.openLedger('partner', r.ID) }, { id: 'in', l: 'إيداع / استلام قرض', s: 'إيداع', i: 'fa-circle-arrow-down', q: 1, show: admin, run: (r, x) => x.openPtxModal(r, 'إيداع') }, { id: 'out', l: 'سحب / سداد', s: 'سحب', i: 'fa-circle-arrow-up', q: 1, show: admin, run: (r, x) => x.openPtxModal(r, 'سحب') }, { id: 'goods', l: 'سحب بضاعة', s: 'بضاعة', i: 'fa-boxes-packing', q: 1, show: (r, c) => c.isAdmin && r.Kind === 'شريك', run: (r, x) => x.openPtxModal(r, 'بضاعة') }, { id: 'edit', l: 'تعديل', i: 'fa-pen', show: admin, run: (r, x) => x.openPartnerModal(r) }, del('deletePartner', r => 'حذف ' + r.Name + '؟')], del: 'deletePartner',
    form: (r, c, x) => { const s = c.partnerSummary(r.ID), co = c.company.id; return { icon: 'fa-handshake', badge: [PK[r.Kind]], smart: [{ i: 'fa-scale-balanced', v: c.partnerText(c.partnerBalance(r.ID)), l: 'كشف الحساب', run: () => x.coRun({ c, r, co }, (z, y) => y.openLedger('partner', r.ID), M.partner) }, { i: 'fa-list', v: String((c.data.PartnerTx || []).filter(t => String(t.Partner_ID) === String(r.ID)).length), l: 'حركات', run: () => x.pushAct('partnertx', { fv: [{ f: 'Partner', v: r.Name, l: r.Name }], all: 1 }) }, r.Kind === 'شريك' ? { i: 'fa-building-columns', v: egp(c, c.partnerWorth(r)), l: 'نصيبه من قيمة المشروع' } : 0], a: [r.Kind === 'شريك' ? ['النسبة', c.fmt(r.Share) + '%'] : 0, ['الهاتف', r.Phone || '—'], r.Notes ? ['ملاحظات', r.Notes] : 0], b: [['إيداعات', egp(c, s.deposits)], ['دفع عن الشركة', egp(c, s.paidFor)], ['سحب نقدي', egp(c, s.withdrawals)], r.Kind === 'شريك' ? ['أرباح', egp(c, s.profits)] : 0, r.Kind === 'شريك' ? ['بضاعة', egp(c, s.goods)] : 0], tabs: [{ l: 'آخر الحركات', h: () => table(['التاريخ', 'البيان', ['له'], ['عليه'], ['الرصيد']], c.partnerRows(r.ID).slice(-12).reverse().map(z => [z.opening ? 'أول المدة' : c.fmtDate(z.date), z.desc, z.a ? c.fmt(z.a) : '', z.b ? c.fmt(z.b) : '', c.partnerText(z.balance)])) }] }; }
  };
  const PX = { 'إيداع': ['إيداع', 'g'], 'سحب': ['سحب', 'r'], 'بضاعة': ['بضاعة', 'o'], 'أرباح': ['أرباح', 'v'] };
  M.ptx = {
    name: 'حركات الشركاء', rows: c => c.data.PartnerTx || [], key: r => r.ID, date: r => r.Date, sheet: 'PartnerTx', type: 'ptx', show: seeAll, title: (r, c) => c.partnerName(r.Partner_ID) + ' — ' + r.Type, sort: { k: 'Date', d: -1 }, search: (r, c) => [c.partnerName(r.Partner_ID), r.Type, r.Notes, r.Material_Name],
    fields: { Date: date('التاريخ', 'date'), Type: F('text', 'النوع', r => r.Type, { g: 1, map: PX }), Partner: F('text', 'الشريك', (r, c) => c.partnerName(r.Partner_ID), { g: 1, cls: 'o-b' }), Desc: F('text', 'البيان', (r, c) => c.ptxTitle(r)), Amount: F('money', 'المبلغ', r => r.Amount, { sum: 1, cls: 'o-b' }), Notes: notes, User: user }, list: ['Date', 'Type', 'Partner', 'Desc', 'Amount', 'User'], filters: [Object.keys(PX).map(t => ({ id: 't:' + t, l: t, f: r => r.Type === t }))], pivot: { r: ['Partner'], c: ['Type'], m: ['Amount'] },
    card: (r, c) => ({ t: c.partnerName(r.Partner_ID), av: 'ش', avi: 'fa-handshake', s: c.fmtDate(r.Date) + ' · ' + (r.User || ''), b: [PX[r.Type]], lines: [c.ptxTitle(r)], v: egp(c, r.Amount) }), acts: [{ id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: (r, c) => c.isAdmin && r.Type !== 'أرباح', run: (r, x) => x.openEdit({ type: 'ptx', rec: r }) }, del('deletePartnerTx', r => r.Type === 'أرباح' ? 'حذف التوزيع ده؟ هيتشال نصيب كل الشركاء من الفترة دي' : 'حذف هذه الحركة؟')]
  };
  M.asset = {
    name: 'الأصول الثابتة', rows: c => c.sortedAssets, key: r => r.ID, sheet: 'Assets', show: seeAll, wh: r => r.Warehouse_ID, title: r => r.Name, search: r => [r.Name, r.Category, r.Notes],
    fields: { Name: F('text', 'الأصل', r => r.Name, { cls: 'o-b' }), Cat: F('text', 'النوع', r => r.Category || '', { g: 1 }), Buy: F('date', 'تاريخ الشراء', r => r.Purchase_Date, { g: 1 }), Cost: F('money', 'التكلفة', r => r.Cost, { sum: 1 }), Month: F('money', 'إهلاك / شهر', (r, c) => r.Status === 'مباع' ? 0 : c.assetMonthly(r), { sum: 1 }), Acc: F('money', 'الإهلاك المتراكم', (r, c) => c.assetAccum(r, c.today()), { sum: 1, cls: 'o-red' }), Book: F('money', 'القيمة الدفترية', (r, c) => c.assetBook(r), { sum: 1, cls: 'o-b' }), Years: F('num', 'العمر (سنة)', (r, c) => c.round(c.num(r.Life_Months) / 12)), Status: F('text', 'الحالة', r => r.Status === 'مباع' ? (Number(r.Disposal_Price) ? 'sold' : 'gone') : 'on', { g: 1, map: { on: ['شغال', 'g'], sold: ['اتباع', 'r'], gone: ['اتكهّن', 'n'] } }), Wh: F('text', 'المخزن', (r, c) => r.Warehouse_ID ? c.whName(r.Warehouse_ID) : '', { g: 1 }), Notes: notes },
    list: ['Name', 'Cat', 'Buy', 'Cost', 'Month', 'Acc', 'Book', 'Status'], deco: r => r.Status === 'مباع' ? 'mute' : '', filters: [[{ id: 'on', l: 'شغالة', f: r => r.Status !== 'مباع' }, { id: 'sold', l: 'اتباعت / اتكهّنت', f: r => r.Status === 'مباع' }]], views: ['kanban', 'list', 'pivot'], pivot: { r: ['Cat'], c: ['Status'], m: ['Cost', 'Book'] },
    card: (r, c) => ({ t: r.Name, av: 'أ', avi: 'fa-truck-pickup', s: [r.Category, 'من ' + c.fmtDate(r.Purchase_Date)].filter(Boolean).join(' · '), lines: [['التكلفة', egp(c, r.Cost)], ['إهلاك', c.fmt(c.assetMonthly(r)) + ' / شهر'], ['عمر', c.fmt(c.num(r.Life_Months) / 12) + ' سنة']], b: [r.Status === 'مباع' ? [Number(r.Disposal_Price) ? 'اتباع ' + c.fmtDate(r.Disposal_Date) : 'اتكهّن ' + c.fmtDate(r.Disposal_Date), 'r'] : 0, yes(r.Opening) ? ['قبل البرنامج', 'n'] : 0], v: egp(c, c.assetBook(r)) }),
    acts: [{ id: 'sell', l: 'بيع / تكهين', i: 'fa-hand-holding-dollar', q: 1, show: (r, c) => c.isAdmin && r.Status !== 'مباع', run: (r, x) => x.openSellAsset(r) }, { id: 'unsell', l: 'إلغاء البيع', i: 'fa-arrow-rotate-left', q: 1, show: (r, c) => c.isAdmin && r.Status === 'مباع', run: (r, x) => x.unsellAsset(r) }, { id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: (r, c) => c.isAdmin && r.Status !== 'مباع', run: (r, x) => x.openAssetModal(r) }, { id: 'del', l: 'حذف', i: 'fa-trash', del: 1, show: (r, c) => c.isAdmin && r.Status !== 'مباع', run: (r, x) => x.deleteAsset(r) }]
  };
  M.veh = {
    name: 'العربيات', rows: c => c.vehicles, key: r => r.ID, sheet: 'Vehicles', title: r => r.Name, search: r => [r.Name, r.Plate, r.Driver, r.Owner_Party], show: c => c.vehiclesOn,
    fields: { Name: F('text', 'العربية', r => r.Name, { cls: 'o-b' }), Plate: F('text', 'الرقم', r => r.Plate || ''), Driver: F('text', 'السواق', r => r.Driver || ''), Owner: F('text', 'ملك', r => r.Owner || 'شركة', { g: 1 }), OwnerP: F('text', 'الناقل', r => r.Owner_Party || '', { g: 1 }), Trips: F('num', 'نقلات', (r, c) => c.invoices.filter(i => String((i.lines[0] || {}).Vehicle_ID) === String(r.ID)).length, { sum: 1 }), Cost: F('money', 'مصاريفها', (r, c) => c.round((c.data.Expenses || []).filter(e => String(e.Vehicle_ID) === String(r.ID)).reduce((s, e) => s + c.num(e.Amount), 0)), { sum: 1 }), Active: F('text', 'الحالة', r => r.Active === 'لا' ? 'لا' : 'نعم', { g: 1, map: { 'نعم': ['شغالة', 'g'], 'لا': ['موقوفة', 'n'] } }), Notes: notes },
    list: ['Name', 'Plate', 'Driver', 'Owner', 'OwnerP', 'Trips', 'Cost', 'Active'], views: ['kanban', 'list'], card: (r, c) => ({ t: r.Name, av: 'ع', avi: 'fa-truck', s: [r.Plate, r.Driver].filter(Boolean).join(' · '), b: [[r.Owner || 'شركة', r.Owner === 'خارجي' ? 'o' : 'v'], r.Active === 'لا' ? ['موقوفة', 'n'] : 0], lines: r.Owner_Party ? [['الناقل', r.Owner_Party]] : [] }),
    acts: [{ id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.newVehicle(r) }, del('deleteVehicle', r => 'حذف ' + r.Name + '؟')], del: 'deleteVehicle'
  };
  M.price = {
    name: 'سجل الأسعار', rows: c => c.data.Prices || [], key: r => r.ID, date: r => r.Date, title: (r, c) => (c.materialById(r.Material_ID) || {}).Name || '؟', sort: { k: 'Date', d: -1 }, search: (r, c) => [(c.materialById(r.Material_ID) || {}).Name, r.User], show: seeAll,
    fields: { Date: date(), Material: matF, Buy: F('price', 'شراء / طن', (r, c) => ({ v: r.Buy_Price, u: c.unitOf(r.Material_ID) }), { cls: 'o-green' }), Sell: F('price', 'بيع / طن', (r, c) => ({ v: r.Sell_Price, u: c.unitOf(r.Material_ID) }), { cls: 'o-blue' }), User: user }, list: ['Date', 'Material', 'Buy', 'Sell', 'User'], views: ['list'],
    acts: [{ id: 'hist', l: 'رسم الأسعار', i: 'fa-chart-line', q: 1, run: (r, x) => { const m = x.materialById(r.Material_ID); if (m) x.openPriceHistory(m); } }]
  };

  /* ===================== المستخدمين والموافقات ===================== */
  const RL = { admin: ['مدير', 'v'], viewer: ['مراقب', 'b'], worker: ['موظف', 'n'] };
  M.user = {
    name: 'المستخدمين', rows: c => c.data.Users || [], key: r => r.Username, sheet: 'Users', ids: r => [r.Username], show: c => c.isAdmin, title: r => r.Username, search: (r, c) => [r.Username, c.roleName(r.Role)],
    fields: { Name: F('text', 'المستخدم', r => r.Username, { cls: 'o-b', h: (r, c) => '<span class="o-usr"><i style="--cc:' + DO.hue(r.Username) + '">' + E(r.Username.slice(0, 1)) + '</i>' + E(r.Username) + (c.ownerUser === r.Username ? ' ' + B('صاحب الشركة', 'o') : '') + '</span>' }), Role: F('text', 'الدور', r => r.Role || 'worker', { g: 1, map: RL }), Wh: F('text', 'المخزن', (r, c) => r.Warehouse_ID ? c.whName(r.Warehouse_ID) : 'كل المخازن', { g: 1 }), Perm: F('text', 'الصلاحيات', (r, c) => r.Role === 'admin' || r.Role === 'viewer' ? '' : c.permSummary(r.Username)), Active: F('text', 'الحالة', r => r.Active === 'لا' ? 'لا' : 'نعم', { g: 1, map: { 'نعم': ['شغال', 'g'], 'لا': ['موقوف', 'r'] } }), Created: F('date', 'اتضاف', r => r.Created_At) },
    list: ['Name', 'Role', 'Wh', 'Perm', 'Active', 'Created'], views: ['kanban', 'list'], card: (r, c) => ({ t: r.Username, av: r.Username.slice(0, 1).toUpperCase(), s: r.Warehouse_ID ? c.whName(r.Warehouse_ID) : 'كل المخازن', b: [RL[r.Role] || RL.worker, c.ownerUser === r.Username ? ['صاحب الشركة', 'o'] : 0, r.Active === 'لا' ? ['موقوف', 'r'] : 0], lines: r.Role === 'admin' || r.Role === 'viewer' ? [] : [['الصلاحيات', c.permSummary(r.Username)]] }),
    acts: [{ id: 'edit', l: 'تعديل', i: 'fa-pen', q: 1, show: admin, run: (r, x) => x.openUserModal(r) }, { id: 'perm', l: 'الصلاحيات', i: 'fa-user-shield', q: 1, show: (r, c) => c.isAdmin && r.Role !== 'admin' && r.Role !== 'viewer', run: (r, x) => x.editPerms(r.Username) }, { id: 'del', l: 'حذف', i: 'fa-trash', del: 1, show: (r, c) => c.isAdmin && r.Username !== c.user.username, run: (r, x) => x.confirmDelete('deleteUser', r.Username, 'حذف المستخدم ' + r.Username + '؟', 'username') }]
  };
  const SA = { 'معلق': ['مستني', 'o'], 'موافق': ['اتوافق', 'g'], 'مرفوض': ['اترفض', 'r'], 'ملغي': ['اتلغى', 'n'] };
  M.apr = {
    name: 'الموافقات', rows: c => c.approvals, key: r => r.ID, date: r => r.Date, sheet: 'Approvals', title: r => r.Summary, sort: { k: 'Date', d: -1 }, search: r => [r.Summary, r.User, r.Note],
    fields: { Date: date(), User: user, Sum: F('text', 'الطلب', r => r.Summary, { cls: 'o-b' }), Status: F('text', 'الحالة', r => r.Status, { g: 1, map: SA }), By: F('text', 'قرّر', r => r.Decided_By || '', { g: 1 }), At: F('datetime', 'وقت القرار', r => r.Decided_At || ''), Note: F('text', 'ملاحظة', r => r.Note || '') }, list: ['Date', 'User', 'Sum', 'Status', 'By', 'Note'], filters: [[{ id: 'pend', l: 'مستنية', f: r => r.Status === 'معلق' }, { id: 'done', l: 'اتقرر فيها', f: r => r.Status !== 'معلق' }]], views: ['list', 'kanban'],
    card: (r, c) => ({ t: r.Summary, av: r.User.slice(0, 1), s: r.User + ' · ' + c.fmtDate(r.Date, true), b: [SA[r.Status] || [r.Status, 'n']], lines: r.Status === 'معلق' ? c.aprDetail(r).slice(0, 4).map(d => [d[0], d[1] && d[2] ? d[1] + ' ← ' + d[2] : d[2] || d[1]]) : [r.Decided_By ? r.Decided_By + ' · ' + c.fmtDate(r.Decided_At, true) : 0, r.Note || 0] }),
    acts: [{ id: 'ok', l: 'موافقة وتنفيذ', s: 'موافقة', i: 'fa-check', q: 1, show: (r, c) => c.isOwner && r.Status === 'معلق', run: (r, x) => x.decideApproval(r, true) }, { id: 'no', l: 'رفض', i: 'fa-xmark', q: 1, show: (r, c) => c.isOwner && r.Status === 'معلق', run: (r, x) => x.decideApproval(r, false) }, { id: 'cancel', l: 'إلغاء طلبي', i: 'fa-ban', q: 1, show: (r, c) => !c.isOwner && r.Status === 'معلق' && r.User === c.user.username, run: (r, x) => x.cancelApproval(r) }],
    form: (r, c) => ({ icon: 'fa-user-check', nolog: 1, steps: [['مستني'], [r.Status === 'مرفوض' ? 'اترفض' : r.Status === 'ملغي' ? 'اتلغى' : 'اتوافق']], cur: r.Status === 'معلق' ? 0 : 1, a: [['صاحب الطلب', r.User], ['التاريخ', c.fmtDate(r.Date, true)]], b: [r.Decided_By ? ['قرّر', r.Decided_By + ' · ' + c.fmtDate(r.Decided_At, true)] : 0, r.Note ? ['ملاحظة', r.Note] : 0], tabs: [{ l: 'التفاصيل', h: () => r.Data ? table(['', 'قبل', 'بعد'], c.aprDetail(r)) : '<p class="o-none">الطلب اتقرر فيه</p>' }] })
  };

  /* الموديلات اللي ليها قيد في دفتر اليومية */
  ['inv', 'move', 'sort', 'pay', 'exp', 'ct', 'adv', 'pt', 'wo', 'cc', 'tax', 'chq', 'wtx', 'ptx', 'asset'].forEach(k => { M[k].je = 1; });
})();
