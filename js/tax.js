/* الضرايب والفاتورة الإلكترونية (بيتفتحوا ويتقفلوا من الإعدادات) + صلاحيات الموظف بالتفصيل */
window.KhordaParts.push(() => ({
  TAX_PARTY: 'مصلحة الضرائب',
  permEd: null,

  get taxOn() { return this.setting('Tax_On', '') === 'نعم'; },
  get eInvOn() { return this.taxOn && this.setting('EInvoice_On', '') === 'نعم'; },
  get taxRate() { const r = this.num(this.setting('Tax_Rate', '')); return r > 0 ? r : 14; },
  get invTax() { const f = this.invForm; return f && this.taxOn && this.num(f.Tax_Rate) > 0 ? this.round(this.invTotal * this.num(f.Tax_Rate) / 100) : 0; },
  invTaxRec(id) { return (this.data.Taxes || []).find(t => String(t.Ref_ID) === String(id)); },
  /* سطور الضريبة في كشف حساب الطرف: العميل/المورد ومصلحة الضرائب */
  taxPartyRows(name) {
    const rows = [], T = this.data.Taxes || [];
    if (!T.length) return rows;
    T.forEach(t => {
      const sale = t.Kind === 'مبيعات', v = this.num(t.Amount), pd = this.num(t.Paid), ref = { type: 'tax', rec: t }, inv = 'فاتورة ' + (sale ? 'بيع' : 'شراء');
      if (String(t.Party).trim() === name) {
        rows.push({ date: t.Date, desc: 'ضريبة ' + t.Rate + '% على ' + inv, a: sale ? v : 0, b: sale ? 0 : v, ref });
        if (pd) rows.push({ date: t.Date, desc: (sale ? 'تحصيل' : 'دفع') + ' ضريبة ' + inv, a: sale ? 0 : pd, b: sale ? pd : 0, ref });
      }
      if (name === this.TAX_PARTY) rows.push({ date: t.Date, desc: 'ضريبة ' + t.Kind + ' - ' + t.Party, a: sale ? 0 : v, b: sale ? v : 0, ref });
    });
    return rows;
  },
  async taxSave(key, val, msg) { return this.secSave(key, val, msg); },

  /* ---------- إقرار القيمة المضافة للفترة المختارة ---------- */
  openTaxReport() { this.openRep('taxes'); },
  get taxReport() {
    const inR = d => this.inRange(d), T = (this.data.Taxes || []).filter(t => inR(t.Date));
    const sum = (k, f) => this.round(T.filter(t => t.Kind === k).reduce((s, t) => s + this.num(t[f]), 0));
    const out = sum('مبيعات', 'Amount'), inp = sum('مشتريات', 'Amount');
    const paidAuth = this.round((this.data.Payments || []).filter(p => String(p.Party).trim() === this.TAX_PARTY && inR(p.Date)).reduce((s, p) => s + (p.Type === 'صرف' ? 1 : -1) * this.num(p.Amount), 0));
    return { out, outBase: sum('مبيعات', 'Base'), inp, inpBase: sum('مشتريات', 'Base'), net: this.round(out - inp), paidAuth, bal: this.round(-this.partyBalance(this.TAX_PARTY)) || 0,
      rows: T.slice().sort((a, b) => this.dateKey(a.Date).localeCompare(this.dateKey(b.Date))) };
  },
  printTaxReport(rows) {
    const R = this.taxReport, L = rows || R.rows;
    this.printHtml('إقرار القيمة المضافة', this.docHtml({
      title: 'إقرار القيمة المضافة', info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], ['عدد الفواتير', L.length]],
      tables: [{ head: ['البيان', 'القيمة', 'الضريبة'], cls: ['r', 'n', 'n'], rows: [['ضريبة المبيعات', R.outBase, R.out], ['(−) ضريبة المشتريات', R.inpBase, R.inp], { k: 't', c: [{ t: R.net >= 0 ? 'المطلوب توريده عن الفترة' : 'رصيد دائن لصالح الشركة', s: 2 }, Math.abs(R.net)] },
        [{ t: 'اللي اتورد للمصلحة في الفترة', s: 2 }, R.paidAuth], [{ t: (R.bal < 0 ? 'للشركة عند المصلحة' : 'على الشركة للمصلحة') + ' دلوقتي (كل الفترات)', s: 2 }, Math.abs(R.bal)]] },
        { t: 'الفواتير', none: 'مفيش فواتير ضريبية في الفترة دي', head: ['التاريخ', 'النوع', 'الطرف', 'رقم التسجيل', 'القيمة', 'الضريبة'], cls: ['r', 'r', 'r', 'r', 'n', 'n'], rows: L.map(t => [this.dateKey(t.Date), t.Kind, t.Party, this.partyTaxNo(t.Party) || '—', this.num(t.Base), this.num(t.Amount)]) }],
      notes: ['الأرقام دي للمراجعة؛ الإقرار الرسمي بيتقدم على بوابة مصلحة الضرائب.']
    }));
  },
  exportTaxReport(list) {
    const R = this.taxReport, L = list || R.rows;
    this.exportExcel('vat', [{ name: 'الإقرار', head: ['البند', 'قيمة المبيعات/المشتريات', 'الضريبة'], rows: [['ضريبة المبيعات (مستحقة)', R.outBase, R.out], ['ضريبة المشتريات (تخصم)', R.inpBase, R.inp], ['الصافي المطلوب توريده', '', R.net], ['اللي اتورد للمصلحة في الفترة', '', R.paidAuth]] },
      { name: 'الفواتير', head: ['التاريخ', 'النوع', 'الطرف', 'رقم التسجيل', 'الفاتورة', 'القيمة', 'النسبة %', 'الضريبة'], rows: L.map(t => [this.dateKey(t.Date), t.Kind, t.Party, this.partyTaxNo(t.Party), t.Ref_ID, this.num(t.Base), this.num(t.Rate), this.num(t.Amount)]) }],
      'إقرار القيمة المضافة ' + (this.filter.from || '') + ' — ' + (this.filter.to || this.today()));
  },
  partyTaxNo(n) { const p = (this.data.Parties || []).find(x => String(x.Name).trim() === String(n).trim()); return p ? p.Tax_No || '' : ''; },

  /* ---------- الفاتورة الضريبية والإلكترونية ---------- */
  printTaxInvoice(inv) {
    const t = this.invTaxRec(inv.ID), rate = t ? this.num(t.Rate) : 0, tax = t ? this.num(t.Amount) : 0, g = v => this.fmt(v) + ' ج';
    this.printHtml('فاتورة ضريبية ' + inv.ID, this.docHtml({
      title: 'فاتورة ضريبية — ' + inv.Type, no: inv.ID, party: this.docParty(inv.Type === 'شراء' ? 'المورد' : 'العميل', inv.Party, this.partyTaxNo(inv.Party)),
      info: [['التاريخ', this.fmtDate(inv.Date, true)], ['رقم العربية', inv.Truck_No], ['السواق', inv.Driver]],
      tables: [{ head: ['#', 'الصنف', 'الكمية', 'القيمة قبل الضريبة', 'الضريبة', 'الإجمالي'], cls: ['x', 'r', 'n', 'n', 'n', 'n'],
        rows: inv.lines.map((l, i) => [i + 1, l.Material_Name, this.txQtyText(l), this.num(l.Total), this.round(this.num(l.Total) * rate / 100), this.round(this.num(l.Total) * (1 + rate / 100))]) }],
      tot: [['الإجمالي قبل الضريبة', g(inv.Total)], ['ضريبة القيمة المضافة ' + (t ? rate + '%' : ''), g(tax)], ['الإجمالي شامل الضريبة', g(this.round(inv.Total + tax)), 't']],
      notes: [inv.Notes && { html: '<b>ملاحظات:</b> ' + this.escape(inv.Notes) }]
    }));
  },
  /* ملف الفاتورة بصيغة منظومة الفاتورة الإلكترونية (قبل التوقيع). الإرسال الفعلي محتاج بيانات التسجيل وشهادة التوقيع */
  eInvoiceDoc(inv) {
    const t = this.invTaxRec(inv.ID), rate = t ? this.num(t.Rate) : 0, r5 = v => Math.round(v * 1e5) / 1e5;
    const issuer = { type: 'B', id: this.setting('Tax_No', ''), name: this.shopName, address: { country: 'EG', governate: this.setting('ETA_Gov', ''), regionCity: this.setting('ETA_City', ''), street: this.setting('ETA_Street', ''), buildingNumber: this.setting('ETA_Building', ''), branchID: '0' } };
    const party = { type: this.partyTaxNo(inv.Party) ? 'B' : 'P', id: this.partyTaxNo(inv.Party), name: inv.Party, address: { country: 'EG', governate: '', regionCity: '', street: '', buildingNumber: '' } };
    const lines = inv.lines.map(l => {
      const u = this.unitOf(l.Material_ID), ton = this.kgU(u) && (!l.Pack_Name || this.isTonPack(l.Pack_Name, l.Pack_Factor, u));
      const qty = ton ? r5(this.num(l.Qty) / 1000) : this.num(l.Pack_Name ? l.Pack_Qty : l.Qty), total = r5(this.num(l.Total)), tax = r5(total * rate / 100);
      const m = this.materialById(l.Material_ID) || {};
      return { description: l.Material_Name, itemType: 'EGS', itemCode: m.ETA_Code || ('EG-' + (this.setting('Tax_No', '') || '0') + '-' + l.Material_ID), unitType: ton ? 'TNE' : 'EA', quantity: qty,
        internalCode: String(l.Material_ID), salesTotal: total, total: r5(total + tax), valueDifference: 0, totalTaxableFees: 0, netTotal: total, itemsDiscount: 0,
        unitValue: { currencySold: 'EGP', amountEGP: qty ? r5(total / qty) : 0 }, discount: { rate: 0, amount: 0 }, taxableItems: rate ? [{ taxType: 'T1', amount: tax, subType: 'V009', rate }] : [] };
    });
    const sales = r5(lines.reduce((s, l) => s + l.salesTotal, 0)), tax = r5(lines.reduce((s, l) => s + (l.taxableItems[0] ? l.taxableItems[0].amount : 0), 0));
    const sale = inv.Type === 'بيع';
    return { issuer: sale ? issuer : party, receiver: sale ? party : issuer, documentType: 'I', documentTypeVersion: '1.0', dateTimeIssued: new Date(inv.Date).toISOString().replace(/\.\d{3}Z$/, 'Z'), taxpayerActivityCode: this.setting('ETA_Activity', ''),
      internalID: String(inv.ID), invoiceLines: lines, totalSalesAmount: sales, totalDiscountAmount: 0, netAmount: sales, taxTotals: rate ? [{ taxType: 'T1', amount: tax }] : [], extraDiscountAmount: 0, totalItemsDiscountAmount: 0, totalAmount: r5(sales + tax) };
  },
  eInvoiceIssues(inv) {
    const P = [];
    if (!this.setting('Tax_No', '')) P.push('رقم التسجيل الضريبي للشركة');
    if (!this.setting('ETA_Activity', '')) P.push('كود النشاط');
    if (inv.Type === 'بيع' && !this.partyTaxNo(inv.Party) && this.num(inv.Total) >= 50000) P.push('رقم تسجيل العميل (الفاتورة 50 ألف أو أكتر)');
    return P;
  },
  exportEInvoice(inv) {
    const miss = this.eInvoiceIssues(inv);
    const blob = new Blob([JSON.stringify({ documents: [this.eInvoiceDoc(inv)] }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'einvoice-' + inv.ID + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.notify(miss.length ? 'اتنزل الملف، بس ناقص: ' + miss.join('، ') : 'اتنزل ملف الفاتورة الإلكترونية — محتاج يتوقّع ويتبعت من برنامج المنظومة', miss.length ? 'error' : 'success');
  },

  /* ---------- صلاحيات الموظف ---------- */
  PERM_LIST: [['sell', 'البيع'], ['buy', 'الشراء'], ['pay', 'القبض والدفع'], ['exp', 'المصروفات'], ['move', 'نقل البضاعة والفلوس'], ['sort', 'الفرز والاستخلاص'], ['workers', 'العمال والرواتب'], ['cheque', 'الشيكات']],
  get permsAll() { try { const p = JSON.parse(this.setting('Perms', '') || '{}'); return p && typeof p === 'object' ? p : {}; } catch (e) { return {}; } },
  get myPerms() { return this.isAdmin || !this.user ? { deny: [], noPrice: false } : Object.assign({ deny: [], noPrice: false }, this.permsAll[this.user.username] || {}); },
  can(k) { return this.myPerms.deny.indexOf(k) < 0; },
  permSummary(u) { const p = this.permsAll[u] || {}; const d = (p.deny || []).length; return d || p.noPrice ? [d ? 'ممنوع من ' + d : '', p.noPrice ? 'من غير أسعار' : ''].filter(Boolean).join(' · ') : 'كل حاجة'; },
  editPerms(u) { const p = this.permsAll[u] || {}; this.permEd = { u, deny: (p.deny || []).slice(), noPrice: !!p.noPrice }; },
  async savePerms() {
    const all = this.permsAll, e = this.permEd;
    if (e.deny.length || e.noPrice) all[e.u] = { deny: e.deny, noPrice: e.noPrice }; else delete all[e.u];
    if (await this.secSave('Perms', JSON.stringify(all), 'اتحفظت صلاحيات ' + e.u)) this.permEd = null;
  },
  /* «من غير أسعار»: سعر القائمة بيتحط لوحده والخانة مقفولة */
  noPriceLine(l) {
    if (!this.myPerms.noPrice || !l) return false;
    const m = this.materialById(l.Material_ID); if (!m) return true;
    const want = this.num(this.invForm.Type === 'بيع' ? m.Sell_Price : m.Buy_Price) * this.lineQK(l);
    if (this.num(l.Unit_Price) !== this.round(want, 4)) l.Unit_Price = this.round(want, 4);
    return true;
  }
}));
