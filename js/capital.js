window.KhordaParts.push(() => ({
    /* ---------- جرد الخزنة ---------- */
    /* الرصيد الدفتري للخزنة لحد آخر اليوم (من غير حركة الجرد اللي بتتعدل) */
    cashBookAt(cbId, day, exceptId) {
      let bal = 0;
      this.cashboxRows(cbId).forEach(r => {
        if (r.ref && r.ref.type === 'cc' && exceptId && r.ref.rec.ID === exceptId) return;
        if (r.opening || this.dateKey(r.date) <= day) bal += this.num(r.a) - this.num(r.b);
      });
      return this.round(bal);
    },
    openCashCount(cbId, rec) {
      if (!this.isAdmin) return;
      if (rec) {
        const sign = rec.Type === 'زيادة' ? 1 : -1;
        this.ccForm = { ID: rec.ID, Cashbox_ID: rec.Cashbox_ID, Date: this.dateKey(rec.Date), Actual: this.round(this.cashBookAt(rec.Cashbox_ID, this.dateKey(rec.Date), rec.ID) + sign * this.num(rec.Amount)), Notes: rec.Notes || '' };
      } else this.ccForm = { ID: '', Cashbox_ID: cbId || this.generalCb, Date: this.today(), Actual: '', Notes: '' };
      this.ccModal = { show: true };
    },
    get ccBook() { const f = this.ccForm; return f.Cashbox_ID && f.Date ? this.cashBookAt(f.Cashbox_ID, f.Date, f.ID) : 0; },
    get ccDiff() { return this.ccForm.Actual === '' || this.ccForm.Actual === null ? 0 : this.round(this.num(this.ccForm.Actual) - this.ccBook); },
    async saveCashCount() {
      const f = this.ccForm;
      if (f.Actual === '' || f.Actual === null) return this.notify('أدخل الموجود فعلاً في الخزنة', 'error');
      const d = this.ccDiff;
      if (Math.abs(d) < 0.01) return this.notify('الخزنة مطابقة للدفتر، مفيش فرق', 'ok');
      const ok = await this.run('saveCashCount', { ID: f.ID, Cashbox_ID: f.Cashbox_ID, Date: this.dateParam(f.Date), Type: d > 0 ? 'زيادة' : 'عجز', Amount: Math.abs(d), Book: this.ccBook, Actual: this.num(f.Actual), Notes: f.Notes }, (d > 0 ? 'تم تسجيل زيادة ' : 'تم تسجيل عجز ') + this.fmt(Math.abs(d)));
      if (ok) this.ccModal.show = false;
    },

    /* ---------- شطب الديون والخصومات ---------- */
    partyBalanceExcept(name, exceptId) {
      let bal = 0;
      this.partyRows(name).forEach(r => { if (!(r.ref && r.ref.type === 'wo' && r.ref.rec.ID === exceptId)) bal += this.num(r.a) - this.num(r.b); });
      return this.round(bal);
    },
    openWriteOff(party, rec) {
      if (!this.isAdmin) return;
      if (rec) this.woForm = { ID: rec.ID, Party: rec.Party, Type: rec.Type, Amount: this.num(rec.Amount), Date: this.dateKey(rec.Date), Notes: rec.Notes || '' };
      else {
        const b = this.partyBalance(party);
        if (Math.abs(b) < 0.01) return this.notify('حساب ' + party + ' خالص، مفيش حاجة تتشطب', 'error');
        this.woForm = { ID: '', Party: party, Type: b > 0 ? 'خصم مسموح' : 'خصم مكتسب', Amount: this.round(Math.abs(b)), Date: this.today(), Notes: '' };
      }
      this.woModal = { show: true };
    },
    get woBalance() { return this.woForm.Party ? this.partyBalanceExcept(this.woForm.Party, this.woForm.ID) : 0; },
    get woTypes() { return this.woBalance > 0 ? ['خصم مسموح', 'دين معدوم'] : ['خصم مكتسب']; },
    async saveWriteOff() {
      const f = this.woForm, a = this.num(f.Amount), b = this.woBalance;
      if (a <= 0) return this.notify('أدخل المبلغ', 'error');
      if (a > Math.abs(b) + 0.01) return this.notify('المبلغ أكبر من رصيد الحساب (' + this.fmt(Math.abs(b)) + ')', 'error');
      if (this.woTypes.indexOf(f.Type) < 0) f.Type = this.woTypes[0];
      const ok = await this.run('saveWriteOff', { ID: f.ID, Party: f.Party, Type: f.Type, Amount: a, Date: this.dateParam(f.Date), Notes: f.Notes }, 'تم تسجيل ' + f.Type);
      if (ok) this.woModal.show = false;
    },

    /* ---------- حركة رأس المال ---------- */
    /* حقوق الملكية = الأصول − الالتزامات (أرصدة الشركاء الجارية جزء منها).
       المتوقع = بداية المراجعة + صافي الربح + ما دخل من الشركاء − ما خرج لهم. الفرق = غلط أو حركة ناقصة */
    get equityBase() {
      try {
        const b = JSON.parse(this.setting('Equity_Base', '') || 'null');
        if (b && b.date) return { date: this.dateKey(b.date), value: this.num(b.value), by: b.by || '', at: b.at || '', closed: !!b.closed, auto: false };
      } catch (e) { /* */ }
      // من البداية: الأرصدة الافتتاحية + بضاعة أول المدة
      const sum = (list, f) => (list || []).reduce((s, r) => s + this.num(f(r)), 0);
      const parts = {
        cash: sum(this.data.Cashboxes, c => c.Opening_Balance),
        parties: sum(this.data.Parties, p => p.Opening_Balance),
        holders: sum((this.data.Advances || []).filter(a => a.Type === 'افتتاحي'), a => a.Amount),
        workers: -sum(this.data.Workers, w => w.Opening_Balance),
        loans: -sum(this.lenders, p => p.Opening_Balance),
        stock: this.num(this.setting('Opening_Stock_Value', 0)),
        assets: sum(this.assets.filter(a => a.Opening === 'نعم'), a => a.Cost)
      };
      return { date: '', value: this.round(Object.values(parts).reduce((a, b) => a + b, 0)), parts, auto: true };
    },
    /* حركات الشركاء اللي بتغيّر حقوق الملكية في فترة (بعد يوم from لحد يوم to) */
    partnerFlows(after, to) {
      const inR = d => { const k = this.dateKey(d); return !!k && (!after || k > after) && (!to || k <= to); };
      const isP = id => this.partnerKind(id) === 'شريك';
      const f = { deposits: 0, withdrawals: 0, goods: 0, paidFor: 0, collected: 0 };
      this.invoices.filter(i => isP(i.Partner_ID) && inR(i.Date)).forEach(i => { if (i.Type === 'شراء') f.paidFor += i.Paid; else f.collected += i.Paid; });
      (this.data.Payments || []).filter(r => isP(r.Partner_ID) && inR(r.Date)).forEach(r => { if (r.Type === 'صرف') f.paidFor += this.num(r.Amount); else f.collected += this.num(r.Amount); });
      (this.data.Expenses || []).filter(e => isP(e.Partner_ID) && inR(e.Date)).forEach(e => { f.paidFor += this.num(e.Amount); });
      (this.data.AssetTx || []).filter(t => isP(t.Partner_ID) && inR(t.Date)).forEach(t => { if (t.Type === 'شراء') f.paidFor += this.num(t.Amount); else f.collected += this.num(t.Amount); });
      (this.data.PartnerTx || []).filter(r => isP(r.Partner_ID) && inR(r.Date)).forEach(r => {
        const v = this.num(r.Amount);
        if (r.Type === 'إيداع') f.deposits += v; else if (r.Type === 'سحب') f.withdrawals += v; else if (r.Type === 'بضاعة') f.goods += v;
      });
      f.net = f.deposits + f.paidFor - f.withdrawals - f.goods - f.collected;
      return f;
    },
    /* مكسب فرز مؤجل: الأصناف المستخلصة دخلت المخزن بقيمتها، والمكسب بيتعرف بالكامل عند التصفية */
    get deferredSortGain() {
      return this.round((this.data.Extracts || []).filter(r => !String(r.Settle_ID || '').trim()).reduce((s, r) => s + this.num(r.Value) - this.num(r.Gain), 0));
    },
    get equityNow() {
      const b = this.balances, sum = o => Object.values(o).reduce((s, v) => s + this.num(v), 0);
      const p = {
        cash: this.round(this.totalCash),
        stock: this.round(this.stockValue('')),
        assets: this.round(this.assets.filter(a => this.dateKey(a.Purchase_Date) <= this.today()).reduce((s, a) => s + this.assetBook(a), 0)),
        parties: this.round(sum(b.party)),
        holders: this.round(sum(b.holder)),
        workers: this.round(-sum(b.worker)),
        loans: this.round(-this.lenders.reduce((s, x) => s + this.partnerBalance(x.ID), 0)),
        deferred: -this.deferredSortGain,
        holds: this.holdsNet,
        cheques: this.round(this.chequesPending('وارد') - this.chequesPending('صادر'))
      };
      p.total = this.round(Object.values(p).reduce((a, v) => a + v, 0));
      return p;
    },
    /* المتوقع لحد يوم معيّن (to فاضي = لحد دلوقتي) */
    equityExpected(to) {
      const base = this.equityBase;
      const profit = this.round(this.profitStats(base.date ? this.nextDay(base.date) : '', to || '', '').netProfit);
      const flows = this.partnerFlows(base.date, to || '');
      return { base, profit, flows, value: this.round(base.value + profit + flows.net) };
    },
    /* عند إقفال فترة: رأس المال المتوقع في تاريخ الإقفال يبقى البداية الجديدة
       (لو البداية الحالية بعد تاريخ الإقفال تفضل زي ما هي) */
    closeEquityBase(cutKey) {
      const base = this.equityBase;
      if (!base.auto && base.date >= cutKey) return null;
      return { date: cutKey, value: this.equityExpected(cutKey).value };
    },
    get capital() {
      return memo('capital', this.data, () => {
        const exp = this.equityExpected(''), now = this.equityNow;
        const stats = this.profitStats(exp.base.date ? this.nextDay(exp.base.date) : '', '', '');
        const partnersBal = this.round(this.partnersOnly.reduce((s, p) => s + this.partnerBalance(p.ID), 0));
        return { exp, now, stats, diff: this.round(now.total - exp.value), partnersBal, retained: this.round(now.total - partnersBal) };
      });
    },
    capRows() {
      const c = this.capital, f = c.exp.flows, n = c.now;
      return {
        flow: [['رأس المال أول المدة' + (c.exp.base.date ? ' (نهاية ' + c.exp.base.date + ')' : ' (الأرصدة الافتتاحية)'), c.exp.base.value],
          ['+ صافي الربح', c.exp.profit], ['+ إيداعات الشركاء', f.deposits], ['+ دفعه الشركاء عن الشركة', f.paidFor],
          ['− سحب الشركاء النقدي', -f.withdrawals], ['− بضاعة سحبها الشركاء (بالقيمة)', -f.goods], ['− حصّله الشركاء لحسابهم', -f.collected]],
        now: [['النقدية في الخزن', n.cash], ['البضاعة بالتكلفة', n.stock], ['الأصول الثابتة (بعد الإهلاك)', n.assets], ['العملاء والموردين (صافي)', n.parties], ['السلف والعهد', n.holders],
          ['العمال (صافي)', n.workers], ['القروض', n.loans], ['مكسب فرز مؤجل لحد التصفية', n.deferred], ['شيكات لسه ما اتصرفتش (وارد − صادر)', n.cheques]].concat(n.holds ? [['بضاعة تحت المعاينة (عند العملاء − من الموردين)', n.holds]] : [])
      };
    },
    capSign(v) { v = this.round(v) || 0; return v < 0 ? '- ' + this.fmt(-v) : this.fmt(v); },
    certifyEquity() {
      const c = this.capital;
      this.confirmAction('اعتماد حقوق الملكية الحالية (' + this.fmt(c.now.total) + ') كبداية جديدة للمراجعة؟ استخدمه بعد ما تتأكد إن الأرصدة صح' + (Math.abs(c.diff) >= 1 ? '، والفرق الحالي (' + this.fmt(c.diff) + ') هيتصفّر' : ''), async () => {
        // حركات بتاريخ بعد النهارده (لو فيه) تفضل محسوبة بعد البداية
        const after = this.today();
        const later = this.round(this.profitStats(this.nextDay(after), '', '').netProfit + this.partnerFlows(after, '').net);
        await this.run('setEquityBase', { date: after, value: this.round(c.now.total - later) }, 'تم اعتماد بداية جديدة لمراجعة رأس المال');
      });
    },
    printCapReport() {
      const c = this.capital, r = this.capRows(), S = v => this.capSign(v), rows = l => l.map(([n, v]) => [n, S(v)]);
      this.printHtml('حركة رأس المال', this.docHtml({
        title: 'حركة رأس المال', info: [['حتى', this.today()]],
        tables: [{ head: ['البند', 'المبلغ'], cls: ['r', 'n'], rows: rows(r.flow).concat([{ k: 't', c: ['رأس المال المتوقع', S(c.exp.value)] }]) },
          { t: 'الموجود فعلاً', head: ['البند', 'المبلغ'], cls: ['r', 'n'], rows: rows(r.now).concat([{ k: 't', c: ['حقوق الملكية الفعلية', S(c.now.total)] }]) }],
        tot: [Math.abs(c.diff) < 1 ? ['المراجعة', 'متطابق ✓', 't'] : ['فرق غير مفسّر', S(c.diff), 't'], ['أرصدة الشركاء الجارية', S(c.partnersBal)], ['رأس المال والأرباح غير الموزعة', S(c.retained)]]
      }));
    },
    exportCapReport() {
      const c = this.capital, r = this.capRows();
      const rows = r.flow.map(([l, v]) => [l, this.xn(v)]).concat([['= رأس المال المتوقع', this.xn(c.exp.value)], ['', '']])
        .concat(r.now.map(([l, v]) => [l, this.xn(v)])).concat([['= حقوق الملكية الفعلية', this.xn(c.now.total)], ['الفرق', this.xn(c.diff)], ['', ''], ['أرصدة الشركاء الجارية', this.xn(c.partnersBal)], ['رأس المال والأرباح غير الموزعة', this.xn(c.retained)]]);
      return this.exportExcel('capital', [{ name: 'حركة رأس المال', head: ['البند', 'المبلغ'], rows }], 'حركة رأس المال');
    }
}));
