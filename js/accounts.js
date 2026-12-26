/* جرد حساب العميل/المورد (الأصناف والكميات والمبالغ في فترة + الرصيد مدين/دائن)
   وحساب شهر العامل (الأجر + الحوافز − الخصومات − السلف − المصروف = الباقي له)، وبداية شهر الرواتب */
const r3 = v => Math.round(v * 1000) / 1000;
window.KhordaParts.push(() => ({
  jrd: { show: false, name: '', from: '', to: '', preset: 'all', det: false, unit: 'طن' },
  wm: { show: false, id: '', period: '' },

  /* ===================== تقرير الخصومات ===================== */
  /* كل سطر فاتورة عليه خصم وزن أو خصم مبلغ، وقيمة الوزن المخصوم بسعر السطر */
  get discList() {
    return memo('discList', this.data, () => this.transactions.filter(t => this.num(t.Disc_Qty) || this.num(t.Disc_Amount)).map(t => {
      const f = this.num(t.Pack_Factor) || 1, base = this.num(t.Unit_Price) / f, dq = this.num(t.Disc_Qty), da = this.num(t.Disc_Amount);
      return { t, date: this.dateKey(t.Date), type: t.Type, party: t.Party, mat: t.Material_Name, unit: this.unitOf(t.Material_ID), dq, dqv: this.round(dq * base), da, all: this.round(dq * base + da) };
    }).sort((a, b) => b.date.localeCompare(a.date)));
  },
  get discRows() { return this.discList.filter(r => this.inRange(r.date)); },
  discTotals(rows) {
    const out = { 'شراء': { dq: 0, dqv: 0, da: 0, all: 0, n: 0 }, 'بيع': { dq: 0, dqv: 0, da: 0, all: 0, n: 0 } };
    rows.forEach(r => { const o = out[r.type]; if (!o) return; o.dq += r.dq; o.dqv += r.dqv; o.da += r.da; o.all += r.all; o.n++; });
    Object.values(out).forEach(o => ['dq', 'dqv', 'da', 'all'].forEach(k => { o[k] = this.round(o[k]); }));
    return out;
  },
  printDiscounts(rows) {
    const R = rows || this.discRows, S = this.discTotals(R), line = (l, o) => [l, o.n, o.dq, o.dqv, o.da, o.all];
    this.printHtml('تقرير الخصومات', this.docHtml({
      title: 'تقرير الخصومات', info: [['الفترة', this.docRange(this.filter.from, this.filter.to)]],
      tables: [{ head: ['', 'عدد', 'خصم وزن', 'قيمته', 'خصم مبلغ', 'الإجمالي'], cls: ['r', 'n', 'n', 'n', 'n', 'n'], rows: [line('خصومات الشراء (لينا)', S['شراء']), line('خصومات البيع (علينا)', S['بيع'])] },
        { t: 'التفاصيل', none: 'مفيش خصومات', head: ['التاريخ', 'النوع', 'الطرف', 'الصنف', 'خصم وزن', 'قيمته', 'خصم مبلغ', 'الإجمالي'], cls: ['r', 'r', 'r', 'r', 'n', 'n', 'n', 'n'],
          rows: R.map(r => [this.fmtDate(r.date), r.type, r.party, r.mat, r.dq ? this.fmt(r.dq) + ' ' + r.unit : '—', r.dq ? r.dqv : '—', r.da || '—', r.all]) }]
    }));
  },

  /* ===================== جرد العميل / المورد ===================== */
  openJard(name) {
    if (this.limited) return;
    this.rowMenu = '';
    this.jrd = { show: true, name, from: '', to: this.today(), preset: 'all', det: false, unit: 'طن' };
  },
  jardPreset(k) {
    const t = this.today(), d = new Date(t + 'T12:00:00');
    let from = '', to = t;
    if (k === 'month') from = t.slice(0, 7) + '-01';
    else if (k === 'last') {
      const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0);
      from = this.dateKey(a); to = this.dateKey(b);
    } else if (k === 'year') from = t.slice(0, 4) + '-01-01';
    Object.assign(this.jrd, { preset: k, from, to });
  },
  /* وحدة الجرد: الكيلو والطن بيتحولوا لبعض، وباقي الوحدات زي ما هي */
  jardConv(unit) {
    const u = String(unit || '').trim(), kg = ['كجم', 'كيلو', 'كيلوجرام', 'كغ', 'kg'].includes(u), ton = u === 'طن';
    if (kg) return this.jrd.unit === 'طن' ? { f: 0.001, u: 'طن' } : { f: 1, u: 'كجم' };
    if (ton) return this.jrd.unit === 'كجم' ? { f: 1000, u: 'كجم' } : { f: 1, u: 'طن' };
    return { f: 1, u };
  },
  /* الكمية بـ3 أرقام عشرية (الطن) */
  jardLine(t) { const c = this.jardConv(this.unitOf(t.Material_ID)); return { qty: r3(this.num(t.Qty) * c.f), price: this.round(this.num(t.Unit_Price) / c.f), unit: c.u }; },
  get jard() {
    const { name, from, to } = this.jrd;
    if (!this.jrd.show || !name) return { mats: [], lines: [], open: 0, end: 0, buy: 0, sell: 0, buyQty: 0, sellQty: 0, recv: 0, paid: 0, other: 0, total: 0, count: 0 };
    const inR = v => { const k = this.dateKey(v); return !!k && (!from || k >= from) && (!to || k <= to); };
    const lines = this.transactions.filter(t => String(t.Party).trim() === name && inR(t.Date))
      .sort((a, b) => new Date(a.Date) - new Date(b.Date));
    const map = {};
    lines.forEach(t => {
      const k = t.Type + '|' + t.Material_ID;
      const m = map[k] || (map[k] = { type: t.Type, id: t.Material_ID, name: t.Material_Name || (this.materialById(t.Material_ID) || {}).Name || '؟', unit: this.unitOf(t.Material_ID), qty: 0, total: 0, n: 0, min: Infinity, max: 0 });
      const q = this.num(t.Qty), p = this.num(t.Unit_Price);
      m.qty += q; m.total += this.num(t.Total); m.n++;
      if (q) { m.min = Math.min(m.min, p); m.max = Math.max(m.max, p); }
    });
    const mats = Object.values(map).map(m => { const c = this.jardConv(m.unit); return { ...m, unit: c.u, qty: r3(m.qty * c.f), total: this.round(m.total), avg: m.qty ? m.total / (m.qty * c.f) : 0, min: m.min === Infinity ? 0 : this.round(m.min / c.f), max: this.round(m.max / c.f) }; })
      .sort((a, b) => (a.type === b.type ? 0 : a.type === 'شراء' ? -1 : 1) || b.total - a.total);
    const sum = (type, f) => mats.filter(m => m.type === type).reduce((s, m) => s + m[f], 0);
    // الرصيد: كل اللي قبل «من» (والافتتاحي) = رصيد أول المدة، واللي جوه الفترة بيتجمع
    let open = 0, recv = 0, paid = 0, other = 0, end = 0, invA = 0, invB = 0;
    this.partyRows(name).forEach(r => {
      const k = this.dateKey(r.date), a = this.num(r.a), b = this.num(r.b);
      if (to && !r.opening && k > to) return;
      if (r.opening || (from && k < from)) { open += a - b; return; }
      end += a - b;
      const type = r.ref && r.ref.type;
      if (type === 'inv') { invA += a; invB += b; }
      else if (type === 'pay') { if (r.ref.rec.Type === 'قبض') recv += b; else paid += a; }
      else other += a - b;
    });
    const buy = this.round(sum('شراء', 'total')), sell = this.round(sum('بيع', 'total'));
    return {
      mats, lines, buy, sell, buyQty: r3(sum('شراء', 'qty')), sellQty: r3(sum('بيع', 'qty')),
      // المدفوع/المقبوض كاش على الفواتير نفسها
      invPaid: this.round(invA - sell), invRecv: this.round(invB - buy),
      recv: this.round(recv), paid: this.round(paid), other: this.round(other),
      open: this.round(open), end: this.round(open + end), total: this.round(buy + sell), count: new Set(lines.map(t => t.Invoice_ID || t.ID)).size
    };
  },
  /* مدين = عليه لنا ، دائن = له عندنا */
  jardState(b) { return Math.abs(b) < 0.01 ? 'خالص' : b > 0 ? 'مدين (عليه)' : 'دائن (له)'; },
  get jardRange() {
    const { from, to } = this.jrd;
    return (from ? 'من ' + this.fmtDate(from) : 'من البداية') + ' — ' + (to ? 'لحد ' + this.fmtDate(to) : 'لحد النهارده');
  },
  printJard() {
    const j = this.jard, n = this.jrd.name, m = v => this.fmt(v) + ' ج';
    this.printHtml('جرد حساب ' + n, this.docHtml({
      title: 'جرد حساب', no: n, info: [['الفترة', this.docRange(this.jrd.from, this.jrd.to)], ['الكميات بالـ', this.jrd.unit], ['عدد الفواتير', j.count]],
      tables: [{ none: 'مفيش تعاملات في الفترة', head: ['الصنف', 'النوع', 'الكمية', 'الإجمالي'], cls: ['r', 'r', 'n', 'n'], rows: j.mats.map(x => [x.name, x.type, this.qfmt(x.qty) + ' ' + x.unit, x.total]) },
        this.jrd.det && { t: 'التفاصيل', head: ['التاريخ', 'النوع', 'الصنف', 'الكمية', 'السعر', 'الإجمالي'], cls: ['r', 'r', 'r', 'n', 'n', 'n'], rows: j.lines.map(t => { const l = this.jardLine(t); return [this.fmtDate(t.Date), t.Type, t.Material_Name, this.qfmt(l.qty) + ' ' + l.unit, l.price, this.num(t.Total)]; }) }],
      tot: [['رصيد أول المدة', this.balanceText(j.open)], j.buy && ['اشترينا منه', m(j.buy)], j.sell && ['بعنا له', m(j.sell)], ['إجمالي التعاملات', m(j.total)],
        j.recv && ['قبضنا منه (سندات)', m(j.recv)], j.paid && ['صرفنا له (سندات)', m(j.paid)], j.other && ['تسويات تانية', m(j.other)],
        ['الرصيد آخر المدة', this.jardState(j.end) + (Math.abs(j.end) >= 0.01 ? ' ' + m(Math.abs(j.end)) : ''), 't']]
    }));
  },
  waJard() {
    const j = this.jard, n = this.jrd.name;
    const text = [this.shopName, 'جرد حساب: ' + n, this.jardRange, '',
      ...j.mats.map(m => m.type + ' ' + m.name + ': ' + this.qfmt(m.qty) + ' ' + m.unit + ' = ' + this.fmt(m.total) + ' ج'), '',
      'إجمالي التعاملات: ' + this.fmt(j.total) + ' ج',
      'رصيد أول المدة: ' + this.balanceText(j.open),
      'الرصيد آخر المدة: ' + this.jardState(j.end) + (Math.abs(j.end) >= 0.01 ? ' ' + this.fmt(Math.abs(j.end)) + ' ج' : '')].join('\n');
    this.waOpen(this.partyPhone(n), text);
  },

  /* ===================== شهر الرواتب ===================== */
  /* يوم بداية شهر الرواتب (1 = الشهر العادي). الشهر بيتسمّى باسم الشهر اللي فيه أغلب أيامه */
  get payStart() { const n = parseInt(this.setting('Pay_Start', '1'), 10); return n >= 1 && n <= 28 ? n : 1; },
  setPayStart(v) {
    if (!this.isAdmin) return;
    const n = parseInt(v, 10);
    if (!(n >= 1 && n <= 28)) return this.notify('اختار يوم من 1 لـ 28', 'error');
    this.revPut('Pay_Start', String(n));
  },
  payRange(period) {
    const [y, m] = String(period).split('-').map(Number), s = this.payStart;
    if (!y || !m) return ['', ''];
    const k = (yy, mm, dd) => this.dateKey(new Date(yy, mm - 1, dd, 12));
    if (s === 1) return [k(y, m, 1), k(y, m + 1, 0)];
    if (s <= 15) return [k(y, m, s), k(y, m + 1, s - 1)];
    return [k(y, m - 1, s), k(y, m, s - 1)];
  },
  payPeriodOf(day) {
    const p = String(day).slice(0, 7), [a, b] = this.payRange(p);
    if (day < a) { const d = new Date(p + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); return this.dateKey(d).slice(0, 7); }
    if (day > b) { const d = new Date(p + '-15T12:00:00'); d.setMonth(d.getMonth() + 1); return this.dateKey(d).slice(0, 7); }
    return p;
  },
  get curPayPeriod() { return this.payPeriodOf(this.today()); },
  periodRange(period) { return String(period).startsWith('W') ? this.weekRange(period) : this.payRange(period); },
  shortRange(period) { const [a, b] = this.periodRange(period); return a ? 'من ' + a.slice(5).split('-').reverse().join('/') + ' لـ ' + b.slice(5).split('-').reverse().join('/') : ''; },

  /* ===================== حساب شهر العامل ===================== */
  openWorkerMonth(w) {
    if (this.limited) return;
    this.wm = { show: true, id: w.ID, period: w.Pay_Type === 'أسبوعي' ? this.weekPeriod(this.today()) : this.curPayPeriod };
  },
  wmShift(dir) {
    const p = this.wm.period;
    if (String(p).startsWith('W')) { const d = new Date(p.slice(1) + 'T12:00:00'); d.setDate(d.getDate() + 7 * dir); this.wm.period = 'W' + this.dateKey(d); return; }
    const d = new Date(p + '-15T12:00:00'); d.setMonth(d.getMonth() + dir); this.wm.period = this.dateKey(d).slice(0, 7);
  },
  /* حساب فترة لعامل: الأجر (المسجل أو المتوقع) + الحوافز − الخصومات − السلف − المصروف = الباقي */
  workerMonth(id, period) {
    const w = this.workerById(id);
    if (!w || !period) return null;
    const [from, to] = this.periodRange(period), weekly = String(period).startsWith('W');
    const dk = v => this.dateKey(v), today = this.today();
    const txs = this.workerTxs(id);
    const inP = t => t.Type === 'راتب' ? t.Period === period : (dk(t.Date) >= from && dk(t.Date) <= to);
    const effect = t => t.Type === 'راتب' ? this.num(t.Gross) - this.num(t.Amount) : t.Type === 'حافز' ? this.num(t.Amount) : -this.num(t.Amount);
    // قبل الفترة: الافتتاحي + رواتب فترات أقدم + حركات تاريخها قبل البداية
    const before = this.num(w.Opening_Balance) + txs.filter(t => !inP(t) && (t.Type === 'راتب' ? (String(t.Period).startsWith('W') === weekly ? t.Period < period : dk(t.Date) < from) : dk(t.Date) < from)).reduce((s, t) => s + effect(t), 0);
    const items = txs.filter(inP).sort((a, b) => new Date(a.Date) - new Date(b.Date));
    const sal = items.filter(t => t.Type === 'راتب');
    const tot = type => this.round(items.filter(t => t.Type === type).reduce((s, t) => s + this.num(t.Amount), 0));
    const days = this.attendanceDaysIn(id, period);
    const span = Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 864e5) + 1;
    const passed = today < from ? 0 : today > to ? span : Math.round((new Date(today + 'T12:00:00') - new Date(from + 'T12:00:00')) / 864e5) + 1;
    const rate = this.num(w.Rate), recorded = sal.length > 0;
    let gross, how;
    if (recorded) { gross = this.round(sal.reduce((s, t) => s + this.num(t.Gross), 0)); how = 'المسجل في الراتب'; }
    else if (w.Created_At && to < dk(w.Created_At)) { gross = 0; how = 'قبل ما يتسجل'; }
    else if (w.Pay_Type === 'يومي') { gross = this.round(days * rate); how = this.fmt(days) + ' يوم × ' + this.fmt(rate); }
    else { gross = rate; how = w.Pay_Type === 'أسبوعي' ? 'الراتب الأسبوعي' : 'الراتب الشهري كامل'; }
    const inc = tot('حافز'), ded = tot('خصم'), adv = tot('سلفة'), paid = this.round(sal.reduce((s, t) => s + this.num(t.Amount), 0));
    const net = this.round(gross + inc - ded - adv - paid);
    const monthly = w.Pay_Type === 'شهري';
    return {
      w, period, from, to, weekly, items, recorded, gross, how, inc, ded, adv, paid, net,
      before: this.round(before), remain: this.round(before + net), days, span, passed,
      early: monthly && !recorded ? this.round(rate / 30 * days) : 0,
      cur: today >= from && today <= to, monthly
    };
  },
  get wmData() { return this.wm.show ? this.workerMonth(this.wm.id, this.wm.period) : null; },
  /* الباقي للعامل عن الفترة الحالية (للكارت) */
  workerMonthRemain(w) { const m = this.workerMonth(w.ID, w.Pay_Type === 'أسبوعي' ? this.weekPeriod(this.today()) : this.curPayPeriod); return m ? m.remain : 0; },
  wmPay(early) {
    const m = this.wmData;
    if (!m || !this.isAdmin) return;
    this.openSalaryModal(m.w);
    this.salForm.Period = m.period;
    if (m.weekly) this.salForm.WeekDay = m.period.slice(1);
    this.salForm.early = !!early;
    if (early && !this.salForm.Notes) this.salForm.Notes = 'إنهاء الشهر بدري';
    this.salFromAttendance();
  },
  wmRowText(t) {
    if (t.Type === 'راتب') return 'راتب ' + this.periodLabel(t.Period) + (t.Days ? ' (' + this.fmt(t.Days) + ' يوم)' : '');
    return t.Type + (t.Notes ? ' — ' + t.Notes : '');
  },
  printWorkerMonth() {
    const m = this.wmData; if (!m) return;
    this.printHtml('حساب ' + m.w.Name, this.docHtml({
      title: 'كشف مرتب', no: this.periodLabel(m.period), party: { l: 'العامل', n: m.w.Name, x: [m.w.Job, m.w.Phone && 'ت: \u200e' + m.w.Phone] }, info: [['الفترة', this.shortRange(m.period)], ['الحضور', this.fmt(m.days) + ' يوم'], ['الأجر', m.how]],
      tables: [{ head: ['البند', 'المبلغ'], cls: ['r', 'n'], rows: [['رصيد قبل الفترة', this.workerText(m.before)], ['الأجر المستحق', m.gross], ['حوافز', '+' + this.fmt(m.inc)], ['خصومات', '-' + this.fmt(m.ded)], ['سلف', '-' + this.fmt(m.adv)], ['اتصرف من الراتب', '-' + this.fmt(m.paid)], { k: 't', c: ['الباقي', this.workerText(m.remain)] }] },
        m.items.length && { t: 'الحركات', head: ['التاريخ', 'البيان', 'المبلغ'], cls: ['r', 'r', 'n'], rows: m.items.map(t => [this.fmtDate(t.Date), this.wmRowText(t), this.num(t.Amount)]) }],
      sign: ['توقيع العامل', 'المعتمد']
    }));
  }
}));
