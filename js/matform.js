/* نموذج الصنف: الوحدة اختيار (كيلو / طن / قطعة / وحدة تانية بالاسم) مش كتابة حرة،
 * العبوات «اسم = كمية»، وجملة تحت بتشرح الصنف هيتسجل ويتحسب إزاي.
 * قبل كده اتكتب «كجم170» و«20كجم» في خانة الوحدة والمخزون اتحسب غلط. */
window.KhordaParts.push(() => ({
    /* نوع الوحدة: «كجم170» و«كيلو» و«كجم» كلهم كجم */
    matUnitKind(u) {
      const s = String(u || '').trim().toLowerCase();
      if (!s) return 'كجم';
      if (/كجم|كيلو|كغ|kg/.test(s)) return 'كجم';
      if (/طن|ton/.test(s)) return 'طن';
      if (/قطع|عدد|حبة|pcs/.test(s)) return 'قطعة';
      return '';
    },
    matUnitId(u) { return this.matUnitKind(u) || String(u || '').replace(/[0-9٠-٩.,،]/g, '').trim(); },
    openMaterialModal(m) {
      const raw = m ? String(m.Unit || '').trim() : 'كجم';
      const k = this.matUnitKind(raw), digits = /[0-9٠-٩]/.test(raw);
      const nm = raw.match(/[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?/);
      // الأصناف اللي بالكيلو: الأسعار هنا للطن، والحد الأدنى والموجود بالطن
      const K = k === 'كجم' ? 1000 : 1;
      this.matForm = m ? {
        ID: m.ID, Name: m.Name, Category: m.Category || '', uk: k || 'x', ux: k ? '' : raw.replace(/[0-9٠-٩.,،]/g, '').trim(), origUnit: raw || 'كجم',
        Buy_Price: this.rnd(this.num(m.Buy_Price) * K, 4) || '', Sell_Price: this.rnd(this.num(m.Sell_Price) * K, 4) || '', Min_Stock: this.rnd(this.num(m.Min_Stock) / K, 6) || '', Notes: m.Notes || '', For_Sorting: m.For_Sorting === 'نعم', Extract_Price: this.rnd(this.num(m.Extract_Price) * K, 4) || '',
        Packages: this.packs(m).map(p => ({ Name: p.Name, Factor: p.Factor, Sell_Price: p.Sell_Price || '', Buy_Price: p.Buy_Price || '', open: !!(this.num(p.Sell_Price) || this.num(p.Buy_Price)) })),
        bad: digits ? { raw, n: nm ? this.bookNum(nm[0]) : 0 } : null, unitOk: false, more: false
      } : {
        ID: '', Name: '', Category: this.stockCat || '', uk: 'كجم', ux: '', origUnit: '', Buy_Price: '', Sell_Price: '', Stock: '', Warehouse_ID: this.stockWh || this.workWh,
        Min_Stock: '', Notes: '', For_Sorting: false, Extract_Price: '', Packages: [], bad: null, unitOk: false, more: false
      };
      this.matModal.show = true;
      if (!m && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) this.$nextTick(() => { const el = document.getElementById('mf-name'); if (el) el.focus(); });
    },
    get matUnit() { const f = this.matForm; return f.uk === 'x' ? String(f.ux || '').trim() : (f.uk || 'كجم'); },
    /* «بالكيلو» / «بالطن» / «بالشيكارة» */
    matBi(w) { w = String(w || '').trim(); if (w === 'كجم') w = 'كيلو'; return /^ال/.test(w) ? 'ب' + w : 'بال' + w; },
    matAddPack(n) {
      this.matForm.Packages.push({ Name: '', Factor: n || '', Sell_Price: '', Buy_Price: '', open: false });
      const i = this.matForm.Packages.length - 1;
      this.$nextTick(() => { const el = document.querySelector('[data-pk="' + i + '"]'); if (el) el.focus(); });
    },
    /* الصنف عليه حركات؟ (تغيير الوحدة ساعتها مش بيحوّل الكميات) */
    matUsed(id) {
      if (!id) return false;
      id = String(id);
      const m = this.materialById(id);
      if (m && Math.abs(this.num(m.Stock)) > 0.0001) return true;
      return ['Transactions', 'Holds', 'StockMoves', 'Extracts'].some(k => (this.data[k] || []).some(r => String(r.Material_ID) === id));
    },
    get matUnitChanged() {
      const f = this.matForm;
      return !!f.ID && this.matUnitId(f.origUnit) !== this.matUnitId(this.matUnit) && this.matUsed(f.ID);
    },
    /* اسم من غير مسافات زيادة، والهمزات والتاء المربوطة والياء واحدة (عشان «خرده» و«خردة») */
    matNorm(s) { return String(s || '').trim().replace(/\s+/g, ' ').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ـ/g, ''); },
    get matIssues() {
      const f = this.matForm, out = [], unit = this.matUnit, name = String(f.Name || '').trim();
      if (!f.Packages) return out;
      if (name) {
        const same = this.materials.find(m => m.ID !== f.ID && String(m.Name).trim() === name);
        const near = !same && this.materials.find(m => m.ID !== f.ID && this.matNorm(m.Name) === this.matNorm(name));
        if (same) out.push({ f: 'name', lvl: 'err', t: 'فيه صنف اسمه «' + same.Name + '» — اختار اسم تاني' });
        else if (near) out.push({ f: 'name', lvl: 'warn', t: 'فيه صنف اسمه «' + near.Name + '» — اتأكد إنه مش نفس الصنف' });
        if (/[0-9٠-٩]/.test(name) && /كجم|كيلو|طن/.test(name)) out.push({ f: 'name', lvl: 'warn', t: 'الاسم فيه وزن — لو ده وزن العبوة ضيفه تحت في العبوات' });
      }
      if (f.uk === 'x' && !unit) out.push({ f: 'unit', lvl: 'err', t: 'اكتب اسم الوحدة (لتر، متر، لفة...)' });
      if (f.uk === 'x' && /[0-9٠-٩]/.test(unit)) out.push({ f: 'unit', lvl: 'err', t: 'الوحدة كلمة بس من غير أرقام — الرقم مكانه العبوات أو الكمية' });
      if (f.uk === 'x' && unit && this.matUnitKind(unit)) out.push({ f: 'unit', lvl: 'warn', t: '«' + unit + '» موجودة في الاختيارات فوق' });
      if (this.matUnitChanged) out.push({ f: 'unit', lvl: f.unitOk ? 'warn' : 'err', ack: true, t: 'الصنف ليه رصيد وحركات متسجلة ' + this.matBi(f.origUnit) + ' — تغيير الوحدة مش بيحوّل الكميات (100 ' + f.origUnit + ' هتبقى 100 ' + (unit || '؟') + ')' });
      const names = {};
      f.Packages.forEach((p, i) => {
        const n = String(p.Name || '').trim(), fac = this.num(p.Factor);
        if (!n && !String(p.Factor || '').trim()) return;
        if (!n) out.push({ f: 'pack', i, lvl: 'err', t: 'اكتب اسم العبوة (شيكارة، كرتونة...)' });
        else if (!(fac > 0)) out.push({ f: 'pack', i, lvl: 'err', t: 'العبوة «' + n + '» فيها كام ' + (unit || 'وحدة') + '؟' });
        if (n && names[n]) out.push({ f: 'pack', i, lvl: 'err', t: 'عبوتين بنفس الاسم «' + n + '»' });
        if (n) names[n] = true;
        if (n && (n === unit || (f.uk === 'كجم' && n === 'طن'))) out.push({ f: 'pack', i, lvl: 'warn', t: n === 'طن' ? 'الطن موجود جاهز (1000 كجم) — مش محتاج تضيفه' : 'العبوة نفس اسم الوحدة' });
        else if (n && fac === 1) out.push({ f: 'pack', i, lvl: 'warn', t: '«' + n + '» = 1 ' + unit + ' زي الوحدة نفسها' });
      });
      const buy = this.num(f.Buy_Price), sell = this.num(f.Sell_Price);
      if (f.uk === 'كجم') {
        const ref = f.ID ? this.refPrice(f.ID, 'شراء') : null;
        [['Buy_Price', buy, 'الشراء'], ['Sell_Price', sell, 'البيع']].forEach(([k, v, w]) => {
          if (v > 0 && (ref ? (ref.p * 1000) / v >= 50 : v < 50)) out.push({ f: 'price', lvl: 'warn', t: 'سعر ' + w + ' ' + this.fmt(v) + ' للطن — ده سعر الكيلو؟', fix: { label: 'أيوه، يبقى ' + this.fmt(this.rnd(v * 1000, 2)) + ' للطن', fn: () => { f[k] = this.rnd(v * 1000, 2); } } });
        });
      }
      if (buy > 0 && sell > 0 && sell < buy) out.push({ f: 'price', lvl: 'warn', t: 'سعر البيع أقل من سعر الشراء' });
      return out;
    },
    matIss(field, i) { return this.matIssues.filter(x => x.f === field && (i === undefined || x.i === i)); },
    matPriceHint(v) {
      const u = this.matUnit, n = this.num(v), pu = this.perUnit(u) || 'للوحدة';
      return this.matForm.uk === 'كجم' ? 'للطن' + (n > 0 ? ' = ' + this.fmt(this.rnd(n / 1000, 4)) + ' للكيلو' : '') : pu;
    },
    /* سعر العبوة المقترح من سعر الوحدة */
    get matK() { return this.matForm.uk === 'كجم' ? 1000 : 1; },
    get matQU() { return this.matForm.uk === 'كجم' ? 'طن' : this.matUnit; },
    matPackPh(p, k) { const v = this.num(this.matForm[k]) * this.num(p.Factor) / this.matK; return v > 0 ? this.fmt(this.round(v)) : 'اختياري'; },
    get matSummary() {
      const f = this.matForm, u = this.matUnit || 'وحدة', e = s => this.escape(s);
      const ways = [this.matBi(u)];
      (f.Packages || []).filter(p => String(p.Name || '').trim() && this.num(p.Factor) > 0).forEach(p => ways.push('<b>' + e(this.matBi(p.Name)) + ' (' + this.fmt(this.num(p.Factor)) + ' ' + e(u) + ')</b>'));
      if (f.uk === 'كجم' && !ways.includes('بالطن')) ways.push('بالطن');
      const list = ways.length === 1 ? ways[0] : ways.slice(0, -1).join('، ') + ' أو ' + ways[ways.length - 1];
      let s = '<b>' + e(String(f.Name || '').trim() || 'الصنف') + '</b> ' + (f.For_Sorting ? 'خلطة للفرز، ' : '') + 'المخزون بتاعه بيتحسب <b>' + e(this.matBi(u)) + '</b>.';
      s += '<br>' + (f.For_Sorting ? 'بتشتريها ' : 'تقدر تشتري وتبيع ') + list + '.';
      if (f.For_Sorting) s += '<br>رصيدها = الكمية اللي لسه ما اتفرزتش، وبتستخلص منها أصناف.';
      const buy = this.num(f.Buy_Price), sell = this.num(f.Sell_Price), pu = f.uk === 'كجم' ? 'للطن' : this.perUnit(u);
      if (buy > 0 || sell > 0) s += '<br>' + [buy > 0 ? 'الشراء المعتاد ' + this.fmt(buy) : '', sell > 0 && !f.For_Sorting ? 'البيع ' + this.fmt(sell) : ''].filter(Boolean).join(' و') + ' ' + e(pu) + '.';
      return s;
    },
    get matMoreText() {
      const f = this.matForm;
      return [f.For_Sorting ? 'خلطة للفرز' : '', this.num(f.Min_Stock) > 0 ? 'حد أدنى ' + this.fmt(f.Min_Stock) + ' ' + this.matQU : '', !f.ID && this.num(f.Stock) ? 'موجود ' + this.fmt(f.Stock) + ' ' + this.matQU : '', String(f.Notes || '').trim() ? 'ملاحظة' : ''].filter(Boolean).join(' · ');
    },
    async saveMaterial() {
      const f = this.matForm;
      if (!String(f.Name || '').trim()) return this.notify('اكتب اسم الصنف', 'error');
      const err = this.matIssues.find(x => x.lvl === 'err');
      if (err) return this.notify(err.t, 'error');
      const packs = f.Packages.filter(p => String(p.Name || '').trim()).map(p => ({ Name: String(p.Name).trim(), Factor: p.Factor, Sell_Price: p.Sell_Price, Buy_Price: p.Buy_Price }));
      const K = this.matK, pk = v => v === '' || v == null ? v : this.rnd(this.num(v) / K, 6), qk = v => v === '' || v == null ? v : this.rnd(this.num(v) * K, 3);
      const payload = { ID: f.ID, Name: String(f.Name).trim(), Category: f.Category, Unit: this.matUnit, Buy_Price: pk(f.Buy_Price), Sell_Price: pk(f.Sell_Price), Min_Stock: qk(f.Min_Stock), Notes: f.Notes,
        For_Sorting: f.For_Sorting, Extract_Price: pk(f.Extract_Price), Packages: packs, Unit_OK: !!f.unitOk };
      if (!f.ID) Object.assign(payload, { Stock: qk(f.Stock), Warehouse_ID: f.Warehouse_ID });
      if (await this.run('saveMaterial', payload, f.ID ? 'تم حفظ الصنف' : 'تم إضافة ' + payload.Name)) this.matModal.show = false;
    }
}));
