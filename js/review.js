/* المراجعة (للمدير والمراقب): أرقام سريعة، تنبيهات محتاجة انتباه، وكل عملية جديدة أو تعديل أو حذف من آخر مراجعة.
 * حالة المراجعة محفوظة في الإعدادات (تتزامن بين أجهزة المدير):
 *   Review_At   : كل اللي اتعمل قبل الوقت ده اتراجع
 *   Review_OK   : عمليات اتعلّم عليها «تمام» بعد Review_At
 *   Review_Hide : تنبيهات اتقفلت بـ «تجاهل» */
const REV_LABELS = {
  Date: 'التاريخ', Party: 'الاسم', Type: 'النوع', Amount: 'المبلغ', Total: 'الإجمالي', Paid: 'المدفوع', Qty: 'الكمية', Unit_Price: 'السعر', Material_Name: 'الصنف',
  Warehouse_ID: 'المخزن', From_Warehouse: 'من مخزن', To_Warehouse: 'إلى مخزن', Qty_Sent: 'المرسل', Qty_Received: 'المستلم', Waste_Qty: 'الهالك',
  Cashbox_ID: 'الخزنة', Advance_Holder: 'السلفة', Partner_ID: 'الشريك', Holder: 'المحاسب', Category: 'التصنيف', Description: 'البيان', Notes: 'ملاحظات',
  Worker_ID: 'العامل', Period: 'الفترة', Days: 'الأيام', Gross: 'المستحق', From_Cashbox: 'من خزنة', To_Cashbox: 'إلى خزنة', From_Party: 'من حساب', To_Party: 'إلى حساب',
  Pack_Name: 'العبوة', Truck_No: 'العربية', Driver: 'السواق', Credit: 'آجل', Name: 'الاسم', Unit: 'الوحدة', Buy_Price: 'سعر الشراء', Sell_Price: 'سعر البيع',
  Opening_Balance: 'الرصيد الافتتاحي', Status: 'الحالة', Price: 'السعر', Value: 'القيمة', Source_Name: 'الخلطة', Kind: 'النوع', Phone: 'التليفون', Actual: 'الفعلي', Book: 'الدفتري',
  Rate: 'السعر', Job: 'الوظيفة', Pay_Type: 'نظام القبض', Active: 'شغال', Min_Stock: 'حد الطلب', Share: 'النسبة', Location: 'المكان', Cost: 'التكلفة', Salvage: 'قيمة الخردة'
};
const REV_SKIP = ['ID', 'User', 'Edited_By', 'Edited_At', 'Cost_Total', 'Cost_Value', 'Invoice_ID', 'Material_ID', 'Batch_ID', 'Ref_ID', 'Gain', 'Early_Gain', 'Settle_ID', 'Photos',
  'Avg_Cost', 'Stock', 'Created_At', 'Packages', '_row', 'Source_ID', 'Pack_Factor', 'Pack_Qty', 'Password_Hash', 'In_Cost', 'Rate_Mode', 'Asset_ID'];
const REV_NUM = ['Amount', 'Total', 'Paid', 'Qty', 'Unit_Price', 'Qty_Sent', 'Qty_Received', 'Waste_Qty', 'Gross', 'Days', 'Opening_Balance', 'Buy_Price', 'Sell_Price', 'Price', 'Value', 'Actual', 'Book', 'Rate', 'Cost', 'Salvage', 'Min_Stock', 'Share', 'Tare'];
const REV_SHEET = { Holds: 'فاتورة تحت المعاينة', Transactions: 'فاتورة', StockMoves: 'حركة مخزن', Payments: 'سند', Expenses: 'مصروف', Advances: 'سلفة', CashTransfers: 'تحويل نقدية', PartyTransfers: 'تحويل بين حسابين',
  WorkerTx: 'حركة عامل', Extracts: 'استخلاص', Settlements: 'تصفية فرز', PartnerTx: 'حركة شريك', CashCounts: 'جرد خزنة', WriteOffs: 'شطب / خصم', AssetTx: 'أصل ثابت', Assets: 'أصل ثابت',
  Materials: 'الصنف', Parties: 'الحساب', Workers: 'العامل', Warehouses: 'المخزن', Cashboxes: 'الخزنة', Partners: 'الشريك', Users: 'المستخدم', Attendance: 'الحضور', Sorts: 'فرز قديم', Cheques: 'شيك', Vehicles: 'العربية' };
const REV_CACHE = new Map();
let REV_AUDIT_FOR = null, REV_PENDING = 0, REV_CHAIN = Promise.resolve();
function revMemo(key, deps, fn) {
  const raw = deps.map(d => (d && typeof d === 'object' && window.Alpine && Alpine.raw) ? Alpine.raw(d) : d);
  const c = REV_CACHE.get(key);
  if (c && c.deps.length === raw.length && c.deps.every((d, i) => d === raw[i])) return c.val;
  const val = fn();
  REV_CACHE.set(key, { deps: raw, val });
  return val;
}

