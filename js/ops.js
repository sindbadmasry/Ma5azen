/* التشغيل: العربيات والنقل (اختياري)، ربحية العملاء والموردين، ميزانية المصروفات */
window.KhordaParts.push(() => ({
  veh: { show: false, form: null },
  bud: { show: false, month: '', edit: null },

  /* ---------- العربيات ---------- */
  get vehiclesOn() { return this.setting('Feature_Vehicles', '') === 'نعم'; },
  get vehicles() { return (this.data.Vehicles || []).slice().sort((a, b) => (a.Owner === 'شركة' ? 0 : 1) - (b.Owner === 'شركة' ? 0 : 1) || String(a.Name).localeCompare(String(b.Name), 'ar')); },
  get activeVehicles() { return this.vehicles.filter(v => v.Active !== 'لا'); },
  vehicleById(id) { return (this.data.Vehicles || []).find(v => String(v.ID) === String(id)); },
  vehicleName(id) { if (id === 'SUP') return 'على الطرف'; const v = this.vehicleById(id); return v ? v.Name : ''; },
  /* لما تختار عربية في الفاتورة: السواق والرقم والناقل بيتملوا لوحدهم */
  pickVehicle(id) {
    const f = this.invForm; f.Vehicle_ID = id;
    const v = this.vehicleById(id); if (!v) return;
    if (v.Driver) f.Driver = v.Driver;
    if (v.Plate) f.Truck_No = v.Plate;
    if (v.Owner === 'خارجي' && f.T) { f.T.on = true; if (v.Owner_Party) { f.T.Party = v.Owner_Party; f.T.Pay = 'credit'; } }
  },
  openVehicles(tab) { this.openRep(tab === 'list' ? 'vehicles' : 'fleetrep'); },
  newVehicle(v) { this.veh.show = true; this.veh.form = v ? { ID: v.ID, Name: v.Name, Plate: v.Plate, Owner: v.Owner || 'شركة', Owner_Party: v.Owner_Party || '', Driver: v.Driver, Active: v.Active !== 'لا', Notes: v.Notes } : { ID: '', Name: '', Plate: '', Owner: 'شركة', Owner_Party: '', Driver: '', Active: true, Notes: '' }; },
  async saveVehicle() { if (await this.run('saveVehicle', this.veh.form, 'تم الحفظ')) this.veh = { show: false, form: null }; },
  async toggleVehicles(on) {
    await this.secSave('Feature_Vehicles', on ? 'نعم' : '', on ? 'العربيات والنقل اتفعلت' : 'العربيات والنقل اتقفلت');
  },
  /* تقرير النقل للفترة المختارة: نقلات وأطنان ومصاريف كل عربية، وتكلفة نقل الطن */
  get vehicleReport() { return memo('vehRep:' + this.filter.from + ':' + this.filter.to, this.data, () => this.vehicleRep()); },
  vehicleRep() {
    const inR = d => this.inRange(d), R = {};
    const row = id => R[id] || (R[id] = { id, name: id === 'SUP' ? 'على المورد / العميل' : id === '' ? 'نقل من غير عربية محددة' : this.vehicleName(id) || id, owner: id === 'SUP' ? 'الطرف' : id === '' ? '' : (this.vehicleById(id) || {}).Owner || '', trips: 0, kg: 0, cost: 0, fuel: 0, inv: [] });
    this.invoices.filter(i => inR(i.Date)).forEach(i => {
      const vid = String((i.lines[0] || {}).Vehicle_ID || '');
      const tr = (this.data.Expenses || []).some(e => e.Ref_ID === i.ID);
      if (!vid && !tr) return;
      const r = row(vid); r.trips++; r.inv.push(i.ID);
      i.lines.forEach(l => { if (this.kgU(this.unitOf(l.Material_ID))) r.kg += this.num(l.Qty); });
    });
    (this.data.Expenses || []).filter(e => inR(e.Date) && (e.Vehicle_ID || (e.Ref_ID && e.Category === 'نقل'))).forEach(e => {
      let vid = String(e.Vehicle_ID || '');
      if (!vid && e.Ref_ID) { const i = this.invoices.find(x => x.ID === e.Ref_ID); vid = i ? String((i.lines[0] || {}).Vehicle_ID || '') : ''; if (vid === 'SUP') vid = ''; }
      const r = row(vid); r.cost += this.num(e.Amount); if (!e.Ref_ID) r.fuel += this.num(e.Amount);
    });
    const rows = Object.values(R).map(r => ({ ...r, tons: this.rnd(r.kg / 1000, 3), cost: this.round(r.cost), perTon: r.kg > 0 ? this.round(r.cost / (r.kg / 1000)) : 0 }));
    const ext = rows.filter(r => r.owner === 'خارجي' && r.kg > 0), extT = ext.reduce((s, r) => s + r.kg, 0), extAvg = extT ? ext.reduce((s, r) => s + r.cost, 0) / (extT / 1000) : 0;
    rows.forEach(r => { r.vsExt = r.owner === 'شركة' && extAvg && r.perTon ? this.round(r.perTon - extAvg) : null; });
    return { rows: rows.sort((a, b) => b.kg - a.kg), extAvg: this.round(extAvg) };
  },
  vehVs(r) { return r.vsExt === null ? '' : r.vsExt > 0 ? 'أغلى من الخارجي بـ ' + this.fmt(r.vsExt) : 'أوفر من الخارجي بـ ' + this.fmt(-r.vsExt); },
  printVehicles(rows) {
    const V = this.vehicleReport, R = rows || V.rows, S = k => this.round(R.reduce((s, r) => s + this.num(r[k]), 0), 3);
    this.printHtml('تقرير النقل', this.docHtml({
      title: 'تقرير النقل', info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], ['متوسط الطن بالخارجي', V.extAvg && this.fmt(V.extAvg) + ' ج']],
      tables: [{ none: 'مفيش نقلات في الفترة دي', head: ['العربية', 'الملكية', 'نقلات', 'طن', 'التكلفة', 'الطن بكام', 'المقارنة'], cls: ['r', 'r', 'n', 'n', 'n', 'n', 'r'],
        rows: R.map(r => [r.name, r.owner === 'شركة' ? 'ملك الشركة' : r.owner === 'خارجي' ? 'خارجية' : '', r.trips, this.qfmt(r.tons), r.cost, r.perTon || '—', this.vehVs(r)]).concat(R.length ? [{ k: 't', c: [{ t: 'الإجمالي', s: 2 }, S('trips'), this.qfmt(R.reduce((s, r) => s + r.tons, 0)), S('cost'), { t: '', s: 2 }] }] : []) }],
      notes: ['التكلفة = أجرة النقل في الفواتير + مصاريف العربية (سولار، سواق، صيانة) اللي اتسجلت عليها.']
    }));
  },

  /* ---------- ربحية العملاء (tab = c) وتقييم الموردين (tab = s) للفترة المختارة ---------- */
  /* متوسط أيام التحصيل: المدفوعات بتسدد أقدم فلوس الأول */
  payDays(name, side) {
    const rows = this.partyRows(name), deb = side === 'c' ? 'a' : 'b', cre = side === 'c' ? 'b' : 'a';
    const q = rows.filter(r => this.num(r[deb]) > 0 && !r.opening).map(r => ({ d: new Date(r.date), v: this.num(r[deb]) }));
    let w = 0, s = 0, i = 0;
    rows.filter(r => this.num(r[cre]) > 0).forEach(r => {
      let left = this.num(r[cre]); const d = new Date(r.date);
      while (left > 0.001 && i < q.length) { const take = Math.min(left, q[i].v); w += take * Math.max(0, (d - q[i].d) / 864e5); s += take; left -= take; q[i].v -= take; if (q[i].v < 0.001) i++; }
    });
    return s ? Math.round(w / s) : null;
  },
  profitList(tab) { return memo('prof:' + tab + ':' + this.filter.from + ':' + this.filter.to, this.data, () => this.profitCalc(tab)); },
  profitCalc(tab) {
    const inR = d => this.inRange(d), sale = tab === 'c', P = {};
    const row = n => P[n] || (P[n] = { name: n, total: 0, cost: 0, kg: 0, disc: 0, wo: 0, count: 0, discKg: 0, tr: 0, mats: {} });
    this.invoices.filter(i => inR(i.Date) && i.Type === (sale ? 'بيع' : 'شراء')).forEach(i => {
      const r = row(String(i.Party).trim()); if (!i.Return_Of) r.count++; r.total += this.num(i.Total); r.cost += this.num(i.Cost);
      i.lines.forEach(l => {
        const kg = this.kgU(this.unitOf(l.Material_ID)) ? this.num(l.Qty) : 0; r.kg += kg; r.disc += this.num(l.Disc_Amount);
        if (kg) { r.discKg += this.num(l.Disc_Qty); const m = r.mats[l.Material_ID] || (r.mats[l.Material_ID] = { kg: 0, v: 0 }); m.kg += kg; m.v += this.num(l.Total); }
      });
      (this.data.Expenses || []).filter(e => e.Ref_ID === i.ID).forEach(e => { r.tr += this.num(e.Amount); });
    });
    (this.data.WriteOffs || []).filter(w => inR(w.Date)).forEach(w => {
      const n = String(w.Party).trim(); if (!P[n]) return;
      if (sale && w.Type !== 'خصم مكتسب') P[n].wo += this.num(w.Amount);
      if (!sale && w.Type === 'خصم مكتسب') P[n].wo += this.num(w.Amount);
    });
    // متوسط سعر الطن لكل صنف عند كل الموردين (عشان نقارن)
    const avg = {};
    if (!sale) Object.values(P).forEach(r => Object.entries(r.mats).forEach(([id, m]) => { const a = avg[id] || (avg[id] = { kg: 0, v: 0 }); a.kg += m.kg; a.v += m.v; }));
    return Object.values(P).map(r => {
      const gross = this.round(r.total - r.cost), net = this.round(gross - r.wo);
      let idx = null;
      if (!sale) { let base = 0, paid = 0; Object.entries(r.mats).forEach(([id, m]) => { if (avg[id] && avg[id].kg) { base += m.kg * avg[id].v / avg[id].kg; paid += m.v; } }); idx = base ? this.round((paid / base - 1) * 100, 1) : null; }
      return { ...r, total: this.round(r.total), cost: this.round(r.cost), gross, net, margin: r.total ? this.round(net / r.total * 100, 1) : 0, tons: this.rnd(r.kg / 1000, 3),
        perTon: r.kg ? this.round(r.total / (r.kg / 1000)) : 0, idx, impurity: r.kg + r.discKg ? this.round(r.discKg / (r.kg + r.discKg) * 100, 1) : 0,
        trTon: r.kg ? this.round(r.tr / (r.kg / 1000)) : 0, days: this.payDays(r.name, sale ? 'c' : 's'), bal: this.round(this.partyBalance(r.name)) };
    }).sort((a, b) => sale ? b.net - a.net : b.total - a.total);
  },
  printProfit(tab, rows) {
    const sale = tab !== 's', R = rows || this.profitList(tab || 'c'), title = sale ? 'ربحية العملاء' : 'تقييم الموردين';
    const S = k => this.round(R.reduce((s, r) => s + this.num(r[k]), 0)), days = v => v === null ? '—' : v + ' يوم', T = S('total'), tons = this.qfmt(R.reduce((s, r) => s + r.tons, 0));
    const total = !R.length ? [] : [{ k: 't', c: sale ? ['الإجمالي', tons, T, S('wo') || '—', S('net'), (T ? this.round(S('net') / T * 100, 1) : 0) + '%', '', S('bal')] : ['الإجمالي', tons, T, { t: '', s: 5 }] }];
    this.printHtml(title, this.docHtml({
      title, info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], [sale ? 'عدد العملاء' : 'عدد الموردين', R.length]],
      tables: [Object.assign({ none: 'مفيش فواتير في الفترة دي' }, sale ? { head: ['العميل', 'أطنان', 'مبيعات', 'خصم/معدوم', 'صافي الربح', 'هامش', 'بيسدد بعد', 'رصيده'], cls: ['r', 'n', 'n', 'n', 'n', 'n', 'n', 'n'],
        rows: R.map(r => [r.name, this.qfmt(r.tons), r.total, r.wo || '—', r.net, r.margin + '%', days(r.days), r.bal || '—']).concat(total) }
        : { head: ['المورد', 'أطنان', 'مشتريات', 'متوسط الطن', 'مقارنة بالباقيين', 'شوائب', 'نقل الطن', 'بندفع له بعد'], cls: ['r', 'n', 'n', 'n', 'n', 'n', 'n', 'n'],
          rows: R.map(r => [r.name, this.qfmt(r.tons), r.total, r.perTon || '—', this.profIdx(r), r.impurity + '%', r.trTon || '—', days(r.days)]).concat(total) })],
      notes: [sale ? 'صافي الربح = المبيعات − تكلفتها − الخصم المسموح والديون المعدومة. «بيسدد بعد» = متوسط الأيام من الفاتورة لحد ما فلوسها اتحصلت.' : '«مقارنة بالباقيين» = سعره قصاد متوسط سعر نفس الأصناف عند كل الموردين في الفترة. «شوائب» = خصم الوزن من بضاعته.']
    }));
  },
  profIdx(r) { return r.idx === null ? '—' : r.idx > 0 ? 'أغلى ' + r.idx + '%' : r.idx < 0 ? 'أرخص ' + (-r.idx) + '%' : 'زي المتوسط'; },
  exportProfit(tab, list) {
    const sale = tab !== 's', R = list || this.profitList(tab || 'c');
    const head = sale ? ['العميل', 'الفواتير', 'أطنان', 'المبيعات', 'التكلفة', 'مجمل الربح', 'خصم وديون معدومة', 'صافي الربح', 'الهامش %', 'متوسط أيام التحصيل', 'عليه دلوقتي']
      : ['المورد', 'الفواتير', 'أطنان', 'المشتريات', 'متوسط الطن', 'أغلى/أرخص من المتوسط %', 'خصم الوزن (شوائب) %', 'نقل الطن', 'متوسط أيام الدفع', 'له دلوقتي'];
    const rows = R.map(r => sale ? [r.name, r.count, r.tons, r.total, r.cost, r.gross, r.wo, r.net, r.margin, r.days, r.bal] : [r.name, r.count, r.tons, r.total, r.perTon, r.idx, r.impurity, r.trTon, r.days, -r.bal]);
    this.exportExcel(sale ? 'customers-profit' : 'suppliers', [{ name: sale ? 'ربحية العملاء' : 'تقييم الموردين', head, rows }], (sale ? 'ربحية العملاء' : 'تقييم الموردين') + ' ' + (this.filter.from || 'من البداية') + ' — ' + (this.filter.to || this.today()));
  },

  /* ---------- ميزانية المصروفات الشهرية ---------- */
  get budgets() { try { const b = JSON.parse(this.setting('Budgets', '') || '{}'); return b && typeof b === 'object' ? b : {}; } catch (e) { return {}; } },
  get budgetCats() { return this.uniq((this.data.Expenses || []).map(e => e.Category).concat(Object.keys(this.budgets))); },
  budgetRows(month) {
    month = month || this.thisMonth();
    const B = this.budgets, spent = {};
    (this.data.Expenses || []).filter(e => this.dateKey(e.Date).slice(0, 7) === month && e.In_Cost !== 'نعم').forEach(e => { const c = String(e.Category || e.Description || '').trim(); spent[c] = (spent[c] || 0) + this.num(e.Amount); });
    const cats = this.uniq(Object.keys(B).concat(Object.keys(spent)));
    const days = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(), passed = month === this.thisMonth() ? new Date().getDate() : days;
    return cats.map(c => { const b = this.num(B[c]), s = this.round(spent[c] || 0); return { cat: c, budget: b, spent: s, pct: b ? Math.round(s / b * 100) : null, left: b ? this.round(b - s) : null, pace: b && passed < days ? this.round(s / passed * days) : null }; })
      .sort((a, b) => (b.pct === null ? -1 : b.pct) - (a.pct === null ? -1 : a.pct) || b.spent - a.spent);
  },
  budgetText(r) { return r.budget ? (r.pct >= 100 ? 'عدّى الميزانية بـ ' + this.fmt(-r.left) : 'فاضل ' + this.fmt(r.left)) + (r.pace && r.pace > r.budget && r.pct < 100 ? ' — بالمعدل ده هيوصل ' + this.fmt(r.pace) : '') : 'من غير ميزانية'; },
  get budMonth() { return this.bud.month || this.thisMonth(); },
  printBudgets(rows) {
    const R = rows || this.budgetRows(this.budMonth), S = k => this.round(R.reduce((s, r) => s + this.num(r[k]), 0));
    this.printHtml('ميزانية المصروفات', this.docHtml({
      title: 'ميزانية المصروفات', no: 'شهر ' + this.budMonth, info: [['عدد البنود', R.length], ['عدّى الميزانية', R.filter(r => r.pct >= 100).length + ' بند'], ['حتى', this.today()]],
      tables: [{ none: 'مفيش مصروفات ولا ميزانية للشهر ده', head: ['البند', 'اتصرف', 'الميزانية', 'النسبة', 'الموقف'], cls: ['r', 'n', 'n', 'n', 'r'],
        rows: R.map(r => [r.cat, r.spent, r.budget || '—', r.budget ? r.pct + '%' : '—', this.budgetText(r)]).concat(R.length ? [{ k: 't', c: ['الإجمالي', S('spent'), S('budget') || '—', '', ''] }] : []) }]
    }));
  },
  get budgetNow() { return this.budgetRows(this.thisMonth()); },
  openBudgets() { this.bud = { show: false, month: this.thisMonth(), edit: null }; this.openRep('budget'); },
  editBudgets() { const B = this.budgets; this.bud.show = true; this.bud.edit = this.budgetCats.map(c => ({ cat: c, v: B[c] || '' })).concat([{ cat: '', v: '' }]); },
  async saveBudgets() {
    const o = {}; (this.bud.edit || []).forEach(r => { const c = String(r.cat || '').trim(); if (c && this.num(r.v) > 0) o[c] = this.num(r.v); });
    if (await this.secSave('Budgets', JSON.stringify(o), 'اتحفظت الميزانية')) { this.bud.edit = null; this.bud.show = false; }
  },
  /* تنبيه في شاشة المصروف لو هيعدّي ميزانية البند */
  get expBudgetNote() {
    const f = this.expForm; if (!f) return '';
    const c = String(f.Category || '').trim(), b = this.num(this.budgets[c]); if (!b) return '';
    const m = (f.Date || this.today()).slice(0, 7), r = this.budgetRows(m).find(x => x.cat === c);
    let spent = r ? r.spent : 0; if (f.ID) { const old = (this.data.Expenses || []).find(e => e.ID === f.ID); if (old && this.dateKey(old.Date).slice(0, 7) === m) spent -= this.num(old.Amount); }
    const after = this.round(spent + this.num(f.Amount));
    return after > b ? 'هيعدّي ميزانية «' + c + '» الشهر ده: ' + this.fmt(after) + ' من ' + this.fmt(b) + ' ج' : '';
  },

  /* ---------- تنبيهات التشغيل ---------- */
  get opsAlerts() {
    const A = [], over = this.budgetNow.filter(r => r.pct !== null && r.pct >= 100), near = this.budgetNow.filter(r => r.pct !== null && r.pct >= 80 && r.pct < 100);
    if (over.length) A.push({ k: 'budover', lvl: 'bad', icon: 'fa-chart-pie', t: over.length + ' بند مصروفات عدّى ميزانيته الشهر ده', s: over.slice(0, 3).map(r => r.cat + ' ' + r.pct + '%').join(' · '), go: () => { this.sec.show = false; this.openBudgets(); } });
    if (near.length) A.push({ k: 'budnear', lvl: 'warn', icon: 'fa-chart-pie', t: near.length + ' بند قرب يخلّص ميزانيته', s: near.slice(0, 3).map(r => r.cat + ' ' + r.pct + '%').join(' · '), go: () => { this.sec.show = false; this.openBudgets(); } });
    return A;
  }
}));
