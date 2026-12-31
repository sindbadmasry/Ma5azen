/* فواتير تحت المعاينة: البضاعة خرجت للعميل (أو وصلت من المورد) والسعر لسه مش نهائي.
 * المخزون بيتحرك على طول، والفاتورة بتدخل الحسابات بعد الاعتماد بالسعر والكمية النهائيين، أو البضاعة بترجع. */
window.KhordaParts.push(() => ({
  holdW: { show: false, r: null, text: '', reason: '' },

  get holds() {
    return memo('holds', this.data, () => {
      const map = {}, list = [];
      (this.data.Holds || []).forEach(t => {
        let h = map[t.Hold_ID];
        if (!h) { h = map[t.Hold_ID] = Object.assign({}, t, { ID: t.Hold_ID, Total: 0, Value: 0, lines: [] }); list.push(h); }
        h.lines.push(t); h.Total += this.num(t.Total); h.Value += this.num(t.Value);
      });
      list.forEach(h => { h.Total = this.round(h.Total); h.Value = this.round(h.Value); });
      return list;
    });
  },
  get pendingHolds() { return this.holds.filter(h => h.Status === 'معلق'); },
  /* صافي قيمتها: بضاعتنا عند العملاء − بضاعة الموردين اللي عندنا */
  get holdsNet() { return this.round(this.pendingHolds.reduce((s, h) => s + (h.Type === 'شراء' ? -1 : 1) * h.Value, 0)); },
  holdDays(h) { return Math.max(0, this.daysAgo(this.dateKey(h.Date))); },
  get holdAlerts() {
    const old = this.pendingHolds.filter(h => this.holdDays(h) >= 7);
    return old.length ? [{ k: 'hold', lvl: 'warn', icon: 'fa-hourglass-half', t: old.length + ' فاتورة تحت المعاينة من أسبوع أو أكتر', s: old.slice(0, 3).map(h => h.Type + ' ' + h.Party).join(' · '), go: () => { this.sec.show = false; this.openAct('holds'); } }] : [];
  },

  /* وأنت بتعدّل أو بتعتمد: كمية المعلّقة نفسها محسوبة من المتاح */
  holdBack(matId, wh) {
    const f = this.invForm, h = f.holdId && this.holds.find(x => x.ID === f.holdId);
    if (!h || h.Type !== 'بيع' || String(this.txWh(h)) !== String(wh)) return 0;
    return h.lines.filter(l => String(l.Material_ID) === String(matId)).reduce((s, l) => s + this.num(l.Qty), 0);
  },
  openHoldForm(h, ok) {
    this.openInvoice(h.Type, null, Object.assign({}, h, { Paid: 0 }));
    const f = this.invForm;
    f.lines.forEach(l => { if (!this.num(l.Unit_Price)) l.Unit_Price = ''; });
    Object.assign(f, { ID: '', holdId: h.ID, hold: !ok, holdOk: !!ok, Source: this.entrySrc(f.Warehouse_ID, h.Type === 'شراء' ? 'pay' : 'get') });
    if (ok) Object.assign(f, { orig: '', Date: this.today(), Paid: 0, Tax_Rate: this.taxOn && this.setting('Tax_Default', '') === 'نعم' ? this.taxRate : '' });
  },
  get holdOkText() {
    const h = this.invForm.holdOk && this.holds.find(x => x.ID === this.invForm.holdId); if (!h) return '';
    return 'اكتب السعر النهائي، ولو جزء رجع قلّل الكمية — الفرق ' + (h.Type === 'بيع' ? 'بيرجع المخزن' : 'بيخرج من المخزن للمورد') + '.' + (h.Total ? ' السعر المتوقع كان ' + this.fmt(h.Total) + ' ج' : '');
  },
  async saveHoldForm(p, next) {
    const f = this.invForm, what = f.Type + ' تحت المعاينة - ' + f.Party;
    if (f.holdOk) {
      if (f.lines.some(l => this.num(l.Unit_Price) === 0)) p.Zero_OK = true;
      if (await this.run('decideHold', { id: f.holdId, ok: true, Party: f.Party, invoice: p }, 'اتعتمدت وبقت فاتورة')) this.invModal.show = false;
      return;
    }
    p.ID = f.holdId; delete p.Transport; delete p.Paid; delete p.Tax_Rate;
    if (!await this.run('saveHold', p, f.holdId ? 'تم حفظ التعديل' : 'اتسجلت تحت المعاينة', { queue: true, label: what })) return;
    if (f.holdId) { this.invModal.show = false; return; }
    this.rememberCtx(f.Warehouse_ID, f.Date, f.Source);
    if (next) { this.nextInvoice(f, 'full', 'اتسجلت: ' + what); this.invForm.hold = true; } else this.invModal.show = false;
  },
  askHoldBack(h) {
    this.holdW = { show: true, r: h, reason: '', text: h.Type === 'بيع' ? 'البضاعة اللي عند «' + h.Party + '» هترجع لـ ' + this.whName(this.txWh(h)) + ' ومفيش حاجة هتتسجل على حسابه.' : 'البضاعة هتخرج من ' + this.whName(this.txWh(h)) + ' وترجع لـ «' + h.Party + '» ومفيش حاجة هتتسجل على حسابه.' };
  },
  async holdReject() {
    const w = this.holdW;
    if (await this.run('decideHold', { id: w.r.ID, ok: false, Party: w.r.Party, reason: w.reason }, 'البضاعة رجعت')) w.show = false;
  }
}));

