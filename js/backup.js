window.KhordaParts.push(() => ({
    async changePassword() {
      if (!this.pwForm.oldPassword || !this.pwForm.newPassword) return this.notify('أدخل كلمتي المرور', 'error');
      if (await this.run('changePassword', this.pwForm, 'تم تغيير كلمة المرور')) this.pwForm = { oldPassword: '', newPassword: '' };
    },

    /* ---------- النسخ الاحتياطي ---------- */
    get canPickFolder() { return typeof window.showDirectoryPicker === 'function'; },
    async pickBackupDir() {
      const h = await window.showDirectoryPicker({ id: 'scrap-backup', mode: 'readwrite' });
      await kv.set('dir', h);
      this.backupDirName = h.name;
      return h;
    },
    /* يجب أن تُستدعى مباشرة بعد ضغطة الزر (قبل أي انتظار) لأن المتصفح يطلب إذناً */
    async getBackupDir() {
      if (!this.canPickFolder) return null;
      const h = await kv.get('dir');
      if (h) {
        try {
          let p = await h.queryPermission({ mode: 'readwrite' });
          if (p !== 'granted') p = await h.requestPermission({ mode: 'readwrite' });
          if (p === 'granted') return h;
        } catch (e) {}
      }
      return this.pickBackupDir();
    },
    async sha256(text) {
      const bytes = new TextEncoder().encode(text);
      if (window.crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', bytes);
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
      }
      return sha256Fallback(bytes);
    },
    stampName() { const d = new Date(); return this.today() + '_' + this.pad(d.getHours()) + '-' + this.pad(d.getMinutes()); },
    ensureXLSX() {
      if (window.XLSX) return Promise.resolve();
      return new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = XLSX_URL; s.onload = res; s.onerror = () => rej(new Error('تعذر تحميل مكتبة Excel، تأكد من الإنترنت'));
        document.head.appendChild(s);
      });
    },
    buildXlsx(backup) {
      const wb = XLSX.utils.book_new();
      wb.Workbook = { Views: [{ RTL: true }] };
      const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
      const info = [['نسخة احتياطية - ' + this.shopName], ['تاريخ النسخة', new Date(backup.exported_at)], ['إصدار البيانات', backup.schema], [], ['الجدول', 'عدد السجلات']];
      Object.keys(backup.sheets).forEach(n => info.push([SHEET_LABELS[n] || n, backup.sheets[n].rows.length]));
      info.push([], ['ملاحظة', 'لاسترجاع البيانات استخدم ملف JSON المحفوظ بجانب هذا الملف']);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(info, { cellDates: true }), 'ملخص');
      Object.keys(backup.sheets).forEach(n => {
        const part = backup.sheets[n];
        const hide = n === 'Users' ? part.headers.indexOf('Password_Hash') : -1;
        const keep = (r) => r.filter((_, j) => j !== hide);
        const aoa = [keep(part.headers)].concat(part.rows.map(r => keep(r).map(v => typeof v === 'string' && iso.test(v) ? new Date(v) : v)));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa, { cellDates: true }), (SHEET_LABELS[n] || n).slice(0, 31));
      });
      return new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array', cellDates: true })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    },
    /* ---------- تصدير Excel ---------- */
    /* sheets: [{ name, head: [...], rows: [[...]] }] ← ملف xlsx من اليمين لليسار */
    async exportExcel(file, sheets, title) {
      try {
        await this.ensureXLSX();
        const wb = XLSX.utils.book_new();
        wb.Workbook = { Views: [{ RTL: true }] };
        sheets.forEach(sh => {
          const top = [[this.shopName + (title ? ' — ' + title : '')], ['تاريخ التصدير', this.fmtDate(new Date())], []];
          const ws = XLSX.utils.aoa_to_sheet(top.concat([sh.head], sh.rows));
          ws['!cols'] = sh.head.map((h, j) => ({ wch: Math.min(45, Math.max(String(h).length + 2, ...sh.rows.slice(0, 200).map(r => String(r[j] === undefined ? '' : r[j]).length + 2))) }));
          XLSX.utils.book_append_sheet(wb, ws, String(sh.name).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31));
        });
        const blob = new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const name = 'ma5azen-' + file + '_' + this.today() + '.xlsx';
        this.download(blob, name);
        return name;
      } catch (e) { this.notify(e.message || 'تعذر التصدير', 'error'); }
    },
    xd(d) { return d ? this.fmtDate(d) : ''; },
    xn(v) { return Math.round(this.num(v) * 100) / 100; },
    /* الإكسل كمان بالطن للأصناف اللي بالكيلو */
    xq(q, u) { return this.kgU(u) ? Math.round(this.num(q)) / 1000 : this.xn(q); },
    xp(p, u) { return this.kgU(u) ? this.xn(this.num(p) * 1000) : this.xn(p); },
    exportMoves() {
      const f = this.txFilter, sheets = [];
      if (f === 'all' || f === 'شراء' || f === 'بيع') {
        const inv = this.sorted('inv', this.filteredInvoices, this.invCols);
        sheets.push({ name: 'الفواتير', head: ['التاريخ', 'النوع', 'العميل / المورد', 'المخزن', 'الأصناف', 'الإجمالي', 'المدفوع', 'المتبقي', 'رقم العربية', 'السواق', 'ملاحظات', 'المستخدم'],
          rows: inv.map(i => [this.xd(i.Date), i.Type, i.Party, this.whName(this.txWh(i)), this.invSummary(i), this.xn(i.Total), this.xn(i.Paid), this.xn(i.Total - i.Paid), i.Truck_No || '', i.Driver || '', i.Notes || '', i.User || '']) });
        const lines = [];
        inv.forEach(i => i.lines.forEach(l => lines.push([this.xd(i.Date), i.Type, i.Party, l.Material_Name, this.xq(l.Qty, this.unitOf(l.Material_ID)), this.unitT(this.unitOf(l.Material_ID)), this.xp(l.Unit_Price, this.unitOf(l.Material_ID)), this.xn(l.Total)])));
        sheets.push({ name: 'أصناف الفواتير', head: ['التاريخ', 'النوع', 'العميل / المورد', 'الصنف', 'الكمية', 'الوحدة', 'السعر', 'القيمة'], rows: lines });
      }
      if (f === 'all' || f === 'stock') {
        const head = ['التاريخ', 'النوع', 'الصنف', 'من', 'إلى', 'مرسل', 'مستلم', 'هالك', 'الوحدة'].concat(this.seeAll ? ['القيمة'] : [], ['ملاحظات', 'المستخدم']);
        sheets.push({ name: 'النقل والهالك والجرد', head, rows: this.sorted('mv', this.filteredMoves, this.moveCols).map(m => [this.xd(m.Date), m.Type, m.Material_Name, m.From_Warehouse ? this.whName(m.From_Warehouse) : '', m.To_Warehouse ? this.whName(m.To_Warehouse) : '', this.xq(m.Qty_Sent, this.unitOf(m.Material_ID)), this.xq(m.Qty_Received, this.unitOf(m.Material_ID)), this.xq(m.Waste_Qty, this.unitOf(m.Material_ID)), this.unitT(this.unitOf(m.Material_ID))].concat(this.seeAll ? [this.xn(m.Cost_Value)] : [], [m.Notes || '', m.User || ''])) });
      }
      if (f === 'all' || f === 'pay') {
        sheets.push({ name: 'السندات', head: ['التاريخ', 'النوع', 'الطرف', 'المبلغ', 'الخزنة / الدافع', 'ملاحظات', 'المستخدم'],
          rows: this.sorted('pay', this.filteredPayments, this.payCols).map(p => [this.xd(p.Date), 'سند ' + p.Type, p.Party, this.xn(p.Amount), this.sourceLabel(p), p.Notes || '', p.User || '']) });
        const pts = (this.data.PartyTransfers || []).filter(t => this.inRange(t.Date) && this.matchText(this.txSearch.trim().toLowerCase(), t.From_Party, t.To_Party, t.Notes)).sort(this.byDateDesc);
        if (pts.length) sheets.push({ name: 'تحويلات بين الحسابات', head: ['التاريخ', 'من حساب (له)', 'إلى حساب (عليه)', 'المبلغ', 'ملاحظات', 'المستخدم'], rows: pts.map(t => [this.xd(t.Date), t.From_Party, t.To_Party, this.xn(t.Amount), t.Notes || '', t.User || '']) });
      }
      if (f === 'all' || f === 'sort') {
        const exs = this.filteredExtracts, money = this.seeAll;
        if (exs.length || f === 'sort') {
          const lines = [];
          exs.forEach(b => b.lines.forEach(l => lines.push([this.xd(b.Date), this.whName(b.Warehouse_ID), b.Source_Name, l.Material_Name, this.xq(l.Qty, this.unitOf(l.Material_ID)), this.unitT(this.unitOf(l.Material_ID))]
            .concat(money ? [this.xn(l.Price), this.xn(l.Value), this.xn(l.Gain)] : [], [b.Settle_ID ? 'اتصفى' : 'مفتوح', b.Notes || '', b.User || '']))));
          sheets.push({ name: 'الاستخلاص', head: ['التاريخ', 'المخزن', 'الخلطة', 'الصنف', 'الكمية', 'الوحدة'].concat(money ? ['السعر', 'القيمة', 'مكسب مبكر'] : [], ['الحالة', 'ملاحظات', 'المستخدم']), rows: lines });
        }
        const sts = money ? (this.data.Settlements || []).filter(s => this.inRange(s.Date) && this.inWh(s.Warehouse_ID)).sort(this.byDateDesc) : [];
        if (sts.length) sheets.push({ name: 'التصفيات', head: this.settleHead(), rows: sts.map(s => this.settleRow(s)) });
        const srt = this.filteredSorts;
        if (srt.length) sheets.push({ name: 'فرز قديم', head: ['التاريخ', 'المخزن', 'الخام', 'الكمية', 'النواتج', 'الهالك'].concat(money ? ['ربح / خسارة'] : []),
          rows: srt.map(b => [this.xd(b.Date), this.whName(b.Warehouse_ID), b.raw.Material_Name, this.xq(b.raw.Qty, this.unitOf(b.raw.Material_ID)), b.outputs.map(o => o.Material_Name + ' ' + this.qtyT(o.Qty, this.unitOf(o.Material_ID))).join('، '), this.xq(b.wasteQty, this.unitOf(b.raw.Material_ID))].concat(money ? [this.xn(b.gain)] : [])) });
      }
      if (f === 'exp') sheets.push({ name: 'المصروفات', head: ['التاريخ', 'البند', 'البيان', 'المبلغ', 'الخزنة / الدافع', 'المخزن', 'ملاحظات', 'المستخدم'],
        rows: this.expenseList.map(e => [this.xd(e.Date), e.Category || 'غير مصنف', e.Description || '', this.xn(e.Amount), this.sourceLabel(e), e.Warehouse_ID ? this.whName(e.Warehouse_ID) : '', e.Notes || '', e.User || '']) });
      if (!sheets.length) return this.notify('لا توجد بيانات للتصدير', 'error');
      return this.exportExcel('moves', sheets, 'الحركات' + (this.filter.from ? ' من ' + this.fmtDate(this.filter.from) : '') + (this.filter.to ? ' إلى ' + this.fmtDate(this.filter.to) : ''));
    },
    /** ملخص الحركات المعروضة (نفس الفلتر والبحث) كرسالة واتساب */
    waMoves() {
      const f = this.txFilter, money = this.seeAll, L = [], d = v => this.fmtDate(v);
      const range = (this.filter.from ? 'من ' + d(this.filter.from) + ' ' : '') + (this.filter.to ? 'إلى ' + d(this.filter.to) : '');
      L.push('*' + this.shopName + ' — الحركات*');
      if (range.trim()) L.push(range.trim());
      if (this.filter.wh) L.push('المخزن: ' + this.whName(this.filter.wh));
      const items = [], tot = {};
      const add = (k, v) => { tot[k] = (tot[k] || 0) + v; };
      if (f === 'all' || f === 'شراء' || f === 'بيع') this.filteredInvoices.forEach(i => {
        items.push({ d: i.Date, t: (i.Type === 'شراء' ? '🟢 شراء' : '🟠 بيع') + ' — ' + i.Party + ': ' + this.invSummary(i) + ' = ' + this.fmt(i.Total) + ' ج' + (i.Total - i.Paid ? ' (باقي ' + this.fmt(i.Total - i.Paid) + ')' : '') });
        add(i.Type, i.Total);
      });
      if (f === 'all' || f === 'sort') this.filteredExtracts.forEach(b => {
        items.push({ d: b.Date, t: '🔵 استخلاص من ' + b.Source_Name + ': ' + b.lines.map(l => l.Material_Name + ' ' + this.qtyT(l.Qty, this.unitOf(l.Material_ID))).join('، ') + (money ? ' = ' + this.fmt(b.value) + ' ج' : '') });
        if (money) add('استخلاص', b.value);
      });
      if (f === 'all' || f === 'stock') this.filteredMoves.forEach(m => {
        items.push({ d: m.Date, t: '⚪ ' + m.Type + ' ' + m.Material_Name + ' ' + this.qtyT(m.Qty_Sent || m.Waste_Qty, this.unitOf(m.Material_ID)) + (m.Type === 'نقل' ? ' من ' + this.whName(m.From_Warehouse) + ' إلى ' + this.whName(m.To_Warehouse) : '') });
      });
      if (f === 'pay') this.filteredPayments.forEach(p => {
        items.push({ d: p.Date, t: (p.Type === 'قبض' ? '⬇️ قبض من ' : '⬆️ صرف إلى ') + p.Party + ': ' + this.fmt(p.Amount) + ' ج' });
        add(p.Type, this.num(p.Amount));
      });
      if (f === 'exp') this.expenseList.forEach(e => {
        items.push({ d: e.Date, t: '🔴 مصروف ' + (e.Category || '') + (e.Description && e.Description !== e.Category ? ' — ' + e.Description : '') + ': ' + this.fmt(e.Amount) + ' ج' });
        add('مصروفات', this.num(e.Amount));
      });
      if (!items.length) return this.notify('لا توجد حركات لإرسالها', 'error');
      items.sort((a, b) => new Date(b.d) - new Date(a.d));
      const MAX = 60;
      L.push('');
      let day = '';
      items.slice(0, MAX).forEach(it => { const k = d(it.d); if (k !== day) { day = k; L.push('📅 ' + k); } L.push(it.t); });
      if (items.length > MAX) L.push('… و ' + (items.length - MAX) + ' حركة أخرى');
      const sums = Object.keys(tot).map(k => k + ': ' + this.fmt(tot[k]) + ' ج');
      if (sums.length) { L.push(''); L.push('*الإجمالي* (' + items.length + ' حركة)'); sums.forEach(x => L.push(x)); }
      this.waOpen('', L.join('\n'));
    },
    settleHead() { return ['التاريخ', 'الخلطة', 'المخزن', 'اتفرز', 'الوحدة', 'مستخلص', 'نسبة الاستخراج %', 'هالك', 'نسبة الهالك %', 'التكلفة', 'قيمة المستخلص', 'مكسب مبكر', 'مكسب / خسارة التصفية', 'ملاحظات', 'المستخدم']; },
    settleRow(s) {
      const q = this.num(s.Qty), o = this.num(s.Out_Qty), pct = this.stPct(s);
      return [this.xd(s.Date), s.Source_Name, this.whName(s.Warehouse_ID), this.xn(q), this.unitOf(s.Source_ID), this.xn(o), pct, this.xn(q - o), q ? this.round(100 - pct) : 0, this.xn(s.Cost), this.xn(s.Out_Value), this.xn(s.Early_Gain), this.xn(s.Gain), s.Notes || '', s.User || ''];
    },
    exportSortReport() {
      const id = this.srep.id, r = this.sortReport;
      if (!id) return this.notify('اختر الخلطة', 'error');
      const sheets = [
        { name: 'الملخص', head: ['البند', 'القيمة'], rows: [
          ['مشتريات (' + r.unit + ')', this.xn(r.buyQty)], ['قيمة المشتريات', this.xn(r.buyValue)], ['بيع خلطة (' + r.unit + ')', this.xn(r.sellQty)], ['قيمة بيع الخلطة', this.xn(r.sellValue)],
          ['عمليات الاستخلاص', r.exCount], ['قيمة المستخلص', this.xn(r.exValue)], ['اتفرز في التصفيات (' + r.unit + ')', this.xn(r.stQty)], ['مستخلص التصفيات (' + r.unit + ')', this.xn(r.stOut)],
          ['نسبة الاستخراج %', r.pct], ['الهالك (' + r.unit + ')', this.xn(r.waste)], ['نسبة الهالك %', r.wastePct], ['مكسب مبكر', this.xn(r.earlyGain)], ['مكسب / خسارة التصفيات', this.xn(r.stGain)], ['إجمالي مكسب الفرز', this.xn(r.gain)],
          ['لسه ما اتصفاش (' + r.unit + ')', this.xn(r.remQty)], ['تكلفة اللي ما اتصفاش', this.xn(r.remValue)], ['مستخلص من آخر تصفية', this.xn(r.pending.value)]] },
        { name: 'الأصناف المستخلصة', head: ['الصنف', 'الكمية', 'الوحدة', 'القيمة'], rows: r.outputs.map(o => [o.name, this.xn(o.qty), o.unit, this.xn(o.value)]) },
        { name: 'التصفيات', head: this.settleHead(), rows: r.settlements.map(s => this.settleRow(s)) }
      ];
      return this.exportExcel('sorting', sheets, 'كشف فرز ' + r.name + (this.filter.from ? ' من ' + this.fmtDate(this.filter.from) : '') + (this.filter.to ? ' إلى ' + this.fmtDate(this.filter.to) : ''));
    },
    exportStock() {
      const head = ['الصنف', 'التصنيف', 'الرصيد', 'الوحدة', 'حد الطلب', 'سعر الشراء', 'سعر البيع'].concat(this.seeAll ? ['متوسط التكلفة', 'القيمة'] : []);
      const rows = this.sorted('mat', this.filteredMaterials, this.matCols).map(m => [m.Name, m.Category || '', this.xq(this.matQty(m), m.Unit), this.unitT(m.Unit), this.xq(m.Min_Stock, m.Unit), this.xp(m.Buy_Price, m.Unit), this.xp(m.Sell_Price, m.Unit)].concat(this.seeAll ? [this.xp(m.Avg_Cost, m.Unit), this.xn(this.matQty(m) * this.num(m.Avg_Cost))] : []));
      return this.exportExcel('stock', [{ name: 'المخزون', head, rows }], 'المخزون' + (this.stockWh ? ' - ' + this.whName(this.stockWh) : ''));
    },
    exportParties() {
      const head = ['الاسم', 'النوع', 'الهاتف'].concat(this.limited ? [] : ['عليه (مستحق لنا)', 'له (مستحق عليه)', 'الحالة']);
      const rows = this.sorted('pt', this.filteredParties, this.partyCols).map(p => [p.Name, p.Kind || '', p.Phone || ''].concat(this.limited ? [] : [p.balance > 0.001 ? this.xn(p.balance) : 0, p.balance < -0.001 ? this.xn(-p.balance) : 0, p.balance > 0.001 ? 'عليه' : (p.balance < -0.001 ? 'له' : 'خالص')]));
      return this.exportExcel('accounts', [{ name: 'أرصدة الحسابات', head, rows }], 'أرصدة العملاء والموردين');
    },
    exportLedger() {
      const c = this.ledgerCols;
      const rows = this.ledgerRows.map(r => [r.opening ? 'رصيد سابق' : this.xd(r.date), r.desc, r.a ? this.xn(r.a) : '', r.b ? this.xn(r.b) : '', this.xn(r.balance), this.ledgerBalanceText(r.balance)]);
      return this.exportExcel('statement', [{ name: 'كشف الحساب', head: ['التاريخ', 'البيان', c[0], c[1], 'الرصيد', 'الحالة'], rows }], this.ledgerTitle);
    },
    /* كل البيانات (للمدير والمراقب) كل جدول في ورقة */
    exportAllExcel() {
      const skip = { Stock: 1, Requests: 1, AuditLog: 1 };
      const sheets = Object.keys(this.data).filter(k => Array.isArray(this.data[k]) && !skip[k] && this.data[k].length).map(k => {
        const head = [...new Set(this.data[k].flatMap(r => Object.keys(r)))].filter(h => h !== 'Password_Hash' && h !== '_o');
        return { name: SHEET_LABELS[k] || k, head, rows: this.data[k].map(r => head.map(h => { const v = r[h]; return v && typeof v === 'object' ? JSON.stringify(v) : (v === undefined || v === null ? '' : v); })) };
      });
      return this.exportExcel('all-data', sheets, 'كل البيانات');
    },
    download(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
    /* يأخذ نسخة كاملة ويحفظها، ويرجع بصمة ملف الاسترجاع وهل تم التأكد منه */
    async makeBackup() {
      let dir = null;
      if (this.canPickFolder) {
        try { dir = await this.getBackupDir(); } catch (e) { if (e && e.name === 'AbortError') return null; dir = null; }
      }
      this.loading = true; this.loadingText = 'جاري تجهيز النسخة الاحتياطية...';
      try {
        const res = await this.callApi('exportAll');
        if (!res || !res.success) throw new Error(res && res.error || 'تعذر جلب البيانات');
        const json = JSON.stringify(res.backup);
        const hash = await this.sha256(json);
        await this.ensureXLSX();
        const xlsx = this.buildXlsx(res.backup);
        const folder = 'khorda-backup-' + this.stampName();
        const jsonBlob = new Blob([json], { type: 'application/json' });
        if (dir) {
          const sub = await dir.getDirectoryHandle(folder, { create: true });
          for (const [name, blob] of [['data.xlsx', xlsx], ['restore.json', jsonBlob]]) {
            const fh = await sub.getFileHandle(name, { create: true });
            const w = await fh.createWritable(); await w.write(blob); await w.close();
          }
          const back = await (await (await sub.getFileHandle('restore.json')).getFile()).text();
          const verified = (await this.sha256(back)) === hash;
          if (this.company) this.storageSet('khorda_lastext:' + this.company.id, this.today());
          this.updateReminder();
          return { hash, verified, where: 'تم الحفظ في: ' + dir.name + ' / ' + folder };
        }
        if (this.isNative && this.fsPlugin) {
          const a = await this.nativeWrite(this.safeName(this.company.name) + '/' + folder + '/data.xlsx', xlsx);
          const b = await this.nativeWrite(this.safeName(this.company.name) + '/' + folder + '/restore.json', jsonBlob);
          const back = await this.fsPlugin.readFile({ path: b.path, directory: b.directory, encoding: 'utf8' });
          const verified = (await this.sha256(back.data)) === hash;
          if (!b.internal) this.storageSet('khorda_lastext:' + this.company.id, this.today());
          if (this.driveSyncOn) await this.nativeShare([a, b], folder);
          this.updateReminder();
          return { hash, verified, where: 'تم الحفظ في: ' + b.label.replace('/restore.json', '') };
        }
        const files = [new File([xlsx], folder + '.xlsx', { type: xlsx.type }), new File([jsonBlob], folder + '.json', { type: 'application/json' })];
        let shared = false;
        if (this.driveSyncOn && navigator.canShare && navigator.canShare({ files })) {
          this.loading = false;
          try { await navigator.share({ files, title: folder }); shared = true; } catch (e) { if (e && e.name === 'AbortError') return { hash, verified: false, where: 'تم إلغاء المشاركة' }; }
        }
        if (!shared) { this.download(xlsx, folder + '.xlsx'); this.download(jsonBlob, folder + '.json'); }
        if (this.company) this.storageSet('khorda_lastext:' + this.company.id, this.today());
        this.updateReminder();
        return { hash, verified: false, where: shared ? 'تمت مشاركة النسخة: ' + folder : 'تم التنزيل في مجلد التنزيلات باسم: ' + folder };
      } finally {
        this.loading = false; this.loadingText = '';
      }
    },
    async backupNow() {
      try {
        const r = await this.makeBackup();
        if (!r) return;
        this.lastBackup = r.where + (r.verified ? ' ✓' : '');
        this.notify('تم أخذ النسخة الاحتياطية');
      } catch (e) { this.notify(e.message || 'فشل النسخ الاحتياطي', 'error'); }
    },

    /* ---------- إقفال الفترة ---------- */
    openCloseWizard() {
      this.closeW = { show: true, step: 1, cutoff: this.today(), hash: '', verified: false, where: '', verifyError: '', code: '', input: '', result: null };
    },
    get cutoffEnd() { const [y, m, d] = String(this.closeW.cutoff || this.today()).split('-').map(Number); return new Date(y, m - 1, d, 23, 59, 59, 999); },
    get closePreview() {
      if (!this.closeW.show) return { count: 0, lines: [] };
      const end = this.cutoffEnd;
      const old = r => { const d = new Date(r.Date); return isNaN(d) || d <= end; };
      const pick = k => (this.data[k] || []).filter(old);
      const inv = this.invoices.filter(old), sales = inv.filter(t => t.Type === 'بيع'), buys = inv.filter(t => t.Type === 'شراء');
      const sum = (l, f) => l.reduce((s, r) => s + this.num(r[f]), 0);
      const counts = ['Transactions', 'StockMoves', 'Payments', 'Expenses', 'Advances', 'CashTransfers', 'WorkerTx', 'Attendance'].map(k => pick(k).length);
      const count = counts.reduce((a, b) => a + b, 0);
      return {
        count,
        lines: [
          ['فواتير البيع', sales.length + ' بإجمالي ' + this.fmt(sum(sales, 'Total'))],
          ['فواتير الشراء', buys.length + ' بإجمالي ' + this.fmt(sum(buys, 'Total'))],
          ['المصروفات', pick('Expenses').length + ' بإجمالي ' + this.fmt(sum(pick('Expenses'), 'Amount'))],
          ['حركات العمال والرواتب', pick('WorkerTx').length],
          ['سندات / سلف / تحويلات', counts[2] + ' / ' + counts[4] + ' / ' + counts[5]],
          ['نقل وهالك وجرد', counts[1]],
          ['سجلات الحضور', counts[7]],
          ['إجمالي العمليات التي ستُقفل', count]
        ]
      };
    },
    async closeBackup() {
      this.closeW.verifyError = '';
      try {
        const r = await this.makeBackup();
        if (!r) return;
        this.closeW.hash = r.hash; this.closeW.verified = r.verified; this.closeW.where = r.where;
      } catch (e) { this.notify(e.message || 'فشل النسخ الاحتياطي', 'error'); }
    },
    async verifyBackupFile(ev) {
      const file = ev.target.files[0]; if (!file) return;
      const text = await file.text();
      const ok = (await this.sha256(text)) === this.closeW.hash;
      this.closeW.verified = ok;
      this.closeW.verifyError = ok ? '' : 'هذا الملف لا يطابق النسخة التي تم تنزيلها الآن. اختر ملف الـ JSON الصحيح.';
      ev.target.value = '';
    },
    async requestCode(purpose) {
      this.loading = true;
      const res = await this.callApi('requestCode', { purpose });
      this.loading = false;
      if (!res || !res.success) return this.notify(res && res.error || 'خطأ', 'error');
      if (purpose === 'close') { this.closeW.code = res.code; this.closeW.input = ''; }
      else { this.restoreW.code = res.code; this.restoreW.input = ''; }
    },
    async runClose() {
      this.loading = true; this.loadingText = 'جاري إقفال الفترة...';
      // رأس المال المتوقع في تاريخ الإقفال يبقى بداية مراجعة رأس المال بعد الإقفال
      const equityBase = this.closeEquityBase(this.dateKey(this.cutoffEnd));
      const res = await this.callApi('closePeriod', { cutoff: this.cutoffEnd.toISOString(), code: this.closeW.input.trim(), backupHash: this.closeW.hash, equityBase });
      this.loading = false; this.loadingText = '';
      if (!res || !res.success) {
        this.notify(res && res.error || 'فشل الإقفال', 'error');
        if (res && /اطلب/.test(res.error || '')) this.closeW.code = '';
        return;
      }
      this.closeW.result = res.summary;
      await this.fetchData();
    },

    /* ---------- الاسترجاع ---------- */
    openRestore() { this.restoreW = { show: true, backup: null, counts: [], error: '', code: '', input: '' }; },
    async loadRestoreFile(ev) {
      const file = ev.target.files[0]; if (!file) return;
      this.restoreW.error = ''; this.restoreW.backup = null; this.restoreW.code = '';
      try {
        const b = JSON.parse(await file.text());
        if (b.app !== 'scrap-warehouse' || !b.sheets) throw new Error();
        this.restoreW.backup = b;
        this.restoreW.counts = Object.keys(b.sheets).filter(n => b.sheets[n].rows.length).map(n => [SHEET_LABELS[n] || n, b.sheets[n].rows.length]);
      } catch (e) { this.restoreW.error = 'الملف غير صالح. اختر ملف الاسترجاع (.json) الخاص بالنسخة الاحتياطية.'; }
      ev.target.value = '';
    },
    async runRestore() {
      this.loading = true; this.loadingText = 'جاري استرجاع البيانات...';
      const res = await this.callApi('restoreAll', { code: this.restoreW.input.trim(), backup: this.restoreW.backup });
      this.loading = false; this.loadingText = '';
      if (!res || !res.success) {
        this.notify(res && res.error || 'فشل الاسترجاع', 'error');
        if (res && /اطلب/.test(res.error || '')) this.restoreW.code = '';
        return;
      }
      this.restoreW.show = false;
      this.notify('تم استرجاع النسخة بنجاح');
      await this.fetchData();
      this.refreshSnaps();
    },
}));
