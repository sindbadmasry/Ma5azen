window.KhordaParts.push(() => ({
    /* ---------- الأصول الثابتة والإهلاك ---------- */
    get assets() { return this.data.Assets || []; },
    assetById(id) { return this.assets.find(a => String(a.ID) === String(id)); },
    prevDay(k) { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() - 1); return this.dateKey(d); },
    /* آخر إقفال: الإهلاك اللي قبله اتحسب في الفترة المقفلة */
    get lastCutoff() { let k = ''; (this.data.Periods || []).forEach(p => { const c = this.dateKey(p.Cutoff); if (c > k) k = c; }); return k; },
    /* الإهلاك المتراكم لحد يوم — قسط ثابت: (التكلفة − الخردة) ÷ العمر بالشهور، بالأيام */
    assetAccum(a, day) {
      const start = this.dateKey(a.Purchase_Date);
      if (!start || !day || day < start) return 0;
      const disp = a.Status === 'مباع' ? this.dateKey(a.Disposal_Date) : '';
      const end = disp && disp < day ? disp : day;
      const base = Math.max(this.num(a.Cost) - this.num(a.Salvage), 0), life = this.num(a.Life_Months);
      if (!base || life <= 0) return 0;
      const ms = k => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
      return Math.min(base, Math.round(base / life * ((ms(end) - ms(start)) / 86400000) / 30.4375 * 100) / 100);
    },
    assetMonthly(a) { return this.round((this.num(a.Cost) - this.num(a.Salvage)) / Math.max(this.num(a.Life_Months), 1)); },
    assetBook(a, day) { return a.Status === 'مباع' && this.dateKey(a.Disposal_Date) <= (day || this.today()) ? 0 : this.round(this.num(a.Cost) - this.assetAccum(a, day || this.today())); },
    /* للأرباح: إهلاك ومكسب/خسارة بيع الأصول في فترة (بعد آخر إقفال) */
    assetStats(from, to, wh) {
      let a = from ? this.prevDay(from) : '';
      const cut = this.lastCutoff;
      if (cut && (!a || a < cut)) a = cut;
      const b = to && to < this.today() ? to : this.today();
      const r = { depreciation: 0, gain: 0 };
      if (a && b <= a) return r;
      this.assets.filter(x => !wh || String(x.Warehouse_ID) === String(wh)).forEach(x => {
        r.depreciation += this.assetAccum(x, b) - (a ? this.assetAccum(x, a) : 0);
        const dd = x.Status === 'مباع' ? this.dateKey(x.Disposal_Date) : '';
        if (dd && dd <= b && (!a || dd > a)) r.gain += this.num(x.Disposal_Price) - (this.num(x.Cost) - this.assetAccum(x, dd));
      });
      r.depreciation = this.round(r.depreciation); r.gain = this.round(r.gain);
      return r;
    },
    get assetTotals() {
      const live = this.assets.filter(a => a.Status !== 'مباع');
      const cost = live.reduce((s, a) => s + this.num(a.Cost), 0), book = live.reduce((s, a) => s + this.assetBook(a), 0);
      return { count: live.length, cost: this.round(cost), accum: this.round(cost - book), book: this.round(book), monthly: this.round(live.reduce((s, a) => s + (this.assetBook(a) > this.num(a.Salvage) + 0.01 ? this.assetMonthly(a) : 0), 0)) };
    },
    get sortedAssets() { return this.assets.slice().sort((x, y) => (x.Status === 'مباع') - (y.Status === 'مباع') || String(y.Purchase_Date).localeCompare(String(x.Purchase_Date))); },
    assetTx(a, type) { return (this.data.AssetTx || []).find(t => String(t.Asset_ID) === String(a.ID) && t.Type === type); },

    openAssetModal(a) {
      if (!this.isAdmin) return;
      const buy = a ? this.assetTx(a, 'شراء') : null;
      this.faForm = a ? { ID: a.ID, Name: a.Name, Category: a.Category || '', Purchase_Date: this.dateKey(a.Purchase_Date), Cost: a.Cost, Salvage: a.Salvage || 0, Years: this.round(this.num(a.Life_Months) / 12), Warehouse_ID: a.Warehouse_ID || '', Opening: a.Opening === 'نعم', Source: buy ? (buy.Credit === 'نعم' ? 'CREDIT' : this.srcOf(buy)) : 'CB:' + this.generalCb, Party: buy ? buy.Party || '' : '', Notes: a.Notes || '', locked: !!(a && a.Opening !== 'نعم' && !buy) }
        : { ID: '', Name: '', Category: '', Purchase_Date: this.today(), Cost: '', Salvage: 0, Years: 5, Warehouse_ID: '', Opening: false, Source: 'CB:' + this.generalCb, Party: '', Notes: '', locked: false };
      this.faModal = { show: true };
    },
    get faMonthly() { const f = this.faForm, m = this.num(f.Years) * 12; return m > 0 ? this.round((this.num(f.Cost) - this.num(f.Salvage)) / m) : 0; },
    async saveAsset() {
      const f = this.faForm;
      if (!f.Name) return this.notify('اكتب اسم الأصل', 'error');
      const credit = f.Source === 'CREDIT';
      const data = Object.assign({ ID: f.ID, Name: f.Name, Category: f.Category, Purchase_Date: f.Purchase_Date, Cost: this.num(f.Cost), Salvage: this.num(f.Salvage), Life_Months: Math.round(this.num(f.Years) * 12), Warehouse_ID: f.Warehouse_ID, Opening: f.Opening, Notes: f.Notes, Credit: credit, Party: credit ? f.Party : '' },
        credit ? {} : this.parseSource(f.Source));
      if (await this.run('saveAsset', data, f.ID ? 'تم تعديل الأصل' : 'تم إضافة الأصل')) this.faModal.show = false;
    },
    openSellAsset(a) {
      if (!this.isAdmin) return;
      this.faSell = { show: true, Asset_ID: a.ID, name: a.Name, Date: this.today(), Amount: '', Source: 'CB:' + this.generalCb, Party: '', Notes: '' };
    },
    get faSellBook() { const a = this.assetById(this.faSell.Asset_ID); return a ? this.round(this.num(a.Cost) - this.assetAccum(a, this.faSell.Date || this.today())) : 0; },
    async sellAsset() {
      const f = this.faSell, credit = f.Source === 'CREDIT', price = this.num(f.Amount);
      if (f.Amount === '' || price < 0) return this.notify('اكتب سعر البيع (صفر لو اتكهّن)', 'error');
      const data = Object.assign({ Asset_ID: f.Asset_ID, Date: this.dateParam(f.Date), Amount: price, Notes: f.Notes, Credit: credit, Party: credit ? f.Party : '' }, credit ? {} : this.parseSource(f.Source));
      if (await this.run('sellAsset', data, price ? 'تم بيع الأصل' : 'تم تكهين الأصل')) this.faSell.show = false;
    },
    unsellAsset(a) { this.confirmAction('إلغاء ' + (this.num(a.Disposal_Price) ? 'بيع ' : 'تكهين ') + a.Name + '؟', () => this.run('unsellAsset', { id: a.ID }, 'تم الإلغاء')); },
    deleteAsset(a) { this.confirmAction('حذف ' + a.Name + ' وحركة شرائه؟', () => this.run('deleteAsset', { id: a.ID }, 'تم حذف الأصل')); },
    assetTxRow(t, side) {
      return { date: t.Date, desc: (t.Type === 'شراء' ? 'شراء أصل: ' : 'بيع أصل: ') + t.Asset_Name + (t.Notes ? ' - ' + t.Notes : ''), a: side === 'a' ? this.num(t.Amount) : 0, b: side === 'b' ? this.num(t.Amount) : 0, ref: { type: 'fat', rec: t } };
    }
}));
