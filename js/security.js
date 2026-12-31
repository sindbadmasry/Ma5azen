/* الأمان: صاحب الشركة والموافقات، قفل الفترة، مركز التنبيهات، النسخ اليومي، وجلسة القراءة */
const APR_SHEETS = { Return: ['Transactions', 'Invoice_ID'], Hold: ['Holds', 'Hold_ID'], Invoice: ['Transactions', 'Invoice_ID'], Transaction: ['Transactions', 'ID'], StockMove: ['StockMoves'], Sort: ['Sorts', 'Batch_ID'], Extract: ['Extracts', 'Batch_ID'],
  Settlement: ['Settlements'], PartnerTx: ['PartnerTx', 'Batch_ID'], Payment: ['Payments'], CashCount: ['CashCounts'], WriteOff: ['WriteOffs'], Expense: ['Expenses'], CashTransfer: ['CashTransfers'],
  PartyTransfer: ['PartyTransfers'], Advance: ['Advances'], WorkerTx: ['WorkerTx'], AssetTx: ['AssetTx'], Material: ['Materials'], Party: ['Parties'], Worker: ['Workers'], Cashbox: ['Cashboxes'],
  Warehouse: ['Warehouses'], Partner: ['Partners'], Asset: ['Assets'] };
const FIELD_AR = { Date: 'التاريخ', Party: 'الطرف', Amount: 'المبلغ', Description: 'البيان', Category: 'البند', Type: 'النوع', Cashbox_ID: 'الخزنة', Notes: 'ملاحظات', Holder: 'صاحب العهدة',
  Qty: 'الكمية', Unit_Price: 'السعر', Paid: 'المدفوع', Name: 'الاسم', Buy_Price: 'سعر الشراء', Sell_Price: 'سعر البيع', Material_ID: 'الصنف', Warehouse_ID: 'المخزن', Gross: 'الإجمالي',
  Opening_Balance: 'رصيد سابق', Partner_ID: 'الشريك', Advance_Holder: 'العهدة', From_Cashbox: 'من خزنة', To_Cashbox: 'إلى خزنة', From_Party: 'من', To_Party: 'إلى', Total: 'الإجمالي', Cost_Value: 'التكلفة',
  Material_Name: 'الصنف', Unit: 'الوحدة', Phone: 'التليفون', Kind: 'النوع', Min_Stock: 'حد التنبيه', Extract_Price: 'سعر الاستخلاص', For_Sorting: 'خلطة للفرز', Packages: 'العبوات', Credit_Limit: 'حد الائتمان', Tax_No: 'الرقم الضريبي', Number: 'رقم الشيك', Bank: 'البنك',
  Due_Date: 'الاستحقاق', Settle_Date: 'تاريخ الصرف', Status: 'الحالة', Direction: 'الاتجاه', From_Warehouse: 'من مخزن', To_Warehouse: 'إلى مخزن', Qty_Sent: 'المبعوت', Qty_Received: 'المستلم', Waste_Qty: 'الهالك', Truck_No: 'رقم العربية', Driver: 'السواق', Vehicle_ID: 'العربية', Plate: 'اللوحة', Owner: 'المالك',
  Job: 'الوظيفة', Pay_Type: 'نظام الأجر', Rate: 'الأجر', Active: 'نشط', Worker_ID: 'العامل', Period: 'الفترة', Days: 'الأيام', Share: 'النسبة', Location: 'المكان', Role: 'الدور', Username: 'المستخدم', Credit: 'آجل', Disc_Qty: 'خصم الوزن', Disc_Amount: 'خصم القيمة', Pack_Name: 'العبوة', Pack_Qty: 'عدد العبوات', Tare: 'الفارغ', Cost: 'التكلفة', Life_Months: 'العمر بالشهور', Salvage: 'قيمة الخردة', Purchase_Date: 'تاريخ الشراء', Disposal_Date: 'تاريخ البيع', Disposal_Price: 'سعر البيع', Opening: 'قبل البرنامج' };
const FIELD_TEXT = ['Phone', 'Number', 'Tax_No', 'Truck_No', 'Plate', 'Name', 'Username', 'Notes', 'Period', 'Bank', 'Driver'];

