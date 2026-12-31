/* مرتجع الفواتير، وإذن التسليم / الاستلام.
 * المرتجع بيتسجل سطور بالسالب في نفس جدول الفواتير (Return_Of)، فكل الأرصدة والتقارير بتخصمه لوحدها. */
window.KhordaParts.push(() => ({
  retW: { show: false, inv: null, title: '', buy: false, named: true, lines: [], Date: '', Paid: '', Source: '', Notes: '' },

  get retIndex() {
    return memo('retIndex', this.data, () => {
      const of = {}, line = {};
      this.invoices.forEach(i => { if (!i.Return_Of) return; (of[i.Return_Of] = of[i.Return_Of] || []).push(i); i.lines.forEach(l => { const o = line[l.Return_Line] || (line[l.Return_Line] = { q: 0, v: 0 }); o.q -= this.num(l.Qty); o.v -= this.num(l.Total); }); });
      return { of, line };
    });
  },
  returnsOf(id) { return this.retIndex.of[id] || []; },
  retLeft(l) { return this.rnd(this.num(l.Qty) - (this.retIndex.line[l.ID] || { q: 0 }).q, 4); },
  retAll(inv) { return this.returnsOf(inv.ID).length > 0 && inv.lines.every(l => this.retLeft(l) <= 0.0001); },
  /* المرتجع بأرقام موجبة للعرض والطباعة */
  posInv(i) {
    const n = v => v === '' || v === undefined || v === null ? v : Math.abs(this.num(v));
    return Object.assign({}, i, { Total: n(i.Total), Paid: n(i.Paid), Cost: n(i.Cost), lines: i.lines.map(l => Object.assign({}, l, { Qty: n(l.Qty), Total: n(l.Total), Paid: n(l.Paid), Pack_Qty: n(l.Pack_Qty) })) });
  },

  openReturn(inv) {
    const buy = inv.Type === 'شراء', named = inv.Party !== 'مورد نقدي' && inv.Party !== 'عميل نقدي';
    const lines = inv.lines.filter(l => this.retLeft(l) > 0.0001).map(l => {
      const u = this.unitOf(l.Material_ID), pack = l.Pack_Name && !this.isTonPack(l.Pack_Name, l.Pack_Factor, u), k = pack ? this.num(l.Pack_Factor) || 1 : this.kgU(u) ? 1000 : 1;
      return { id: l.ID, src: l, name: l.Material_Name, unit: pack ? l.Pack_Name : this.unitT(u), k, max: this.rnd(this.retLeft(l) / k, 6), q: '', v: '' };
    });
    if (!lines.length) return this.notify('الفاتورة دي رجعت كلها', 'error');
    this.retW = { show: true, inv, buy, named, title: 'مرتجع ' + inv.Type + ' — ' + inv.Party, lines, Date: this.today(), Paid: '', Source: this.entrySrc(this.txWh(inv), buy ? 'get' : 'pay'), Notes: '' };
  },
  retWorth(l) {
    const q = this.num(l.q); if (!(q > 0)) return '';
    const past = this.retIndex.line[l.id] || { v: 0 }, full = this.num(l.src.Total);
    const max = this.round(full * q * l.k / this.num(l.src.Qty));
    return q >= l.max - 1e-6 ? Math.max(0, Math.min(this.round(full - past.v), max)) : max;
  },
  retFill() { this.retW.lines.forEach(l => { l.q = l.max; l.v = this.retWorth(l); }); },
  get retTotal() { return this.round(this.retW.lines.reduce((s, l) => s + (this.num(l.q) > 0 ? this.num(l.v) : 0), 0)); },
  get retPaid() { return this.retW.named ? this.num(this.retW.Paid) : this.retTotal; },
  get retErr() {
    const w = this.retW; if (!w.show) return '';
    for (const l of w.lines) {
      if (this.num(l.q) < 0 || this.num(l.v) < 0) return 'الرقم مينفعش يبقى بالسالب';
      if (this.num(l.q) > l.max + 1e-6) return 'أقصى كمية ترجع من ' + l.name + ' هي ' + this.fmt(l.max) + ' ' + l.unit;
      if (this.num(l.q) > 0 && this.num(l.v) > this.round(this.num(l.src.Total) * this.num(l.q) * l.k / this.num(l.src.Qty)) + 0.05) return 'قيمة ' + l.name + ' أكبر من قيمتها في الفاتورة';
      if (w.buy && this.num(l.q) * l.k > this.stockIn(l.src.Material_ID, this.txWh(w.inv)) + 0.001) return 'المتاح من ' + l.name + ' في ' + this.whName(this.txWh(w.inv)) + ' هو ' + this.qtyT(this.stockIn(l.src.Material_ID, this.txWh(w.inv)), this.unitOf(l.src.Material_ID)) + ' بس';
    }
    if (w.Date && w.Date < this.dateKey(w.inv.Date)) return 'تاريخ المرتجع قبل تاريخ الفاتورة';
    if (w.named && this.num(w.Paid) < 0) return 'الرقم مينفعش يبقى بالسالب';
    if (w.named && this.num(w.Paid) > this.retTotal + 0.001) return 'المبلغ أكبر من قيمة المرتجع';
    return '';
  },
  get retText() {
    const w = this.retW, t = this.retTotal, p = this.retPaid, rest = this.round(t - p), wh = w.inv ? this.whName(this.txWh(w.inv)) : '', tax = w.inv && this.invTaxRec(w.inv.ID);
    return (w.buy ? 'البضاعة هتخرج من ' : 'البضاعة هترجع لـ ') + wh + '. قيمة المرتجع ' + this.fmt(t) + ' ج' + (p > 0 ? '، ' + (w.buy ? 'هتستلم ' : 'هترد ') + this.fmt(p) + ' ج' : '')
      + (rest > 0.009 ? '، و' + this.fmt(rest) + ' ج هتتخصم من ' + (w.buy ? 'اللي ليه' : 'اللي عليه') : '') + '.' + (tax ? ' وضريبتها ' + this.fmt(this.round(t * this.num(tax.Rate) / 100)) + ' ج بترجع معاها.' : '');
  },
  async retSave() {
    const w = this.retW, L = w.lines.filter(l => this.num(l.q) > 0);
    if (!L.length) return this.notify('اكتب الكمية اللي رجعت', 'error');
    if (this.retErr) return this.notify(this.retErr, 'error');
    const p = { Return_Of: w.inv.ID, Type: w.inv.Type, Party: w.inv.Party, Warehouse_ID: this.txWh(w.inv), Date: this.dateParam(w.Date), Paid: this.retPaid, Notes: w.Notes, ...this.parseSource(w.Source),
      lines: L.map(l => { const q = l.q === l.max ? this.retLeft(l.src) : this.rnd(this.num(l.q) * l.k, 4); return { Line: l.id, Material_ID: l.src.Material_ID, Qty: q, Total: this.num(l.v), Unit_Price: this.rnd(this.num(l.v) / q, 6) }; }) };
    if (await this.run('saveReturn', p, 'اتسجل المرتجع')) w.show = false;
  },

  /* ---------- إذن تسليم (بيع) / استلام (شراء): من غير أسعار، للفواتير وللي تحت المعاينة ---------- */
  deliveryTitle(r) { return r.Type === 'شراء' ? 'إذن استلام بضاعة' : 'إذن تسليم بضاعة'; },
  isHoldRec(r) { return r.Hold_ID && r.Status === 'معلق'; },
  deliveryNote(r) { return r.Type === 'شراء' ? 'استلمنا البضاعة دي تحت المعاينة، والسعر النهائي بيتحدد بعد المعاينة. لو ما اتفقناش البضاعة بترجع للمورد.' : 'البضاعة دي متسلمة تحت المعاينة وملك ' + this.shopName + ' لحد تحديد السعر النهائي، ولو ما اتفقناش بترجع كاملة.'; },
  printDelivery(r) {
    const scale = r.lines.some(l => l.Gross), t = this.deliveryTitle(r), u = l => this.unitOf(l.Material_ID), allKg = r.lines.every(l => this.kgU(u(l)));
    this.printHtml(t + ' ' + r.ID, this.docHtml({
      title: t, no: r.ID, party: this.docParty(r.Type === 'شراء' ? 'المورد' : 'العميل', r.Party),
      info: [['التاريخ', this.fmtDate(r.Date, true)], ['المخزن', this.whName(this.txWh(r))], this.isHoldRec(r) && ['الحالة', 'تحت المعاينة'], ['رقم العربية', r.Truck_No || '..........'], ['السواق', r.Driver || '..........'], ['سجّلها', r.User]],
      tables: [{ head: ['#', 'الصنف'].concat(scale ? ['قائم', 'فارغ'] : [], ['الكمية']), cls: ['x', 'r'].concat(scale ? ['n', 'n'] : [], ['n']),
        rows: r.lines.map((l, i) => [i + 1, l.Material_Name].concat(scale ? [l.Gross ? this.qfmt(this.numT(l.Gross, u(l))) : '—', l.Gross ? this.qfmt(this.numT(l.Tare, u(l))) : '—'] : [], [this.txQtyText(l)]))
          .concat(allKg && r.lines.length > 1 ? [{ k: 't', c: [{ t: 'الإجمالي', s: scale ? 4 : 2 }, this.qtyT(r.lines.reduce((s, l) => s + this.num(l.Qty), 0), 'كجم')] }] : []) }],
      notes: [this.isHoldRec(r) && { html: '<b>' + this.escape(this.deliveryNote(r)) + '</b>' }, r.Notes && { html: '<b>ملاحظات:</b> ' + this.escape(r.Notes) }], sign: ['المسلِّم', 'السواق', 'المستلِم']
    }));
  },
  waDelivery(r) {
    this.waOpen(this.partyPhone(r.Party), [this.shopName, this.deliveryTitle(r) + ' رقم ' + r.ID, 'التاريخ: ' + this.fmtDate(r.Date, true), r.Truck_No ? 'رقم العربية: ' + r.Truck_No : '', r.Driver ? 'السواق: ' + r.Driver : '', '']
      .concat(r.lines.map(l => '• ' + l.Material_Name + ': ' + this.txQtyText(l)), this.isHoldRec(r) ? ['', this.deliveryNote(r)] : []).filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'));
  }
}));
