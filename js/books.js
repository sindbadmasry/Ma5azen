/* المخزن الخاص والمخزن المقفول
 * - المخزن الخاص: حساباته لوحده (فواتيره ومصروفاته وخزنته وعماله وأصوله) ومش بتدخل في حسابات الشركة ولا تقاريرها.
 *   بتفتح حساباته من قايمة الشركة فوق أو من صفحة المخزن، وكل الشاشات والتقارير بتشتغل عليه هو بس.
 * - المخزن المقفول: خلص شغله واتسوّى (مفيهوش بضاعة ولا فلوس) فبيختفي من البرنامج، واسمه بس بيفضل في المخازن.
 * التحويل والإلغاء بتنبيه وكود تأكيد لصاحب الشركة. البيانات الأصلية في rawData، واللي بتتعرض في data حسب الحسابات المفتوحة */
window.KhordaParts.push(() => ({
  whBook: '',
  rawData: null,
  privW: { show: false, wh: null, kind: 'private', on: true, code: '', input: '', notes: [], block: '' },

  whSetList(d, k) {
    const r = ((d || {}).Settings || []).find(x => x.Key === k);
    try { const a = JSON.parse(r && r.Value || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; }
  },
  get privateWhs() { return this.whSetList(this.rawData || this.data, 'Private_WH'); },
  get closedWhs() { return this.whSetList(this.rawData || this.data, 'Closed_WH'); },
  isPrivateWh(id) { return this.privateWhs.includes(String(id)); },
  isClosedWh(id) { return this.closedWhs.includes(String(id)); },
  /* مخزن خاص وحساباته مش مفتوحة: أرقامه مش هنا، فمتتعرضش أصفار */
  whAway(id) { return this.isPrivateWh(id) && this.whBook !== String(id); },
  get bookLocked() { return !!(this.user && this.user.warehouse && this.isPrivateWh(this.user.warehouse)); },
  get bookName() { return this.whBook ? this.whName(this.whBook) : ''; },
  /* كل المخازن لشاشة المخازن: المفتوحة، والخاصة، والمقفولة (باسمها بس) */
  get whListAll() {
    const all = (this.rawData || this.data).Warehouses || [];
    if (this.whBook) return all.filter(w => String(w.ID) === this.whBook);
    return all;
  },

  /* البيانات اللي بتتعرض: حسابات الشركة، أو حسابات مخزن خاص واحد */
  scopeData(d) {
    const priv = this.whSetList(d, 'Private_WH'), closed = this.whSetList(d, 'Closed_WH');
    let book = this.user && this.user.warehouse && priv.includes(String(this.user.warehouse)) ? String(this.user.warehouse) : String(this.whBook || '');
    if (book && !priv.includes(book)) book = '';
    this.whBook = book;
    if (!priv.length && !closed.length) return d;
    const P = new Set(priv), wb = w => { w = w == null ? '' : String(w); return P.has(w) ? w : ''; };
    const cbW = {};
    (d.Warehouses || []).forEach(w => { if (w.Cashbox_ID) cbW[w.Cashbox_ID] = String(w.ID); });
    (d.Cashboxes || []).forEach(c => { if (c.Warehouse_ID) cbW[c.ID] = String(c.Warehouse_ID); });
    const cb = id => id ? wb(cbW[id]) : '';
    const idx = n => { const m = {}; (d[n] || []).forEach(r => { m[r.ID] = r; }); return m; };
    const inv = {}; (d.Transactions || []).forEach(t => { inv[t.Invoice_ID || t.ID] = t; });
    const wk = idx('Workers'), as = idx('Assets');
    const SHARED = ['Materials', 'Parties', 'Partners', 'Vehicles', 'Settings', 'Users', 'Prices', 'AuditLog', 'Approvals', 'Requests', 'InterCompany'];
    const of = (n, r) => {
      if (n === 'Warehouses') return wb(r.ID);
      if (n === 'Cashboxes') return cb(r.ID);
      if (r.Warehouse_ID) return wb(r.Warehouse_ID);
      if (n === 'Taxes' && inv[r.Ref_ID]) return wb(inv[r.Ref_ID].Warehouse_ID);
      if (n === 'Attendance') return wk[r.Worker_ID] ? wb(wk[r.Worker_ID].Warehouse_ID) : '';
      if (n === 'AssetTx') return as[r.Asset_ID] ? wb(as[r.Asset_ID].Warehouse_ID) : cb(r.Cashbox_ID);
      if (n === 'StockMoves') return [wb(r.From_Warehouse), wb(r.To_Warehouse)];
      if (n === 'CashTransfers') return [cb(r.From_Cashbox), cb(r.To_Cashbox)];
      return cb(r.Cashbox_ID);
    };
    const out = Object.assign({}, d);
    Object.keys(d).forEach(n => {
      if (!Array.isArray(d[n]) || SHARED.includes(n)) return;
      out[n] = d[n].filter(r => { const b = of(n, r); return Array.isArray(b) ? b.includes(book) : b === book; });
    });
    if (closed.length) out.Warehouses = out.Warehouses.filter(w => !closed.includes(String(w.ID)));
    // الكمية في الصنف = اللي في مخازن الحسابات دي بس
    const q = {}; out.Stock.forEach(s => { q[s.Material_ID] = (q[s.Material_ID] || 0) + (Number(s.Qty) || 0); });
    out.Materials = (d.Materials || []).map(m => Object.assign({}, m, { Stock: Math.round((q[m.ID] || 0) * 10000) / 10000 }));
    if (book) {
      // الأرصدة الافتتاحية للعملاء والشركاء وبداية مراجعة رأس المال بتاعة الشركة
      out.Parties = (d.Parties || []).map(p => Object.assign({}, p, { Opening_Balance: 0 }));
      out.Partners = (d.Partners || []).map(p => Object.assign({}, p, { Opening_Balance: 0 }));
      out.Settings = (d.Settings || []).filter(s => s.Key !== 'Equity_Base');
    }
    return out;
  },
  rescope() { if (this.rawData) this.data = this.scopeData(this.rawData); },
  switchBook(id) {
    if (this.bookLocked) return;
    this.whBook = id ? String(id) : '';
    this.storageSet('scrap_book', this.whBook);
    this.filter.wh = ''; this.stockWh = ''; this.navOpen = '';
    this.rescope();
    this.openLauncher ? this.openLauncher() : this.go('home');
    this.notify(this.whBook ? 'فتحت حسابات ' + this.bookName + ' (مخزن خاص)' : 'رجعت لحسابات الشركة');
  },

  /* ---------- التحويل لخاص أو الدمج، والإقفال أو الرجوع للشغل ---------- */
  whRaw(id) { return ((this.rawData || this.data).Warehouses || []).find(w => String(w.ID) === String(id)); },
  whOthersOpen(id) { return ((this.rawData || this.data).Warehouses || []).filter(w => String(w.ID) !== String(id) && !this.isPrivateWh(w.ID) && !this.isClosedWh(w.ID)).length; },
  openPrivW(w, kind, on) {
    const notes = []; let block = '';
    const name = w.Name, raw = this.rawData || this.data;
    const cbs = (raw.Cashboxes || []).filter(c => String(c.Warehouse_ID) === String(w.ID) || String(w.Cashbox_ID) === String(c.ID));
    if (kind === 'private' && on) {
      if (!this.whOthersOpen(w.ID)) block = 'لازم يفضل للشركة مخزن واحد على الأقل مش خاص.';
      notes.push('كل فواتير ومصروفات وحركات «' + name + '» وخزنته وعماله وأصوله هتطلع من حسابات الشركة وتقاريرها.');
      notes.push('هتفتح حساباته لوحده من قايمة الشركة فوق، وتقاريره منفصلة.');
      notes.push('مفيش نقل بضاعة ولا تحويل فلوس بينه وبين مخازن وخزن الشركة.');
      const cross = (raw.StockMoves || []).filter(m => m.From_Warehouse && m.To_Warehouse && (String(m.From_Warehouse) === String(w.ID)) !== (String(m.To_Warehouse) === String(w.ID))).length;
      if (cross) notes.push('تنبيه: فيه ' + cross + ' نقل بضاعة قديم بينه وبين مخزن تاني، وهيظهر في الحسابين.');
    } else if (kind === 'private') {
      notes.push('كل حسابات «' + name + '» هتتدمج تاني في حسابات الشركة وتقاريرها من أول يوم.');
      notes.push('أرقام الشركة (الخزن والأرباح والمخزون ورأس المال) هتتغير بحساباته.');
      if ((raw.Users || []).some(u => String(u.Warehouse_ID) === String(w.ID))) notes.push('الموظفين التابعين له هيشوفوا حسابات الشركة زي باقي المخازن.');
    } else if (on) {
      const left = (raw.Stock || []).filter(s => String(s.Warehouse_ID) === String(w.ID) && Math.abs(Number(s.Qty) || 0) > 0.0001);
      const money = cbs.filter(c => !this.isGen(c)).map(c => [c, this.round(this.cbBalRaw(c.ID))]).filter(x => Math.abs(x[1]) >= 0.01);
      if (!this.whOthersOpen(w.ID)) block = 'لازم يفضل للشركة مخزن واحد على الأقل شغال.';
      else if (left.length) block = 'لسه فيه ' + left.length + ' صنف في المخزن. سوّيهم الأول (بيع أو نقل أو هالك أو جرد) وبعدين اقفله.';
      else if (money.length) block = 'خزنة ' + money.map(x => x[0].Name + ' فيها ' + this.fmt(x[1])).join('، ') + '. حوّل الفلوس لخزنة تانية الأول.';
      notes.push('«' + name + '» هيختفي من كل البرنامج (الفواتير والنقل والتقارير والاختيارات)، واسمه بس هيفضل في شاشة المخازن.');
      notes.push('حركاته القديمة هتفضل محسوبة في الحسابات زي ما هي.');
    } else {
      notes.push('«' + name + '» هيرجع يظهر في البرنامج وتقدر تسجّل عليه تاني.');
    }
    this.privW = { show: true, wh: w, kind, on, code: '', input: '', notes, block };
  },
  isGen(c) { return c.Is_General === 'نعم'; },
  cbBalRaw(id) {
    if (!this.rawData || this.rawData === this.data) return this.cashboxBalance(id);
    const bk = this.data; this.data = this.rawData; let v = 0;
    try { v = this.cashboxBalance(id); } finally { this.data = bk; }
    return v;
  },
  get privTitle() { const p = this.privW; if (!p.wh) return ''; return p.kind === 'private' ? (p.on ? 'تحويل «' + p.wh.Name + '» لمخزن خاص' : 'دمج «' + p.wh.Name + '» مع حسابات الشركة') : (p.on ? 'إنهاء عمل «' + p.wh.Name + '» وإخفاؤه' : 'رجوع «' + p.wh.Name + '» للشغل'); },
  async privCode() {
    const res = await this.callApi('requestCode', { purpose: 'private' });
    if (!res || !res.success) return this.notify(res && res.error || 'خطأ', 'error');
    this.privW.code = res.code; this.privW.input = '';
  },
  async privRun() {
    const p = this.privW;
    if (!p.input.trim()) return this.notify('اكتب كود التأكيد', 'error');
    const act = p.kind === 'private' ? 'setPrivateWh' : 'setClosedWh';
    const ok = await this.run(act, { id: p.wh.ID, on: p.on, code: p.input.trim() }, 'تم');
    if (ok) { this.privW.show = false; if (p.kind === 'private' && !p.on && this.whBook === String(p.wh.ID)) this.switchBook(''); }
    else this.privW.code = '';
  }
}));
