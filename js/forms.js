window.KhordaParts.push(() => ({
    /* ---------- تعديل أي سجل (للمدير) ---------- */
    deleteActionOf(type) { return { inv: 'deleteInvoice', tx: 'deleteTransaction', move: 'deleteStockMove', pay: 'deletePayment', exp: 'deleteExpense', adv: 'deleteAdvance', ct: 'deleteCashTransfer', pt: 'deletePartyTransfer', wtx: 'deleteWorkerTx', sort: 'deleteSort', ex: 'deleteExtract', ptx: 'deletePartnerTx', cc: 'deleteCashCount', wo: 'deleteWriteOff', fat: 'deleteAssetTx' }[type]; },
    openEdit(ref) {
      const r = ref.rec;
      this.ledger.show = false;
      if (ref.type === 'inv') this.openInvoice(r.Type, null, r);
      else if (ref.type === 'move') this.openMoveModal(r.Type, null, r);
      else if (ref.type === 'pay') this.openPaymentModal(r.Type, '', '', r);
      else if (ref.type === 'exp' && r.Ref_ID) {
        const inv = this.invoices.find(i => i.ID === r.Ref_ID), mv = (this.data.StockMoves || []).find(m => m.ID === r.Ref_ID);
        if (inv) this.openInvoice(inv.Type, null, inv); else if (mv) this.openMoveModal(mv.Type, null, mv); else this.notify('الفاتورة / الحركة المرتبطة غير موجودة', 'error');
      }
      else if (ref.type === 'tax') { const inv = this.invoices.find(i => i.ID === r.Ref_ID); if (inv) this.openInvoice(inv.Type, null, inv); }
      else if (ref.type === 'exp') this.openExpenseModal('', r);
      else if (ref.type === 'adv') this.openAdvanceModal(r.Type, '', '', r);
      else if (ref.type === 'ct') this.openCashTransferModal(r);
      else if (ref.type === 'pt') this.openPartyTransfer('', r);
      else if (ref.type === 'ex') this.openExtractModal(r);
      else if (ref.type === 'sort') this.openSort(null, r);
      else if (ref.type === 'ptx') this.openPtxModal(null, r.Type, r);
      else if (ref.type === 'cc') this.openCashCount(r.Cashbox_ID, r);
      else if (ref.type === 'wo') this.openWriteOff(r.Party, r);
      else if (ref.type === 'fat') { const a = this.assetById(r.Asset_ID); if (a && r.Type === 'شراء') this.openAssetModal(a); else if (a) this.notify('لتعديل البيع: الغي البيع من كارت الأصل وسجله تاني', 'error'); }
      else if (ref.type === 'wtx') { const w = this.workerById(r.Worker_ID); if (r.Type === 'راتب') this.openSalaryModal(w, r); else this.openWtxModal(w, r.Type, r); }
    },

    /* ---------- فواتير الشراء / البيع (متعددة الأصناف) ---------- */
    openTxModal(type, mat, rec) { this.openInvoice(type, mat, rec); },
    invSummary(i) { return i.lines.map(l => l.Material_Name + ' ' + this.txQtyText(l)).join('، '); },
    newLine(mat) {
      const l = { key: ++this.lineKey, Material_ID: mat ? mat.ID : '', Pack_Name: '', useScale: false, Gross: '', Tare: '', Qty: '', Unit_Price: '', ton: !!this.priceTon, dOn: false, Disc_Qty: '', dTon: !!this.priceTon, Disc_Amount: '' };
      if (mat) this.onLineMaterial(l);
      return l;
    },
    openInvoice(type, mat, inv) {
      if (inv && inv.Return_Of) return this.notify('المرتجع مابيتعدّلش — احذفه وسجّله من تاني', 'error');
      if (inv && this.returnsOf(inv.ID).length) return this.notify('الفاتورة دي عليها مرتجع — احذف المرتجع الأول عشان تعدّلها', 'error');
      if (inv) {
        const cash = inv.Party === 'مورد نقدي' || inv.Party === 'عميل نقدي';
        this.invForm = {
          ID: inv.ID, orig: inv.Date, Type: inv.Type, Warehouse_ID: this.txWh(inv), Party: cash ? '' : inv.Party,
          Paid: Math.abs(inv.Paid - inv.Total) < 0.01 ? '' : inv.Paid, Source: this.srcOf(inv), Date: this.dateKey(inv.Date), Notes: inv.Notes || '',
          Truck_No: inv.Truck_No || '', Driver: inv.Driver || '', Vehicle_ID: (inv.lines[0] || {}).Vehicle_ID || '', Tax_Rate: this.invTaxRec(inv.ID) ? this.num(this.invTaxRec(inv.ID).Rate) : '', Photos: this.photoIds(inv.Photos), newPhotos: [],
          lines: inv.lines.map(t => { const tk = !!this.priceTon && !t.Pack_Name && this.isKgMat(this.materialById(t.Material_ID)); return { key: ++this.lineKey, Material_ID: t.Material_ID, Pack_Name: t.Pack_Name || '', useScale: !!t.Gross, Gross: t.Gross === '' || t.Gross == null ? t.Gross : (tk ? this.rnd(this.num(t.Gross) / 1000, 6) : t.Gross), Tare: t.Gross === '' || t.Gross == null ? t.Tare : (tk ? this.rnd(this.num(t.Tare) / 1000, 6) : t.Tare),
            Qty: t.Pack_Name ? t.Pack_Qty : ((q => tk ? this.rnd(q / 1000, 6) : q)(inv.Type === 'شراء' && !t.Gross ? this.round(this.num(t.Qty) + this.num(t.Disc_Qty)) : this.num(t.Qty))), Unit_Price: tk ? this.rnd(this.num(t.Unit_Price) * 1000, 4) : t.Unit_Price, ton: tk,
            dOn: !!(this.num(t.Disc_Qty) || this.num(t.Disc_Amount)), Disc_Qty: this.num(t.Disc_Qty) ? (tk ? this.rnd(this.num(t.Disc_Qty) / 1000, 6) : this.num(t.Disc_Qty)) : '', dTon: tk, Disc_Amount: this.num(t.Disc_Amount) || '' }; }),
          T: this.newTransport(inv, this.txWh(inv), inv.Type === 'شراء'), part: false, ackSig: '', prevParty: '', savedMsg: '', tab: 'l', hold: false, holdId: '', holdOk: false
        };
      } else {
        const wh = this.myWarehouses.some(w => w.ID === this.workWh) ? this.workWh : (this.myWarehouses[0] || {}).ID;
        this.invForm = { ID: '', Type: type, Warehouse_ID: wh, Party: '', Paid: '', Source: this.entrySrc(wh, type === 'شراء' ? 'pay' : 'get'), Date: this.entryDate, Notes: '', Truck_No: '', Driver: '', Vehicle_ID: '', Tax_Rate: this.taxOn && this.setting('Tax_Default', '') === 'نعم' ? this.taxRate : '', Photos: [], newPhotos: [], lines: [], T: this.newTransport(null, wh, type === 'شراء'), part: false, ackSig: '', prevParty: '', savedMsg: '', tab: 'l', hold: false, holdId: '', holdOk: false };
        this.invForm.lines.push(this.newLine(mat));
      }
      this.invModal.show = true;
    },
    /* ---------- مصاريف النقل (فاتورة / نقل بين المخازن) ---------- */
    newTransport(rec, wh, inCost) {
      const e = rec ? (this.data.Expenses || []).find(x => x.Ref_ID === rec.ID) : null;
      if (e) return { on: true, Mode: e.Rate_Mode || 'fixed', Rate: e.Rate, Amount: e.Amount, Party: e.Party || '', Pay: e.Credit === 'نعم' ? 'credit' : 'now', In_Cost: e.In_Cost === 'نعم', Source: e.Credit === 'نعم' ? 'CB:' + this.whCashbox(wh) : this.srcOf(e) };
      return { on: false, Mode: 'fixed', Rate: '', Amount: '', Party: '', Pay: 'now', In_Cost: !!inCost, Source: 'CB:' + this.whCashbox(wh) };
    },
    trAmount(t, qty) {
      if (!t || !t.on) return 0;
      return t.Mode === 'fixed' ? this.round(this.num(t.Amount)) : this.round(this.num(t.Rate) * this.num(qty) / (t.Mode === 'ton' ? 1000 : 1));
    },
    trPayload(t, qty, allowInCost) {
      if (!t || !t.on || this.trAmount(t, qty) <= 0) return null;
      return { Mode: t.Mode, Rate: t.Rate, Amount: t.Mode === 'fixed' ? t.Amount : '', Party: t.Party, Credit: t.Pay === 'credit', In_Cost: !!(allowInCost && t.In_Cost), ...(t.Pay === 'credit' ? {} : this.parseSource(t.Source)) };
    },
    trCheck(t, qty) {
      if (!t || !t.on) return '';
      if (this.trAmount(t, qty) <= 0) return 'أدخل مبلغ مصاريف النقل أو ألغِ اختيارها';
      if (t.Pay === 'credit' && !String(t.Party || '').trim()) return 'اكتب اسم الناقل لتسجيل النقل آجلاً على حسابه';
      return '';
    },
    get invQty() { return this.invForm.lines.reduce((s, l) => s + this.lineBase(l), 0); },
    get moveQty() { return this.num(this.moveForm.Qty_Sent) * this.moveFactor; },

    /* ---------- اختيار عدة أصناف مرة واحدة ---------- */
    openPicker() {
      const have = new Set(this.invForm.lines.filter(l => l.Material_ID).map(l => l.Material_ID));
      const rows = this.sortedMaterials.filter(m => !have.has(m.ID)).map(m => ({ id: m.ID, qty: '', pack: '' }));
      if (!rows.length) return this.notify('كل الأصناف مضافة بالفعل', 'error');
      this.pickW = { show: true, q: '', rows };
    },
    get pickRows() {
      const q = this.pickW.q.trim().toLowerCase();
      return this.pickW.rows.filter(r => { const m = this.materialById(r.id); return m && (!q || String(m.Name).toLowerCase().includes(q) || String(m.Category || '').toLowerCase().includes(q)); });
    },
    get pickCount() { return this.pickW.rows.filter(r => this.num(r.qty) > 0).length; },
    applyPicker() {
      const chosen = this.pickW.rows.filter(r => this.num(r.qty) > 0);
      if (!chosen.length) return this.notify('اكتب الكمية أمام الأصناف المطلوبة', 'error');
      this.invForm.lines = this.invForm.lines.filter(l => l.Material_ID || this.num(l.Qty));
      chosen.forEach(r => {
        const l = this.newLine();
        l.Material_ID = r.id; l.Pack_Name = r.pack;
        this.onLineMaterial(l);
        l.Qty = r.qty; // البيكر بنفس وحدة السطر (طن للأصناف بالكيلو)
        this.invForm.lines.push(l);
      });
      if (!this.invForm.lines.length) this.invForm.lines.push(this.newLine());
      this.pickW.show = false;
      this.notify('تمت إضافة ' + chosen.length + ' صنف');
    },
    setInvType(type) {
      this.invForm.Type = type;
      if (type === 'بيع' && /^(ADV|PRT):/.test(this.invForm.Source)) this.invForm.Source = 'CB:' + this.whCashbox(this.invForm.Warehouse_ID);
      this.invForm.lines.forEach(l => this.onLineMaterial(l));
    },
    onInvWarehouseChange() { if (!/^(ADV|PRT):/.test(this.invForm.Source)) this.invForm.Source = 'CB:' + this.whCashbox(this.invForm.Warehouse_ID); },
    lineMat(l) { return this.materialById(l.Material_ID); },
    lineFactor(l) { const p = this.packOf(this.lineMat(l), l.Pack_Name); return p ? this.num(p.Factor) : 1; },
    /* السطر بالطن (الكمية والوزن والسعر) للأصناف اللي بالكيلو — الكميات بتتبعت بالكيلو */
    lineQK(l) { return l.ton && this.lineTonOk(l) ? 1000 : 1; },
    lineUnitName(l) { return l.Pack_Name || (this.lineQK(l) === 1000 ? 'طن' : (this.lineMat(l) ? this.lineMat(l).Unit : 'وحدة')); },
    lineTyped(l) { return l.useScale && !l.Pack_Name ? Math.round((this.num(l.Gross) - this.num(l.Tare)) * 1e6) / 1e6 : this.num(l.Qty); },
    lineUnits(l) { return Math.round(this.lineTyped(l) * this.lineQK(l) * 1000) / 1000; },
    lineBase(l) { return Math.round(this.lineUnits(l) * this.lineFactor(l) * 1000) / 1000; },
    /* الخصم: وزن بوحدة الصنف (للأصناف بالكيلو تقدر تكتبه طن) + مبلغ ثابت على السطر */
    lineDiscBase(l) { if (!l.dOn) return 0; return Math.round(this.num(l.Disc_Qty) * (l.dTon && this.isKgMat(this.lineMat(l)) ? 1000 : 1) * 1000) / 1000; },
    lineBilledBase(l) { return Math.round((this.lineBase(l) - this.lineDiscBase(l)) * 1000) / 1000; },
    lineGrossTotal(l) { return this.round(this.lineUnits(l) * this.lineUnitPrice(l)); },
    lineTotal(l) { return this.round((this.lineUnits(l) - this.lineDiscBase(l) / (this.lineFactor(l) || 1)) * this.lineUnitPrice(l) - (l.dOn ? this.num(l.Disc_Amount) : 0)); },
    lineDiscValue(l) { return this.round(this.lineGrossTotal(l) - this.lineTotal(l)); },
    /* السعر المقترح: سعر الصنف لو متسجل، وإلا آخر سعر اتعامل بيه (للعميل/المورد ده الأول). مفيش سعر = الخانة فاضية مش صفر */
    onLineMaterial(l) {
      const m = this.lineMat(l);
      if (!m) return;
      const buy = this.invForm.Type === 'شراء', ref = this.refPrice(m.ID, this.invForm.Type, String(this.invForm.Party || '').trim());
      const p = this.packOf(m, l.Pack_Name);
      if (p) {
        l.useScale = false; l.ton = false;
        const v = buy ? (this.num(p.Buy_Price) || this.num(m.Buy_Price) * this.num(p.Factor)) : this.num(p.Sell_Price);
        l.Unit_Price = v > 0 ? this.round(v) : (ref ? this.round(ref.p * this.num(p.Factor)) : '');
      } else {
        l.Pack_Name = '';
        const v = this.num(buy ? m.Buy_Price : m.Sell_Price) || (ref ? ref.p : 0);
        l.ton = !!this.priceTon && this.isKgMat(m);
        l.Unit_Price = v > 0 ? (l.ton ? this.rnd(v * 1000, 4) : v) : '';
      }
    },
    get invTotal() { return this.round(this.invForm.lines.reduce((s, l) => s + this.lineTotal(l), 0)); },
    /* تحذير لو الكمية المطلوبة أكبر من المتاح (مع احتساب الفاتورة القديمة عند التعديل) */
    get invShortages() {
      const f = this.invForm;
      if (f.Type !== 'بيع') return [];
      const need = {};
      f.lines.forEach(l => { if (l.Material_ID) need[l.Material_ID] = (need[l.Material_ID] || 0) + this.lineBase(l); });
      const old = f.ID ? this.invoices.find(i => i.ID === f.ID) : null;
      return Object.keys(need).map(id => {
        let avail = this.stockIn(id, f.Warehouse_ID);
        if (old && old.Type === 'بيع' && this.txWh(old) === f.Warehouse_ID) old.lines.filter(l => l.Material_ID === id).forEach(l => { avail += this.num(l.Qty); });
        avail += this.holdBack(id, f.Warehouse_ID);
        const m = this.materialById(id);
        return need[id] > avail + 0.0001 ? 'الكمية المطلوبة من ' + m.Name + ' (' + this.fmt(need[id]) + ') أكبر من المتاح (' + this.qtyT(avail, m.Unit) + ')' : '';
      }).filter(Boolean);
    },
    async saveInvoice(next) {
      const f = this.invForm, sale = f.Type === 'بيع';
      for (const [i, l] of f.lines.entries()) {
        if (!l.Material_ID) return this.notify('اختر الصنف في السطر ' + (i + 1), 'error');
        if (this.lineUnits(l) <= 0) return this.notify('الكمية في السطر ' + (i + 1) + ' يجب أن تكون أكبر من صفر', 'error');
        if ((!f.hold && (l.Unit_Price === '' || l.Unit_Price === null)) || this.num(l.Unit_Price) < 0) return this.notify('اكتب السعر في السطر ' + (i + 1), 'error');
        if (this.num(l.Disc_Qty) < 0 || this.num(l.Disc_Amount) < 0) return this.notify('الخصم غير صالح في السطر ' + (i + 1), 'error');
        if (this.lineDiscBase(l) > 0 && this.lineBilledBase(l) <= 0) return this.notify('خصم الوزن أكبر من الكمية في السطر ' + (i + 1), 'error');
        if (this.lineTotal(l) < -0.001) return this.notify('خصم المبلغ أكبر من قيمة السطر ' + (i + 1), 'error');
      }
      if (this.invShortages.length) return this.notify(this.invShortages[0], 'error');
      const mode = f.hold ? 'full' : this.invPayMode;
      if (f.hold && !String(f.Party || '').trim()) return this.notify('اكتب اسم ' + (sale ? 'العميل' : 'المورد') + ' — الفاتورة تحت المعاينة لازم تبقى باسم حد', 'error');
      if (mode !== 'full' && !String(f.Party || '').trim()) return this.notify('اكتب اسم ' + (sale ? 'العميل' : 'المورد') + ' — الباقي هيتسجل آجل عليه', 'error');
      if (mode === 'part' && !(this.num(f.Paid) > 0)) return this.notify('اكتب المبلغ ' + (sale ? 'المحصّل' : 'المدفوع'), 'error');
      if (!f.hold && f.Paid !== '' && this.num(f.Paid) > this.invTotal + 0.001) return this.notify('المدفوع أكبر من إجمالي الفاتورة', 'error');
      const trErr = f.hold ? '' : this.trCheck(f.T, this.invQty);
      if (trErr) { f.tab = 't'; return this.notify(trErr, 'error'); }
      if (!this.invAcked) { const a = document.querySelector('.inv-sheet .ack-row'); if (a) a.scrollIntoView({ block: 'center' }); return this.notify('فيه تنبيه أحمر — راجعه وعلّم «متأكد» قبل الحفظ', 'error'); }
      const photos = f.Photos.slice();
      if (f.newPhotos.length) {
        this.loading = true; this.loadingText = 'جاري رفع الصور...';
        for (const data of f.newPhotos) {
          const r = await this.callApi('uploadPhoto', { data, name: 'فاتورة ' + f.Type + (f.Party ? ' - ' + f.Party : '') });
          if (!r || !r.success) { this.loading = false; this.loadingText = ''; return this.notify(r && r.offline && !this.isOffline ? 'رفع الصور يحتاج إنترنت. احذف الصور الجديدة لحفظ الفاتورة بدونها، أو انتظر الاتصال.' : (r && r.error) || 'فشل رفع الصورة', 'error'); }
          photos.push(r.id);
        }
        this.loading = false; this.loadingText = '';
        f.Photos = photos; f.newPhotos = [];
      }
      const payload = {
        ID: f.ID || '', Type: f.Type, Warehouse_ID: f.Warehouse_ID, Party: f.Party, Paid: mode === 'credit' ? 0 : (mode === 'full' ? '' : f.Paid), Notes: f.Notes, Truck_No: f.Truck_No, Driver: f.Driver, Photos: photos.join(','),
        Date: f.ID || (f.hold && f.holdId) ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), ...this.parseSource(f.Source), Transport: this.trPayload(f.T, this.invQty, f.Type === 'شراء'),
        lines: f.lines.map(l => {
          const scale = l.useScale && !l.Pack_Name;
          const qk = this.lineQK(l);
          return { Material_ID: l.Material_ID, Gross: scale ? this.rnd(this.num(l.Gross) * qk, 3) : '', Tare: scale ? this.rnd(this.num(l.Tare) * qk, 3) : '', Qty: l.Pack_Name ? '' : this.lineUnits(l),
            Pack_Name: l.Pack_Name, Pack_Factor: l.Pack_Name ? this.lineFactor(l) : '', Pack_Qty: l.Pack_Name ? this.lineUnits(l) : '', Unit_Price: this.rnd(this.lineUnitPrice(l), 6),
            Disc_Qty: l.dOn ? this.lineDiscBase(l) : '', Disc_Amount: l.dOn ? this.round(this.num(l.Disc_Amount)) : '' };
        })
      };
      payload.Vehicle_ID = f.Vehicle_ID || '';
      payload.Tax_Rate = this.taxOn && this.num(f.Tax_Rate) > 0 ? this.num(f.Tax_Rate) : '';
      if (payload.Transport && f.Vehicle_ID && f.Vehicle_ID !== 'SUP') payload.Transport.Vehicle_ID = f.Vehicle_ID;
      if (f.hold || f.holdOk) return this.saveHoldForm(payload, next);
      if (f.lines.some(l => this.num(l.Unit_Price) === 0)) payload.Zero_OK = true;
      const label = 'فاتورة ' + f.Type + (f.Party ? ' - ' + f.Party : '') + ' (' + this.fmt(this.invTotal) + ' ج)';
      if (!await this.run('saveInvoice', payload, f.ID ? 'تم حفظ التعديل' : 'تم حفظ الفاتورة', { queue: true, label })) return;
      if (f.ID) { this.invModal.show = false; return; }
      this.rememberCtx(f.Warehouse_ID, f.Date, f.Source);
      if (next) this.nextInvoice(f, mode, this.invDoneText(f)); else this.invModal.show = false;
    },
    /* «حفظ واللي بعده»: فاتورة جديدة بنفس المخزن والتاريخ والخزنة والصنف والسعر — الاسم والوزن فاضيين */
    invDoneText(f) {
      const ls = f.lines.filter(l => l.Material_ID), buy = f.Type === 'شراء', party = String(f.Party || '').trim() || (buy ? 'مورد نقدي' : 'عميل نقدي');
      const what = ls.length === 1 ? this.qtyNice(this.lineMat(ls[0]), this.lineBase(ls[0]), ls[0]) + ' ' + this.lineMat(ls[0]).Name : ls.length + ' أصناف';
      return 'اتسجلت: ' + (buy ? 'شراء ' : 'بيع ') + what + (buy ? ' من ' : ' لـ ') + party + ' — ' + this.fmt(this.invTotal) + ' ج';
    },
    nextInvoice(prev, mode, done) {
      const l0 = prev.lines[0];
      this.openInvoice(prev.Type);
      const f = this.invForm;
      Object.assign(f, { Warehouse_ID: prev.Warehouse_ID, Date: prev.Date, Source: prev.Source, prevParty: String(prev.Party || '').trim(), Paid: mode === 'credit' ? 0 : '', savedMsg: done || '' });
      const l = f.lines[0];
      if (l0 && l0.Material_ID) Object.assign(l, { Material_ID: l0.Material_ID, Pack_Name: l0.Pack_Name, useScale: l0.useScale, ton: l0.ton, Unit_Price: l0.Unit_Price });
      setTimeout(() => { const sh = document.querySelector('.inv-sheet .o-page-b'); if (sh) sh.scrollTop = 0; const el = document.getElementById('inv-party'); if (el) el.focus({ preventScroll: true }); }, 60);
    },

    /* ---------- الصور ---------- */
    photoIds(s) { return String(s || '').split(',').map(x => x.trim()).filter(Boolean); },
    localPhoto(id) {
      if (!(id in this.localPhotos)) { this.localPhotos[id] = ''; KhordaLocal.photo(id).then(u => { this.localPhotos[id] = u; }); }
      return this.localPhotos[id];
    },
    photoThumb(id) { return this.localPhoto(id); },
    photoUrl(id) { return this.localPhoto(id); },
    resizeImage(file, max = 1280, q = 0.7) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          // الصورة تُحفظ في مستند واحد على Firebase (حده 1 ميجا): نصغّرها لحد ما تبقى أقل من ~600 ك.ب
          const LIMIT = 600000;
          let side = max, quality = q, out = '';
          for (let i = 0; i < 8; i++) {
            const k = Math.min(1, side / Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            out = c.toDataURL('image/jpeg', quality);
            if (out.length <= LIMIT) break;
            if (quality > 0.45) quality -= 0.1; else side = Math.round(side * 0.75);
          }
          URL.revokeObjectURL(img.src);
          if (out.length > LIMIT) return reject(new Error('الصورة كبيرة جداً، جرّب صورة أصغر'));
          resolve(out);
        };
        img.onerror = () => reject(new Error('تعذر قراءة الصورة'));
        img.src = URL.createObjectURL(file);
      });
    },
    async addPhotos(ev) {
      for (const file of [...ev.target.files]) {
        try { this.invForm.newPhotos.push(await this.resizeImage(file)); } catch (e) { this.notify(e.message, 'error'); }
      }
      ev.target.value = '';
    },

    /* ---------- واتساب ---------- */
    waNumber(phone) {
      let d = String(phone || '').replace(/\D/g, '');
      if (d.startsWith('00')) d = d.slice(2);
      if (d.startsWith('0') && d.length === 11) d = '20' + d.slice(1);
      else if (d.length === 10 && d.startsWith('1')) d = '20' + d;
      return d;
    },
    partyPhone(name) { const p = (this.data.Parties || []).find(x => String(x.Name).trim() === String(name).trim()); return p ? p.Phone : ''; },
    waOpen(phone, text) { window.open('https://wa.me/' + this.waNumber(phone) + '?text=' + encodeURIComponent(text), '_blank'); },
    /* نص خصم سطر الفاتورة (لو فيه) */
    discText(t) {
      const q = this.num(t.Disc_Qty), a = this.num(t.Disc_Amount);
      return [q ? 'خصم وزن ' + this.qtyT(q, this.unitOf(t.Material_ID)) : '', a ? 'خصم ' + this.fmt(a) + ' ج' : ''].filter(Boolean).join(' + ');
    },
    waInvoice(inv) {
      const ret = !!inv.Return_Of; if (ret) inv = this.posInv(inv);
      const lines = inv.lines.map(l => '• ' + l.Material_Name + ': ' + this.txQtyText(l) + ' × ' + this.fmt(this.txPrice(l)) + (this.discText(l) ? ' (' + this.discText(l) + ')' : '') + ' = ' + this.fmt(l.Total));
      const rest = inv.Total - inv.Paid;
      const parts = [this.shopName, (ret ? 'مرتجع ' : 'فاتورة ') + inv.Type + ' رقم ' + inv.ID, ret ? 'عن فاتورة رقم: ' + inv.Return_Of : '', 'التاريخ: ' + this.fmtDate(inv.Date, true), inv.Truck_No ? 'رقم العربية: ' + inv.Truck_No : '', '', ...lines, '',
        'الإجمالي: ' + this.fmt(inv.Total) + ' ج', (ret ? 'اترد: ' : 'المدفوع: ') + this.fmt(inv.Paid) + ' ج', rest > 0.001 ? (ret ? 'على الحساب: ' : 'المتبقي: ') + this.fmt(rest) + ' ج' : ''];
      if (!this.limited && inv.Party !== 'عميل نقدي' && inv.Party !== 'مورد نقدي') parts.push('رصيد الحساب الحالي: ' + this.balanceText(this.partyBalance(inv.Party)));
      this.waOpen(this.partyPhone(inv.Party), parts.filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n'));
    },
    waStatement(name) {
      const rows = this.partyRows(name).slice(-10);
      const text = [this.shopName, 'كشف حساب: ' + name, 'حتى ' + this.today(), '', ...rows.map(r => (r.opening ? 'رصيد سابق' : this.fmtDate(r.date)) + ' — ' + r.desc + ' — الرصيد: ' + this.balanceText(r.balance)), '', 'الرصيد النهائي: ' + this.balanceText(this.partyBalance(name))].join('\n');
      this.waOpen(this.partyPhone(name), text);
    },
    confirmDelete(action, id, message, key = 'id') {
      this.confirmAction(message, () => this.run(action, { [key]: id }, 'تم الحذف'));
    },

    /* ---------- نقل / هالك / جرد ---------- */
    openMoveModal(type, mat, rec) {
      if (rec) {
        const tk = !rec.Pack_Name && !!this.priceTon && this.isKgMat(this.materialById(rec.Material_ID));
        const f = rec.Pack_Name ? this.num(rec.Pack_Factor) || 1 : (tk ? 1000 : 1);
        this.moveForm = { ton: tk,
          ID: rec.ID, orig: rec.Date, Type: rec.Type, Material_ID: rec.Material_ID, From_Warehouse: rec.From_Warehouse, To_Warehouse: rec.To_Warehouse || '',
          Pack_Name: rec.Type === 'جرد' ? '' : (rec.Pack_Name || ''),
          Qty_Sent: rec.Type === 'نقل' ? this.num(rec.Qty_Sent) / f : '', Qty_Received: rec.Type === 'نقل' || rec.Type === 'إضافة' ? this.num(rec.Qty_Received) / f : '',
          Waste_Qty: rec.Type === 'هالك' ? this.num(rec.Waste_Qty) / f : '', Actual_Qty: rec.Type === 'جرد' ? this.num(rec.Qty_Received) / (tk ? 1000 : 1) : '',
          Date: this.dateKey(rec.Date), Notes: rec.Notes, T: this.newTransport(rec, rec.From_Warehouse)
        };
      } else {
        const from = this.myWarehouses.some(w => w.ID === (this.stockWh || this.workWh)) ? (this.stockWh || this.workWh) : (this.myWarehouses[0] || {}).ID;
        this.moveForm = { ton: !!this.priceTon, ID: '', Type: type, Material_ID: mat ? mat.ID : '', From_Warehouse: from, To_Warehouse: '', Pack_Name: '', Qty_Sent: '', Qty_Received: '', Waste_Qty: '', Actual_Qty: '', Date: this.entryDate, Notes: '', T: this.newTransport(null, from) };
      }
      this.moveModal.show = true;
    },
    get moveTitle() { return { 'نقل': 'نقل بين المخازن', 'هالك': 'تسجيل هالك', 'إضافة': 'إضافة مخزون' }[this.moveForm.Type] || 'جرد وتسوية رصيد'; },
    get moveMat() { return this.materialById(this.moveForm.Material_ID); },
    /* الحركات بالطن للأصناف اللي بالكيلو (moveTK = 1000) — بتتبعت بالكيلو */
    get moveTK() { return !this.moveForm.Pack_Name && this.moveForm.ton && this.isKgMat(this.moveMat) ? 1000 : 1; },
    get moveFactor() { const p = this.packOf(this.moveMat, this.moveForm.Pack_Name); return p ? this.num(p.Factor) : this.moveTK; },
    get moveUnitName() { return this.moveForm.Pack_Name || (this.moveTK === 1000 ? 'طن' : (this.moveMat ? this.moveMat.Unit : '')); },
    setMoveTon(on) {
      const f = this.moveForm; if (!!f.ton === on) return;
      const k = this.isKgMat(this.moveMat) && !f.Pack_Name ? (on ? 1 / 1000 : 1000) : 1;
      ['Qty_Sent', 'Qty_Received', 'Waste_Qty', 'Actual_Qty'].forEach(x => { if (f[x] !== '' && f[x] != null) f[x] = this.rnd(this.num(f[x]) * k, 6); });
      f.ton = on; this.priceTon = on; this.saveWorkCtx();
    },
    /* إضافات من غير توريد من آخر جرد للصنف في المخزن ده (بتتخصم من الهالك) */
    get moveAdds() {
      const f = this.moveForm, mv = (this.data.StockMoves || []).filter(m => String(m.Material_ID) === String(f.Material_ID) && String(m.From_Warehouse) === String(f.From_Warehouse) && m.ID !== f.ID);
      const t = m => new Date(m.Date).getTime() || 0, last = Math.max(0, ...mv.filter(m => m.Type === 'جرد').map(t));
      const srt = (this.data.Sorts || []).filter(r => r.Role === 'ناتج' && String(r.Material_ID) === String(f.Material_ID) && String(r.Warehouse_ID) === String(f.From_Warehouse) && t(r) > last);
      return this.round(mv.filter(m => m.Type === 'إضافة' && t(m) > last).reduce((s, m) => s + this.num(m.Qty_Received), 0) + srt.reduce((s, r) => s + this.num(r.Qty), 0), 3);
    },
    get moveAvailable() { return this.stockIn(this.moveForm.Material_ID, this.moveForm.From_Warehouse); },
    get moveWaste() {
      if (this.moveForm.Qty_Received === '' || this.moveForm.Qty_Received === undefined) return 0;
      return Math.max(Math.round((this.num(this.moveForm.Qty_Sent) - this.num(this.moveForm.Qty_Received)) * 1000) / 1000, 0);
    },
    async saveMove() {
      const f = this.moveForm;
      if (!f.Material_ID) return this.notify('اختر الصنف', 'error');
      if (f.Type === 'نقل' && (!f.To_Warehouse || f.To_Warehouse === f.From_Warehouse)) return this.notify('اختر مخزن الاستلام', 'error');
      if (f.Type === 'نقل' && this.num(f.Qty_Sent) <= 0) return this.notify('أدخل الكمية المرسلة', 'error');
      if (f.Type === 'هالك' && this.num(f.Waste_Qty) <= 0) return this.notify('أدخل كمية الهالك', 'error');
      if (f.Type === 'إضافة' && this.num(f.Qty_Received) <= 0) return this.notify('أدخل الكمية المضافة', 'error');
      if (f.Type === 'جرد' && f.Actual_Qty === '') return this.notify('أدخل الرصيد الفعلي', 'error');
      const big = this.moveTK === 1000 ? ['Qty_Sent', 'Qty_Received', 'Waste_Qty', 'Actual_Qty'].map(k => this.num(f[k])).find(v => v >= 1000) : 0;
      if (big && !f.bigOk) return this.confirmAction('الكمية ' + this.fmt(big) + ' طن (يعني ' + this.fmt(big * 1000) + ' كيلو) — ده كتير جداً. متأكد إنها بالطن مش بالكيلو؟', () => { f.bigOk = true; this.saveMove(); }, 'أيوه بالطن');
      const trErr = f.Type === 'نقل' ? this.trCheck(f.T, this.moveQty) : '';
      if (trErr) return this.notify(trErr, 'error');
      const tk = this.moveTK, kv = v => v === '' || v == null ? v : this.rnd(this.num(v) * tk, 3);
      const payload = { ...f, Qty_Sent: kv(f.Qty_Sent), Qty_Received: kv(f.Qty_Received), Waste_Qty: kv(f.Waste_Qty), Actual_Qty: kv(f.Actual_Qty), Pack_Factor: f.Pack_Name ? this.moveFactor : '', Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), Transport: f.Type === 'نقل' ? this.trPayload(f.T, this.moveQty, false) : null };
      delete payload.orig; delete payload.T; delete payload.ton; delete payload.bigOk;
      if (await this.run('saveStockMove', payload, f.ID ? 'تم حفظ التعديل' : 'تم الحفظ', { queue: true, label: f.Type + ' ' + this.unitOf(f.Material_ID) + ' ' + ((this.materialById(f.Material_ID) || {}).Name || '') })) { this.keepDate(f); this.moveModal.show = false; }
    },

    /* ---------- الأصناف والمخازن والخزائن ---------- */
    /* نموذج الصنف في js/matform.js */
    openWarehouseModal(w) {
      this.whForm = w ? { ID: w.ID, Name: w.Name, Location: w.Location, Notes: w.Notes } : { ID: '', Name: '', Location: '', Notes: '', createCashbox: true, Opening_Balance: 0 };
      this.whModal.show = true;
    },
    async saveWarehouse() {
      if (!this.whForm.Name) return this.notify('أدخل اسم المخزن', 'error');
      if (await this.run('saveWarehouse', this.whForm, 'تم حفظ المخزن')) this.whModal.show = false;
    },
    openCashboxModal(c) {
      this.cbForm = c ? { ID: c.ID, Name: c.Name, Warehouse_ID: c.Warehouse_ID || '', Opening_Balance: c.Opening_Balance, Notes: c.Notes, isGeneral: c.Is_General === 'نعم' }
                      : { ID: '', Name: '', Warehouse_ID: '', Opening_Balance: 0, Notes: '', isGeneral: false };
      this.cbModal.show = true;
    },
    async saveCashbox() {
      if (!this.cbForm.Name) return this.notify('أدخل اسم الخزنة', 'error');
      if (await this.run('saveCashbox', this.cbForm, 'تم حفظ الخزنة')) this.cbModal.show = false;
    },
    openCashTransferModal(rec) {
      if (rec) { this.ctForm = { ID: rec.ID, orig: rec.Date, From_Cashbox: rec.From_Cashbox, To_Cashbox: rec.To_Cashbox, Amount: rec.Amount, Date: this.dateKey(rec.Date), Notes: rec.Notes }; }
      else {
        const from = this.whCashbox(this.workWh);
        this.ctForm = { ID: '', From_Cashbox: from, To_Cashbox: from === this.generalCb ? '' : this.generalCb, Amount: '', Date: this.entryDate, Notes: '' };
      }
      this.ctModal.show = true;
    },
    async saveCashTransfer() {
      const f = this.ctForm;
      if (!f.To_Cashbox || f.To_Cashbox === f.From_Cashbox) return this.notify('اختر خزنتين مختلفتين', 'error');
      if (this.num(f.Amount) <= 0) return this.notify('أدخل المبلغ', 'error');
      if (await this.run('saveCashTransfer', { ID: f.ID, From_Cashbox: f.From_Cashbox, To_Cashbox: f.To_Cashbox, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date) }, f.ID ? 'تم حفظ التعديل' : 'تم التحويل', { queue: true, label: 'تحويل ' + this.fmt(f.Amount) + ' ج' })) { this.keepDate(f); this.ctModal.show = false; }
    },
    /* تحويل بين حسابين: المحوِّل (له) ← المحوَّل إليه (عليه)، بدون خزنة */
    openPartyTransfer(from = '', rec) {
      this.ptForm = rec ? { ID: rec.ID, orig: rec.Date, From_Party: rec.From_Party, To_Party: rec.To_Party, Amount: rec.Amount, Date: this.dateKey(rec.Date), Notes: rec.Notes || '' }
        : { ID: '', From_Party: from || '', To_Party: '', Amount: '', Date: this.entryDate, Notes: '' };
      this.ptModal.show = true;
    },
    async savePartyTransfer() {
      const f = this.ptForm, from = String(f.From_Party || '').trim(), to = String(f.To_Party || '').trim();
      if (!from || !to) return this.notify('اختر الحسابين', 'error');
      if (from === to) return this.notify('اختر حسابين مختلفين', 'error');
      if (this.num(f.Amount) <= 0) return this.notify('أدخل المبلغ', 'error');
      if (await this.run('savePartyTransfer', { ID: f.ID, From_Party: from, To_Party: to, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date) }, f.ID ? 'تم حفظ التعديل' : 'تم التحويل', { queue: true, label: 'تحويل ' + this.fmt(f.Amount) + ' ج' })) { this.keepDate(f); this.ptModal.show = false; }
    },
    openAdvanceModal(type, holder = '', amount = '', rec) {
      if (rec) this.advForm = { ID: rec.ID, orig: rec.Date, Type: rec.Type, Holder: rec.Holder, Cashbox_ID: rec.Cashbox_ID || this.generalCb, Amount: rec.Amount, Date: this.dateKey(rec.Date), Notes: rec.Notes };
      else this.advForm = { ID: '', Type: this.isAdmin ? type : 'رد', Holder: holder, Cashbox_ID: this.generalCb, Amount: amount || '', Date: this.entryDate, Notes: '' };
      this.advModal.show = true;
    },
    async saveAdvance() {
      const f = this.advForm;
      if (!f.Holder) return this.notify('أدخل اسم المحاسب', 'error');
      if (this.num(f.Amount) <= 0) return this.notify('أدخل المبلغ', 'error');
      if (await this.run('saveAdvance', { ID: f.ID, Type: f.Type, Holder: f.Holder, Cashbox_ID: f.Cashbox_ID, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date) }, 'تم الحفظ', { queue: true, label: (f.Type === 'صرف' ? 'صرف سلفة لـ ' : 'رد سلفة من ') + f.Holder })) { this.keepDate(f); this.advModal.show = false; }
    },

    /* ---------- السندات والمصروفات ---------- */
    openPaymentModal(type, party = '', amount = '', rec) {
      if (rec) this.payForm = { ID: rec.ID, orig: rec.Date, Type: rec.Type, Party: rec.Party, Amount: rec.Amount, Source: this.srcOf(rec), Date: this.dateKey(rec.Date), Notes: rec.Notes };
      else this.payForm = { ID: '', Type: type, Party: party, Amount: amount || '', Source: 'CB:' + this.whCashbox(this.workWh), Date: this.entryDate, Notes: '' };
      this.payModal.show = true;
    },
    setPayType(type) {
      this.payForm.Type = type;
      if (type === 'قبض' && this.payForm.Source.startsWith('ADV:')) this.payForm.Source = 'CB:' + this.whCashbox(this.workWh);
    },
    async savePayment() {
      const f = this.payForm;
      if (!f.Party || this.num(f.Amount) <= 0) return this.notify('أدخل الاسم والمبلغ', 'error');
      if (this.guardOnce(f, 'dup', this.payDup, 'فيه سند ' + f.Type + ' لـ ' + f.Party + ' بنفس المبلغ (' + this.fmt(f.Amount) + ' ج) في نفس اليوم — تسجله تاني؟', () => this.savePayment())) return;
      const p = { ID: f.ID, Type: f.Type, Party: f.Party, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), ...this.parseSource(f.Source) };
      if (await this.run('savePayment', p, f.ID ? 'تم حفظ التعديل' : 'تم حفظ السند', { queue: true, label: 'سند ' + f.Type + ' - ' + f.Party + ' (' + this.fmt(f.Amount) + ' ج)' })) { this.keepDate(f); this.payModal.show = false; }
    },
    openExpenseModal(source, rec) {
      if (rec) this.expForm = { Vehicle_ID: rec.Vehicle_ID || '', ID: rec.ID, orig: rec.Date, Category: rec.Category || '', Description: rec.Description === rec.Category ? '' : rec.Description, Amount: rec.Amount, Source: this.srcOf(rec), Warehouse_ID: rec.Warehouse_ID || '', Date: this.dateKey(rec.Date), Notes: rec.Notes };
      else this.expForm = { Vehicle_ID: '', ID: '', Category: this.expFilter.cat || '', Description: '', Amount: '', Source: source || ('CB:' + this.whCashbox(this.workWh)), Warehouse_ID: this.defaultWh || '', Date: this.entryDate, Notes: '' };
      this.expModal.show = true;
    },
    async saveExpense() {
      const f = this.expForm;
      if ((!f.Category && !f.Description) || this.num(f.Amount) <= 0) return this.notify('أدخل التصنيف أو البيان والمبلغ', 'error');
      if (this.numericText(f.Description) && !(f.okd || {}).num) return this.confirmAction('البيان «' + f.Description + '» رقم بس — البيان هو وصف المصروف (بنزين، أكل، صيانة...) والمبلغ في خانته. تسجله كده؟', () => { f.okd = Object.assign({}, f.okd, { num: true }); this.saveExpense(); }, 'أيوه، سجّله');
      if (this.guardOnce(f, 'dup', this.expDup, 'فيه مصروف ' + (f.Category || f.Description) + ' بنفس المبلغ (' + this.fmt(f.Amount) + ' ج) في نفس اليوم — تسجله تاني؟', () => this.saveExpense())) return;
      const src = this.parseSource(f.Source);
      const p = { Vehicle_ID: f.Vehicle_ID || '', ID: f.ID, Category: f.Category, Description: f.Description, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), Warehouse_ID: src.Advance_Holder ? f.Warehouse_ID : '', ...src };
      if (await this.run('saveExpense', p, f.ID ? 'تم حفظ التعديل' : 'تم تسجيل المصروف', { queue: true, label: 'مصروف ' + (f.Category || f.Description) + ' (' + this.fmt(f.Amount) + ' ج)' })) { this.keepDate(f); this.expModal.show = false; }
    },

    /* ---------- العمال والرواتب ---------- */
    openWorkerModal(w) {
      this.workerForm = w ? { ID: w.ID, Name: w.Name, Job: w.Job, Warehouse_ID: w.Warehouse_ID || '', Phone: w.Phone, Pay_Type: w.Pay_Type || 'شهري', Rate: w.Rate, Active: w.Active !== 'لا', Notes: w.Notes }
                          : { ID: '', Name: '', Job: '', Warehouse_ID: this.defaultWh || '', Phone: '', Pay_Type: 'شهري', Rate: '', Active: true, Opening_Balance: '', Notes: '' };
      this.workerModal.show = true;
    },
    async saveWorker() {
      if (!this.workerForm.Name) return this.notify('أدخل اسم العامل', 'error');
      if (await this.run('saveWorker', this.workerForm, 'تم حفظ بيانات العامل')) this.workerModal.show = false;
    },
    openWtxModal(w, type, rec) {
      if (rec) this.wtxForm = { ID: rec.ID, orig: rec.Date, Worker_ID: rec.Worker_ID, Type: rec.Type, Amount: rec.Amount, Source: this.srcOf(rec), Date: this.dateKey(rec.Date), Notes: rec.Notes };
      else this.wtxForm = { ID: '', pick: !w, Worker_ID: w ? w.ID : '', Type: this.isAdmin ? type : 'سلفة', Amount: '', Source: 'CB:' + this.whCashbox((w && w.Warehouse_ID) || this.workWh), Date: this.entryDate, Notes: '' };
      this.wtxModal.show = true;
    },
    wtxPickWorker() { const w = this.workerById(this.wtxForm.Worker_ID); if (w) this.wtxForm.Source = 'CB:' + this.whCashbox(w.Warehouse_ID || this.workWh); },
    async saveWtx() {
      const f = this.wtxForm;
      if (!f.Worker_ID) return this.notify('اختار العامل', 'error');
      if (this.num(f.Amount) <= 0) return this.notify('أدخل المبلغ', 'error');
      if (this.guardOnce(f, 'dup', this.wtxDup, 'فيه ' + f.Type + ' للعامل ' + this.workerName(f.Worker_ID) + ' بنفس المبلغ (' + this.fmt(f.Amount) + ' ج) في نفس اليوم — تسجلها تاني؟', () => this.saveWtx())) return;
      const p = { ID: f.ID, Worker_ID: f.Worker_ID, Type: f.Type, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), ...(f.Type === 'سلفة' ? this.parseSource(f.Source) : {}) };
      if (await this.run('saveWorkerTx', p, 'تم الحفظ', { queue: true, label: f.Type + ' للعامل ' + this.workerName(f.Worker_ID) + ' (' + this.fmt(f.Amount) + ' ج)' })) { this.keepDate(f); this.wtxModal.show = false; }
    },
    get salWorker() { return this.workerById(this.salForm.Worker_ID); },
    /* الرصيد السابق بدون حركة الراتب نفسها (عند التعديل) */
    get salBalance() {
      const rows = this.workerRows(this.salForm.Worker_ID);
      let b = rows.length ? rows[rows.length - 1].balance : 0;
      const old = this.salForm.ID && (this.data.WorkerTx || []).find(t => t.ID === this.salForm.ID);
      if (old) b -= this.num(old.Gross) - this.num(old.Amount);
      return this.round(b);
    },
    get salAfter() { return this.round(this.num(this.salForm.Gross) + this.salBalance - this.num(this.salForm.Amount)); },
    get salAlreadyPaid() { return this.workerTxs(this.salForm.Worker_ID).some(t => t.Type === 'راتب' && t.Period === this.salForm.Period && t.ID !== this.salForm.ID); },
    salSuggest() { this.salForm.Amount = Math.max(this.round(this.num(this.salForm.Gross) + this.salBalance), 0); },
    openSalaryModal(w, rec) {
      if (rec) this.salForm = { ID: rec.ID, orig: rec.Date, Worker_ID: rec.Worker_ID, Period: rec.Period, WeekDay: String(rec.Period).startsWith('W') ? String(rec.Period).slice(1) : '', byAtt: false, early: !!(rec.Days !== '' && rec.Days !== undefined && rec.Days !== null && this.workerById(rec.Worker_ID) && this.workerById(rec.Worker_ID).Pay_Type === 'شهري'), Days: rec.Days, Gross: rec.Gross, Amount: rec.Amount, Source: this.srcOf(rec), Date: this.dateKey(rec.Date), Notes: rec.Notes };
      else {
        const weekly = w.Pay_Type === 'أسبوعي';
        this.salForm = { ID: '', Worker_ID: w.ID, Period: weekly ? this.weekPeriod(this.today()) : this.curPayPeriod, WeekDay: this.today(), byAtt: false, early: false, Days: '', Gross: w.Pay_Type === 'يومي' ? 0 : this.num(w.Rate), Amount: 0, Source: 'CB:' + this.whCashbox(w.Warehouse_ID || this.workWh), Date: this.entryDate, Notes: '' };
        this.salFromAttendance();
      }
      this.salModal.show = true;
    },
    salFromAttendance() {
      const w = this.salWorker;
      if (w && w.Pay_Type === 'يومي') { this.salForm.Days = this.attendanceDays(w.ID, this.salForm.Period); this.salForm.Gross = this.round(this.num(this.salForm.Days) * this.num(w.Rate)); }
      if (w && w.Pay_Type === 'شهري') {
        // إنهاء الشهر بدري: الراتب ÷ 30 × أيام الحضور
        if (this.salForm.early) { this.salForm.Days = this.attendanceDays(w.ID, this.salForm.Period); this.salForm.Gross = this.round(this.num(w.Rate) / 30 * this.num(this.salForm.Days)); }
        else { this.salForm.Days = ''; this.salForm.Gross = this.num(w.Rate); }
      }
      if (w && w.Pay_Type === 'أسبوعي') {
        this.salForm.Days = this.attendanceDaysIn(w.ID, this.salForm.Period);
        this.salForm.Gross = this.salForm.byAtt ? this.round(this.num(w.Rate) / 6 * Math.min(this.num(this.salForm.Days), 6)) : this.num(w.Rate);
      }
      this.salSuggest();
    },
    async saveSalary() {
      const f = this.salForm;
      if (!f.Period) return this.notify('حدد الشهر', 'error');
      if (this.guardOnce(f, 'dup', this.salAlreadyPaid, 'راتب ' + this.periodLabel(f.Period) + ' للعامل ' + this.workerName(f.Worker_ID) + ' متسجل قبل كده — تسجله مرة تانية؟', () => this.saveSalary())) return;
      const p = { ID: f.ID, Worker_ID: f.Worker_ID, Type: 'راتب', Period: f.Period, Days: f.Days, Gross: f.Gross, Amount: f.Amount, Notes: f.Notes, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), ...this.parseSource(f.Source) };
      if (await this.run('saveWorkerTx', p, 'تم حفظ الراتب')) { this.keepDate(f); this.salModal.show = false; }
    },
    openPayroll(kind) {
      this.payroll = { show: true, kind: kind || 'monthly', Period: kind === 'weekly' ? this.weekPeriod(this.today()) : this.curPayPeriod, WeekDay: this.today(), Source: 'CB:' + this.generalCb, Date: this.entryDate, rows: [] };
      this.buildPayrollRows();
    },
    setPayrollKind(kind) {
      this.payroll.kind = kind;
      this.payroll.Period = kind === 'weekly' ? this.weekPeriod(this.payroll.WeekDay || this.today()) : this.curPayPeriod;
      this.buildPayrollRows();
    },
    buildPayrollRows() {
      const weeklyRun = this.payroll.kind === 'weekly';
      this.payroll.rows = this.activeWorkers.filter(w => (w.Pay_Type === 'أسبوعي') === weeklyRun).map(w => {
        const daily = w.Pay_Type === 'يومي', weekly = w.Pay_Type === 'أسبوعي';
        const balance = this.workerBalance(w.ID);
        const days = daily || weekly ? this.attendanceDaysIn(w.ID, this.payroll.Period) : '';
        const gross = daily ? this.round(days * this.num(w.Rate)) : this.num(w.Rate);
        const paid = this.workerTxs(w.ID).some(t => t.Type === 'راتب' && t.Period === this.payroll.Period);
        return { id: w.ID, name: w.Name, daily, weekly, rate: this.num(w.Rate), days, gross, balance, amount: Math.max(this.round(gross + balance), 0), on: !paid, paid };
      });
    },
    get payrollTotal() { return this.payroll.rows.filter(r => r.on).reduce((s, r) => s + this.num(r.amount), 0); },
    async savePayroll() {
      const items = this.payroll.rows.filter(r => r.on).map(r => ({ Worker_ID: r.id, Days: r.days, Gross: r.gross, Amount: r.amount }));
      if (!items.length) return this.notify('اختر عاملاً واحداً على الأقل', 'error');
      const p = { Period: this.payroll.Period, Date: this.dateParam(this.payroll.Date), items, ...this.parseSource(this.payroll.Source) };
      if (await this.run('payPayroll', p, 'تم صرف رواتب ' + items.length + ' عامل')) this.buildPayrollRows();
    },

    /* ---------- العملاء والموردين ---------- */
    openPartyModal(p) {
      const ob = p ? this.num(p.Opening_Balance) : 0;
      this.partyForm = p ? { ID: p.ID, Name: p.Name, Phone: p.Phone, Kind: p.Kind || 'عميل', Notes: p.Notes, OB: ob ? Math.abs(ob) : '', OB_Side: ob < 0 ? 'له' : (ob > 0 ? 'عليه' : (String(p.Kind).includes('مورد') && !String(p.Kind).includes('عميل') ? 'له' : 'عليه')) }
        : { ID: '', Name: '', Phone: '', Kind: 'مورد', Notes: '', OB: '', OB_Side: 'له' };
      this.partyForm.Credit_Limit = p && this.num(p.Credit_Limit) ? this.num(p.Credit_Limit) : '';
      this.partyForm.Tax_No = p ? p.Tax_No || '' : '';
      this.partyModal.show = true;
    },
    async saveParty() {
      const f = this.partyForm;
      if (!f.Name) return this.notify('أدخل الاسم', 'error');
      if (this.num(f.OB) < 0) return this.notify('اكتب الرصيد الافتتاحي بالموجب واختار عليه أو له', 'error');
      const data = { ID: f.ID, Name: f.Name, Phone: f.Phone, Kind: f.Kind, Notes: f.Notes };
      if (this.taxOn) data.Tax_No = f.Tax_No || '';
      if (this.isAdmin) { data.Opening_Balance = this.round(this.num(f.OB) * (f.OB_Side === 'له' ? -1 : 1)); data.Credit_Limit = f.Credit_Limit === '' || f.Credit_Limit === null || f.Credit_Limit === undefined ? '' : this.num(f.Credit_Limit); }
      if (await this.run('saveParty', data, 'تم الحفظ')) this.partyModal.show = false;
    },

    /* ---------- الإعدادات ---------- */
    openUserModal(u) {
      this.userForm = u ? { edit: true, username: u.Username, role: u.Role || 'worker', warehouse: u.Warehouse_ID || '', password: '', active: u.Active !== 'لا' } : { edit: false, username: '', role: 'worker', warehouse: '', password: '', active: true };
      this.userModal.show = true;
    },
    async saveUser() {
      const f = this.userForm;
      if (!f.username || (!f.edit && !f.password)) return this.notify('أدخل اسم المستخدم وكلمة المرور', 'error');
      if (await this.run(f.edit ? 'updateUser' : 'addUser', { username: f.username, password: f.password, role: f.role, warehouse: f.warehouse, active: !!f.active }, f.edit ? 'تم تعديل المستخدم' : 'تمت إضافة المستخدم')) this.userModal.show = false;
    },

    /* ---------- الحضور ---------- */
    attendanceDays(workerId, period) {
      const [from, to] = this.payRange(period);
      return (this.data.Attendance || []).filter(a => { const k = this.dateKey(a.Date); return String(a.Worker_ID) === String(workerId) && k >= from && k <= to; }).reduce((s, a) => s + (STATUS_DAYS[a.Status] || 0), 0);
    },
    openAttendance() { this.attW = { show: true, day: this.today(), rows: [] }; this.loadAttDay(); },
    loadAttDay() {
      const day = this.attW.day;
      this.attW.rows = this.activeWorkers.map(w => {
        const a = (this.data.Attendance || []).find(x => String(x.Worker_ID) === String(w.ID) && this.dateKey(x.Date) === day);
        return { id: w.ID, name: w.Name, payType: w.Pay_Type, status: a ? a.Status : '', orig: a ? a.Status : '' };
      });
    },
    async saveAttendance() {
      const items = this.attW.rows.filter(r => r.status !== r.orig).map(r => ({ Worker_ID: r.id, Status: r.status }));
      if (!items.length) return this.notify('لا توجد تغييرات', 'error');
      if (await this.run('saveAttendance', { Day: this.attW.day, items }, 'تم حفظ حضور ' + this.attW.day, { queue: true, label: 'حضور ' + this.attW.day })) this.attW.show = false;
    },

    /* ---------- لوحة الأسعار وسجلها ---------- */
    lastPriceChange(id) {
      const r = (this.data.Prices || []).filter(p => String(p.Material_ID) === String(id)).sort((a, b) => new Date(a.Date) - new Date(b.Date));
      return r.length >= 2 ? this.round(this.num(r[r.length - 1].Sell_Price) - this.num(r[r.length - 2].Sell_Price)) : 0;
    },
    openPriceBoard() {
      this.priceBoard = { show: true, q: '', scalePacks: true, rows: this.sortedMaterials.map(m => ({ id: m.ID, name: m.Name, unit: m.Unit, oldBuy: this.num(m.Buy_Price), oldSell: this.num(m.Sell_Price), buy: m.Buy_Price, sell: m.Sell_Price, change: this.lastPriceChange(m.ID), mix: m.For_Sorting === 'نعم', oldEx: this.num(m.Extract_Price), ex: m.Extract_Price || '' })) };
    },
    pbDirty(r) { return this.num(r.buy) !== r.oldBuy || this.num(r.sell) !== r.oldSell || (!r.mix && this.num(r.ex) !== r.oldEx); },
    async savePriceBoard() {
      const items = this.priceBoard.rows.filter(r => this.pbDirty(r)).map(r => ({ Material_ID: r.id, Buy_Price: r.buy, Sell_Price: r.sell, Extract_Price: r.mix ? '' : r.ex, scalePacks: this.priceBoard.scalePacks }));
      if (!items.length) return this.notify('لم تغيّر أي سعر', 'error');
      if (await this.run('savePrices', { items }, 'تم تحديث أسعار ' + items.length + ' صنف')) this.priceBoard.show = false;
    },
    openPriceHistory(m) { this.priceHist = { show: true, id: m.ID }; },
    get priceRows() { return (this.data.Prices || []).filter(p => String(p.Material_ID) === String(this.priceHist.id)).sort((a, b) => new Date(a.Date) - new Date(b.Date)); },
    printPriceHistory() {
      const m = this.materialById(this.priceHist.id) || {}, R = this.priceRows.slice().reverse();
      this.printHtml('سجل أسعار ' + (m.Name || ''), this.docHtml({
        title: 'سجل أسعار', no: m.Name, info: [['الوحدة', m.Unit], ['عدد التعديلات', R.length], ['سعر البيع دلوقتي', m.Sell_Price && this.fmt(m.Sell_Price) + ' ج'], ['سعر الشراء دلوقتي', m.Buy_Price && this.fmt(m.Buy_Price) + ' ج']],
        tables: [{ none: 'مفيش تعديلات أسعار متسجلة على الصنف ده', head: ['التاريخ', 'شراء', 'بيع', 'بواسطة'], cls: ['r', 'n', 'n', 'r'], rows: R.map(r => [this.fmtDate(r.Date, true), this.num(r.Buy_Price), this.num(r.Sell_Price), r.User]) }]
      }));
    },
    get priceSeries() {
      const r = this.priceRows;
      return { labels: r.map(x => this.fmtDate(x.Date)), series: [{ name: 'سعر البيع', values: r.map(x => this.num(x.Sell_Price)) }, { name: 'سعر الشراء', values: r.map(x => this.num(x.Buy_Price)) }] };
    },
}));