window.KhordaParts.push(() => ({
    revAudit: [], revAuditBusy: false, revQuietOpen: false, revLimit: 25, revAlertsOpen: false,

    /* ---------- حالة المراجعة ---------- */
    revJson(key, def) { try { const v = JSON.parse(this.setting(key, '') || 'null'); return Array.isArray(v) ? v : def; } catch (e) { return def; } },
    get reviewAtSet() { return !!this.setting('Review_At', ''); },
    /* أول مرة: آخر 7 أيام */
    /* لسه مفيش مراجعة = آخر 7 أيام. بالدقيقة مش باللحظة، عشان الكارت مايتحسبش من الأول مع كل قراءة */
    get reviewAt() { const t = new Date(this.setting('Review_At', '') || NaN).getTime(); return isNaN(t) ? Math.floor(Date.now() / 60000) * 60000 - 7 * 86400000 : t; },
    get reviewOkSet() { return new Set(this.revJson('Review_OK', [])); },
    get reviewHideSet() { return new Set(this.revJson('Review_Hide', [])); },
    /* حفظ فوري على الشاشة ثم على السيرفر بالترتيب (من غير شاشة التحميل) */
    revPut(key, value) {
      const rows = this.data.Settings || (this.data.Settings = []);
      const r = rows.find(x => x.Key === key);
      if (r) r.Value = value; else rows.push({ Key: key, Value: value });
      REV_PENDING++;
      REV_CHAIN = REV_CHAIN.then(async () => {
        const res = await this.callApi('saveSetting', { key, value }, null, { withData: true });
        REV_PENDING--;
        if (!res || !res.success) { this.notify((res && res.error) || 'تعذر حفظ المراجعة', 'error'); if (!REV_PENDING) this.fetchData(); return; }
        if (!REV_PENDING && res.data) this.applyData(res.data);
      });
      return REV_CHAIN;
    },
    /* علامة «تمام» مربوطة بآخر تعديل: لو العملية اتعدلت تاني بعدها ترجع تظهر */
    revOkKey(it) { return it.key + '@' + it.last; },
    revOk(it) {
      if (!this.isAdmin) return;
      const k = this.revOkKey(it), since = this.reviewAt, live = new Set(this.revFeed.list.map(i => this.revOkKey(i)));
      const list = this.revJson('Review_OK', []).filter(x => x !== k && live.has(x));
      list.push(k);
      return this.revPut('Review_OK', JSON.stringify(list.slice(-400)));
    },
    /* «راجعت الكل»: الحد = وقت آخر حركة معروضة (مش الساعة دلوقتي) عشان أي حاجة تتسجل في نفس اللحظة تفضل ظاهرة */
    revOkAll() {
      if (!this.isAdmin || !this.revFeed.list.length) return;
      const t = Math.max(...this.revFeed.list.map(i => i.last));
      this.revPut('Review_At', new Date(t).toISOString());
      return this.revPut('Review_OK', JSON.stringify(this.revFeed.list.filter(i => i.last >= t).map(i => this.revOkKey(i))));
    },
    revHide(a) {
      if (!this.isAdmin) return;
      const list = this.revJson('Review_Hide', []).filter(k => k !== a.key);
      list.push(a.key);
      return this.revPut('Review_Hide', JSON.stringify(list.slice(-300)));
    },

    /* ---------- سجل التعديلات (يتحمّل مرة لكل نسخة بيانات) ---------- */
    async revEnsureAudit() {
      if (!this.seeAll || !this.isLoggedIn) return;
      const raw = window.Alpine && Alpine.raw ? Alpine.raw(this.data) : this.data;
      if (REV_AUDIT_FOR === raw || this.revAuditBusy) return;
      this.revAuditBusy = true;
      try {
        const res = await this.callApi('getAudit', { limit: 600 });
        if (res && res.success) { this.revAudit = res.rows || []; REV_AUDIT_FOR = raw; }
      } finally { this.revAuditBusy = false; }
      const now = window.Alpine && Alpine.raw ? Alpine.raw(this.data) : this.data;
      if (now !== raw) this.revEnsureAudit();
    },

    /* ---------- أدوات العرض ---------- */
    idTime(id) {
      const m = /-(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})-/.exec(String(id || ''));
      return m ? Date.UTC(2000 + +m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : 0;
    },
    fmtM(v) {
      const n = this.num(v), a = Math.abs(n);
      if (a >= 1e6) return (n < 0 ? '−' : '') + String(Math.round(a / 1e4) / 100) + ' مليون';
      return (n < 0 ? '−' : '') + this.fmt(Math.round(a));
    },
    forName(n) { n = String(n || '').trim(); return n.startsWith('ال') ? 'لل' + n.slice(2) : 'لـ' + n; },
    revWhen(ts) {
      if (!ts) return '';
      const d = new Date(ts), k = this.dateKey(d), n = this.daysAgo(k);
      let h = d.getHours(); const am = h < 12; h = h % 12 || 12;
      return (n === 0 || n === 1 ? this.relDay(k) : this.dayLabel(k)) + ' ' + h + ':' + this.pad(d.getMinutes()) + (am ? ' ص' : ' م');
    },
    revInitials(u) { u = String(u || '?').trim(); return /[؀-ۿ]/.test(u[0]) ? u.slice(0, 2) : u[0].toUpperCase(); },
    revPeriod(p) {
      const m = /^(\d{4})-(\d{2})$/.exec(String(p || ''));
      if (!m) return this.periodLabel(p);
      return AR_MONTHS[+m[2] - 1] + (m[1] === this.today().slice(0, 4) ? '' : ' ' + m[1]);
    },
    revQty(matId, q) { const m = this.materialById(matId); return this.qtyNice(m, this.num(q)) + (m ? ' ' + m.Name : ''); },

    /* ---------- وصف كل عملية بجملة ---------- */
    revInvText(i) {
      if (i.Return_Of) { const z = this.posInv(i), h = s => this.escape(s); return 'مرتجع ' + i.Type + ' <b>' + h(this.invSummary(z)) + '</b> ' + (i.Type === 'شراء' ? 'لـ ' : 'من ') + '<b>' + h(i.Party) + '</b> — <b>' + this.fmt(z.Total) + ' ج</b>'; }
      const e = s => this.escape(s), b = s => '<b>' + e(s) + '</b>', buy = i.Type === 'شراء';
      const what = i.lines.length === 1 ? b(this.revQty(i.lines[0].Material_ID, i.lines[0].Qty)) : b(i.lines.length + ' أصناف');
      return (buy ? 'شراء ' : 'بيع ') + what + (buy ? ' من ' + b(i.Party) + ' ← ' : ' ' + e(this.forName(i.Party)) + ' من ') + e(this.whName(this.txWh(i)))
        + ' — <b class="' + (i.Total === 0 ? 'text-rose-600' : '') + '">' + this.fmt(i.Total) + ' ج</b>' + (i.Total - i.Paid > 0.5 ? ' <span class="rv-dim">(آجل ' + this.fmt(this.round(i.Total - i.Paid)) + ')</span>' : '');
    },
    revMoveText(m) {
      const e = s => this.escape(s), q = (v) => '<b>' + e(this.revQty(m.Material_ID, v)) + '</b>';
      if (m.Type === 'نقل') return 'نقل ' + q(m.Qty_Sent) + ' من ' + e(this.whName(m.From_Warehouse)) + ' ← ' + e(this.whName(m.To_Warehouse)) + (this.num(m.Waste_Qty) > 0 ? ' — هالك ' + e(this.qtyNice(this.materialById(m.Material_ID), this.num(m.Waste_Qty))) : '');
      if (m.Type === 'هالك') return 'هالك ' + q(m.Waste_Qty) + ' في ' + e(this.whName(m.From_Warehouse));
      if (m.Type === 'إضافة') return 'إضافة مخزون ' + q(m.Qty_Received) + ' في ' + e(this.whName(m.From_Warehouse));
      return 'جرد ' + e(m.Material_Name) + ' في ' + e(this.whName(m.From_Warehouse)) + ': الفعلي ' + q(m.Qty_Received);
    },
    revText(sheet, r) {
      const e = s => this.escape(s), b = s => '<b>' + e(s) + '</b>', amt = v => '<b>' + this.fmt(v) + ' ج</b>';
      const src = x => this.srcName(x.Partner_ID ? 'PRT:' + x.Partner_ID : x.Advance_Holder ? 'ADV:' + x.Advance_Holder : 'CB:' + (x.Cashbox_ID || ''));
      switch (sheet) {
        case 'Payments': return (r.Type === 'قبض' ? 'سند قبض من ' : 'سند صرف ') + (r.Type === 'قبض' ? b(r.Party) : e(this.forName(r.Party))) + ' ' + amt(r.Amount) + (r.Type === 'قبض' ? ' في ' : ' من ') + e(src(r));
        case 'Expenses': return 'مصروف ' + b(r.Category || r.Description) + (r.Description && r.Description !== r.Category ? ' (' + e(r.Description) + ')' : '') + ' ' + amt(r.Amount) + (r.Credit === 'نعم' ? ' آجل على ' + e(r.Party) : ' من ' + e(src(r)));
        case 'Advances': return (r.Type === 'صرف' ? 'صرف سلفة ' + e(this.forName(r.Holder)) : 'رد سلفة من ' + e(r.Holder)) + ' ' + amt(r.Amount) + ' (' + e(this.cbName(r.Cashbox_ID)) + ')';
        case 'CashTransfers': return 'تحويل ' + amt(r.Amount) + ' من ' + e(this.cbName(r.From_Cashbox)) + ' ← ' + e(this.cbName(r.To_Cashbox));
        case 'PartyTransfers': return 'تحويل ' + amt(r.Amount) + ' من حساب ' + b(r.From_Party) + ' لحساب ' + b(r.To_Party);
        case 'WorkerTx': return r.Type === 'راتب' ? 'راتب ' + e(this.revPeriod(r.Period)) + ' ' + e(this.forName(this.workerName(r.Worker_ID))) + ' — صُرف ' + amt(r.Amount) + ' من ' + this.fmt(r.Gross)
                                               : r.Type + ' ' + e(this.forName(this.workerName(r.Worker_ID))) + ' ' + amt(r.Amount);
        case 'Settlements': return 'تصفية ' + b(this.revQty(r.Source_ID, r.Qty)) + ' — طلع منها ' + this.qtyT(r.Out_Qty, this.unitOf(r.Source_ID)) + ' · ' + (this.num(r.Gain) >= 0 ? 'مكسب ' : 'خسارة ') + amt(Math.abs(this.num(r.Gain)));
        case 'PartnerTx': return e(this.partnerName(r.Partner_ID)) + ': ' + e(this.ptxTitle(r)) + (r.Type !== 'بضاعة' ? ' ' + amt(Math.abs(this.num(r.Amount))) : '');
        case 'CashCounts': return 'جرد ' + e(this.cbName(r.Cashbox_ID)) + ': ' + b(r.Type) + ' ' + amt(r.Amount);
        case 'WriteOffs': return b(r.Type) + ' ' + e(this.forName(r.Party)) + ' ' + amt(r.Amount);
        case 'AssetTx': return (r.Type === 'شراء' ? 'شراء أصل ' : 'بيع أصل ') + b(r.Asset_Name) + ' ' + amt(r.Amount);
      }
      return e(REV_SHEET[sheet] || sheet);
    },
    revExtractText(x) {
      const e = s => this.escape(s);
      return 'استخلاص من ' + '<b>' + e(x.Source_Name) + '</b>: ' + e(x.lines.map(l => this.revQty(l.Material_ID, l.Qty)).join('، ')) + ' — <b>' + this.fmt(this.round(x.value)) + ' ج</b>';
    },
    /* شارات تنبيه على العملية نفسها */
    get revMedian() {
      return memo('revMedian', this.data.Transactions, () => {
        const g = {}, out = {};
        this.transactions.forEach(t => {
          if (t.Return_Of) return;
          const f = t.Pack_Name ? (this.num(t.Pack_Factor) || 1) : 1, p = this.num(t.Unit_Price) / f;
          if (p > 0) (g[t.Type + '|' + t.Material_ID] = g[t.Type + '|' + t.Material_ID] || []).push(p);
        });
        Object.keys(g).forEach(k => { const a = g[k].sort((x, y) => x - y); if (a.length >= 3) out[k] = a[Math.floor(a.length / 2)]; });
        return out;
      });
    },
    revOdd(t) {
      const med = this.revMedian[t.Type + '|' + t.Material_ID], f = t.Pack_Name ? (this.num(t.Pack_Factor) || 1) : 1, p = this.num(t.Unit_Price) / f;
      return med && p > 0 && (p / med >= 50 || p / med <= 1 / 50) ? med : 0;
    },
    revInvFlags(i, at) {
      if (i.Return_Of) return [{ t: 'مرتجع', c: 'a' }].concat(this.revDateFlags(i.Date, at));
      const fl = [], sale = i.Type === 'بيع';
      if (i.lines.some(l => this.num(l.Unit_Price) === 0)) fl.push({ t: 'سعر صفر', c: 'r' });
      if (i.lines.some(l => this.revOdd(l))) fl.push({ t: 'سعر غريب', c: 'r' });
      if (sale && i.Total > 0 && i.Cost - i.Total > Math.max(500, i.Cost * 0.1)) fl.push({ t: 'تحت التكلفة', c: 'a' });
      if (this.warehouses.some(w => String(w.Name).trim() === String(i.Party).trim())) fl.push({ t: 'الاسم زي مخزن', c: 'a' });
      return fl.concat(this.revDateFlags(i.Date, at));
    },
    revDateFlags(date, at) {
      const k = this.dateKey(date), made = at ? this.dateKey(new Date(at)) : '';
      if (!k || !made) return [];
      if (k > made) return [{ t: 'بتاريخ ' + this.shortDay(date) + ' — بعد يوم التسجيل', c: 'r' }];
      const gap = Math.round((new Date(made + 'T12:00:00') - new Date(k + 'T12:00:00')) / 86400000);
      return gap > 3 ? [{ t: 'بتاريخ ' + this.shortDay(date) + ' — قبل التسجيل بـ ' + gap + ' يوم', c: 'a' }] : [];
    },

    /* ---------- كل العمليات الحالية (مرة لكل نسخة بيانات) ---------- */
    get revRecords() {
      return memo('revRecords', this.data, () => {
        const out = [], d = this.data;
        const add = (sheet, id, rec, ref, text, flags, amt) => {
          const at = this.idTime(id) || new Date(rec.Date).getTime() || 0;
          out.push({ key: sheet + ':' + id, sheet, id, rec, ref, text, at, user: rec.User || '', amt: amt || 0, flags: (flags || []).concat(sheet === 'Transactions' ? [] : this.revDateFlags(rec.Date, at)) });
        };
        this.invoices.forEach(i => { const at = this.idTime(i.ID); add('Transactions', i.ID, i, { type: 'inv', rec: i }, this.revInvText(i), this.revInvFlags(i, at), i.Total); });
        (d.StockMoves || []).forEach(m => add('StockMoves', m.ID, m, { type: 'move', rec: m }, this.revMoveText(m)));
        (d.Payments || []).forEach(r => add('Payments', r.ID, r, { type: 'pay', rec: r }, this.revText('Payments', r), [], r.Amount));
        (d.Expenses || []).filter(r => !r.Ref_ID).forEach(r => add('Expenses', r.ID, r, { type: 'exp', rec: r }, this.revText('Expenses', r), [], r.Amount));
        (d.Advances || []).filter(r => r.Type !== 'افتتاحي').forEach(r => add('Advances', r.ID, r, { type: 'adv', rec: r }, this.revText('Advances', r), [], r.Amount));
        (d.CashTransfers || []).forEach(r => add('CashTransfers', r.ID, r, { type: 'ct', rec: r }, this.revText('CashTransfers', r), [], r.Amount));
        (d.PartyTransfers || []).forEach(r => add('PartyTransfers', r.ID, r, { type: 'pt', rec: r }, this.revText('PartyTransfers', r), [], r.Amount));
        (d.WorkerTx || []).forEach(r => add('WorkerTx', r.ID, r, { type: 'wtx', rec: r }, this.revText('WorkerTx', r), [], r.Amount));
        (this.extractBatches || []).forEach(x => add('Extracts', x.ID, x, x.Settle_ID ? null : { type: 'ex', rec: x }, this.revExtractText(x), [], x.value));
        (d.Settlements || []).forEach(r => add('Settlements', r.ID, r, null, this.revText('Settlements', r)));
        const ptx = {};
        (d.PartnerTx || []).forEach(r => { if (r.Type === 'أرباح') { if (!ptx[r.Batch_ID]) { ptx[r.Batch_ID] = 1; add('PartnerTx', r.Batch_ID || r.ID, r, null, 'توزيع أرباح (' + this.escape(this.dateKey(r.Period_From)) + ' إلى ' + this.escape(this.dateKey(r.Period_To)) + ')'); } } else add('PartnerTx', r.ID, r, { type: 'ptx', rec: r }, this.revText('PartnerTx', r), [], r.Amount); });
        (d.CashCounts || []).forEach(r => add('CashCounts', r.ID, r, { type: 'cc', rec: r }, this.revText('CashCounts', r), [], r.Amount));
        (d.WriteOffs || []).forEach(r => add('WriteOffs', r.ID, r, { type: 'wo', rec: r }, this.revText('WriteOffs', r), [], r.Amount));
        (d.AssetTx || []).forEach(r => add('AssetTx', r.ID, r, { type: 'fat', rec: r }, this.revText('AssetTx', r), [], r.Amount));
        return out;
      });
    },

    /* ---------- الفرق بين قبل وبعد ---------- */
    revVal(k, v) {
      if (v === undefined || v === null || v === '') return '—';
      if (k === 'Date') return this.shortDay(String(v).length === 10 ? v + 'T12:00:00' : v);
      if (['Warehouse_ID', 'From_Warehouse', 'To_Warehouse'].includes(k)) return this.whName(v);
      if (['Cashbox_ID', 'From_Cashbox', 'To_Cashbox'].includes(k)) return this.cbName(v);
      if (k === 'Worker_ID') return this.workerName(v) || String(v);
      if (k === 'Partner_ID') return this.partnerName(v);
      if (k === 'Period') return this.revPeriod(v);
      if (REV_NUM.includes(k)) return this.fmt(v);
      return String(v);
    },
    revRecDiff(o, n) {
      o = o || {}; n = n || {};
      const out = [];
      [...new Set([...Object.keys(o), ...Object.keys(n)])].filter(k => !REV_SKIP.includes(k)).forEach(k => {
        let x = o[k], y = n[k];
        if (k === 'Date') { x = this.dateKey(x); y = this.dateKey(y); }
        const same = REV_NUM.includes(k) ? Math.abs(this.num(x) - this.num(y)) < 0.0001 : String(x === undefined || x === null ? '' : x).trim() === String(y === undefined || y === null ? '' : y).trim();
        if (!same) out.push({ k: REV_LABELS[k] || k, a: this.revVal(k, x), b: this.revVal(k, y) });
      });
      return out;
    },
    revInvDiff(o, n) {
      o = (Array.isArray(o) ? o : []).slice().sort((a, b) => this.num(String(a.ID).split('-').pop()) - this.num(String(b.ID).split('-').pop()));
      n = (Array.isArray(n) ? n : []).slice().sort((a, b) => this.num(String(a.ID).split('-').pop()) - this.num(String(b.ID).split('-').pop()));
      const sum = (ls, k) => this.round(ls.reduce((s, l) => s + this.num(l[k]), 0));
      const h = ls => { const f = ls[0] || {}; return { Date: this.dateKey(f.Date), Type: f.Type || '', Party: f.Party || '', Wh: f.Warehouse_ID || '', Src: f.Partner_ID ? 'PRT:' + f.Partner_ID : f.Advance_Holder ? 'ADV:' + f.Advance_Holder : 'CB:' + (f.Cashbox_ID || ''), Paid: sum(ls, 'Paid'), Total: sum(ls, 'Total'), Notes: f.Notes || '', Truck: f.Truck_No || '', Driver: f.Driver || '' }; };
      const a = h(o), b = h(n), out = [], sale = (b.Type || a.Type) === 'بيع';
      const push = (k, x, y, f) => { if (String(x) !== String(y)) out.push({ k, a: f ? f(x) : (x === '' ? '—' : x), b: f ? f(y) : (y === '' ? '—' : y) }); };
      push('التاريخ', a.Date, b.Date, v => v ? this.shortDay(v + 'T12:00:00') : '—');
      push('النوع', a.Type, b.Type);
      push(sale ? 'العميل' : 'المورد', a.Party, b.Party);
      push('المخزن', a.Wh, b.Wh, v => this.whName(v));
      const L = Math.max(o.length, n.length);
      for (let i = 0; i < L; i++) {
        const x = o[i], y = n[i], s = L > 1 ? ' ' + (i + 1) : '';
        if (!x || !y) { out.push({ k: 'الصنف' + s, a: x ? x.Material_Name + ' ' + this.qtyT(x.Qty, this.unitOf(x.Material_ID)) : '—', b: y ? y.Material_Name + ' ' + this.qtyT(y.Qty, this.unitOf(y.Material_ID)) : '—' }); continue; }
        push('الصنف' + s, x.Material_Name, y.Material_Name);
        push('الكمية' + s, this.num(x.Qty), this.num(y.Qty), v => this.fmt(v));
        push('السعر' + s, this.txPrice(x), this.txPrice(y), v => this.fmt(v));
      }
      push('الإجمالي', a.Total, b.Total, v => this.fmt(v));
      if (Math.abs(a.Paid - a.Total) > 0.01 || Math.abs(b.Paid - b.Total) > 0.01) push(sale ? 'المحصّل' : 'المدفوع', a.Paid, b.Paid, v => this.fmt(v));
      if (a.Paid > 0 || b.Paid > 0) push(sale ? 'الاستلام في' : 'الدفع من', a.Src, b.Src, v => this.srcName(v));
      push('ملاحظات', a.Notes, b.Notes);
      push('العربية', a.Truck, b.Truck);
      push('السواق', a.Driver, b.Driver);
      return out;
    },
    revDelText(sheet, o) {
      const e = s => this.escape(s);
      if (!o) return 'حذف ' + e(REV_SHEET[sheet] || sheet);
      if (Array.isArray(o)) {
        const f = o[0] || {}, tot = this.round(o.reduce((s, l) => s + this.num(l.Total || l.Value), 0));
        if (sheet === 'Transactions') return 'حذف فاتورة ' + e(f.Type) + ' ' + (f.Type === 'بيع' ? e(this.forName(f.Party)) : 'من ' + e(f.Party)) + ' (' + this.shortDay(f.Date) + ') — ' + e(o.map(l => l.Material_Name + ' ' + this.qtyT(l.Qty, this.unitOf(l.Material_ID))).join('، ')) + ' — <b>' + this.fmt(tot) + ' ج</b>';
        return 'حذف ' + e(REV_SHEET[sheet] || sheet) + ' (' + this.shortDay(f.Date) + ') — ' + e(o.map(l => (l.Material_Name || '') + ' ' + this.qtyT(l.Qty, this.unitOf(l.Material_ID))).join('، '));
      }
      if (sheet === 'StockMoves') return 'حذف ' + this.revMoveText(o);
      if (['Materials', 'Parties', 'Workers', 'Warehouses', 'Cashboxes', 'Partners', 'Assets'].includes(sheet)) return 'حذف ' + e(REV_SHEET[sheet]) + ' <b>' + e(o.Name || o.ID) + '</b>';
      if (sheet === 'Users') return 'حذف المستخدم <b>' + e(o.Username) + '</b>';
      return 'حذف ' + this.revText(sheet, o) + (o.Date ? ' (' + this.shortDay(o.Date) + ')' : '');
    },
    revLogText(a, o, n) {
      const e = s => this.escape(s);
      switch (a.Action) {
        case 'توزيع أرباح': return 'وزّع الأرباح من ' + e(this.dateKey((n || {}).from)) + ' إلى ' + e(this.dateKey((n || {}).to)) + ' — <b>' + this.fmt((n || {}).profit) + ' ج</b>';
        case 'إقفال فترة': return 'قفل الفترة حتى <b>' + e(this.dateKey((n || {}).cutoff)) + '</b>';
        case 'استرجاع نسخة': return 'استرجع نسخة احتياطية (' + e(this.fmtDate((n || {}).exported_at, true)) + ')';
        case 'اعتماد رأس المال': return 'اعتمد الأرصدة الحالية كرأس مال أول المدة';
        case 'تعديل رصيد افتتاحي': {
          const p = (this.data[a.Sheet] || this.data.Parties || []).find(x => String(x.ID) === String(a.Record_ID)), nm = p ? p.Name : a.Record_ID;
          const ch = ': ' + this.fmt((o || {}).Opening_Balance) + ' ← <b>' + this.fmt((n || {}).Opening_Balance) + '</b>';
          if (a.Sheet === 'Cashboxes') return 'عدّل الفلوس اللي كانت في ' + e(nm) + ' قبل البرنامج' + ch;
          if (a.Sheet === 'Workers') return 'عدّل الحساب القديم ' + e(this.forName(nm)) + ch;
          return 'عدّل الرصيد الافتتاحي ' + e(this.forName(nm)) + ch;
        }
        case 'بضاعة أول المدة': return 'سجّل بضاعة كانت موجودة في ' + e(this.whName(a.Record_ID)) + ': ' + e(((n || {}).items || []).map(i => i.Material_Name + ' ' + this.qtyT(i.Qty, this.unitOfRec(i))).join('، ')) + ' — <b>' + this.fmt((n || {}).value) + ' ج</b>';
        case 'حذف بضاعة أول المدة': return 'شال من بضاعة أول المدة: ' + e((o || {}).Material_Name) + ' ' + this.qtyT((o || {}).Qty, this.unitOfRec(o)) + ' من ' + e(this.whName(a.Record_ID));
        case 'بيع أصل': case 'تكهين أصل': case 'إلغاء بيع أصل': { const x = this.assetById ? this.assetById(a.Record_ID) : null; return e(a.Action) + ' <b>' + e(x ? x.Name : a.Record_ID) + '</b>' + ((n || {}).price ? ' — ' + this.fmt(n.price) + ' ج' : ''); }
      }
      return e(a.Action) + ' — ' + e(REV_SHEET[a.Sheet] || a.Sheet);
    },

    /* ---------- الحركات من آخر مراجعة: جديد + تعديل (بالفرق المجمّع) + حذف ---------- */
    get revFeed() {
      return revMemo('revFeed', [this.data, this.revAudit, this.reviewAt], () => {
        const since = this.reviewAt, items = {}, quiet = [], byKey = {};
        const parse = v => { try { return v ? JSON.parse(v) : null; } catch (e) { return null; } };
        this.revRecords.forEach(r => { byKey[r.key] = r; if (r.at >= since) items[r.key] = Object.assign({}, r, { isNew: true, edits: [] }); });
        this.revAudit.map(a => Object.assign({ t: new Date(a.Date).getTime() }, a)).filter(a => a.t >= since).sort((x, y) => x.t - y.t).forEach(a => {
          const rk = a.Sheet + ':' + a.Record_ID, o = parse(a.Old), n = parse(a.New);
          if (a.Action === 'تعديل') {
            let it = items[rk];
            if (!it) {
              const base = byKey[rk];
              const nm = (n && !Array.isArray(n) && (n.Name || n.Username)) || (o && !Array.isArray(o) && o.Name) || a.Record_ID;
              it = items[rk] = base ? Object.assign({}, base, { isNew: false, edits: [] })
                : { key: rk, sheet: a.Sheet, sys: true, at: a.t, user: a.User, text: 'عدّل ' + this.escape(REV_SHEET[a.Sheet] || a.Sheet) + ' <b>' + this.escape(nm) + '</b>', flags: [], ref: null, edits: [] };
            }
            it.edits.push({ t: a.t, user: a.User, o, n });
          } else if (a.Action === 'حذف') {
            items['del:' + a.ID] = { key: 'del:' + a.ID, sheet: a.Sheet, deleted: true, at: a.t, user: a.User, text: this.revDelText(a.Sheet, o), flags: [], ref: null, edits: [] };
          } else if (a.Action !== 'تصفية') {
            items['log:' + a.ID] = { key: 'log:' + a.ID, sheet: a.Sheet, sys: true, at: a.t, user: a.User, text: this.revLogText(a, o, n), flags: [], ref: null, edits: [] };
          }
        });
        const list = [];
        Object.values(items).forEach(it => {
          it.diff = [];
          if (it.edits.length) {
            const f = it.edits[0], l = it.edits[it.edits.length - 1];
            it.diff = Array.isArray(f.o) || Array.isArray(l.n) ? this.revInvDiff(f.o, l.n) : this.revRecDiff(f.o, l.n);
            if (!it.diff.length) {
              quiet.push({ key: it.key, user: l.user, t: l.t, n: it.edits.length, text: it.text });
              it.edits = [];
              if (!it.isNew) return;
            } else { it.editAt = l.t; it.editBy = l.user; it.editCount = it.edits.length; }
          }
          it.last = Math.max(it.at || 0, it.editAt || 0);
          list.push(it);
        });
        list.sort((a, b) => b.last - a.last);
        quiet.sort((a, b) => b.t - a.t);
        return { list, quiet };
      });
    },
    revWhat(it) {
      const pre = it.edits.length && !it.isNew ? 'عدّل ' : '';
      const day = !it.isNew && !it.deleted && it.rec && it.rec.Date ? ' <span class="rv-dim">(' + this.shortDay(it.rec.Date) + ')</span>' : '';
      return pre + it.text + day;
    },
    revWho(it) { return it.editAt && (!it.isNew || it.editAt > it.at) ? it.editBy : it.user; },
    get revItems() { const ok = this.reviewOkSet; return this.revFeed.list.filter(i => !ok.has(this.revOkKey(i))); },
    get revShown() { return this.revItems.slice(0, this.revLimit); },
    revCan(it) { return this.isAdmin && it.ref && !it.deleted && !(it.ref.type === 'ex' && it.rec && it.rec.Settle_ID); },
    revOpen(it) { if (this.revCan(it)) this.openEdit(it.ref); },

    /* ---------- محتاج انتباه ---------- */
    get revAlertsAll() {
      return memo('revAlerts', this.data, () => {
        const out = [], app = this.rootApp(), d = this.data, inv = this.invoices.filter(i => !i.Return_Of), days = L => [...new Set(L.map(i => this.shortDay(i.Date)))].join(' و ');
        const nInv = (n, t) => (n === 1 ? 'فاتورة ' + t : n === 2 ? 'فاتورتين ' + t : n + ' فواتير ' + t);
        // 1) بيع بسعر صفر (لكل عميل)
        const zero = {};
        inv.forEach(i => { if (i.Type === 'بيع' && i.lines.some(l => this.num(l.Unit_Price) === 0)) (zero[i.Party] = zero[i.Party] || []).push(i); });
        Object.keys(zero).forEach(p => {
          const L = zero[p], loss = this.round(L.reduce((s, i) => s + i.lines.filter(l => this.num(l.Unit_Price) === 0).reduce((a, l) => a + this.num(l.Cost_Total), 0), 0));
          out.push({ key: 'zero:' + L.map(i => i.ID).sort().join(','), lvl: 'r', icon: 'fa-triangle-exclamation', t: nInv(L.length, 'بيع') + ' ' + this.forName(p) + ' بسعر صفر',
            s: days(L) + (loss > 0 ? ' · بضاعة تكلفتها ' + this.fmt(loss) + ' ج خرجت ببلاش' : ''), act: { label: 'افتح', edit: true, run: () => app.openEdit({ type: 'inv', rec: L[0] }) } });
        });
        // 2) سعر غريب (أكبر أو أصغر 50 مرة من المعتاد للصنف)
        inv.forEach(i => i.lines.forEach(l => {
          const med = this.revOdd(l);
          if (!med) return;
          const tk = !l.Pack_Name && this.kgU(this.unitOf(l.Material_ID)), f = l.Pack_Name ? (this.num(l.Pack_Factor) || 1) : (tk ? 1000 : 1), u = l.Pack_Name ? 'لل' + l.Pack_Name : (tk ? 'للطن' : this.perUnit(this.unitOf(l.Material_ID)));
          out.push({ key: 'odd:' + l.ID + ':' + l.Unit_Price, lvl: 'r', icon: 'fa-scale-unbalanced', t: 'سعر غريب في فاتورة ' + i.Type + ' ' + (i.Type === 'بيع' ? this.forName(i.Party) : i.Party) + ' (' + this.shortDay(i.Date) + ')',
            s: l.Material_Name + ': ' + this.fmt(tk ? this.rnd(this.num(l.Unit_Price) * 1000, 2) : l.Unit_Price) + ' ' + u + ' والمعتاد ' + this.fmt(this.rnd(med * f, 3)) + ' — الإجمالي ' + this.fmt(l.Total) + ' ج', act: { label: 'افتح', edit: true, run: () => app.openEdit({ type: 'inv', rec: i }) } });
        }));
        // 3) خزنة بالسالب (يتشال لما يتصلّح)
        const hasCap = (d.PartnerTx || []).some(r => r.Type === 'إيداع') || !!this.setting('Equity_Base', '');
        const negCb = (d.Cashboxes || []).map(c => ({ c, b: this.cashboxBalance(c.ID) })).filter(x => x.b < -0.5);
        const noStart = !hasCap && !negCb.some(x => this.num(x.c.Opening_Balance));
        if (negCb.length === 1) { const { c, b } = negCb[0]; out.push({ key: 'cash:' + c.ID, fixed: true, lvl: 'r', icon: 'fa-vault', t: c.Name + ' بالسالب ' + this.fmtM(-b),
          s: noStart ? 'فلوس البداية ورأس المال مش متسجلين' : 'اتصرف منها أكتر من اللي دخلها — راجع كشفها',
          act: noStart ? { label: 'سجّل فلوس البداية', edit: true, run: () => app.openSetup('cash') } : { label: 'كشف', run: () => app.openLedger('cashbox', c.ID) } }); }
        else if (negCb.length > 1) out.push({ key: 'cash:*', fixed: true, lvl: 'r', icon: 'fa-vault', t: (negCb.length === 2 ? 'خزنتين' : negCb.length + ' خزن') + ' بالسالب — ' + this.fmtM(-negCb.reduce((s, x) => s + x.b, 0)),
          s: negCb.map(x => x.c.Name).join('، ') + (noStart ? ' · فلوس البداية ورأس المال مش متسجلين' : ''),
          act: noStart ? { label: 'سجّل فلوس البداية', edit: true, run: () => app.openSetup('cash') } : { label: 'الخزائن', run: () => app.go('cash') } });
        // 3ب) إضافة مخزون قديمة من غير مصدر: لازم يتحدد مصدرها علشان تتحسب فرز
        (d.StockMoves || []).filter(m => m.Type === 'إضافة').forEach(m => out.push({ key: 'addsrc:' + m.ID, fixed: true, lvl: 'a', icon: 'fa-square-plus',
          t: 'إضافة مخزون من غير مصدر: ' + this.moveQtyText(m, m.Qty_Received) + ' ' + m.Material_Name,
          s: this.shortDay(m.Date) + ' · ' + this.whName(m.From_Warehouse) + ' — حدد الصنف اللي الكمية جاية منه علشان تتحسب فرز وتتخصم منه',
          act: this.isAdmin ? { label: 'حدد المصدر', edit: true, run: () => app.openSortFromAdd(m) } : null }));
        // 4) رصيد صنف بالسالب في مخزن
        (d.Stock || []).forEach(s => {
          const q = this.num(s.Qty), m = this.materialById(s.Material_ID);
          if (q < -0.001 && m) out.push({ key: 'neg:' + s.Material_ID + ':' + s.Warehouse_ID, fixed: true, lvl: 'r', icon: 'fa-warehouse', t: 'رصيد ' + m.Name + ' في ' + this.whName(s.Warehouse_ID) + ' بالسالب ' + this.qtyNice(m, -q),
            s: 'خرج منه أكتر من اللي دخله — غالباً الشراء أو النقل اتسجل على مخزن تاني', act: { label: 'المخزن', run: () => { app.stockWh = s.Warehouse_ID; app.go('stock'); } } });
        });
        // 4ب) خرج من المخزن قبل ما يدخله (حسب التواريخ): غالباً تاريخ أو مخزن الشراء غلط
        this.revTimeline.forEach(x => {
          const m = this.materialById(x.mat), e = x.e;
          if (!m || this.stockIn(x.mat, x.wh) < -0.001) return;
          const what = e.kind === 'inv' ? (e.rec.Return_Of ? 'مرتجع شراء ' : 'بيع ') + this.qtyNice(m, -e.d) + ' ' + m.Name + ' ' + this.forName(e.rec.Party) : (e.kind === 'move' ? e.rec.Type + ' ' + this.qtyNice(m, -e.d) + ' ' + m.Name : 'خروج ' + this.qtyNice(m, -e.d) + ' ' + m.Name);
          out.push({ key: 'tl:' + x.mat + ':' + x.wh + ':' + e.id, lvl: 'a', icon: 'fa-warehouse', t: what + ' من ' + this.whName(x.wh) + ' يوم ' + this.shortDay(e.day + 'T12:00:00') + ' قبل ما يدخلها',
            s: 'الرصيد يومها كان بالسالب ' + this.qtyNice(m, -x.bal) + ' — غالباً تاريخ أو مخزن الشراء غلط', act: e.ref ? { label: 'افتح', edit: true, run: () => app.openEdit(e.ref) } : null });
        });
        // 5) راتب مكرر لنفس العامل ونفس الفترة
        const sal = {};
        (d.WorkerTx || []).forEach(t => { if (t.Type === 'راتب') (sal[t.Worker_ID + '|' + t.Period] = sal[t.Worker_ID + '|' + t.Period] || []).push(t); });
        Object.values(sal).filter(L => L.length > 1).forEach(L => {
          const w = L[0].Worker_ID, tot = this.round(L.reduce((s, t) => s + this.num(t.Amount), 0));
          out.push({ key: 'sal:' + L.map(t => t.ID).sort().join(','), lvl: 'a', icon: 'fa-user-clock', t: 'راتب ' + this.workerName(w) + ' عن ' + this.revPeriod(L[0].Period) + ' متسجل ' + (L.length === 2 ? 'مرتين' : L.length + ' مرات'),
            s: 'المصروف ' + this.fmt(tot) + ' ج بدل ' + this.fmt(L[0].Amount), act: { label: 'راجع', run: () => app.openLedger('worker', w) } });
        });
        // 6) فاتورتين بنفس البيانات
        const sig = {};
        inv.forEach(i => { const k = i.Type + '|' + this.dateKey(i.Date) + '|' + String(i.Party).trim() + '|' + i.lines.map(l => l.Material_ID + ':' + this.num(l.Qty) + ':' + this.num(l.Unit_Price)).sort().join(','); (sig[k] = sig[k] || []).push(i); });
        Object.values(sig).filter(L => L.length > 1).forEach(L => out.push({ key: 'dup:' + L.map(i => i.ID).sort().join(','), lvl: 'a', icon: 'fa-clone', t: nInv(L.length, L[0].Type) + ' بنفس البيانات — ' + L[0].Party + ' (' + this.shortDay(L[0].Date) + ')',
          s: this.invSummary(L[0]) + ' — ' + this.fmt(L[0].Total) + ' ج كل واحدة', act: { label: 'افتح', edit: true, run: () => app.openEdit({ type: 'inv', rec: L[L.length - 1] }) } }));
        // 7) طرف اسمه زي اسم مخزن
        const whs = new Set(this.warehouses.map(w => String(w.Name).trim()));
        const same = {};
        inv.forEach(i => { const n = String(i.Party).trim(); if (whs.has(n)) { const x = same[n] = same[n] || { n: 0, tot: 0, buy: 0 }; x.n++; x.tot += i.Total; if (i.Type === 'شراء') x.buy++; } });
        Object.keys(same).forEach(n => { const x = same[n]; out.push({ key: 'whname:' + n + ':' + x.n, lvl: 'a', icon: 'fa-right-left', t: (x.buy >= x.n - x.buy ? 'مورد' : 'عميل') + ' اسمه «' + n + '» زي اسم المخزن',
          s: nInv(x.n, '') .trim() + ' · ' + this.fmt(this.round(x.tot)) + ' ج — لو ده نقل بين مخازنك سجّله «نقل بين المخازن»', act: { label: 'كشف', run: () => app.openLedger('party', n) } }); });
        // 8) وحدة صنف فيها أرقام
        this.materials.forEach(m => { if (/[0-9٠-٩]/.test(String(m.Unit || ''))) out.push({ key: 'unit:' + m.ID + ':' + m.Unit, lvl: 'a', icon: 'fa-ruler', t: 'وحدة «' + m.Name + '» مكتوبة «' + m.Unit + '»',
          s: 'الوحدة كلمة بس (كجم، طن، قطعة) والرقم مكانه الكمية', act: { label: 'تعديل', edit: true, run: () => app.openMaterialModal(m) } }); });
        // 9) بيع تحت التكلفة
        const under = inv.filter(i => i.Type === 'بيع' && i.Total > 0 && i.Cost - i.Total > Math.max(500, i.Cost * 0.1));
        if (under.length) out.push({ key: 'under:' + under.map(i => i.ID).sort().join(','), lvl: 'a', icon: 'fa-arrow-trend-down', t: nInv(under.length, 'بيع') + ' تحت التكلفة',
          s: 'خسارة ' + this.fmt(this.round(under.reduce((s, i) => s + i.Cost - i.Total, 0))) + ' ج — آخرها ' + under[under.length - 1].Party + ' (' + this.shortDay(under[under.length - 1].Date) + ')', act: { label: 'افتح', edit: true, run: () => app.openEdit({ type: 'inv', rec: under[under.length - 1] }) } });
        // 10) تاريخ في المستقبل
        const fut = this.revRecords.filter(r => r.rec && r.rec.Date && this.dateKey(r.rec.Date) > this.today());
        if (fut.length) out.push({ key: 'future:' + fut.map(r => r.key).sort().join(','), lvl: 'a', icon: 'fa-calendar-xmark', t: (fut.length === 1 ? 'عملية' : fut.length + ' عمليات') + ' بتاريخ في المستقبل',
          s: fut.slice(0, 3).map(r => this.shortDay(r.rec.Date)).join('، '), act: fut[0].ref ? { label: 'افتح', edit: true, run: () => app.openEdit(fut[0].ref) } : null });
        return out.sort((a, b) => (a.lvl === 'r' ? 0 : 1) - (b.lvl === 'r' ? 0 : 1));
      });
    },
    /* حركة كل صنف في كل مخزن بالأيام: أول يوم الرصيد يبقى فيه بالسالب */
    get revTimeline() {
      return memo('revTimeline', this.data, () => {
        const ev = {}, d = this.data, main = this.mainWh;
        const add = (mat, wh, q, date, id, kind, rec, ref) => { q = this.num(q); if (!mat || !wh || !q) return; const k = mat + '|' + wh; (ev[k] = ev[k] || []).push({ day: this.dateKey(date), d: q, id, kind, rec, ref }); };
        this.invoices.forEach(i => i.lines.forEach(t => add(t.Material_ID, this.txWh(i), (i.Type === 'شراء' ? 1 : -1) * this.num(t.Qty), i.Date, i.ID, 'inv', i, { type: 'inv', rec: i })));
        this.pendingHolds.forEach(h => h.lines.forEach(t => add(t.Material_ID, this.txWh(t), (t.Type === 'شراء' ? 1 : -1) * this.num(t.Qty), t.Date, h.ID, 'hold', h, null)));
        (d.StockMoves || []).forEach(m => {
          if (m.Type === 'نقل') { add(m.Material_ID, m.From_Warehouse, -this.num(m.Qty_Sent), m.Date, m.ID, 'move', m, { type: 'move', rec: m }); add(m.Material_ID, m.To_Warehouse, this.num(m.Qty_Received), m.Date, m.ID, 'move', m, null); }
          else add(m.Material_ID, m.From_Warehouse, -this.num(m.Waste_Qty), m.Date, m.ID, 'move', m, { type: 'move', rec: m });
        });
        (d.Extracts || []).forEach(r => add(r.Material_ID, r.Warehouse_ID || main, r.Qty, r.Date, r.Batch_ID, 'ex', r, null));
        (d.Settlements || []).forEach(r => add(r.Source_ID, r.Warehouse_ID || main, -this.num(r.Qty), r.Date, r.ID, 'st', r, null));
        (d.PartnerTx || []).forEach(r => { if (r.Type === 'بضاعة') add(r.Material_ID, r.Warehouse_ID || main, -this.num(r.Qty), r.Date, r.ID, 'ptx', r, null); });
        (d.Sorts || []).forEach(r => add(r.Material_ID, r.Warehouse_ID || main, (r.Role === 'ناتج' ? 1 : -1) * this.num(r.Qty), r.Date, r.ID, 'sort', r, null));
        const out = [];
        Object.keys(ev).forEach(k => {
          const [mat, wh] = k.split('|'), list = ev[k].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : b.d - a.d));
          let bal = this.stockIn(mat, wh) - list.reduce((s, e) => s + e.d, 0);
          if (bal < -0.5) return;
          for (let i = 0; i < list.length; i++) {
            bal += list[i].d;
            // اليوم كله: كل الداخل قبل الخارج
            if (bal < -0.5 && (i === list.length - 1 || list[i + 1].day !== list[i].day || list[i + 1].d < 0)) { const e = list.slice(0, i + 1).reverse().find(x => x.d < 0) || list[i]; out.push({ mat, wh, e, bal }); break; }
          }
        });
        return out;
      });
    },
    get revAlerts() { const h = this.reviewHideSet; return this.revAlertsAll.filter(a => a.fixed || !h.has(a.key)); },
    get revAlertsShown() { return this.revAlertsOpen ? this.revAlerts : this.revAlerts.slice(0, 4); },

    /* ---------- الأرقام السريعة ---------- */
    get revKpis() {
      const from = this.thisMonth() + '-01', p = this.profitStats(from, this.today(), '');
      const zero = this.invoices.filter(i => i.Type === 'بيع' && this.dateKey(i.Date) >= from && i.lines.some(l => this.num(l.Unit_Price) === 0)).length;
      return [
        { l: 'النقدية في الخزن', v: this.totalCash, neg: this.totalCash < 0, run: () => this.go('cash') },
        { l: 'البضاعة في المخازن', v: this.stockValue(''), run: () => this.go('stock') },
        ...(this.totalAdvances ? [{ l: 'سلف وعهد قائمة', v: this.totalAdvances, run: () => this.go('cash') }] : []),
        { l: 'ربح ' + AR_MONTHS[new Date().getMonth()], v: p.netProfit, neg: p.netProfit < 0, note: zero ? (zero === 1 ? 'فيه فاتورة بيع بصفر' : 'فيه ' + zero + ' فواتير بيع بصفر') : '', run: () => this.go('reports') }
      ];
    },
    /* كارت المراجعة في الرئيسية: بيتقفل ويتفتح بالضغط، وبيفتكر آخر حالة على الجهاز */
    revCard: false,
    revCardLoad() { this.revCard = this.storageGet(this.ck('scrap_rev_open')) === '1'; },
    revToggle(v) { this.revCard = v === undefined ? !this.revCard : !!v; this.storageSet(this.ck('scrap_rev_open'), this.revCard ? '1' : '0'); },
    get revSubtitle() {
      if (!this.reviewAtSet) return 'أول مراجعة: آخر 7 أيام';
      return 'آخر مراجعة: ' + this.revWhen(this.reviewAt);
    }
}));