(function () {
  const F = (t, l, v, o) => Object.assign({ t, l, v }, o || {}), E = DO.esc, table = DO.table, BUY = 'شراء', SELL = 'بيع';
  const TY = { 'شراء': ['شراء', 'g'], 'بيع': ['بيع', 'b'] }, ST = { 'معلق': ['تحت المعاينة', 'o'], 'اعتمد': ['اعتمدت', 'g'], 'رجع': ['رجعت', 'n'] };
  const pend = r => r.Status === 'معلق', mine = (r, c) => c.isAdmin && pend(r);
  const price = (r, c) => r.Total ? c.fmt(r.Total) + ' ج' : 'السعر لسه';
  DO.models.hold = {
    name: 'فواتير تحت المعاينة', rows: c => c.holds, key: r => r.ID, date: r => r.Date, wh: (r, c) => c.txWh(r), sheet: 'Holds', title: r => r.Type + ' تحت المعاينة — ' + r.Party, sort: { k: 'Date', d: -1 },
    search: r => [r.Party, r.Notes, r.Truck_No, r.Driver, r.ID].concat(r.lines.map(l => l.Material_Name)),
    fields: {
      Date: F('datetime', 'التاريخ', r => r.Date, { g: 1 }), Type: F('text', 'النوع', r => r.Type, { g: 1, map: TY }), Party: F('text', 'العميل / المورد', r => r.Party, { g: 1, cls: 'o-b' }),
      Items: F('text', 'الأصناف', (r, c) => c.invSummary(r), { cls: 'o-muted' }), Wh: F('text', 'المخزن', (r, c) => c.whName(c.txWh(r)), { g: 1 }),
      Total: F('money', 'السعر المتوقع', r => r.Total || '', { sum: 1 }), Value: F('money', 'القيمة بالتكلفة', r => r.Value, { sum: 1, show: c => c.seeAll }),
      Days: F('num', 'من كام يوم', (r, c) => pend(r) ? c.holdDays(r) : '', { cls: (r, c) => pend(r) && c.holdDays(r) >= 7 ? 'o-red' : '' }),
      Status: F('text', 'الحالة', r => r.Status, { g: 1, map: ST }), Reason: F('text', 'السبب', r => r.Reason || '', { cls: 'o-muted' }), By: F('user', 'قرّر فيها', r => r.Decided_By || '', { g: 1 }), User: F('user', 'المستخدم', r => r.User || '', { g: 1 })
    },
    list: ['Date', 'Type', 'Party', 'Items', 'Wh', 'Total', 'Days', 'Status'],
    filters: [[{ id: 'pend', l: 'تحت المعاينة', f: pend }, { id: 'ok', l: 'اعتمدت', f: r => r.Status === 'اعتمد' }, { id: 'back', l: 'رجعت', f: r => r.Status === 'رجع' }], [{ id: 'buy', l: 'شراء', f: r => r.Type === BUY }, { id: 'sell', l: 'بيع', f: r => r.Type === SELL }]],
    views: ['list', 'kanban', 'pivot'], pivot: { r: ['Party'], c: ['Status'], m: ['Total'] },
    card: (r, c) => ({ t: r.Party, av: r.Type, avi: 'fa-hourglass-half', avc: r.Type === BUY ? '#15803d' : '#1d63c4', s: c.fmtDate(r.Date) + ' · ' + c.whName(c.txWh(r)) + (pend(r) && c.holdDays(r) ? ' · من ' + c.holdDays(r) + ' يوم' : ''),
      lines: r.lines.slice(0, 4).map(l => [l.Material_Name, c.txQtyText(l)]).concat(r.Reason ? [r.Reason] : []), b: [TY[r.Type], ST[r.Status]], v: price(r, c) }),
    acts: [
      { id: 'ok', l: 'اعتماد بالسعر النهائي', s: 'اعتماد', i: 'fa-check', q: 1, show: mine, run: (r, x) => x.openHoldForm(r, true) },
      { id: 'back', l: 'رجوع البضاعة', s: 'رجوع', i: 'fa-rotate-left', q: 1, show: mine, run: (r, x) => x.askHoldBack(r) },
      { id: 'dn', l: 'إذن تسليم / استلام', s: 'إذن', i: 'fa-print', q: 1, run: (r, x) => x.printDelivery(r) },
      { id: 'dnpdf', l: 'الإذن PDF', i: 'fa-file-pdf', run: (r, x) => x.asPdf(() => x.printDelivery(r)) },
      { id: 'dnwa', l: 'الإذن واتساب', i: 'fa-brands fa-whatsapp', run: (r, x) => x.waDelivery(r) },
      { id: 'edit', l: 'تعديل', i: 'fa-pen', show: mine, run: (r, x) => x.openHoldForm(r, false) },
      { id: 'inv', l: 'افتح الفاتورة', i: 'fa-file-invoice', show: r => !!r.Invoice_ID, nav: 1, run: (r, x, co) => x.pushRec('invoices', r.Invoice_ID, co) },
      { id: 'del', l: 'حذف', i: 'fa-trash', del: 1, show: mine, run: (r, x) => x.confirmDelete('deleteHold', r.ID, 'حذف الفاتورة تحت المعاينة؟ البضاعة هترجع مكانها.', 'id') }
    ],
    form: (r, c) => ({
      icon: 'fa-hourglass-half', sub: r.ID, steps: r.Status === 'رجع' ? [['تحت المعاينة'], ['رجعت']] : [['تحت المعاينة'], ['اعتمدت']], cur: pend(r) ? 0 : 1,
      a: [[r.Type === BUY ? 'المورد' : 'العميل', r.Party], ['المخزن', c.whName(c.txWh(r))], r.Notes ? ['ملاحظات', r.Notes] : 0],
      b: [['التاريخ', c.fmtDate(r.Date, true)], r.Truck_No ? ['العربية', r.Truck_No] : 0, r.Driver ? ['السواق', r.Driver] : 0, r.Decided_By ? ['قرّر فيها', r.Decided_By + ' — ' + c.fmtDate(r.Decided_At, true)] : 0, r.Reason ? ['السبب', r.Reason] : 0, ['سجّلها', r.User]],
      tabs: [{ l: 'الأصناف', h: () => table(['الصنف', ['الكمية'], ['السعر المتوقع'], ['القيمة']], r.lines.map(l => [l.Material_Name, c.txQtyText(l), c.num(l.Unit_Price) ? c.fmt(c.txPrice(l)) : '—', c.num(l.Total) ? c.fmt(l.Total) : '—'])) },
        c.photoIds(r.Photos).length ? { l: 'الصور', h: () => '<div class="o-photos">' + c.photoIds(r.Photos).map(id => '<a href="' + E(c.photoUrl(id)) + '" target="_blank" rel="noopener"><img src="' + E(c.photoThumb(id)) + '" alt="صورة" loading="lazy"></a>').join('') + '</div>' } : 0]
    })
  };
  const neu = t => x => { x.openTxModal(t); if (x.invModal.show) x.invForm.hold = true; };
  DO.actions.holds = {
    id: 'holds', name: 'تحت المعاينة', model: 'hold', app: 'sales', icon: 'fa-hourglass-half', tab: 'moves', noPeriod: true, def: ['pend'], empty: 'مفيش فواتير تحت المعاينة', hint: 'علّم «تحت المعاينة» وأنت بتسجّل الفاتورة لو السعر لسه مش نهائي',
    create: [{ l: 'بيع تحت المعاينة', i: 'fa-file-invoice-dollar', run: neu(SELL) }, { l: 'شراء تحت المعاينة', i: 'fa-truck-ramp-box', run: neu(BUY) }]
  };
})();