window.KhordaParts.push(() => ({
  sec: { show: false, tab: 'alerts', note: '' },
  alertAudit: [],
  readMode: { on: false, name: '', at: '', live: null },
  readW: { show: false, error: '', snaps: [], report: null, tab: 'bal' },

  /* ---------- صاحب الشركة والإعدادات ---------- */
  get ownerUser() { return String(this.setting('Owner_User', '') || '').trim(); },
  get isOwner() { return this.isAdmin && (!this.ownerUser || this.ownerUser === this.user.username); },
  get approvalOn() { return this.setting('Approval_On', '') === 'نعم' && !!this.ownerUser; },
  get lockDate() { return this.dateKey(this.setting('Lock_Date', '')) || ''; },
  get adminUsers() { return (this.data.Users || []).filter(u => u.Role === 'admin' && u.Active !== 'لا').map(u => u.Username); },
  async secSave(key, value, msg) {
    const res = await this.callApi('saveSetting', { key, value: value === undefined || value === null ? '' : String(value) }, null, { withData: true });
    if (res && res.success) { if (res.data) this.applyData(res.data); else await this.fetchData(); this.notify(msg || 'تم الحفظ'); return true; }
    this.notify(res && res.error || 'تعذر الحفظ', 'error'); return false;
  },
  setOwner(name) {
    if (!name) return this.confirmAction('إلغاء صاحب الشركة؟ الموافقات هتقف وأي مدير يقدر يعمل كل حاجة.', async () => { await this.secSave('Approval_On', ''); this.secSave('Owner_User', '', 'اتلغى'); });
    this.confirmAction('«' + name + '» هيبقى صاحب الشركة: هو بس اللي يوافق على التعديلات ويدير المستخدمين والأمان. متأكد؟', () => this.secSave('Owner_User', name, 'تم تحديد صاحب الشركة'));
  },
  setLock(day) {
    if (!day) return this.confirmAction('فتح كل الفترات؟ أي حد هيقدر يعدّل في العمليات القديمة.', () => this.secSave('Lock_Date', '', 'اتفتحت الفترات'));
    if (day > this.today()) return this.notify('ماينفعش تقفل يوم لسه ماجاش', 'error');
    this.confirmAction('قفل كل العمليات لحد ' + day + '؟ محدش هيقدر يضيف أو يعدّل أو يحذف حاجة بتاريخ لحد اليوم ده لحد ما تفتحها.', () => this.secSave('Lock_Date', day, 'اتقفلت الفترة لحد ' + day));
  },

  /* ---------- الموافقات ---------- */
  get approvals() { return (this.data.Approvals || []).slice().sort(this.byDateDesc); },
  get pendingApprovals() { return this.approvals.filter(a => a.Status === 'معلق'); },
  aprData(a) { try { return JSON.parse(a.Data || '{}'); } catch (e) { return {}; } },
  aprCurrent(a, d) {
    const m = /^(save|delete)(\w+)$/.exec(a.Action || ''); if (!m || !APR_SHEETS[m[2]]) return [];
    const [sheet, key] = APR_SHEETS[m[2]], id = String(m[1] === 'delete' ? (d.id || d.ID || '') : (d.ID || ''));
    if (!id) return [];
    return (this.data[sheet] || []).filter(r => String(r.ID) === id || (key && String(r[key]) === id));
  },
  aprVal(k, v) {
    if (v === undefined || v === null || v === '') return '—';
    if (/Date$/.test(k)) return this.dateKey(v);
    if (/Cashbox/.test(k)) return this.cbName(v) || v;
    if (/Warehouse/.test(k)) return this.whName(v) || v;
    if (k === 'Worker_ID') return this.workerName(v) || v;
    if (k === 'Vehicle_ID') return this.vehicleName(v) || v;
    if (k === 'Role') return this.roleName(v);
    if (FIELD_TEXT.includes(k)) return String(v);
    if (k === 'Material_ID') { const m = this.materialById(v); return m ? m.Name : v; }
    if (k === 'Partner_ID') return this.partnerName(v);
    if (typeof v === 'number' || /^-?\d+(\.\d+)?$/.test(String(v))) return this.fmt(this.num(v));
    return String(v);
  },
  aprLines(lines) {
    return (lines || []).map(l => { const u = this.unitOf(l.Material_ID), m = this.materialById(l.Material_ID); return (m ? m.Name : l.Material_Name || '') + ' ' + this.qtyT(l.Qty, u) + ' × ' + this.perT(l.Unit_Price, u) + ' = ' + this.fmt(this.num(l.Qty) * this.num(l.Unit_Price)); });
  },
  /* تفاصيل الطلب: قبل وبعد */
  aprDetail(a) {
    if (a.Action === 'decideHold') {
      const d = this.aprData(a), h = this.holds.find(x => x.ID === d.id), v = d.invoice || {};
      return [h ? ['قبل', h.Party + ': ' + this.aprLines(h.lines).join(' + '), ''] : 0, d.ok ? ['بعد', this.aprLines(v.lines).join(' + '), ''] : ['القرار', 'رجوع البضاعة' + (d.reason ? ' — ' + d.reason : ''), '']].filter(Boolean);
    }
    const d = this.aprData(a), cur = this.aprCurrent(a, d), del = /^delete/.test(a.Action), out = [];
    if (Array.isArray(d.lines) || (cur[0] && cur[0].Invoice_ID !== undefined && /Invoice/.test(a.Action))) {
      const before = this.aprLines(cur), after = del ? [] : this.aprLines(d.lines);
      if (before.length) out.push(['قبل', before.join(' + '), '']);
      if (after.length) out.push(['بعد', after.join(' + '), '']);
      if (cur[0] && d.Paid !== undefined && !del) out.push(['المدفوع', this.fmt(cur.reduce((s, r) => s + this.num(r.Paid), 0)), this.fmt(this.num(d.Paid))]);
      if (cur[0] && !del && d.Date && this.dateKey(d.Date) !== this.dateKey(cur[0].Date)) out.push(['التاريخ', this.dateKey(cur[0].Date), this.dateKey(d.Date)]);
      return out;
    }
    const r = cur[0] || {};
    if (del) { Object.keys(FIELD_AR).forEach(k => { if (r[k] !== undefined && r[k] !== '') out.push([FIELD_AR[k], this.aprVal(k, r[k]), 'هيتحذف']); }); return out.slice(0, 8); }
    Object.keys(d).forEach(k => {
      if (k === 'ID' || typeof d[k] === 'object') return;
      const o = this.aprVal(k, r[k]), n = this.aprVal(k, d[k]);
      if (!cur.length || o !== n) out.push([FIELD_AR[k] || k, cur.length ? o : '', n]);
    });
    return out.slice(0, 12);
  },
  async decideApproval(a, ok) {
    const go = async () => { if (await this.run('decideApproval', { id: a.ID, ok, note: this.sec.note }, ok ? 'اتنفذت' : 'اترفضت')) this.sec.note = ''; };
    if (ok) go(); else this.confirmAction('رفض طلب «' + a.Summary + '» من ' + a.User + '؟', go);
  },
  cancelApproval(a) { this.confirmAction('إلغاء طلبك «' + a.Summary + '»؟', () => this.run('cancelApproval', { id: a.ID }, 'اتلغى الطلب')); },
  aprStatusCls(s) { return s === 'معلق' ? 'pend' : s === 'موافق' ? 'ok' : 'no'; },

  /* ---------- مركز التنبيهات ---------- */
  async loadAlertAudit() {
    if (!this.seeAll || this.limited) return;
    const id = this.company.id, res = await this.callApi('getAudit', { limit: 300 });
    if (res && res.success && this.company && this.company.id === id) this.alertAudit = res.rows || [];
  },
  get alertSeen() { return this.company ? this.storageGet('khorda_alertseen:' + this.company.id) || '' : ''; },
  get recentChanges() {
    const since = new Date(Date.now() - 7 * 864e5).toISOString(), me = this.user.username;
    return this.alertAudit.filter(r => r.User !== me && /^(تعديل|حذف|إلغاء|استرجاع|إقفال|إعادة)/.test(String(r.Action || '')) && new Date(r.Date).toISOString() >= since);
  },
  get newChanges() { const s = this.alertSeen; return this.recentChanges.filter(r => !s || new Date(r.Date).toISOString() > s); },
  markChangesSeen() { if (this.company) this.storageSet('khorda_alertseen:' + this.company.id, new Date().toISOString()); this.alertAudit = this.alertAudit.slice(); },
  get alerts() {
    if (!this.seeAll || this.limited || !this.isLoggedIn) return [];
    const A = [], pend = this.pendingApprovals;
    if (pend.length) A.push({ k: 'apr', lvl: 'bad', icon: 'fa-user-check', t: this.isOwner ? pend.length + ' طلب مستني موافقتك' : pend.length + ' طلب مستني موافقة صاحب الشركة', s: pend.slice(0, 2).map(a => a.User + ': ' + a.Summary).join(' · '), go: () => { this.sec.tab = 'apr'; } });
    this.cashboxes.forEach(c => { const b = this.cashboxBalance(c.ID); if (b < -0.5) A.push({ k: 'cb' + c.ID, lvl: 'bad', icon: 'fa-cash-register', t: 'خزنة ' + c.Name + ' بالسالب', s: this.fmt(b) + ' — فيه صرف أكتر من الموجود أو وارد ناقص', go: () => { this.sec.show = false; this.go('cash'); } }); });
    const neg = this.materials.filter(m => this.matQty(m) < -0.001);
    if (neg.length) A.push({ k: 'neg', lvl: 'warn', icon: 'fa-boxes-stacked', t: neg.length + ' صنف رصيده بالسالب', s: neg.slice(0, 3).map(m => m.Name + ' ' + this.qtyT(this.matQty(m), m.Unit)).join(' · '), go: () => { this.sec.show = false; this.go('stock'); } });
    try {
      const bad = this.ledReconBad;
      if (bad.length) A.push({ k: 'led', lvl: 'bad', icon: 'fa-scale-unbalanced', t: 'الميزان فيه فرق في ' + bad.length + ' حساب', s: bad.slice(0, 2).map(r => r.name + ' ' + this.fmt(r.diff)).join(' · '), go: () => { this.sec.show = false; this.openLedgerReport('rc'); } });
    } catch (e) { /* */ }
    const nc = this.newChanges;
    if (nc.length) A.push({ k: 'chg', lvl: 'warn', icon: 'fa-pen-to-square', t: nc.length + ' تعديل/حذف من غيرك في آخر أسبوع', s: this.uniq(nc.map(r => r.User)).join('، '), go: () => { this.sec.tab = 'chg'; } });
    if (this.backupReminder) A.push({ k: 'bk', lvl: 'info', icon: 'fa-shield-halved', t: 'النسخ الاحتياطي', s: this.backupReminder, go: () => { this.sec.show = false; this.go('settings'); } });
    ['holdAlerts', 'moneyAlerts', 'opsAlerts'].forEach(k => { try { (this[k] || []).forEach(x => A.push(x)); } catch (e) { /* */ } });
    return A;
  },
  get alertCount() { return this.alerts.filter(a => a.lvl !== 'info').length; },
  openAlerts(tab) { this.sec.show = true; this.sec.tab = tab || 'alerts'; this.loadAlertAudit(); },
  async securityAfterLogin(quiet) {
    if (!this.seeAll || this.limited) return;
    await this.loadAlertAudit();
    await this.autoCloudBackup();
    const n = this.alertCount;
    if (n && !quiet) setTimeout(() => this.notify('عندك ' + (n === 1 ? 'تنبيه' : n === 2 ? 'تنبيهين' : n + (n <= 10 ? ' تنبيهات' : ' تنبيه')) + ' — دوس على الجرس', 'info'), 1500);
  },

  /* ---------- نسخة يومية تلقائية على الجهاز (للشركات الأونلاين) ---------- */
  async autoCloudBackup() {
    if (!this.isAdmin || this.isOffline || !this.company || !window.KhordaLocal) return;
    const cid = this.company.id, today = this.today();
    if (this.storageGet('khorda_lastauto:' + cid) === today) return;
    try {
      const res = await this.callApi('exportAll');
      if (!res || !res.success) return;
      await KhordaLocal.saveSnapshot(cid, JSON.stringify(res.backup), 14);
      this.storageSet('khorda_lastauto:' + cid, today);
      const l = await KhordaLocal.listSnapshots(cid);
      if (this.company && this.company.id === cid) this.offlineSnaps = l;
    } catch (e) { /* النسخ التلقائي ما يوقفش الشغل */ }
  },
  async listLocalSnaps() { try { this.offlineSnaps = await KhordaLocal.listSnapshots(this.company.id); } catch (e) { this.offlineSnaps = []; } },

  /* ---------- جلسة القراءة: فتح نسخة قديمة على الجهاز بس ومقارنتها بالحالية ---------- */
  async openReadW() {
    this.readW = { show: true, error: '', snaps: [], report: null, tab: 'bal' };
    if (this.readMode.on) { this.readW.report = this.readReport(); return; }
    try { this.readW.snaps = await KhordaLocal.listSnapshots(this.company.id); } catch (e) { /* */ }
  },
  backupToData(b) {
    if (!b || b.app !== 'scrap-warehouse' || !b.sheets) throw new Error('الملف ده مش نسخة احتياطية من البرنامج');
    const d = EMPTY_DATA();
    Object.keys(b.sheets).forEach(n => {
      if (['AuditLog', 'Requests'].includes(n)) return;
      const sh = b.sheets[n], h = sh.headers || [];
      d[n] = (sh.rows || []).map(r => { const o = {}; h.forEach((k, i) => { if (k !== 'Password_Hash') o[k] = r[i] === null || r[i] === undefined ? '' : r[i]; }); return o; });
    });
    return d;
  },
  async readFile(ev) {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { await this.enterRead(await f.text(), f.name); } catch (e) { this.readW.error = e.message || 'الملف غير صالح'; }
  },
  async readSnap(s) {
    try { await this.enterRead(await KhordaLocal.getSnapshot(s.key), 'نسخة تلقائية ' + this.fmtDate(s.at, true)); } catch (e) { this.readW.error = e.message || 'تعذر فتح النسخة'; }
  },
  async enterRead(json, name) {
    let b; try { b = JSON.parse(json); } catch (e) { throw new Error('الملف ده مش JSON. اختار ملف الاسترجاع (.json)'); }
    const d = this.backupToData(b);
    if (!this.readMode.on) this.readMode.live = this.rawData || this.data;
    this.readMode.on = true; this.readMode.name = name; this.readMode.at = b.exported_at || '';
    this.applyData(d, false);
    this.readW.show = false; this.sec.show = false;
    this.go('home');
    this.notify('وضع القراءة: بتتفرج على نسخة ' + (this.readMode.at ? this.fmtDate(this.readMode.at, true) : name) + ' — مفيش أي تعديل');
  },
  async endRead() {
    const live = this.readMode.live;
    this.readMode = { on: false, name: '', at: '', live: null };
    this.readW.show = false;
    if (live) this.applyData(live, false);
    await this.fetchData();
    this.notify('رجعت للوضع العادي');
  },
  /* أرقام النسخة اللي معروضة دلوقتي */
  readMetrics() {
    const m = { 'الخزائن': {}, 'العملاء والموردين': {}, 'المخزون (طن/وحدة)': {}, 'الإجماليات': {} };
    this.cashboxes.forEach(c => { m['الخزائن'][c.Name] = this.round(this.cashboxBalance(c.ID)); });
    const pb = this.balances.party; Object.keys(pb).forEach(k => { m['العملاء والموردين'][k] = this.round(pb[k]); });
    this.materials.forEach(x => { m['المخزون (طن/وحدة)'][x.Name] = this.numT ? this.numT(this.matQty(x), x.Unit) : this.matQty(x); });
    const g = m['الإجماليات'];
    g['قيمة المخزون'] = this.round(this.stockValue(''));
    g['صافي الربح من البداية'] = this.round(this.profitStats('', '', '').netProfit);
    g['عدد الفواتير'] = this.invoices.length;
    return m;
  },
  recKey(n, r) { return n === 'Stock' ? r.Material_ID + '|' + r.Warehouse_ID : n === 'Settings' ? r.Key : n === 'Users' ? r.Username : r.ID; },
  recDesc(r) {
    return [this.dateKey(r.Date), r.Type, r.Party || r.Name || r.Description || r.Holder || r.Material_Name || r.Key || r.Username, r.Material_Name && r.Party ? r.Material_Name : '', r.Total || r.Amount || r.Value || ''].filter(v => v !== '' && v !== undefined && v !== null).map(v => typeof v === 'number' ? this.fmt(v) : v).join(' · ');
  },
  readReport() {
    if (!this.readMode.on || !this.readMode.live) return null;
    const bk = this.data, live = this.readMode.live;
    const mb = this.readMetrics();
    this.data = this.scopeData(live); let ml; try { ml = this.readMetrics(); } finally { this.data = bk; }
    const bal = [];
    Object.keys(mb).forEach(g => {
      const keys = [...new Set(Object.keys(mb[g]).concat(Object.keys(ml[g])))];
      keys.forEach(k => { const a = this.num(mb[g][k]), b = this.num(ml[g][k]); if (Math.abs(b - a) > (/^المخزون/.test(g) ? 0.0005 : 0.005)) bal.push([g, k, a, b, this.rnd(b - a, 3)]); });
    });
    const ops = [], skip = ['Edited_By', 'Edited_At', 'Avg_Cost', 'Stock'];
    const names = [...new Set(Object.keys(bk).concat(Object.keys(live)))].filter(n => Array.isArray(bk[n]) || Array.isArray(live[n]));
    names.forEach(n => {
      if (['Stock', 'Users'].includes(n)) return;
      const A = {}, B = {};
      (bk[n] || []).forEach(r => { A[this.recKey(n, r)] = r; });
      (live[n] || []).forEach(r => { B[this.recKey(n, r)] = r; });
      const label = SHEET_LABELS[n] || n;
      Object.keys(B).forEach(k => { if (!A[k]) ops.push({ sheet: label, kind: 'اتضاف', id: k, desc: this.recDesc(B[k]), ch: [] }); });
      Object.keys(A).forEach(k => {
        if (!B[k]) { ops.push({ sheet: label, kind: 'اتحذف', id: k, desc: this.recDesc(A[k]), ch: [] }); return; }
        const ch = [];
        [...new Set(Object.keys(A[k]).concat(Object.keys(B[k])))].forEach(f => {
          if (skip.includes(f)) return;
          let x = A[k][f], y = B[k][f];
          if (f === 'Date' || /_At$/.test(f)) { x = this.dateKey(x); y = this.dateKey(y); }
          const nx = Number(x), ny = Number(y);
          const same = (x === '' || x === undefined || x === null) && (y === '' || y === undefined || y === null) || (x !== '' && y !== '' && !isNaN(nx) && !isNaN(ny) ? Math.abs(nx - ny) < 0.0001 : String(x === undefined ? '' : x) === String(y === undefined ? '' : y));
          if (!same) ch.push([FIELD_AR[f] || f, x === undefined || x === '' ? '—' : x, y === undefined || y === '' ? '—' : y]);
        });
        if (ch.length) ops.push({ sheet: label, kind: 'اتعدّل', id: k, desc: this.recDesc(B[k]), ch });
      });
    });
    const count = k => ops.filter(o => o.kind === k).length;
    return { bal, ops, added: count('اتضاف'), removed: count('اتحذف'), changed: count('اتعدّل') };
  },
  showReadReport() { this.readW = { show: true, error: '', snaps: [], report: this.readReport(), tab: 'bal' }; },
  get readWhen() { return this.readMode.at ? this.fmtDate(this.readMode.at, true) : this.readMode.name; },
  printReadReport() {
    const r = this.readW.report || this.readReport(); if (!r) return;
    this.printHtml('مقارنة نسخة بالحالية', this.docHtml({
      title: 'مقارنة نسخة بالحالية', no: this.readWhen, info: [['اتضاف بعدها', r.added], ['اتحذف', r.removed], ['اتعدّل', r.changed]],
      tables: [{ t: 'فروق الأرصدة', none: 'الأرصدة زي بعض', head: ['المجموعة', 'الحساب', 'في النسخة', 'دلوقتي', 'الفرق'], cls: ['r', 'r', 'n', 'n', 'n'], rows: r.bal.map(b => b.slice(0, 2).concat(b.slice(2).map(v => this.qfmt(v)))) },
        { t: 'العمليات', none: 'مفيش عمليات اتغيرت', head: ['اللي حصل', 'النوع', 'البيان', 'التغيير'], cls: ['r', 'r', 'r', 'r'], rows: r.ops.map(o => [o.kind, o.sheet, o.desc, this.docLines((o.ch || []).map(c => c[0] + ': ' + c[1] + ' ← ' + c[2]))]) }]
    }));
  },
  exportReadReport() {
    const r = this.readW.report || this.readReport(); if (!r) return;
    const when = this.readWhen;
    this.exportExcel('read-diff', [
      { name: 'الأرصدة', head: ['المجموعة', 'الحساب', 'في النسخة', 'دلوقتي', 'الفرق'], rows: r.bal },
      { name: 'العمليات', head: ['الجدول', 'اللي حصل', 'الرقم', 'البيان', 'التغيير'], rows: r.ops.map(o => [o.sheet, o.kind, o.id, o.desc, o.ch.map(c => c[0] + ': ' + c[1] + ' ← ' + c[2]).join(' | ')]) }
    ], 'مقارنة نسخة ' + when + ' بالحالية');
  }
}));
