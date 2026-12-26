/* الشاشات الرئيسية بأسلوب Odoo: الرسوم الجاهزة (الرئيسية، التقارير، سجل الأسعار)، لوحة الحسابات، ملخص الفترة، والإعدادات */
DO.charts = {};

window.KhordaParts.push(() => ({
  /* ---------- الرسوم: نفس رسام العروض بس ببيانات جاهزة { labels, series } ----------
     المكان في الصفحة عليه data-ch بنفس الاسم، وvwHover بيعرف منه أنهي رسمة. */
  chW: {},
  graphSize(el) {
    const k = el.dataset.ch;
    new ResizeObserver(() => { const w = el.clientWidth; if (w && Math.abs(w - (this.chW[k] || 0)) > 6) this.chW[k] = w; }).observe(el);
  },
  /* 2026-12-25 ← «الجمعة 25 ديسمبر» و 25/12 ، و 2026-12 ← «ديسمبر 2026» و ديسمبر */
  graphDay(k) {
    const m = /^(\d{4})-(\d\d)(?:-(\d\d))?$/.exec(k);
    return !m ? { l: k, s: k } : m[3] ? { l: this.dayLabel(k), s: +m[3] + '/' + +m[2] } : { l: AR_MONTHS[m[2] - 1] + ' ' + m[1], s: AR_MONTHS[m[2] - 1] };
  },
  graphHtml(key, ds, o) {
    o = o || {};
    const e = DO.esc, w = this.chW[key], n = ds.labels.length, unit = o.unit === undefined ? ' ج' : o.unit;
    if (!n || !ds.series.some(s => s.values.some(v => v))) return '<p class="o-none">' + e(o.none || 'مفيش بيانات في الفترة دي') + '</p>';
    if (!w) return '';
    const ser = ds.series.map((s, j) => ({ l: s.name, c: DO.SERIES[j], v: s.values })), marks = [];
    const bk = ds.labels.map((k, i) => Object.assign(this.graphDay(k), { i, v: 0 }));
    bk.forEach(b => { b.a = b.l + ': ' + ser.map(s => s.l + ' ' + this.fmt(s.v[b.i]) + unit).join('، '); });
    const mark = b => { marks.push({ l: b.l, rows: ser.map(s => ({ l: s.l, v: this.fmt(s.v[b.i]) + unit, c: s.c })) }); return marks.length - 1; };
    // أعمدة طول ما فيه مكان يخليها مقروءة، وبعد كده خطوط
    const type = o.type || ((w - 76) / n >= 9 * ser.length ? 'bar' : 'line');
    const html = this.vwColumns(bk, (b, s) => s.v[b.i], ser, mark, type, { w, h: o.h, st: 'grp' }, unit);
    DO.charts[key] = { marks };
    return (ser.length > 1 ? '<ul class="o-leg">' + ser.map(s => '<li><i style="background:' + s.c + '"></i>' + e(s.l) + '</li>').join('') + '</ul>' : '') + html;
  },
  /* مبيعات ومشتريات آخر 7 أيام (الرئيسية) */
  get homeWeek() {
    const t = this.today();
    return memo('homeWeek:' + t, this.data, () => {
      const labels = this.lastDays(7), sell = labels.map(() => 0), buy = labels.map(() => 0);
      this.invoices.forEach(i => { const j = labels.indexOf(this.dateKey(i.Date)); if (j < 0) return; if (i.Type === 'بيع') sell[j] += i.Total; else if (i.Type === 'شراء') buy[j] += i.Total; });
      return { labels, series: [{ name: 'المبيعات', values: sell.map(v => this.round(v)) }, { name: 'المشتريات', values: buy.map(v => this.round(v)) }] };
    });
  },
  lastDays(n) {
    const out = [], t = new Date(this.today() + 'T12:00:00');
    for (let i = n - 1; i >= 0; i--) { const d = new Date(t); d.setDate(d.getDate() - i); out.push(this.dateKey(d)); }
    return out;
  },

  /* ---------- لوحة الحسابات ---------- */
  /* رصيد الخزنة يوم بيوم في آخر 30 يوم */
  cashWeeks(id) {
    return memo('cashWeeks:' + id + ':' + this.today(), this.data, () => {
      const rows = this.cashboxRows(id); let j = 0, bal = 0;
      return this.lastDays(30).map(k => { while (j < rows.length && this.dateKey(rows[j].date) <= k) bal = rows[j++].balance; return { k, v: bal }; });
    });
  },
  cashSpark(id) {
    const p = this.cashWeeks(id), key = 'sp' + id;
    if (!p.some(x => x.v)) return '';
    const W = 300, H = 56, vs = p.map(x => x.v), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), n = p.length;
    const x = i => (i * W / (n - 1)).toFixed(1), y = v => (3 + (hi - v) * (H - 6) / (hi - lo || 1)).toFixed(1), c = vs[n - 1] < 0 ? '#ec4647' : '#257de0';
    const line = p.map((d, i) => x(i) + ' ' + y(d.v)).join('L');
    DO.charts[key] = { marks: p.map(d => ({ l: this.dayLabel(d.k), rows: [{ l: 'الرصيد', v: this.fmt(d.v) + ' ج', c }] })) };
    return '<svg class="o-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="رصيد آخر 30 يوم: كان ' + DO.esc(this.fmt(vs[0])) + ' وبقى ' + DO.esc(this.fmt(vs[n - 1])) + '">'
      + '<path d="M0 ' + y(0) + 'L' + line + 'L' + W + ' ' + y(0) + 'Z" fill="' + c + '" fill-opacity=".1"/>'
      + (lo < 0 ? '<line x1="0" x2="' + W + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#c2c2c2" vector-effect="non-scaling-stroke"/>' : '')
      + '<path d="M' + line + '" fill="none" stroke="' + c + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'
      + p.map((d, i) => '<rect class="hit" data-bar="' + i + '" x="' + (i * W / n).toFixed(1) + '" y="0" width="' + (W / n).toFixed(1) + '" height="' + H + '"/>').join('') + '</svg>';
  },
  cashLast(id) { const c = (this.data.CashCounts || []).filter(x => String(x.Cashbox_ID) === String(id)).map(x => this.dateKey(x.Date)).sort().pop(); return c ? this.relDay(c) : 'لسه ما اتعملش'; },
  cashActs(c) {
    return [
      { l: 'تعديل', i: 'fa-pen', run: () => this.openCashboxModal(c) },
      { l: 'حذف', i: 'fa-trash', del: true, off: c.Is_General === 'نعم', run: () => this.confirmDelete('deleteCashbox', c.ID, 'حذف ' + c.Name + '؟') }
    ].filter(a => !a.off);
  },
  assetActs(a) {
    const sold = a.Status === 'مباع';
    return [
      { l: 'بيع / تكهين', i: 'fa-money-bill-wave', off: sold, run: () => this.openSellAsset(a) },
      { l: 'إلغاء البيع', i: 'fa-rotate-left', off: !sold, run: () => this.unsellAsset(a) },
      { l: 'تعديل', i: 'fa-pen', off: sold, run: () => this.openAssetModal(a) },
      { l: 'حذف', i: 'fa-trash', del: true, off: sold, run: () => this.deleteAsset(a) }
    ].filter(z => !z.off);
  },
  partnerActs(p) {
    const own = p.Kind === 'شريك';
    return [
      { l: own ? 'إيداع' : 'استلام قرض', i: 'fa-circle-down', run: () => this.openPtxModal(p, 'إيداع') },
      { l: own ? 'سحب' : 'سداد', i: 'fa-circle-up', run: () => this.openPtxModal(p, 'سحب') },
      { l: 'بضاعة', i: 'fa-dolly', off: !own, run: () => this.openPtxModal(p, 'بضاعة') },
      { l: 'تعديل', i: 'fa-pen', run: () => this.openPartnerModal(p) },
      { l: 'حذف', i: 'fa-trash', del: true, run: () => this.confirmDelete('deletePartner', p.ID, 'حذف ' + p.Name + '؟') }
    ].filter(z => !z.off);
  },

  /* ---------- التقارير: صافي الربح جه منين ---------- */
  get plRows() {
    const s = this.stats, R = (l, v, d, k) => ({ l, v: this.round(v), d: d || '', k });
    return [
      R('مجمل ربح المبيعات', s.grossProfit, 'فرق البيع عن التكلفة', 1), R('المصروفات', -s.expenses, '', 1), R('الرواتب والأجور', -s.salaries, '', 1), R('الهالك وفروق الجرد', -s.wasteLoss, '', 1),
      R('ربح الفرز', s.sortGain), R('بضاعة الشركاء', s.partnerGoods), R('إهلاك الأصول', -s.depreciation), R('بيع الأصول', s.assetGain, 'فرق سعر البيع عن القيمة الدفترية'), R('فروق جرد الخزن', s.cashDiff), R('الشطب والخصومات', s.writeOffs)
    ].filter(r => r.k || r.v);
  },
  agingTot(rows) { const r = rows || this.aging; return [0, 1, 2, 3].map(k => this.round(r.reduce((s, x) => s + x.b[k], 0))).concat(this.round(r.reduce((s, x) => s + x.total, 0))); },

  /* ---------- الإعدادات: أقسام على الجنب، وبحث في كل الإعدادات ---------- */
  stQ: '', stNow: '', stHold: 0,
  get stSecs() {
    return [
      { id: 'co', l: 'الشركة', i: 'fa-building', on: this.isAdmin }, { id: 'me', l: 'حسابي والجهاز ده', i: 'fa-user-gear', on: true },
      { id: 'tax', l: 'الضرايب', i: 'fa-percent', on: this.isAdmin }, { id: 'sec', l: 'الأمان', i: 'fa-shield-halved', on: this.isAdmin },
      { id: 'data', l: 'البيانات والنسخ', i: 'fa-database', on: this.seeAll }, { id: 'use', l: 'الاستهلاك', i: 'fa-gauge-high', on: !!(this.isCloud && this.seeAll && this.fbUse) }
    ].filter(s => s.on);
  },
  stGo(id) {
    const el = document.getElementById('st-' + id); if (!el) return;
    this.stQ = ''; this.stNow = id; this.stHold = Date.now() + 900;
    this.$nextTick(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  },
  /* على الموبايل: القسم المفتوح يفضل ظاهر في الشريط */
  stTab(nav) { this.$nextTick(() => { const b = nav.querySelector('.on'); if (!b || nav.scrollWidth <= nav.clientWidth) return; const r = b.getBoundingClientRect(), p = nav.getBoundingClientRect(); nav.scrollBy({ left: (r.left + r.right - p.left - p.right) / 2, behavior: 'smooth' }); }); },
  /* القسم اللي ظاهر دلوقتي بيتعلّم في القايمة */
  stSpy(root) {
    const seen = new Set(), io = new IntersectionObserver(es => {
      es.forEach(x => (x.isIntersecting ? seen.add(x.target) : seen.delete(x.target)));
      const s = [...root.querySelectorAll('.o-set-s')].find(x => seen.has(x));
      if (s && Date.now() > this.stHold) this.stNow = s.id.slice(3);
    }, { rootMargin: '-120px 0px -50% 0px' });
    root.querySelectorAll('.o-set-s').forEach(s => io.observe(s));
  },
  /* البحث: يخفي أي خانة مفيهاش الكلام، وأي قسم فضي */
  stFind(root) {
    const q = this.matNorm(this.stQ).toLowerCase(), hit = el => !q || q.split(' ').every(w => this.matNorm(el.textContent).toLowerCase().includes(w));
    root.querySelectorAll('.o-set-s').forEach(s => {
      const gh = s.querySelector('.st-gh'), all = !!q && !!gh && hit(gh); let any = false;
      s.querySelectorAll('.o-setb').forEach(b => { const ok = all || hit(b); b.classList.toggle('off', !ok); if (ok) any = true; });
      s.classList.toggle('off', !!q && !any);
    });
    root.classList.toggle('none', !!q && ![...root.querySelectorAll('.o-set-s')].some(s => !s.classList.contains('off') && s.style.display !== 'none'));
  },
  openPw() { this.pwForm = { show: true, oldPassword: '', newPassword: '' }; }
}));
