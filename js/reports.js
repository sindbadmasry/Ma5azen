window.KhordaParts.push(() => ({
    /* ---------- الرسوم البيانية (SVG) ---------- */
    /* ---------- التقارير ---------- */
    get dailySeries() {
      const inv = this.invoices.filter(i => this.inRange(i.Date) && this.inWh(this.txWh(i)));
      const keys = inv.map(i => this.dateKey(i.Date)).filter(Boolean).sort();
      const from = this.filter.from || keys[0], to = this.filter.to || keys[keys.length - 1];
      const empty = { labels: [], monthly: false, series: [{ name: 'المبيعات', values: [] }, { name: 'المشتريات', values: [] }] };
      if (!from || !to || from > to) return empty;
      const d0 = new Date(from + 'T12:00:00'), d1 = new Date(to + 'T12:00:00');
      const monthly = (d1 - d0) / 864e5 > 62;
      const labels = [], idx = {};
      if (monthly) {
        const c = new Date(d0.getFullYear(), d0.getMonth(), 1);
        while (c <= d1) { const k = c.getFullYear() + '-' + this.pad(c.getMonth() + 1); idx[k] = labels.length; labels.push(k); c.setMonth(c.getMonth() + 1); }
      } else {
        const c = new Date(d0);
        while (c <= d1) { const k = this.dateKey(c); idx[k] = labels.length; labels.push(k); c.setDate(c.getDate() + 1); }
      }
      const sales = labels.map(() => 0), buys = labels.map(() => 0);
      inv.forEach(i => { const k = monthly ? this.dateKey(i.Date).slice(0, 7) : this.dateKey(i.Date); const j = idx[k]; if (j === undefined) return; if (i.Type === 'بيع') sales[j] += i.Total; else buys[j] += i.Total; });
      return { labels, monthly, series: [{ name: 'المبيعات', values: sales.map(v => this.round(v)) }, { name: 'المشتريات', values: buys.map(v => this.round(v)) }] };
    },
    get profitByMaterial() {
      const map = {};
      this.transactions.filter(t => t.Type === 'بيع' && this.inRange(t.Date) && this.inWh(this.txWh(t))).forEach(t => {
        const r = map[t.Material_Name] || (map[t.Material_Name] = { name: t.Material_Name, unit: this.unitOf(t.Material_ID), profit: 0, qty: 0 });
        r.profit += this.num(t.Total) - this.num(t.Cost_Total); r.qty += this.num(t.Qty);
      });
      const list = Object.values(map).sort((a, b) => b.profit - a.profit);
      const top = Math.max(1, ...list.map(r => Math.abs(r.profit)));
      return list.map(r => ({ ...r, profit: this.round(r.profit), pct: Math.max(2, Math.abs(r.profit) / top * 100) }));
    },
    get whReport() {
      const rows = {};
      const row = id => rows[id] || (rows[id] = { name: id ? this.whName(id) : 'عام (غير مرتبط بمخزن)', sales: 0, gross: 0, expenses: 0, salaries: 0, waste: 0 });
      this.warehouses.forEach(w => row(w.ID));
      this.transactions.filter(t => t.Type === 'بيع' && this.inRange(t.Date)).forEach(t => { const r = row(this.txWh(t)); r.sales += this.num(t.Total); r.gross += this.num(t.Total) - this.num(t.Cost_Total); });
      this.invoices.filter(i => i.Return_Of && i.Type === 'شراء' && this.inRange(i.Date)).forEach(i => { row(this.txWh(i)).waste += i.Total - i.Cost; });
      (this.data.Expenses || []).filter(e => this.inRange(e.Date)).forEach(e => { row(e.Warehouse_ID || '').expenses += this.plExp(e); });
      (this.data.WorkerTx || []).filter(t => this.inRange(t.Date)).forEach(t => { row(t.Warehouse_ID || '').salaries += this.salaryCost(t); });
      (this.data.StockMoves || []).filter(m => this.inRange(m.Date)).forEach(m => { row(m.Type === 'نقل' ? m.To_Warehouse : m.From_Warehouse).waste += this.num(m.Cost_Value); });
      return Object.entries(rows).filter(([id, r]) => id || r.expenses || r.salaries).map(([id, r]) => ({ id, ...r, net: this.round(r.gross - r.expenses - r.salaries - r.waste) }));
    },
    /* أعمار الديون: المدفوعات تُخصم من أقدم الفواتير أولاً */
    get aging() { return memo('aging:' + this.today(), this.data, () => this.agingCalc()); },
    agingCalc() {
      const now = new Date();
      return this.allParties.filter(p => p.balance > 0.001).map(p => {
        const debits = [];
        let credit = 0;
        this.partyRows(p.Name).forEach(r => { if (r.a) debits.push({ date: r.opening ? '2000-01-01' : r.date, amt: r.a }); if (r.b) credit += r.b; });
        debits.sort((a, b) => new Date(a.date) - new Date(b.date));
        const b = [0, 0, 0, 0];
        debits.forEach(d => {
          const used = Math.min(credit, d.amt); credit -= used;
          const left = d.amt - used;
          if (left > 0.001) { const days = (now - new Date(d.date)) / 864e5; b[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] += left; }
        });
        return { name: p.Name, b: b.map(v => this.round(v)), total: this.round(b.reduce((s, v) => s + v, 0)) };
      }).filter(r => r.total > 0.001).sort((a, b) => b.b[3] - a.b[3] || b.total - a.total);
    },
    printAging(rows) {
      const R = rows || this.aging, T = this.agingTot(R);
      this.printHtml('أعمار الديون', this.docHtml({
        title: 'أعمار الديون المستحقة لنا', info: [['حتى', this.today()], ['عدد العملاء', R.length]],
        tables: [{ head: ['العميل', 'حتى 30 يوم', '31-60', '61-90', 'أكثر من 90', 'الإجمالي'], cls: ['r', 'n', 'n', 'n', 'n', 'n'], rows: R.map(r => [r.name].concat(r.b.map(v => v || '—'), { html: '<b>' + this.fmt(r.total) + '</b>' })).concat([{ k: 't', c: ['الإجمالي'].concat(T) }]) }]
      }));
    },

    /* ---------- سجل التعديلات ---------- */
    openAudit() { this.openRep('auditlog'); return this.loadAudit(); },
    printAudit(rows) {
      this.printHtml('سجل التعديلات والحذف', this.docHtml({
        title: 'سجل التعديلات والحذف', info: [['عدد السجلات', rows.length], ['حتى', this.today()]],
        tables: [{ none: 'لا توجد سجلات', head: ['التاريخ', 'المستخدم', 'العملية', 'السجل', 'التفاصيل'], cls: ['r', 'r', 'r', 'r', 'r'],
          rows: rows.map(r => [this.fmtDate(r.Date, true), r.User, r.Action, SHEET_AR[r.Sheet] || r.Sheet, this.docLines(this.auditLines(r))]) }]
      }));
    },
    exportAudit(list) {
      const rows = list.map(r => [this.fmtDate(r.Date, true), r.User, r.Action, SHEET_AR[r.Sheet] || r.Sheet, this.auditLines(r).join(' / ')]);
      return rows.length ? this.exportExcel('audit', [{ name: 'سجل التعديلات', head: ['التاريخ', 'المستخدم', 'العملية', 'السجل', 'التفاصيل'], rows }], 'سجل التعديلات والحذف') : this.notify('لا توجد سجلات للتصدير', 'error');
    },
    /* وصف سجل واحد (أو سطور عملية كاملة) بجملة مفهومة */
    auditDesc(sheet, x) {
      if (!x) return '';
      const plain = h => { const d = document.createElement('textarea'); d.innerHTML = String(h).replace(/<[^>]*>/g, ''); return d.value; }, L = Array.isArray(x) ? x : null, f = L ? L[0] || {} : x;
      const mats = a => a.map(l => l.Material_Name + ' ' + this.qtyT(l.Qty, this.unitOf(l.Material_ID))).join('، ');
      if (sheet === 'Transactions') { const a = L || [x], sum = k => this.fmt(a.reduce((s, l) => s + this.num(l[k]), 0)); return (f.Return_Of ? 'مرتجع ' : 'فاتورة ') + (f.Type || '') + ' - ' + (f.Party || '') + ': ' + mats(a) + ' = ' + sum('Total') + ' (مدفوع ' + sum('Paid') + ')'; }
      if (L && f.Material_ID && !f.Partner_ID) return (REV_SHEET[sheet] || SHEET_AR[sheet] || '') + (f.Source_Name ? ' من ' + f.Source_Name : '') + ': ' + mats(L);
      if (L) return L.map(l => this.auditDesc(sheet, l)).join(' / ');
      if (sheet === 'StockMoves' && x.Type) return plain(this.revMoveText(x));
      if (['Payments', 'Expenses', 'Advances', 'CashTransfers', 'PartyTransfers', 'WorkerTx', 'Settlements', 'PartnerTx', 'CashCounts', 'WriteOffs', 'AssetTx'].includes(sheet) && x.Date) return plain(this.revText(sheet, x));
      if (sheet === 'Users') return [x.Username, x.Role && this.roleName(x.Role)].filter(Boolean).join(' - ');
      return ['Type', 'Kind', 'Name', 'Party', 'Holder', 'Plate', 'Number', 'Bank', 'Material_Name', 'Category', 'Description', 'Amount', 'Price', 'Status'].filter(k => x[k] !== undefined && x[k] !== '')
        .map(k => ['Amount', 'Price'].includes(k) ? this.fmt(x[k]) + ' ج' : x[k]).filter((v, i, a) => a.indexOf(v) === i).join(' - ');
    },
    auditLines(r) {
      const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } }, o = parse(r.Old), n = parse(r.New), O = o || {}, N = n || {}, g = v => this.fmt(v) + ' ج', day = v => this.fmtDate(v);
      const name = (sheet, id) => { const x = (this.data[sheet] || []).find(z => String(z.ID) === String(id)); return x ? x.Name || '' : ''; }, only = a => a.filter(Boolean);
      switch (r.Action) {
        case 'حذف': return only(['المحذوف: ' + this.auditDesc(r.Sheet, o), r.Record_ID && 'رقم السجل: ' + r.Record_ID]);
        case 'تعديل': {
          if (Array.isArray(o) || Array.isArray(n)) return ['قبل: ' + this.auditDesc(r.Sheet, o), 'بعد: ' + this.auditDesc(r.Sheet, n)];
          const skip = ['Edited_By', 'Edited_At', 'User', 'ID', '_row'], keys = [...new Set([...Object.keys(O), ...Object.keys(N)])].filter(k => !skip.includes(k) && String(O[k] ?? '') !== String(N[k] ?? ''));
          const val = (k, v) => k === 'Date' && v ? this.fmtDate(v, true) : this.aprVal(k, v), who = O.Name || O.Party || O.Holder || O.Category || name(r.Sheet, r.Record_ID);
          return keys.length ? only([who]).concat(keys.slice(0, 8).map(k => (FIELD_AR[k] || REV_LABELS[k] || k) + ': ' + val(k, O[k]) + ' ← ' + val(k, N[k]))) : ['بدون تغيير في القيم'];
        }
        case 'موافقة': return only([N.Summary, N.User && 'طلب: ' + N.User]);
        case 'تصفية': return only([this.auditDesc('Settlements', n), N.Notes]);
        case 'تحويل لفرز': return [this.auditDesc('StockMoves', o)];
        case 'بيع أصل': case 'تكهين أصل': return only([name('Assets', r.Record_ID), [N.date && day(N.date), N.price && 'السعر ' + g(N.price)].filter(Boolean).join(' · ')]);
        case 'إلغاء بيع أصل': return only([name('Assets', r.Record_ID), [O.Disposal_Date && 'كان يوم ' + day(O.Disposal_Date), O.Disposal_Price && 'بسعر ' + g(O.Disposal_Price)].filter(Boolean).join(' · ')]);
        case 'اعتماد رأس المال': return ['حقوق الملكية يوم ' + day(N.date) + ': ' + g(N.value)];
        case 'تعديل رصيد افتتاحي': return only([name(r.Sheet, r.Record_ID), 'الرصيد الافتتاحي: ' + this.fmt(O.Opening_Balance) + ' ← ' + this.fmt(N.Opening_Balance)]);
        case 'بضاعة أول المدة': return only([name('Warehouses', r.Record_ID) + ' بقيمة ' + g(N.value)].concat((N.items || []).slice(0, 8).map(i => i.Material_Name + ': ' + this.fmt(i.Qty) + ' × ' + this.fmt(i.Cost)), (N.items || []).length > 8 && 'و ' + (N.items.length - 8) + ' صنف كمان'));
        case 'حذف بضاعة أول المدة': return only([name('Warehouses', r.Record_ID), O.Material_Name + ': ' + this.fmt(O.Qty) + ' × ' + this.fmt(O.Cost)]);
        case 'استرجاع نسخة': return ['نسخة ' + (N.exported_at ? this.fmtDate(N.exported_at, true) : 'احتياطية')];
        case 'توزيع أرباح': return ['من ' + day(N.from) + ' إلى ' + day(N.to) + ' · صافي الربح ' + g(N.profit)];
        case 'إقفال فترة': return only(['لحد ' + day(N.cutoff), N.records && this.fmt(Object.values(N.records).reduce((t, v) => t + this.num(v), 0)) + ' سجل اتلخص']);
        case 'إعادة حساب التكلفة': return [(N.items || []).length + ' صنف اتراجعت تكلفته'].concat((N.items || []).slice(0, 8).map(i => i.name + ': ' + this.fmt(i.from) + ' ← ' + this.fmt(i.to)));
      }
      return only([this.auditDesc(r.Sheet, n || o) || name(r.Sheet, r.Record_ID)]);
    }
}));
