window.KhordaParts.push(() => ({
    /* ---------- الشركاء والقروض ---------- */
    /* الرصيد: موجب = له على الشركة ، سالب = عليه للشركة */
    get partners() { return this.data.Partners || []; },
    get partnersOnly() { return this.partners.filter(p => p.Kind === 'شريك'); },
    get lenders() { return this.partners.filter(p => p.Kind === 'مُقرض'); },
    partnerById(id) { return this.partners.find(p => String(p.ID) === String(id)); },
    partnerName(id) { const p = this.partnerById(id); return p ? p.Name : '؟'; },
    partnerKind(id) { const p = this.partnerById(id); return p ? p.Kind : ''; },
    get sharesTotal() { return this.round(this.partnersOnly.reduce((s, p) => s + this.num(p.Share), 0)); },
    partnerBalance(id) { const b = this.balances.partner; if (id in b) return b[id]; const r = this.partnerRows(id); return r.length ? r[r.length - 1].balance : 0; },
    partnerText(b) { if (Math.abs(b) < 0.01) return 'مسوّى'; return b > 0 ? 'له ' + this.fmt(b) : 'عليه ' + this.fmt(-b); },
    get totalLoans() { return this.lenders.reduce((s, p) => s + this.partnerBalance(p.ID), 0); },
    ptxTitle(r) {
      const lender = this.partnerKind(r.Partner_ID) === 'مُقرض';
      if (r.Type === 'إيداع') return (lender ? 'استلام قرض في ' : 'إيداع في ') + this.cbName(r.Cashbox_ID || this.generalCb);
      if (r.Type === 'سحب') return (lender ? 'سداد قرض من ' : 'سحب نقدي من ') + this.cbName(r.Cashbox_ID || this.generalCb);
      if (r.Type === 'بضاعة') return 'سحب بضاعة: ' + r.Material_Name + ' ' + this.qtyT(r.Qty, this.unitOf(r.Material_ID)) + ' من ' + this.whName(r.Warehouse_ID);
      return 'نصيبه من ' + (this.num(r.Amount) >= 0 ? 'الأرباح' : 'الخسائر') + ' (' + this.dateKey(r.Period_From) + ' إلى ' + this.dateKey(r.Period_To) + ')';
    },
    /* كشف الشريك / المُقرض: a = له ، b = عليه */
    partnerRows(id) {
      const p = this.partnerById(id); if (!p) return [];
      const rows = this.openingRow(p.Opening_Balance, 'رصيد سابق');
      const mine = r => String(r.Partner_ID || '') === String(id);
      this.invoices.filter(i => mine(i) && i.Paid && i.Return_Of).forEach(i => rows.push({ date: i.Date, desc: 'رد فلوس مرتجع ' + i.Type + ' - ' + i.Party, a: i.Type === 'بيع' ? -i.Paid : 0, b: i.Type === 'شراء' ? -i.Paid : 0, ref: { type: 'inv', rec: i } }));
      this.invoices.filter(i => mine(i) && i.Paid && !i.Return_Of).forEach(i => rows.push({ date: i.Date, desc: (i.Type === 'شراء' ? 'دفع فاتورة شراء - ' : 'استلم ثمن فاتورة بيع - ') + i.Party + ' (' + this.invSummary(i) + ')', a: i.Type === 'شراء' ? i.Paid : 0, b: i.Type === 'بيع' ? i.Paid : 0, ref: { type: 'inv', rec: i } }));
      (this.data.Payments || []).filter(mine).forEach(r => rows.push({ date: r.Date, desc: (r.Type === 'صرف' ? 'دفع لـ ' : 'استلم من ') + r.Party + (r.Notes ? ' - ' + r.Notes : ''), a: r.Type === 'صرف' ? this.num(r.Amount) : 0, b: r.Type === 'قبض' ? this.num(r.Amount) : 0, ref: { type: 'pay', rec: r } }));
      (this.data.Expenses || []).filter(mine).forEach(e => rows.push({ date: e.Date, desc: 'دفع مصروف: ' + (e.Category || e.Description), a: this.num(e.Amount), b: 0, ref: { type: 'exp', rec: e } }));
      (this.data.AssetTx || []).filter(mine).forEach(t => rows.push(this.assetTxRow(t, t.Type === 'شراء' ? 'a' : 'b')));
      (this.data.PartnerTx || []).filter(mine).forEach(r => {
        const v = this.num(r.Amount);
        const credit = r.Type === 'إيداع' || (r.Type === 'أرباح' && v > 0);
        rows.push({ date: r.Date, desc: this.ptxTitle(r) + (r.Notes && r.Type !== 'أرباح' ? ' - ' + r.Notes : ''), a: credit ? Math.abs(v) : 0, b: credit ? 0 : Math.abs(v), ref: r.Type === 'أرباح' ? null : { type: 'ptx', rec: r } });
      });
      return this.finishRows(rows);
    },
    /* ملخص كل شريك لتقرير الشركاء */
    partnerSummary(id) {
      const p = this.partnerById(id);
      const s = { opening: this.num(p && p.Opening_Balance), paidFor: 0, deposits: 0, collected: 0, withdrawals: 0, goods: 0, profits: 0 };
      const mine = r => String(r.Partner_ID || '') === String(id);
      this.invoices.filter(mine).forEach(i => { if (i.Type === 'شراء') s.paidFor += i.Paid; else s.collected += i.Paid; });
      (this.data.Payments || []).filter(mine).forEach(r => { if (r.Type === 'صرف') s.paidFor += this.num(r.Amount); else s.collected += this.num(r.Amount); });
      (this.data.Expenses || []).filter(mine).forEach(e => { s.paidFor += this.num(e.Amount); });
      (this.data.AssetTx || []).filter(mine).forEach(t => { if (t.Type === 'شراء') s.paidFor += this.num(t.Amount); else s.collected += this.num(t.Amount); });
      (this.data.PartnerTx || []).filter(mine).forEach(r => {
        const v = this.num(r.Amount);
        if (r.Type === 'إيداع') s.deposits += v; else if (r.Type === 'سحب') s.withdrawals += v; else if (r.Type === 'بضاعة') s.goods += v; else if (r.Type === 'أرباح') s.profits += v;
      });
      s.balance = this.partnerBalance(id);
      return s;
    },
    get partnerTxList() { return (this.data.PartnerTx || []).slice().sort(this.byDateDesc).slice(0, 30); },

    openPartnerModal(p, kind) {
      this.partnerForm = p ? { ID: p.ID, Name: p.Name, Kind: p.Kind, Share: p.Share, Phone: p.Phone, Opening_Balance: p.Opening_Balance, Notes: p.Notes }
        : { ID: '', Name: '', Kind: kind || 'شريك', Share: '', Phone: '', Opening_Balance: '', Notes: '' };
      this.partnerModal.show = true;
    },
    async savePartner() {
      const f = this.partnerForm;
      if (!String(f.Name || '').trim()) return this.notify('أدخل الاسم', 'error');
      if (await this.run('savePartner', { ...f }, 'تم الحفظ')) this.partnerModal.show = false;
    },
    openPtxModal(p, type, rec) {
      if (rec) {
        this.ptxForm = { ID: rec.ID, orig: rec.Date, Partner_ID: rec.Partner_ID, Type: rec.Type, Amount: rec.Amount, Cashbox_ID: rec.Cashbox_ID || this.generalCb, Material_ID: rec.Material_ID || '', Qty: rec.Qty ? this.num(rec.Qty) / (this.isKgMat(this.materialById(rec.Material_ID)) ? 1000 : 1) : '', Warehouse_ID: rec.Warehouse_ID || this.workWh, Date: this.dateKey(rec.Date), Notes: rec.Notes || '' };
      } else {
        this.ptxForm = { ID: '', pick: !p, Partner_ID: p ? p.ID : '', Type: type, Amount: '', Cashbox_ID: this.generalCb, Material_ID: '', Qty: '', Warehouse_ID: this.workWh, Date: this.entryDate, Notes: '' };
      }
      this.ptxModal.show = true;
    },
    get ptxLender() { return this.partnerKind(this.ptxForm.Partner_ID) === 'مُقرض'; },
    ptxTypeName(t, lender) { return lender ? { 'إيداع': 'استلام قرض', 'سحب': 'سداد قرض' }[t] : { 'إيداع': 'إيداع نقدية', 'سحب': 'سحب نقدية', 'بضاعة': 'سحب بضاعة' }[t]; },
    /* البضاعة بالطن للأصناف اللي بالكيلو */
    get ptxK() { return this.isKgMat(this.materialById(this.ptxForm.Material_ID)) ? 1000 : 1; },
    get ptxAvailable() {
      const f = this.ptxForm;
      let a = this.stockIn(f.Material_ID, f.Warehouse_ID);
      const old = f.ID ? (this.data.PartnerTx || []).find(r => r.ID === f.ID) : null;
      if (old && old.Type === 'بضاعة' && old.Material_ID === f.Material_ID && old.Warehouse_ID === f.Warehouse_ID) a += this.num(old.Qty);
      return a;
    },
    async savePtx() {
      const f = this.ptxForm;
      if (!f.Partner_ID) return this.notify('اختر الاسم', 'error');
      if (f.Type === 'بضاعة') {
        if (!f.Material_ID) return this.notify('اختر الصنف', 'error');
        if (this.num(f.Qty) <= 0) return this.notify('أدخل الكمية', 'error');
        if (this.num(f.Qty) * this.ptxK > this.ptxAvailable + 0.0001) return this.notify('المتاح ' + this.qtyT(this.ptxAvailable, this.unitOf(f.Material_ID)) + ' فقط', 'error');
        if (f.Amount === '' || this.num(f.Amount) < 0) return this.notify('أدخل قيمة البضاعة', 'error');
      } else if (this.num(f.Amount) <= 0) return this.notify('أدخل المبلغ', 'error');
      const payload = { ...f, Qty: f.Type === 'بضاعة' ? this.rnd(this.num(f.Qty) * this.ptxK, 3) : f.Qty, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date) };
      delete payload.orig;
      if (await this.run('savePartnerTx', payload, f.ID ? 'تم حفظ التعديل' : 'تم الحفظ')) { this.keepDate(f); this.ptxModal.show = false; }
    },

    /* ---------- توزيع الأرباح حسب النسب ---------- */
    get lastDistributed() {
      let last = this.dateKey(this.setting('Profit_Closed_To', ''));
      (this.data.PartnerTx || []).filter(r => r.Type === 'أرباح').forEach(r => { const k = this.dateKey(r.Period_To); if (k > last) last = k; });
      return last;
    },
    get firstDataDay() {
      let first = '';
      ['Transactions', 'StockMoves', 'Payments', 'Expenses', 'WorkerTx', 'Sorts', 'PartnerTx', 'Extracts', 'Settlements', 'CashCounts', 'WriteOffs', 'AssetTx'].forEach(k => (this.data[k] || []).forEach(r => { const d = this.dateKey(r.Date); if (d && (!first || d < first)) first = d; }));
      return first || this.today();
    },
    nextDay(k) { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + 1); return this.dateKey(d); },
    get undistributedFrom() { return this.lastDistributed ? this.nextDay(this.lastDistributed) : this.firstDataDay; },
    get undistributed() { return this.undistributedFrom > this.today() ? 0 : this.round(this.profitStats(this.undistributedFrom, this.today(), '').netProfit); },
    openDistribute() {
      if (!this.partnersOnly.some(p => this.num(p.Share) > 0)) return this.notify('حدد نسب الشركاء أولاً', 'error');
      this.distW = { show: true, from: this.undistributedFrom, to: this.today(), notes: '' };
    },
    get distStats() { return this.profitStats(this.distW.from, this.distW.to, ''); },
    get distProfit() { return this.round(this.distStats.netProfit); },
    async saveDistribute() {
      const w = this.distW;
      if (!w.from || !w.to || w.from > w.to) return this.notify('حدد الفترة', 'error');
      if (!this.distProfit) return this.notify('لا يوجد ربح أو خسارة في هذه الفترة', 'error');
      this.confirmAction('توزيع ' + (this.distProfit >= 0 ? 'ربح ' : 'خسارة ') + this.fmt(Math.abs(this.distProfit)) + ' ج على الشركاء حسب نسبهم؟', async () => {
        if (await this.run('distributeProfit', { From: w.from, To: w.to, Profit: this.distProfit, Notes: w.notes }, 'تم توزيع الأرباح')) this.distW.show = false;
      });
    },

    /* ---------- تقرير توزيع الأرباح ---------- */
    get distBatches() {
      const map = {}, list = [];
      (this.data.PartnerTx || []).filter(r => r.Type === 'أرباح').forEach(r => {
        const id = String(r.Batch_ID || r.ID);
        let b = map[id];
        if (!b) {
          const custom = r.Notes && !/^صافي ربح /.test(String(r.Notes)) ? String(r.Notes) : '';
          const m = /= (-?[\d.]+) ×/.exec(String(r.Notes || ''));
          b = map[id] = { id, firstId: r.ID, from: this.dateKey(r.Period_From), to: this.dateKey(r.Period_To), date: r.Date, notes: custom, user: r.User || '', profit: m ? Number(m[1]) : null, rows: [], total: 0 };
          list.push(b);
        }
        b.rows.push({ pid: r.Partner_ID, name: this.partnerName(r.Partner_ID), share: this.num((this.partnerById(r.Partner_ID) || {}).Share), amount: this.num(r.Amount) });
        b.total += this.num(r.Amount);
      });
      const first = this.firstDataDay;
      list.forEach(b => {
        b.total = this.round(b.total);
        if (b.profit === null) b.profit = b.total;
        // لو البيانات اتعدلت بعد التوزيع: الربح المحسوب دلوقتي للفترة نفسها
        b.now = b.from >= first ? this.round(this.profitStats(b.from, b.to, '').netProfit) : null;
        b.changed = b.now !== null && Math.abs(b.now - b.profit) >= 1 ? this.round(b.now - b.profit) : 0;
      });
      list.sort((a, b) => b.to.localeCompare(a.to));
      if (list[0]) list[0].last = true;
      return list;
    },
    get distTotals() { return memo('distTotals', this.data, () => this.calcDistTotals()); },
    calcDistTotals() {
      const batches = this.distBatches;
      const parts = this.partnersOnly.map(p => {
        const s = this.partnerSummary(p.ID);
        return { id: p.ID, name: p.Name, share: this.num(p.Share), profits: this.round(s.profits), withdrawals: this.round(s.withdrawals), goods: this.round(s.goods), balance: this.round(s.balance) };
      });
      const total = this.round(batches.reduce((a, b) => a + b.total, 0));
      const und = this.undistributedFrom > this.today() ? null : this.profitStats(this.undistributedFrom, this.today(), '');
      return { batches, parts, total, count: batches.length, und, undProfit: und ? this.round(und.netProfit) : 0 };
    },
    distBreakdown(s) {
      return [['مجمل ربح المبيعات', s.grossProfit], ['ربح الفرز', s.sortGain], ['ربح بضاعة الشركاء', s.partnerGoods], ['المصروفات', -s.expenses], ['الرواتب', -s.salaries], ['الهالك', -s.wasteLoss], ['فروق جرد الخزن', s.cashDiff], ['الشطب والخصومات', s.writeOffs], ['إهلاك الأصول', -s.depreciation], ['مكسب/خسارة بيع أصول', s.assetGain]].map(([l, v]) => [l, this.round(v) || 0]);
    },
    deleteDistribution(b) {
      this.confirmAction('حذف توزيع الفترة ' + b.from + ' إلى ' + b.to + '؟ هيتشال نصيب كل الشركاء من الفترة دي', async () => {
        await this.run('deletePartnerTx', { id: b.firstId }, 'تم حذف التوزيع');
      });
    },
    printDistReport() {
      const t = this.distTotals;
      this.printHtml('تقرير توزيع الأرباح', this.docHtml({
        title: 'تقرير توزيع الأرباح', info: [['حتى', this.today()], ['إجمالي الموزع', t.total], ['عدد التوزيعات', t.count], ['آخر توزيع حتى', this.lastDistributed]],
        tables: [{ head: ['الشريك', 'النسبة', 'إجمالي أرباحه', 'سحب نقدي', 'بضاعة', 'رصيده'], cls: ['r', 'n', 'n', 'n', 'n', 'n'], rows: t.parts.map(p => [p.name, this.fmt(p.share) + '%', p.profits, p.withdrawals, p.goods, this.partnerText(p.balance)]) },
          { t: 'التوزيعات', none: 'لا توجد توزيعات', head: ['الفترة', 'صافي الربح'].concat(t.parts.map(p => p.name), 'ملاحظات'), cls: ['r', 'n'].concat(t.parts.map(() => 'n'), 'r'),
            rows: t.batches.map(b => [b.from + ' إلى ' + b.to, b.profit].concat(t.parts.map(p => { const r = b.rows.find(x => String(x.pid) === String(p.id)); return r ? r.amount : '—'; }), (b.notes || '') + (b.changed ? ' (الربح اتغير بعد التوزيع: ' + this.fmt(b.now) + ')' : ''))) },
          t.und && { t: 'أرباح لم توزع بعد', note: 'من ' + this.undistributedFrom + ' إلى ' + this.today(), head: ['البند', 'القيمة'], cls: ['r', 'n'],
            rows: this.distBreakdown(t.und).concat([{ k: 't', c: ['صافي الربح', t.undProfit] }], t.parts.filter(p => p.share > 0).map(p => ['نصيب ' + p.name + ' (' + this.fmt(p.share) + '%)', this.round(t.undProfit * p.share / 100)])) }]
      }));
    },
    exportDistReport() {
      const t = this.distTotals;
      const sheets = [
        { name: 'الشركاء', head: ['الشريك', 'النسبة %', 'إجمالي أرباحه', 'سحب نقدي', 'بضاعة', 'الرصيد', 'الحالة'], rows: t.parts.map(p => [p.name, p.share, this.xn(p.profits), this.xn(p.withdrawals), this.xn(p.goods), this.xn(p.balance), this.partnerText(p.balance)]) },
        { name: 'التوزيعات', head: ['من', 'إلى', 'تاريخ التوزيع', 'صافي الربح'].concat(t.parts.map(p => p.name)).concat(['الربح المحسوب الآن', 'ملاحظات', 'المستخدم']),
          rows: t.batches.map(b => [b.from, b.to, this.xd(b.date), this.xn(b.profit)].concat(t.parts.map(p => { const r = b.rows.find(x => String(x.pid) === String(p.id)); return r ? this.xn(r.amount) : ''; })).concat([b.now === null ? '' : this.xn(b.now), b.notes, b.user])) }
      ];
      if (t.und) sheets.push({ name: 'لم يوزع بعد', head: ['البند', 'القيمة'], rows: [['من', this.undistributedFrom], ['إلى', this.today()]].concat(this.distBreakdown(t.und).map(([l, v]) => [l, this.xn(v)])).concat([['صافي الربح', this.xn(t.undProfit)]]).concat(t.parts.filter(p => p.share > 0).map(p => ['نصيب ' + p.name + ' (' + p.share + '%)', this.xn(t.undProfit * p.share / 100)])) });
      return this.exportExcel('profit-distribution', sheets, 'توزيع الأرباح');
    },
    waDistReport() {
      const t = this.distTotals, L = [this.shopName, '📊 تقرير توزيع الأرباح حتى ' + this.today(), ''];
      t.parts.forEach(p => L.push('👤 ' + p.name + ' (' + this.fmt(p.share) + '%): أرباح ' + this.fmt(p.profits) + ' — سحب ' + this.fmt(p.withdrawals + p.goods) + ' — الرصيد ' + this.partnerText(p.balance)));
      if (t.batches.length) {
        L.push('', '🗓️ آخر التوزيعات:');
        t.batches.slice(0, 12).forEach(b => L.push('• ' + b.from + ' ← ' + b.to + ': ' + this.fmt(b.profit) + ' (' + b.rows.map(r => r.name + ' ' + this.fmt(r.amount)).join('، ') + ')'));
      }
      L.push('', 'إجمالي الموزع: ' + this.fmt(t.total));
      if (t.und) L.push('لم يوزع بعد (من ' + this.undistributedFrom + '): ' + this.fmt(t.undProfit));
      this.waOpen('', L.join('\n'));
    },
    /* ---------- مركز الشركة (الأصول والالتزامات) ---------- */
    get companyPosition() {
      const stock = this.stockValue('');
      const receivable = this.totalReceivable, payable = this.totalPayable;
      const advances = this.totalAdvances, workerLoans = this.workersLoans;
      const workersDue = this.workers.reduce((s, w) => s + Math.max(this.workerBalance(w.ID), 0), 0);
      const loans = Math.max(this.totalLoans, 0);
      const holds = this.holdsNet;
      const assets = this.totalCash + stock + receivable + advances + workerLoans + holds;
      const liabilities = payable + loans + workersDue;
      const net = assets - liabilities;
      const partnersBal = this.partnersOnly.reduce((s, p) => s + this.partnerBalance(p.ID), 0);
      return { cash: this.totalCash, stock, receivable, advances, workerLoans, payable, loans, workersDue, assets, liabilities, net, partnersBal, holds, capital: net - partnersBal };
    },
    /* نصيب الشريك من صافي قيمة المشروع = رصيده الجاري + نسبته من (رأس المال والأرباح غير الموزعة) */
    partnerWorth(p) { return this.partnerBalance(p.ID) + this.companyPosition.capital * this.num(p.Share) / 100; },
    posLines(pos) {
      return [['النقدية', pos.cash], ['البضاعة (بالتكلفة)', pos.stock], ...(pos.holds ? [['بضاعة تحت المعاينة (صافي)', pos.holds]] : []), ['مستحقات على العملاء', pos.receivable], ['سلف وعهد وسلف عمال', pos.advances + pos.workerLoans], { k: 's', c: ['إجمالي الأصول', pos.assets] },
        ['للموردين', pos.payable], ['القروض', pos.loans], ['مستحقات العمال', pos.workersDue], { k: 's', c: ['إجمالي الالتزامات', pos.liabilities] }, { k: 't', c: ['صافي قيمة المشروع', pos.net] }];
    },
    printPosition() {
      const pos = this.companyPosition;
      this.printHtml('مركز الشركة', this.docHtml({ title: 'مركز الشركة', info: [['حتى', this.today()]], tables: [{ head: ['البند', 'القيمة'], cls: ['r', 'n'], rows: this.posLines(pos) }] }));
    },
    printPartnersReport() {
      const pos = this.companyPosition;
      this.printHtml('تقرير الشركاء', this.docHtml({
        title: 'تقرير الشركاء والقروض', info: [['حتى', this.today()]],
        tables: [{ head: ['الاسم', 'رصيد سابق', 'إيداعات', 'دفع عن الشركة', 'أرباح', 'سحب نقدي', 'تحصيل لحسابه', 'بضاعة', 'الرصيد'], cls: ['r', 'n', 'n', 'n', 'n', 'n', 'n', 'n', 'n'],
          rows: this.partners.map(p => { const s = this.partnerSummary(p.ID); return [p.Name + (p.Kind === 'شريك' ? ' (' + this.fmt(p.Share) + '%)' : ' (مُقرض)'), s.opening, s.deposits, s.paidFor, s.profits, s.withdrawals, s.collected, s.goods, this.partnerText(s.balance)]; }) },
        { t: 'مركز الشركة', head: ['البند', 'القيمة'], cls: ['r', 'n'], rows: this.posLines(pos).concat([['أرباح لم توزع بعد (من ' + this.undistributedFrom + ')', this.undistributed]]) },
        { t: 'نصيب كل شريك', head: ['الشريك', 'النسبة', 'رصيده الجاري', 'نصيبه من صافي قيمة المشروع'], cls: ['r', 'n', 'n', 'n'], rows: this.partnersOnly.map(p => [p.Name, this.fmt(p.Share) + '%', this.partnerBalance(p.ID), this.round(this.partnerWorth(p))]) }]
      }));
    },
}));
