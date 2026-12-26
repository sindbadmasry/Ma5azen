/* صفحة السجل بأسلوب Odoo (شريط الحالة، أزرار ذكية، مجموعتين حقول، تبويبات، وسجل التعديلات جنبها)، والرسوم البيانية للعروض. */

/* ألوان السلاسل: ترتيب ثابت متراجع على الفصل بين الألوان. اللون بيمشي مع السلسلة نفسها مش مع ترتيبها */
DO.SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
DO.REST = '#a3a8b4';
DO.slots = {};
DO.slot = (scope, key) => { const m = DO.slots[scope] || (DO.slots[scope] = {}); if (m[key] === undefined) m[key] = Object.keys(m).length; return m[key] < DO.SERIES.length ? DO.SERIES[m[key]] : DO.REST; };
/* رقم مختصر للمحاور */
DO.short = n => {
  const a = Math.abs(n), f = (v, s) => (Math.round(v * 10) / 10).toLocaleString('en-US') + s;
  return a >= 1e6 ? f(n / 1e6, ' مليون') : a >= 1e4 ? f(n / 1e3, ' ألف') : (Math.round(n * 100) / 100).toLocaleString('en-US');
};
/* حقول الموديلات اللي ملهاش صفحة خاصة: كل الحقول اللي ليها قيمة في عمودين */
DO.autoForm = (app, M, x) => {
  const rows = Object.keys(M.fields).filter(k => !M.fields[k].nolist && (!M.fields[k].show || M.fields[k].show(x.c))).map(k => [M.fields[k].l, { h: app.vwCell(M.fields[k], x) }]).filter(z => z[1].h && !/^<span class="o-nil/.test(z[1].h));
  const n = Math.ceil(rows.length / 2);
  return { a: rows.slice(0, n), b: rows.slice(n) };
};

window.KhordaParts.push(() => ({
  chartTip: { show: false, x: 0, y: 0, t: '', rows: [] },

  /* ---------- صفحة السجل ---------- */
  vwFormHtml(v, D) {
    const e = DO.esc, M = D.M, x = this.vwFind(v.act, v.rec);
    if (!x) return '<div class="o-empty">' + DO.ic('fa-file-circle-xmark') + '<b>السجل ده مش موجود</b><p>ممكن يكون اتحذف أو شركته مش مفتوحة</p><button class="o-btn" ' + DO.fn(() => this.vwClose()) + '>رجوع للقايمة</button></div>';
    const { r, c } = x, f = M.form ? M.form(r, c, this) : DO.autoForm(this, M, x), card = M.card ? M.card(r, c, this) : { t: M.title(r, c) }, multi = D.multi;
    const acts = this.vwActsOf(x).filter(a => !a.del), main = acts.filter(a => a.id === 'edit').concat(acts.filter(a => a.id !== 'edit' && a.q)).slice(0, 6), rest = this.vwActsOf(x).filter(a => !main.includes(a));
    const btn = (a, i) => '<button type="button" class="o-btn' + (i === 0 ? ' o-pri' : '') + '" ' + DO.fn(() => this.vwAct(x, a.id)) + '>' + DO.ic(a.i) + ' ' + e(a.s || a.l) + '</button>';
    const steps = (f.steps || []).length ? '<ol class="o-steps">' + f.steps.map((s, i) => '<li class="' + (i === f.cur ? 'cur' : i < f.cur ? 'done' : '') + '"' + (i === f.cur ? ' aria-current="step"' : '') + '>' + e(s[0]) + '</li>').join('') + '</ol>' : '';
    const smart = (f.smart || []).filter(Boolean);
    const dl = l => (l || []).filter(Boolean).map(z => '<div class="o-f"><dt>' + e(z[0]) + '</dt><dd>' + (z[1] && z[1].h !== undefined ? z[1].h : e(z[1])) + '</dd></div>').join('');
    const tabs = (f.tabs || []).filter(Boolean), ids = [].concat(f.jids || f.byId || (M.ids ? M.ids(r) : r.ID)).filter(Boolean);
    if (M.je && c.seeAll && ids.length) tabs.push({ l: 'القيد المحاسبي', h: () => { const j = DO.entriesOf(c, ids); return j.length ? DO.jeTable(c, j) : '<p class="o-none">مفيش قيد على السجل ده (مالوش أثر على الحسابات)</p>'; } });
    const t = Math.min(v.tab || 0, Math.max(0, tabs.length - 1)), badges = (f.badge || (card.b || [])).filter(b => b && b[0]);
    return '<div class="o-form"><div class="o-fmain">'
      + (main.length || steps ? '<div class="o-stbar"><div class="o-fbtns">' + main.map(btn).join('') + (rest.length ? '<button type="button" class="o-btn o-kebab" data-k="' + e(x.k) + '" data-keb title="اختيارات تانية">' + DO.ic('fa-ellipsis-vertical') + '</button>' : '') + '</div>' + steps + '</div>' : '')
      + '<div class="o-sheet">'
      + (smart.length ? '<div class="o-smart">' + smart.map(s => '<button type="button" class="o-sm" ' + (s.run ? DO.fn(s.run) : 'disabled') + '>' + DO.ic(s.i) + '<span><b>' + e(s.v) + '</b><small>' + e(s.l) + '</small></span></button>').join('') + '</div>' : '')
      + '<header class="o-fh"><span class="o-av" style="--cc:' + (card.avc || DO.hue(card.t)) + '">' + DO.ic(f.icon || card.avi || 'fa-file-lines') + '</span><div class="min-w-0 flex-1">' + (f.sub ? '<small>' + e(f.sub) + '</small>' : '') + '<h2>' + e(M.title(r, c)) + '</h2>'
      + (badges.length || r.Edited_By || multi ? '<p class="o-fb">' + (multi ? '<span class="co-tag"><i style="background:' + this.coColor(c.company) + '"></i>' + e(c.company.name) + '</span>' : '') + badges.map(b => DO.badge(b[0], b[1])).join('') + (r.Edited_By && !badges.some(b => b[0] === 'معدّل') ? DO.badge('معدّل', 'n') : '') + '</p>' : '') + '</div></header>'
      + '<div class="o-grp"><dl>' + dl(f.a) + '</dl><dl>' + dl(f.b) + '</dl></div>'
      + (tabs.length ? '<div class="o-tabs" role="tablist">' + tabs.map((z, i) => '<button type="button" role="tab" aria-selected="' + (i === t) + '" class="' + (i === t ? 'on' : '') + '" ' + DO.fn(() => { this.vw.tab = i; }) + '>' + e(z.l) + '</button>').join('') + '</div><div class="o-tabp" role="tabpanel">' + tabs[t].h() + '</div>' : '')
      + '</div></div>' + this.vwChat(x, f, M) + '</div>';
  },

  /* ---------- سجل السجل: مين سجّل ومين عدّل إيه (من سجل التعديلات)، والملاحظات والمهام ---------- */
  vwLogOf(x, f, M) {
    const ids = [].concat(f.byId || (M.ids ? M.ids(x.r) : x.r.ID)).filter(Boolean).map(String);
    if (!x.c.seeAll || f.nolog || this.readMode.on || !ids.length) return { rows: [] };
    const box = memo('do:logs', x.c.data, () => ({})), key = ids.join();
    if (!box[key]) {
      box[key] = { wait: true, rows: [] };
      this.coRequest(x.co, 'getAudit', { ids, limit: 40 }).then(res => { box[key] = { rows: res && res.success ? res.rows || [] : [] }; this.vwTick(); });
    }
    return box[key];
  },
  vwChat(x, f, M) {
    const { r, c } = x, e = DO.esc, log = this.vwLogOf(x, f, M), when = d => c.fmtDate(d, true);
    const item = (who, at, html) => '<li><span class="o-av" style="--cc:' + DO.hue(who) + '">' + e(String(who || '?').slice(0, 1)) + '</span><div><p><b>' + e(who || '—') + '</b> <time>' + e(at) + '</time></p>' + html + '</div></li>';
    let li = '';
    const edits = log.rows.filter(z => z.Action !== 'إضافة');
    edits.forEach(z => { li += item(z.User, when(z.Date), '<div class="o-ch"><em>' + e(z.Action) + '</em>' + c.auditLines(z).map(t => '<span>' + e(t) + '</span>').join('') + '</div>'); });
    if (!edits.length && r.Edited_By) li += item(r.Edited_By, when(r.Edited_At), '<div class="o-ch"><em>آخر تعديل</em></div>');
    const by = r.User || (x.r.b && x.r.b.User) || '', at = r.Created_At || r.Date;
    if (by || r.Created_At) li += item(by || 'النظام', at ? c.fmtDate(at, !r.Created_At) : '', '<div class="o-ch"><em>اتسجّل</em></div>');
    if (!li && !log.wait) return '';
    return '<aside class="o-chat"><h3>' + DO.ic('fa-clock-rotate-left') + ' السجل</h3>' + (log.wait ? '<p class="o-none">بيتحمّل…</p>' : '') + '<ul>' + li + '</ul></aside>';
  },

  /* ---------- الرسم البياني ---------- */
  vwIsDate(M, g) { return /:/.test(g || '') || ['date', 'datetime'].includes((M.fields[g] || {}).t); },
  vwGraphCfg(v, D) {
    const M = D.M, ok = this.vwGroupables(D), want = v.grp.length ? v.grp : (D.A.graph || M.graph || []);
    // فترة قصيرة ومفيش تجميع مختار: الرسم بالأيام أو الأسابيع بدل عمود واحد للشهر
    const f = this.filter, days = f.from && f.to ? (new Date(f.to) - new Date(f.from)) / 864e5 : 999, gran = v.grp.length || D.A.noPeriod || !this.vwHasPeriod ? 'month' : days <= 45 ? 'day' : days <= 120 ? 'week' : 'month';
    let gs = want.map(g => this.vwIsDate(M, g) ? (/:/.test(g) ? (v.grp.length ? g : g.replace(/:.*/, ':' + gran)) : g + ':' + gran) : g).filter(g => ok.includes(g)).slice(0, 2);
    if (!gs.length) gs = [ok.find(g => /:month$/.test(g)) || ok.find(g => g !== '__co') || ok[0]].filter(Boolean);
    const time = this.vwIsDate(M, gs[0]);
    let ct = v.ct || D.A.ct || 'bar'; if (ct === 'line' && !time) ct = 'bar';
    return { gs, time, ct, ms: this.vwMeasure(v, D) };
  },
  /* خانات التاريخ من أول لآخر فترة من غير فجوات */
  vwDateFill(keys, gran) {
    const p = this.pad, out = [], a = keys[0], z = keys[keys.length - 1];
    const d = gran === 'year' ? new Date(+a, 0, 1, 12) : gran === 'quarter' ? new Date(+a.slice(0, 4), (+a.slice(6) - 1) * 3, 1, 12) : gran === 'month' ? new Date(+a.slice(0, 4), +a.slice(5, 7) - 1, 1, 12) : new Date(a + 'T12:00:00');
    for (let i = 0; i < 800; i++) {
      const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
      const k = gran === 'year' ? String(y) : gran === 'quarter' ? y + '-Q' + Math.ceil(m / 3) : gran === 'month' ? y + '-' + p(m) : y + '-' + p(m) + '-' + p(day);
      if (k > z) break;
      out.push({ k, s: gran === 'year' ? k : gran === 'quarter' ? 'ر' + Math.ceil(m / 3) + ' ' + String(y).slice(2) : gran === 'month' ? DO.MONTHS[m - 1] + (m === 1 || !i ? ' ' + String(y).slice(2) : '') : day + '/' + m });
      if (gran === 'year') d.setFullYear(y + 1); else if (gran === 'quarter') d.setMonth(m + 2); else if (gran === 'month') d.setMonth(m); else d.setDate(day + (gran === 'week' ? 7 : 1));
    }
    return out;
  },
  vwGraph(v, D) {
    const { M } = D, e = DO.esc, raw = this.rawApp(); let rows = D.rows;
    if (!rows.length) return this.vwEmpty(D);
    const C = this.vwGraphCfg(v, D), [g0, g1] = C.gs, mk = C.ms, fmt = n => F && F.t === 'qty' ? this.qfmt(n) : this.fmt(n), F = mk === '__n' ? null : M.fields[mk];
    if (!g0) return this.vwEmpty(D);
    // رسم الكميات بوحدة واحدة: الطن لو فيه أوزان. القطعة والمتر مابيتجمعوش عليه
    let un = 'طن', other = 0;
    if (F && F.t === 'qty') {
      const of = x => this.unitT((F.v(x.r, x.c) || {}).u), us = this.uniq(rows.map(of)), all = rows.length;
      if (us.length && !us.includes(un)) un = us[0];
      if (us.length > 1) { rows = rows.filter(x => of(x) === un); other = all - rows.length; }
    }
    // تجميع: خانة × سلسلة
    const X = new Map(), S = new Map();
    let undated = 0;
    rows.forEach(x => DO.groupKeys(raw, M, g0, x).forEach(b => {
      if (C.time && !b.k) { undated++; return; }
      let n = X.get(b.k); if (!n) X.set(b.k, n = { k: b.k, l: b.l, o: b.s, rows: [], by: {} });
      n.rows.push(x);
      if (g1) DO.groupKeys(raw, M, g1, x).forEach(s => { let q = S.get(s.k); if (!q) S.set(s.k, q = { k: s.k, l: s.l, o: s.s, rows: [] }); q.rows.push(x); (n.by[s.k] = n.by[s.k] || []).push(x); });
    }));
    let bk = [...X.values()], note = [undated ? undated + ' سجل من غير تاريخ مش محسوبين في الرسم' : '', other ? 'الرسم بوحدة «' + un + '» بس، و ' + other + ' سجل بوحدة تانية مش محسوبين فيه' : ''].filter(Boolean).join(' · ');
    bk.forEach(b => { b.v = this.vwAgg(M, mk, b.rows); });
    if (C.time) {
      bk.sort((a, b) => a.k < b.k ? -1 : 1);
      const gran = g0.split(':')[1], fill = bk.length ? this.vwDateFill(bk.map(b => b.k), gran) : [], at = {}; bk.forEach(b => { at[b.k] = b; });
      bk = fill.map(z => Object.assign(at[z.k] || { k: z.k, l: DO.groupKeys(raw, { fields: { d: { t: 'date', v: () => gran === 'year' ? z.k + '-01-01' : gran === 'quarter' ? z.k.slice(0, 4) + '-' + this.pad((+z.k.slice(6) - 1) * 3 + 1) + '-01' : gran === 'month' ? z.k + '-01' : z.k } } }, 'd:' + gran, { r: 0, c: 0 })[0].l, rows: [], by: {}, v: 0 }, { s: z.s }));
      if (bk.length > 92) { note = 'معروض آخر 92 خانة من ' + bk.length; bk = bk.slice(-92); }
    } else bk.sort((a, b) => a.o !== undefined && b.o !== undefined && bk.length < 6 ? a.o - b.o : b.v - a.v);
    // السلاسل: بحد أقصى 8، والباقي «أخرى»
    let ser = [...S.values()].map(s => Object.assign(s, { v: this.vwAgg(M, mk, s.rows) })).sort((a, b) => a.o !== undefined && b.o !== undefined ? a.o - b.o : Math.abs(b.v) - Math.abs(a.v));
    const scope = v.act + '|' + g1, val = (b, s) => s.rest ? this.rnd(s.keys.reduce((t, k) => t + (b.by[k] ? this.vwAgg(M, mk, b.by[k]) : 0), 0), 3) : b.by[s.k] ? this.vwAgg(M, mk, b.by[s.k]) : 0;
    ser.slice(0, 8).forEach(s => DO.slot(scope, s.k));
    if (ser.length > 8) { const keep = ser.slice(0, 7), rest = ser.slice(7); ser = keep.concat([{ k: '__rest', l: 'أخرى (' + rest.length + ')', rest: true, keys: rest.map(z => z.k), v: rest.reduce((t, z) => t + z.v, 0) }]); }
    ser.forEach(s => { s.c = s.rest ? DO.REST : DO.slot(scope, s.k); });
    if (!g1) ser = [{ k: '__all', l: this.vwMName(M, mk), c: DO.SERIES[0], all: true }];
    const V = (b, s) => s.all ? b.v : val(b, s), unit = F && F.t === 'qty' ? ' ' + un : F && F.t === 'money' ? ' ج' : F && F.t === 'pct' ? '%' : '';
    const total = this.vwAgg(M, mk, rows), marks = [];
    const mark = (b, extra) => { marks.push(Object.assign({ k: b.k, l: b.l, g: g0, rest: !!b.rest, rows: ser.map(s => ({ l: s.l, v: fmt(V(b, s)) + unit, c: s.all && ser.length === 1 ? '' : s.c, n: V(b, s) })).filter((z, i, a) => a.length === 1 || z.n), total: !g1 || ser.length < 2 ? '' : fmt(b.v) + unit }, extra || {})); return marks.length - 1; };
    const legend = ser.length > 1 ? '<ul class="o-leg">' + ser.map(s => '<li><i style="background:' + s.c + '"></i>' + e(s.l) + '</li>').join('') + '</ul>' : '';
    const head = '<header class="o-gh"><div><b>' + e(this.vwMName(M, mk)) + '</b><span>' + e('حسب ' + this.vwGName(M, g0) + (g1 ? ' و' + this.vwGName(M, g1) : '')) + '</span></div><em>' + e(fmt(total) + unit) + '</em></header>';
    let body = '';
    if (C.ct === 'share') body = this.vwShare(bk, V, ser, mark, fmt, unit);
    else if (C.time) body = this.vwColumns(bk, V, ser, mark, C.ct, v, unit);
    else {
      const cut = bk.length > 20 ? bk.slice(0, 19).concat([{ k: '__rest', rest: true, l: 'أخرى (' + (bk.length - 19) + ')', rows: bk.slice(19).flatMap(b => b.rows), by: bk.slice(19).reduce((o, b) => { Object.keys(b.by).forEach(k => { o[k] = (o[k] || []).concat(b.by[k]); }); return o; }, {}) }]) : bk;
      cut.forEach(b => { if (b.rest) b.v = this.vwAgg(M, mk, b.rows); });
      body = this.vwHBars(cut, V, ser, mark, fmt, unit, v);
    }
    const tbl = this.chartTable ? DO.table([this.vwGName(M, g0)].concat(ser.map(s => [s.l]), ser.length > 1 ? [['الإجمالي']] : []), bk.map(b => [b.l].concat(ser.map(s => fmt(V(b, s))), ser.length > 1 ? [fmt(b.v)] : [])), ['الإجمالي'].concat(ser.map(s => fmt(s.all ? total : s.v)), ser.length > 1 ? [fmt(total)] : [])) : '';
    DO.chart = { marks, gs: C.gs, stack: DO.stacked };
    return '<section class="o-graph viz">' + head + legend + body + (note ? '<p class="o-note">' + e(note) + '</p>' : '') + tbl + '</section>';
  },
  /* أعمدة أو خطوط على محور زمني (من الشمال لليمين زي باقي رسوم البرنامج) */
  vwColumns(bk, V, ser, mark, ct, v, unit) {
    const e = DO.esc, box = document.querySelector('.o-view'), W = v.w || Math.max(300, Math.min(1500, (box ? box.clientWidth : 900) - 34)), H = v.h || (W < 520 ? 260 : 330), n = bk.length;
    const stack = DO.stacked = ct === 'bar' && ser.length > 1 && (v.st ? v.st === 'stack' : ser.length > 3);
    let hi = 0, lo = 0;
    bk.forEach(b => { if (stack) { let p = 0, q = 0; ser.forEach(s => { const z = V(b, s); if (z > 0) p += z; else q += z; }); hi = Math.max(hi, p); lo = Math.min(lo, q); } else ser.forEach(s => { const z = V(b, s); hi = Math.max(hi, z); lo = Math.min(lo, z); }); });
    if (hi === lo) hi = lo + 1;
    const step = niceStep((hi - lo) / 4), ends = ct === 'line' && ser.length > 1 && ser.length <= 4 && W > 620;
    hi = Math.ceil(hi / step - 1e-9) * step; lo = Math.floor(lo / step + 1e-9) * step;
    const L = 62, R = ends ? 110 : 14, T = 14, B = 30, sw = (W - L - R) / n, cx = i => L + sw * (i + .5), y = z => T + (hi - z) * (H - T - B) / (hi - lo);
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" class="o-svg" role="group">';
    for (let z = lo; z <= hi + step / 2; z += step) { const Y = y(z), zero = Math.abs(z) < step / 1e6; s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y + '" y2="' + Y + '" stroke="' + (zero ? '#c2c2c2' : '#e7e7e7') + '"/><text x="' + (L - 8) + '" y="' + (Y + 4) + '" text-anchor="end" class="ax">' + e(DO.short(zero ? 0 : z)) + '</text>'; }
    const every = Math.max(1, Math.ceil(50 / sw)), last = n - 1;
    bk.forEach((b, i) => { if ((last - i) % every === 0) s += '<text x="' + cx(i) + '" y="' + (H - 9) + '" text-anchor="middle" class="ax">' + e(b.s || b.l) + '</text>'; });
    if (ct === 'bar') {
      const y0 = y(0), seg = (x, w, a, z, c, cap) => { // مستطيل من a لـ z بحافة مدورة عند طرف القيمة بس
        const t = Math.min(a, z), h = Math.abs(a - z); if (h < .6) return '';
        const r = cap ? Math.min(4, w / 2, h) : 0, up = z < a;
        return '<path d="' + (up ? 'M' + x + ' ' + a + 'V' + (t + r) + 'Q' + x + ' ' + t + ' ' + (x + r) + ' ' + t + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + t + ' ' + (x + w) + ' ' + (t + r) + 'V' + a : 'M' + x + ' ' + a + 'V' + (z - r) + 'Q' + x + ' ' + z + ' ' + (x + r) + ' ' + z + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + z + ' ' + (x + w) + ' ' + (z - r) + 'V' + a) + 'Z" fill="' + c + '"/>';
      };
      bk.forEach((b, i) => {
        if (stack) {
          const w = Math.min(24, sw * .62), x0 = cx(i) - w / 2; let p = 0, q = 0;
          const vis = ser.map(z => ({ z, n: V(b, z) })).filter(z => z.n), lp = vis.filter(z => z.n > 0).pop(), lq = vis.filter(z => z.n < 0).pop();
          vis.forEach(o => { if (o.n > 0) { const a = y(p), z = y(p + o.n); s += seg(x0, w, p ? a - 2 : a, Math.min(z, a - 2.6), o.z.c, o === lp); p += o.n; } else { const a = y(q), z = y(q + o.n); s += seg(x0, w, q ? a + 2 : a, Math.max(z, a + 2.6), o.z.c, o === lq); q += o.n; } });
        } else {
          const w = Math.max(1.5, Math.min(24, (sw * .7 - 2 * (ser.length - 1)) / ser.length)), x0 = cx(i) - (w * ser.length + 2 * (ser.length - 1)) / 2;
          ser.forEach((z, j) => { s += seg(x0 + j * (w + 2), w, y0, y(V(b, z)), z.c, true); });
        }
      });
      s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(0) + '" y2="' + y(0) + '" stroke="#c2c2c2"/>';
    } else {
      const tail = [];
      ser.forEach(z => {
        const p = bk.map((b, i) => cx(i).toFixed(1) + ' ' + y(V(b, z)).toFixed(1));
        if (n > 1) s += '<path d="M' + p.join('L') + '" fill="none" stroke="' + z.c + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
        if (n <= 24) bk.forEach((b, i) => { s += '<circle cx="' + cx(i) + '" cy="' + y(V(b, z)) + '" r="4" fill="' + z.c + '" stroke="#fff" stroke-width="2"/>'; });
        tail.push({ y: y(V(bk[last], z)), l: z.l, c: z.c });
      });
      if (ends) { tail.sort((a, b) => a.y - b.y); for (let i = 1; i < tail.length; i++) if (tail[i].y - tail[i - 1].y < 15) tail[i].y = tail[i - 1].y + 15; tail.forEach(t => { s += '<text x="' + (cx(last) + 12) + '" y="' + (t.y + 4) + '" text-anchor="start" direction="ltr" class="dl">' + e(t.l) + '</text>'; }); }
    }
    bk.forEach((b, i) => { const m = mark(b); s += '<rect class="hit" x="' + (L + sw * i) + '" y="' + T + '" width="' + sw + '" height="' + (H - T - B) + '" data-bar="' + m + '" tabindex="0" role="button" aria-label="' + e(b.a || b.l + ': ' + this.fmt(b.v) + unit) + '"/>'; });
    return '<div class="o-plot">' + s + '</svg></div>';
  },
  /* أعمدة أفقية للأسماء (عميل، صنف، بند...): الاسم والقيمة مكتوبين جنب كل عمود */
  vwHBars(bk, V, ser, mark, fmt, unit, v) {
    const e = DO.esc, many = ser.length > 1, stack = DO.stacked = many && (v.st ? v.st === 'stack' : ser.length > 2);
    let hi = 0, lo = 0;
    bk.forEach(b => { if (stack) { let p = 0, q = 0; ser.forEach(s => { const z = V(b, s); if (z > 0) p += z; else q += z; }); hi = Math.max(hi, p); lo = Math.min(lo, q); } else ser.forEach(s => { const z = V(b, s); hi = Math.max(hi, z); lo = Math.min(lo, z); }); });
    const span = hi - lo || 1, pc = z => (z / span * 100).toFixed(2), bar = (from, z, c, neg) => '<i class="' + (neg ? 'neg' : '') + '" style="right:' + pc(from) + '%;width:' + pc(Math.abs(z)) + '%;background:' + c + '"></i>';
    return '<div class="o-hb' + (many && !stack ? ' multi' : '') + '">' + bk.map(b => {
      const m = mark(b);
      let t = '';
      if (stack) { let p = -lo, q = -lo; t = '<span class="o-hbt">' + ser.map(s => { const z = V(b, s); if (!z) return ''; if (z > 0) { const h = bar(p, z, s.c); p += z; return h; } q += z; return bar(q, z, s.c, true); }).join('') + '</span>'; }
      else t = ser.map(s => { const z = V(b, s); return '<span class="o-hbt">' + (z ? bar(z > 0 ? -lo : z - lo, z, many ? s.c : z < 0 ? DO.SERIES[7] : b.rest ? DO.REST : s.c, z < 0) : '') + '</span>'; }).join('');
      return '<div class="o-hbr" data-bar="' + m + '" tabindex="0" role="button" aria-label="' + e(b.l + ': ' + fmt(b.v) + unit) + '"><span class="o-hbl" title="' + e(b.l) + '">' + e(b.l) + '</span><span class="o-hbs">' + t + '</span><b class="o-hbv' + (b.v < 0 ? ' neg' : '') + '">' + e(fmt(b.v)) + '</b></div>';
    }).join('') + '</div>';
  },
  /* النِسب: شريط واحد متقسم (أكبر 5 والباقي «أخرى») وجنبه القيم */
  vwShare(bk, V, ser, mark, fmt, unit) {
    const e = DO.esc, pos = bk.filter(b => b.v > 0).sort((a, b) => b.v - a.v), neg = bk.length - pos.length, top = pos.length > 6 ? pos.slice(0, 5) : pos, rest = pos.slice(top.length);
    const parts = top.concat(rest.length ? [{ k: '__rest', rest: true, l: 'أخرى (' + rest.length + ')', v: this.round(rest.reduce((s, b) => s + b.v, 0)), rows: [], by: {} }] : []), sum = parts.reduce((s, b) => s + b.v, 0) || 1, col = (b, i) => b.rest ? DO.REST : DO.SERIES[i], one = [{ l: '', all: true }];
    if (!parts.length) return '<p class="o-none">مفيش قيم موجبة تتقسم</p>';
    const ms = parts.map((b, i) => mark(b, { rows: [{ l: this.fmt(this.rnd(b.v / sum * 100, 1)) + '% من الإجمالي', v: fmt(b.v) + unit, c: col(b, i) }], total: '' })); void one; void ser; void V;
    return '<div class="o-share"><div class="o-seg">' + parts.map((b, i) => '<i data-bar="' + ms[i] + '" tabindex="0" role="button" aria-label="' + e(b.l + ': ' + fmt(b.v) + unit) + '" style="flex:' + (b.v / sum) + ' 1 0;background:' + col(b, i) + '"></i>').join('') + '</div><ul>'
      + parts.map((b, i) => '<li data-bar="' + ms[i] + '" tabindex="0" role="button"><i style="background:' + col(b, i) + '"></i><span>' + e(b.l) + '</span><b>' + e(fmt(b.v)) + '</b><em>' + e(this.fmt(this.rnd(b.v / sum * 100, 1)) + '%') + '</em></li>').join('') + '</ul>' + (neg ? '<p class="o-note">' + neg + ' بند قيمته صفر أو بالسالب مش داخل في النِسب</p>' : '') + '</div>';
  },
  vwBarClick(i) { const m = DO.chart && DO.chart.marks[i]; this.chartTip.show = false; if (m && !m.rest) this.vwDrill([m.g], [m.k], DO.last, { l: m.l }); },
  vwHover(ev) {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-bar]') : null, at = el && el.closest('[data-ch]'), ch = at ? DO.charts[at.dataset.ch] : DO.chart, m = el && ch ? ch.marks[+el.dataset.bar] : null;
    if (!m) { if (this.chartTip.show) this.chartTip.show = false; return; }
    let x = ev.clientX, y = ev.clientY;
    if (x === undefined || ev.type === 'focusin') { const b = el.getBoundingClientRect(); x = b.left + b.width / 2; y = b.top + 24; }
    const w = 190;
    Object.assign(this.chartTip, { show: true, x: Math.max(8, Math.min(x + 14, window.innerWidth - w - 8)), y: Math.max(8, Math.min(y + 14, window.innerHeight - 60 - m.rows.length * 24)), t: m.l, rows: m.rows.concat(m.total ? [{ l: 'الإجمالي', v: m.total, c: '' }] : []) });
  }
}));
