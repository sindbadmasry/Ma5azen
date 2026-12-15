window.KhordaParts.push(() => ({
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
      if (p.qty > p.avail + 0.0001) return this.notify('المتبقي ' + this.fmt(p.avail) + ' ' + p.unit + ' فقط', 'error');
      if (await this.run('saveSettlement', { Source_ID: f.Source_ID, Warehouse_ID: f.Warehouse_ID, Qty: f.Qty, Notes: f.Notes, Date: this.dateParam(f.Date) }, 'تمت التصفية')) this.stModal.show = false;
    },
    settlementsOf(srcId) { return (this.data.Settlements || []).filter(s => String(s.Source_ID) === String(srcId)); },
    isLastSettlement(s) { const l = this.settlementsOf(s.Source_ID); return l.length && l[l.length - 1].ID === s.ID; },
    stPct(s) { return this.num(s.Qty) ? Math.round(this.num(s.Out_Qty) / this.num(s.Qty) * 1000) / 10 : 0; },

    /* ---------- كشف الفرز (لكل خلطة، حسب الفترة المختارة) ---------- */
    openSortReport(srcId) { this.srep = { show: true, id: srcId || (this.sortSources[0] || {}).ID || '' }; },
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
    get sortReport() { return this.sortReportOf(this.srep.id); },
}));
