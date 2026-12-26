window.KhordaParts.push(() => ({
    sortF: { show: false, into: '', fromAdd: '', ton: false, ID: '', Source_ID: '', Warehouse_ID: '', Date: '', Notes: '', Waste_Qty: '', outputs: [] },
    /* ---------- الفرز القديم بالدفعات (للقراءة فقط) ---------- */
    get sortBatches() {
      return memo('sorts', this.data.Sorts, () => {
        const map = {}, list = [];
        (this.data.Sorts || []).forEach(r => {
          let b = map[r.Batch_ID];
          if (!b) { b = map[r.Batch_ID] = { ID: r.Batch_ID, Date: r.Date, Warehouse_ID: r.Warehouse_ID, User: r.User, Notes: r.Notes, Edited_By: r.Edited_By, raw: null, outputs: [], inputCost: 0, outputValue: 0, wasteQty: 0 }; list.push(b); }
          if (r.Role === 'خام') { b.raw = r; b.inputCost = this.num(r.Value); b.wasteQty = this.num(r.Waste_Qty); }
          else { b.outputs.push(r); b.outputValue += this.num(r.Value); }
        });
        list.forEach(b => { b.gain = this.round(b.outputValue - b.inputCost); });
        return list.filter(b => b.raw);
      });
    },
    get filteredSorts() {
      const q = this.txSearch.trim().toLowerCase();
      return this.sortBatches.filter(b => this.inRange(b.Date) && this.inWh(b.Warehouse_ID) &&
        this.matchText(q, b.raw.Material_Name, b.Notes, ...b.outputs.map(o => o.Material_Name))).sort(this.byDateDesc);
    },
    sortYield(b) { const q = this.num(b.raw.Qty); return q ? Math.round((q - b.wasteQty) / q * 1000) / 10 : 0; },


    /* ===================== الفرز الجديد: أي صنف ← نواتج بسعر يدوي + هالك ===================== */
    newSortOut() { return { key: ++this.lineKey, Material_ID: '', isNew: false, newName: '', Qty: '', Price: '' }; },
    openSort(mat, batch) {
      if (!this.isAdmin) return;
      this.rowMenu = ''; this.plusOpen = false;
      if (batch) {
        const raw = batch.raw;
        this.sortF = { show: true, into: '', fromAdd: '', ton: false, ID: batch.ID, orig: batch.Date, Source_ID: raw.Material_ID, Warehouse_ID: raw.Warehouse_ID, Date: this.dateKey(batch.Date), Notes: raw.Notes || '', Waste_Qty: this.num(raw.Waste_Qty) || '',
          outputs: batch.outputs.map(o => ({ key: ++this.lineKey, Material_ID: o.Material_ID, isNew: false, newName: '', Qty: this.num(o.Qty), Price: this.num(o.Qty) ? this.rnd(this.num(o.Value) / this.num(o.Qty), 6) : 0 })) };
        this.setSortTon(this.priceTon, false);
        return;
      }
      const src = mat ? mat.ID : '';
      const own = this.myWarehouses.map(w => w.ID);
      const wh = src && own.includes(this.srcWh(src)) ? this.srcWh(src) : (own.includes(this.stockWh || this.workWh) ? (this.stockWh || this.workWh) : own[0]);
      this.sortF = { show: true, into: '', fromAdd: '', ton: !!this.priceTon, ID: '', Source_ID: src, Warehouse_ID: wh, Date: this.entryDate, Notes: '', Waste_Qty: '', outputs: [this.newSortOut()] };
    },
    /* الكميات بالطن أو الكيلو (الافتراضي طن زي باقي البرنامج) — التخزين دايماً بوحدة الصنف */
    sortKgU(u) { return this.convQty(1, u, 'كجم') === 1; },
    sortK(u) { return this.sortF.ton && this.sortKgU(u) ? 1000 : 1; },
    sortU(u) { return this.sortK(u) === 1000 ? 'طن' : (u || ''); },
    sortQ(v, u) { return this.qfmt(this.num(v) / this.sortK(u)) + ' ' + this.sortU(u); },
    sortPer(v, u) { return this.fmt(this.rnd(this.num(v) * this.sortK(u), 4)) + ' لل' + this.sortU(u); },
    setSortTon(on, remember = true) {
      const f = this.sortF;
      if (!!f.ton !== on) {
        const m = on ? 1 / 1000 : 1000, src = this.materialById(f.Source_ID);
        f.outputs.forEach(o => {
          if (!this.sortKgU(this.sortOutUnit(o))) return;
          if (o.Qty !== '') o.Qty = this.rnd(this.num(o.Qty) * m, 6);
          if (o.Price !== '') o.Price = this.rnd(this.num(o.Price) / m, 6);
        });
        if (src && this.sortKgU(src.Unit) && f.Waste_Qty !== '') f.Waste_Qty = this.rnd(this.num(f.Waste_Qty) * m, 6);
        f.ton = on;
      }
      if (remember) { this.priceTon = on; this.saveWorkCtx(); }
    },
    /* السعر المقترح للناتج: متوسط شراء الصنف نفسه في آخر شهر، ولو مفيش فآخر سعر شراء، ولو مفيش فمتوسط تكلفته */
    sortSuggest(id) {
      if (!id) return null;
      const since = this.audBack(30), tx = (this.data.Transactions || []).filter(t => t.Type === 'شراء' && String(t.Material_ID) === String(id) && this.num(t.Qty) > 0);
      const rec = tx.filter(t => this.dateKey(t.Date) >= since);
      const L = rec.length ? rec : tx.slice().sort((a, b) => new Date(b.Date) - new Date(a.Date)).slice(0, 1);
      const q = L.reduce((s, t) => s + this.num(t.Qty), 0), v = L.reduce((s, t) => s + this.num(t.Total), 0);
      if (q > 0) return { p: v / q, how: rec.length ? 'متوسط شراء آخر شهر' : 'آخر سعر شراء (' + this.shortDay(L[0].Date) + ')' };
      const a = this.matAvg(id);
      return a ? { p: a, how: 'مفيش شراء — بمتوسط التكلفة' } : null;
    },
    sortOutPicked(o) {
      if (o.Price !== '' && !o.auto) return;
      const s = this.sortSuggest(o.Material_ID);
      o.Price = s ? this.rnd(s.p * this.sortK(this.sortOutUnit(o)), 4) : ''; o.auto = !!s;
    },
    sortHint(o) { const s = !o.isNew && this.sortSuggest(o.Material_ID); return s ? s.how + ': ' + this.sortPer(s.p, this.sortOutUnit(o)) : ''; },
    /* إضافة قديمة من غير مصدر ← تتحول فرز من المصدر اللي هتختاره */
    openSortFromAdd(m) {
      const mat = this.materialById(m.Material_ID);
      if (!this.isAdmin || !mat) return;
      this.openSortInto(mat);
      const f = this.sortF, o = f.outputs[0], k = this.sortK(mat.Unit);
      Object.assign(f, { fromAdd: m.ID, Warehouse_ID: m.From_Warehouse, Date: this.dateKey(m.Date), Notes: m.Notes || '' });
      o.Qty = this.rnd(this.num(m.Qty_Received) / k, 6);
    },
    /* إضافة مخزون من غير توريد = فرز من صنف تاني: الصنف ده ناتج، والمصدر لازم يتكتب ويتخصم منه بنفس نظام الفرز */
    openSortInto(mat) {
      if (!this.isAdmin || !mat) return;
      this.openSort();
      const own = this.myWarehouses.map(w => w.ID), w = this.srcWh(mat.ID);
      this.sortF.into = mat.ID;
      if (own.includes(w)) this.sortF.Warehouse_ID = w;
      this.sortF.outputs[0].Material_ID = mat.ID;
      this.sortOutPicked(this.sortF.outputs[0]);
    },
    sortPickSource() {
      const f = this.sortF;
      if (!f.into) { const w = this.srcWh(f.Source_ID); if (this.myWarehouses.some(x => x.ID === w)) f.Warehouse_ID = w; }
    },
    get sortSrcMats() { return this.sortedMaterials.filter(m => m.ID !== this.sortF.into); },
    get sortOutMats() { return this.sortedMaterials.filter(m => m.ID !== this.sortF.Source_ID); },
    sortOutUnit(o) { const s = this.materialById(this.sortF.Source_ID); return o.isNew ? (s ? s.Unit : '') : this.unitOf(o.Material_ID); },
    /* معاينة: اللي هيتخصم من الأصل (كمية وقيمة) واللي هيفضل */
    get sortPrev() {
      const f = this.sortF, src = this.materialById(f.Source_ID);
      const out = { unit: src ? src.Unit : '', consumed: 0, outValue: 0, wasteCost: 0, inValue: 0, avail: 0, srcQty: 0, srcValue: 0, remQty: 0, remAvg: 0, avg: 0, bad: '', lines: [], wastePct: 0 };
      if (!src || !f.show) return out;
      const avg = this.matAvg(src.ID), waste = this.num(f.Waste_Qty) * this.sortK(src.Unit);
      // في التعديل: رجّع أثر العملية القديمة قبل الحساب
      let srcQty = Math.max(this.num(src.Stock), 0), srcValue = srcQty * avg, avail = this.stockIn(src.ID, f.Warehouse_ID);
      const old = f.ID ? this.sortBatches.find(b => b.ID === f.ID) : null;
      if (old && old.raw.Material_ID === src.ID) { srcQty += this.num(old.raw.Qty); srcValue += this.num(old.raw.Value); if (old.raw.Warehouse_ID === f.Warehouse_ID) avail += this.num(old.raw.Qty); }
      const a0 = srcQty ? srcValue / srcQty : avg;
      let qty = 0, bad = '';
      out.lines = f.outputs.map(o => {
        const unit = this.sortOutUnit(o), q = this.num(o.Qty) * this.sortK(unit), c = this.convQty(q, unit, src.Unit);
        if (c === null && q > 0) bad = 'وحدة ' + (o.isNew ? o.newName : (this.materialById(o.Material_ID) || {}).Name) + ' لازم تتحول لوحدة ' + src.Name;
        qty += c || 0;
        return { q, unit, value: this.round(this.num(o.Qty) * this.num(o.Price)), inSrc: c || 0 };
      });
      out.consumed = Math.round((qty + waste) * 1000) / 1000;
      out.outValue = this.round(out.lines.reduce((s, l) => s + l.value, 0));
      out.wasteCost = this.round(waste * a0);
      out.inValue = this.round(out.outValue + out.wasteCost);
      out.avail = avail; out.srcQty = srcQty; out.srcValue = this.round(srcValue); out.avg = a0;
      out.remQty = Math.round((srcQty - out.consumed) * 1000) / 1000;
      out.remAvg = out.remQty > 0 ? Math.max(srcValue - out.inValue, 0) / out.remQty : 0;
      out.wastePct = out.consumed ? Math.round(waste / out.consumed * 1000) / 10 : 0;
      if (!bad && out.consumed > avail + 0.0001) bad = 'المتاح من ' + src.Name + ' في ' + this.whName(f.Warehouse_ID) + ' ' + this.sortQ(avail, src.Unit) + ' بس';
      if (!bad && out.inValue > srcValue + 0.5) bad = 'قيمة النواتج والهالك (' + this.fmt(out.inValue) + ') أكبر من قيمة ' + src.Name + ' كله (' + this.fmt(this.round(srcValue)) + ') — قلّل الأسعار';
      out.bad = bad;
      return out;
    },
    async saveSort() {
      const f = this.sortF, p = this.sortPrev;
      if (!f.Source_ID) return this.notify('اختار الصنف اللي هيتفرز', 'error');
      const outs = f.outputs.filter(o => o.Material_ID || o.isNew || o.Qty);
      if (!outs.length) return this.notify('أضف ناتج واحد على الأقل', 'error');
      for (const [i, o] of outs.entries()) {
        if (o.isNew && !String(o.newName || '').trim()) return this.notify('اكتب اسم الصنف الجديد في سطر ' + (i + 1), 'error');
        if (!o.isNew && !o.Material_ID) return this.notify('اختار الناتج في سطر ' + (i + 1), 'error');
        if (this.num(o.Qty) <= 0) return this.notify('اكتب الكمية في سطر ' + (i + 1), 'error');
        if (o.Price === '' || o.Price === null || this.num(o.Price) < 0) return this.notify('اكتب السعر في سطر ' + (i + 1), 'error');
      }
      if (this.num(f.Waste_Qty) < 0) return this.notify('الهالك غير صالح', 'error');
      if (p.bad) return this.notify(p.bad, 'error');
      // الأصناف الجديدة تتعمل الأول بنفس وحدة الأصل
      const src = this.materialById(f.Source_ID);
      for (const o of outs.filter(o => o.isNew)) {
        const name = String(o.newName).trim(), have = this.materials.find(m => String(m.Name).trim() === name);
        if (have) { o.Material_ID = have.ID; o.isNew = false; continue; }
        const r = await this.callApi('saveMaterial', { Name: name, Unit: src.Unit, Category: src.Category || '', Unit_OK: true });
        if (!r || !r.success) return this.notify((r && r.error) || 'تعذر إضافة الصنف ' + name, 'error');
        o.Material_ID = r.id; o.isNew = false;
      }
      const ids = outs.map(o => o.Material_ID);
      if (ids.some((x, i) => ids.indexOf(x) !== i)) return this.notify('الناتج مكرر، اجمع كميته في سطر واحد', 'error');
      const kq = o => this.sortK(this.unitOf(o.Material_ID));
      const payload = { ID: f.ID || '', From_Add: f.ID ? '' : (f.fromAdd || ''), Source_ID: f.Source_ID, Warehouse_ID: f.Warehouse_ID, Waste_Qty: this.rnd(this.num(f.Waste_Qty) * this.sortK(src.Unit), 6), Notes: f.Notes,
        Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), outputs: outs.map(o => ({ Material_ID: o.Material_ID, Qty: this.rnd(this.num(o.Qty) * kq(o), 6), Price: this.rnd(this.num(o.Price) / kq(o), 6) })) };
      if (await this.run('saveSort', payload, f.ID ? 'تم حفظ التعديل' : f.fromAdd ? 'اتحدد المصدر واتحسبت فرز' : f.into ? 'تم حفظ الإضافة' : 'تم حفظ الفرز')) { this.keepDate(f); this.sortF.show = false; }
    },

    /* ===================== تقرير الفرز ===================== */
    openSortRep() { this.openRep('sortrep'); },
    get sortRepBatches() { return this.sortBatches.filter(b => this.inRange(b.Date) && this.inWh(b.Warehouse_ID)).sort(this.byDateDesc); },
    /* ملخص عمليات فرز: لكل أصل اتفرز منه كام، وطلع منه إيه، والهالك */
    sortRepOf(list) {
      const map = {};
      list.forEach(b => {
        const id = b.raw.Material_ID, s = map[id] || (map[id] = { id, name: b.raw.Material_Name, unit: this.unitOf(id), n: 0, qty: 0, value: 0, waste: 0, wasteCost: 0, outs: {} });
        s.n++; s.qty += this.num(b.raw.Qty); s.value += this.num(b.raw.Value); s.waste += this.num(b.wasteQty); s.wasteCost += this.num(b.raw.Value) - b.outputValue;
        b.outputs.forEach(o => { const x = s.outs[o.Material_ID] || (s.outs[o.Material_ID] = { name: o.Material_Name, unit: this.unitOf(o.Material_ID), qty: 0, value: 0 }); x.qty += this.num(o.Qty); x.value += this.num(o.Value); });
      });
      return Object.values(map).map(s => ({ ...s, qty: this.round(s.qty), value: this.round(s.value), waste: this.round(s.waste), wasteCost: this.round(s.wasteCost), wastePct: s.qty ? Math.round(s.waste / s.qty * 1000) / 10 : 0,
        outs: Object.values(s.outs).map(o => { const c = this.convQty(o.qty, o.unit, s.unit); return { ...o, qty: this.round(o.qty), value: this.round(o.value), pct: s.qty && c !== null ? Math.round(c / s.qty * 1000) / 10 : null, price: o.qty ? this.round(o.value / o.qty) : 0 }; }).sort((a, b) => b.qty - a.qty) }))
        .sort((a, b) => b.qty - a.qty);
    },
    sortBatchPrice(o) { return this.num(o.Qty) ? this.round(this.num(o.Value) / this.num(o.Qty)) : 0; },
    printSortRep(list) {
      const L = (list || this.sortRepBatches).slice().sort(this.byDateDesc), U = id => this.unitOf(id);
      this.printHtml('تقرير الفرز', this.docHtml({
        title: 'تقرير الفرز', info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], ['عدد العمليات', L.length]],
        tables: this.sortRepOf(L).map(s => ({ t: s.name, note: s.n + ' عملية · اتفرز ' + this.qtyT(s.qty, s.unit) + ' بقيمة ' + this.fmt(s.value) + ' · هالك ' + this.qtyT(s.waste, s.unit) + ' (' + s.wastePct + '%) بقيمة ' + this.fmt(s.wasteCost),
          head: ['الناتج', 'الكمية', 'النسبة', 'متوسط السعر', 'القيمة'], cls: ['r', 'n', 'n', 'n', 'n'], rows: s.outs.map(o => [o.name, this.qtyT(o.qty, o.unit), o.pct === null ? '—' : o.pct + '%', this.perT(o.price, o.unit), o.value]) }))
          .concat([{ t: 'العمليات', none: 'مفيش عمليات فرز', head: ['التاريخ', 'الأصل', 'النواتج', 'هالك', 'المخزن'], cls: ['r', 'r', 'r', 'n', 'r'],
            rows: L.map(b => [this.fmtDate(b.Date), b.raw.Material_Name + ' ' + this.qtyT(b.raw.Qty, U(b.raw.Material_ID)), { html: b.outputs.map(o => this.escape(o.Material_Name + ' ' + this.qtyT(o.Qty, U(o.Material_ID)) + ' × ' + this.perT(this.sortBatchPrice(o), U(o.Material_ID)))).join('<br>') }, this.qtyT(b.wasteQty, U(b.raw.Material_ID)), this.whName(b.Warehouse_ID)]) }])
      }));
    },

    /* ---------- الفرز المستمر: خلطة مخصصة للفرز ← استخلاص ← تصفية ---------- */
    get sortSources() { return this.sortedMaterials.filter(m => m.For_Sorting === 'نعم'); },
    get extractTargets() { return this.sortedMaterials.filter(m => m.For_Sorting !== 'نعم'); },
    isSortSource(id) { const m = this.materialById(id); return !!m && m.For_Sorting === 'نعم'; },
    // تحويل الوزن بين الوحدات (كجم ↔ طن) لحساب نسبة الاستخراج
    convQty(q, from, to) {
      const W = { 'كجم': 1, 'كيلو': 1, 'كيلوجرام': 1, 'كغ': 1, 'kg': 1, 'طن': 1000, 'ton': 1000, 'جرام': 0.001, 'جم': 0.001 };
      from = String(from || '').trim(); to = String(to || '').trim();
      if (from === to) return q;
      return W[from] && W[to] ? q * W[from] / W[to] : null;
    },
    get extractBatches() {
      return memo('extracts', this.data.Extracts, () => {
        const map = {}, list = [];
        (this.data.Extracts || []).forEach(r => {
          let b = map[r.Batch_ID];
          if (!b) { b = map[r.Batch_ID] = { ID: r.Batch_ID, Date: r.Date, Source_ID: r.Source_ID, Source_Name: r.Source_Name, Warehouse_ID: r.Warehouse_ID, User: r.User, Notes: r.Notes, Edited_By: r.Edited_By, Settle_ID: r.Settle_ID || '', lines: [], value: 0, gain: 0 }; list.push(b); }
          b.lines.push(r); b.value += this.num(r.Value); b.gain += this.num(r.Gain);
        });
        return list;
      });
    },
    get filteredExtracts() {
      const q = this.txSearch.trim().toLowerCase();
      return this.extractBatches.filter(b => this.inRange(b.Date) && this.inWh(b.Warehouse_ID) &&
        this.matchText(q, b.Source_Name, b.Notes, ...b.lines.map(l => l.Material_Name))).sort(this.byDateDesc);
    },
    /** اللي اتستخلص من الخلطة من آخر تصفية: الكمية بوحدة الخلطة، والقيمة، والمكسب المبكر */
    pendingOf(srcId) {
      const src = this.materialById(srcId), out = { qty: 0, value: 0, gain: 0, count: 0, unconverted: 0 };
      (this.data.Extracts || []).filter(r => String(r.Source_ID) === String(srcId) && !r.Settle_ID).forEach(r => {
        const c = this.convQty(this.num(r.Qty), this.unitOf(r.Material_ID), src ? src.Unit : '');
        if (c === null) out.unconverted++; else out.qty += c;
        out.value += this.num(r.Value); out.gain += this.num(r.Gain); out.count++;
      });
      out.qty = Math.round(out.qty * 1000) / 1000;
      return out;
    },
    srcWh(srcId) {
      let best = '', q = -Infinity;
      this.warehouses.forEach(w => { const s = this.stockIn(srcId, w.ID); if (s > q) { q = s; best = w.ID; } });
      return best || this.mainWh;
    },
    newExtractLine() { return { key: ++this.lineKey, Material_ID: '', Qty: '', Price: '' }; },
    openExtractModal(rec, srcId) {
      if (rec) {
        this.exForm = { ID: rec.ID, orig: rec.Date, Source_ID: rec.Source_ID, Warehouse_ID: rec.Warehouse_ID, Date: this.dateKey(rec.Date), Notes: rec.Notes || '',
          outputs: rec.lines.map(l => ({ key: ++this.lineKey, Material_ID: l.Material_ID, Qty: l.Qty, Price: 'Price' in l ? l.Price : '' })) };
      } else {
        const src = srcId || (this.sortSources.length === 1 ? this.sortSources[0].ID : '');
        const own = this.myWarehouses.map(w => w.ID);
        const wh = src && own.includes(this.srcWh(src)) ? this.srcWh(src) : (own.includes(this.stockWh || this.workWh) ? (this.stockWh || this.workWh) : own[0]);
        this.exForm = { ID: '', Source_ID: src, Warehouse_ID: wh, Date: this.entryDate, Notes: '', outputs: [this.newExtractLine(), this.newExtractLine()] };
      }
      this.exModal.show = true;
    },
    pickExtractSource() { const w = this.srcWh(this.exForm.Source_ID); if (this.myWarehouses.some(x => x.ID === w)) this.exForm.Warehouse_ID = w; },
    exListPrice(id) { const m = this.materialById(id); return m ? this.num(m.Extract_Price) : 0; },
    exLinePrice(o) { return o.Price === '' || o.Price === null || o.Price === undefined ? this.exListPrice(o.Material_ID) : this.num(o.Price); },
    get exValue() { return this.round((this.exForm.outputs || []).reduce((s, o) => s + this.num(o.Qty) * this.exLinePrice(o), 0)); },
    async saveExtract() {
      const f = this.exForm;
      if (!f.Source_ID) return this.notify('اختر الخلطة', 'error');
      const outs = f.outputs.filter(o => o.Material_ID || o.Qty);
      if (!outs.length) return this.notify('أضف صنفاً مستخلصاً واحداً على الأقل', 'error');
      for (const [i, o] of outs.entries()) {
        if (!o.Material_ID) return this.notify('اختر الصنف في سطر ' + (i + 1), 'error');
        if (this.num(o.Qty) <= 0) return this.notify('أدخل الكمية في سطر ' + (i + 1), 'error');
        if (this.isAdmin && this.exLinePrice(o) <= 0 && (o.Price === '' || o.Price === undefined)) return this.notify('حدد سعر الاستخلاص للصنف ' + this.materialById(o.Material_ID).Name + ' من لوحة الأسعار', 'error');
      }
      const ids = outs.map(o => o.Material_ID);
      if (ids.some((x, i) => ids.indexOf(x) !== i)) return this.notify('الصنف مكرر، اجمع كميته في سطر واحد', 'error');
      const src = this.materialById(f.Source_ID);
      const payload = { ID: f.ID || '', Source_ID: f.Source_ID, Warehouse_ID: f.Warehouse_ID, Notes: f.Notes,
        Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), outputs: outs.map(o => ({ Material_ID: o.Material_ID, Qty: o.Qty, Price: this.isAdmin ? o.Price : '' })) };
      if (await this.run('saveExtract', payload, f.ID ? 'تم حفظ التعديل' : 'تم حفظ الاستخلاص', { queue: true, label: 'استخلاص من ' + (src ? src.Name : '') })) { this.keepDate(f); this.exModal.show = false; }
    },

    /* ---------- التصفية ---------- */
    openSettleModal(srcId) {
      const id = srcId || (this.sortSources[0] || {}).ID || '';
      const wh = this.srcWh(id);
      this.stForm = { Source_ID: id, Warehouse_ID: wh, Qty: id ? Math.max(this.stockIn(id, wh), 0) : '', Date: this.entryDate, Notes: '' };
      this.stModal.show = true;
    },
    pickSettleSource() { const f = this.stForm; f.Warehouse_ID = this.srcWh(f.Source_ID); f.Qty = Math.max(this.stockIn(f.Source_ID, f.Warehouse_ID), 0); },
    get stPreview() {
      const f = this.stForm, src = this.materialById(f.Source_ID), qty = this.num(f.Qty);
      const p = this.pendingOf(f.Source_ID), cost = this.round(qty * this.matAvg(f.Source_ID));
      return { unit: src ? src.Unit : '', qty, cost, avail: this.stockIn(f.Source_ID, f.Warehouse_ID), out: p,
        pct: qty ? Math.round(p.qty / qty * 1000) / 10 : 0, waste: this.round(qty - p.qty), wastePct: qty ? Math.round((qty - p.qty) / qty * 1000) / 10 : 0,
        gain: this.round(p.value - cost - p.gain) };
    },
    async saveSettlement() {
      const f = this.stForm, p = this.stPreview;
      if (!f.Source_ID) return this.notify('اختر الخلطة', 'error');
      if (p.qty <= 0) return this.notify('أدخل الكمية اللي اتفرزت', 'error');
      if (p.qty > p.avail + 0.0001) return this.notify('المتبقي ' + this.qtyT(p.avail, p.unit) + ' فقط', 'error');
      if (await this.run('saveSettlement', { Source_ID: f.Source_ID, Warehouse_ID: f.Warehouse_ID, Qty: f.Qty, Notes: f.Notes, Date: this.dateParam(f.Date) }, 'تمت التصفية')) this.stModal.show = false;
    },
    settlementsOf(srcId) { return (this.data.Settlements || []).filter(s => String(s.Source_ID) === String(srcId)); },
    isLastSettlement(s) { const l = this.settlementsOf(s.Source_ID); return l.length && l[l.length - 1].ID === s.ID; },
    stPct(s) { return this.num(s.Qty) ? Math.round(this.num(s.Out_Qty) / this.num(s.Qty) * 1000) / 10 : 0; },

    /* ---------- كشف الفرز (لكل خلطة، حسب الفترة المختارة) ---------- */
    openSortReport(srcId) { this.openRep('srcrep', srcId ? { rec: this.company.id + '|' + srcId } : null); },
    sortReportOf(srcId) {
      const src = this.materialById(srcId) || {}, inR = d => this.inRange(d);
      const lines = this.transactions.filter(t => String(t.Material_ID) === String(srcId) && inR(t.Date));
      const sum = (arr, f) => arr.reduce((s, x) => s + this.num(f(x)), 0);
      const buys = lines.filter(t => t.Type === 'شراء'), sells = lines.filter(t => t.Type === 'بيع');
      const ex = (this.data.Extracts || []).filter(r => String(r.Source_ID) === String(srcId) && inR(r.Date));
      const byMat = {};
      ex.forEach(r => { const k = r.Material_ID; const o = byMat[k] || (byMat[k] = { id: k, name: r.Material_Name, unit: this.unitOf(k), qty: 0, value: 0 }); o.qty += this.num(r.Qty); o.value += this.num(r.Value); });
      const sts = this.settlementsOf(srcId).filter(s => inR(s.Date));
      const stQty = sum(sts, s => s.Qty), stOut = sum(sts, s => s.Out_Qty);
      const pend = this.pendingOf(srcId), rem = Math.max(this.num(src.Stock), 0);
      return {
        unit: src.Unit || '', name: src.Name || '',
        buyQty: sum(buys, t => t.Qty), buyValue: sum(buys, t => t.Total), sellQty: sum(sells, t => t.Qty), sellValue: sum(sells, t => t.Total),
        outputs: Object.values(byMat).sort((a, b) => b.value - a.value), exValue: sum(ex, r => r.Value), earlyGain: sum(ex, r => r.Gain), exCount: new Set(ex.map(r => r.Batch_ID)).size,
        settlements: sts.slice().reverse(), stQty, stOut, stGain: sum(sts, s => s.Gain), stCost: sum(sts, s => s.Cost),
        pct: stQty ? Math.round(stOut / stQty * 1000) / 10 : 0, waste: this.round(stQty - stOut), wastePct: stQty ? Math.round((stQty - stOut) / stQty * 1000) / 10 : 0,
        remQty: rem, remValue: this.round(rem * this.matAvg(srcId)), pending: pend,
        gain: this.round(sum(ex, r => r.Gain) + sum(sts, s => s.Gain))
      };
    },
    printSortReport(id) {
      const r = this.sortReportOf(id), u = r.unit, q = v => this.qtyT(v, u), both = (a, b) => [q(a), b];
      this.printHtml('كشف فرز ' + r.name, this.docHtml({
        title: 'كشف فرز', no: r.name, info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], ['نسبة الاستخراج', r.stQty ? r.pct + '%' : 'بعد أول تصفية'], ['الهالك', r.stQty && r.wastePct + '%'], [r.gain >= 0 ? 'مكسب الفرز' : 'خسارة الفرز', this.fmt(Math.abs(r.gain)) + ' ج']],
        tables: [{ head: ['البيان', 'الكمية', 'القيمة'], cls: ['r', 'n', 'n'], rows: [['مشتريات'].concat(both(r.buyQty, r.buyValue)), ['المستخلص (' + r.exCount + ' عملية)', '—', r.exValue], r.sellQty && ['بيع خلطة زي ما هي'].concat(both(r.sellQty, r.sellValue)),
          ['لسه ما اتصفاش'].concat(both(r.remQty, r.remValue)), ['مستخلص من آخر تصفية'].concat(both(r.pending.qty, r.pending.value)), { k: 't', c: [{ t: 'لسه ما رجعش', s: 2 }, Math.max(r.remValue - r.pending.value + r.pending.gain, 0)] }].filter(Boolean) },
          { t: 'الأصناف المستخلصة', none: 'مفيش استخلاص في الفترة دي', head: ['الصنف', 'الكمية', 'القيمة'], cls: ['r', 'n', 'n'], rows: r.outputs.map(o => [o.name, this.qtyT(o.qty, o.unit), this.round(o.value)]) },
          { t: 'التصفيات', none: 'مفيش تصفيات في الفترة دي', head: ['التاريخ', 'اتفرز', 'مستخلص', 'استخراج', 'هالك', 'التكلفة', 'القيمة', 'مكسب / خسارة'], cls: ['r', 'n', 'n', 'n', 'n', 'n', 'n', 'n'],
            rows: r.settlements.map(s => [this.fmtDate(s.Date), q(s.Qty), q(s.Out_Qty), this.stPct(s) + '%', q(this.num(s.Qty) - this.num(s.Out_Qty)), this.num(s.Cost), this.num(s.Out_Value), this.num(s.Gain)]) }]
      }));
    }
}));
