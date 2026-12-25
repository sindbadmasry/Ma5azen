const ACC_TABS = ['parties', 'cash', 'exp'];
window.KhordaParts.push(() => ({
    /* ---------- هيكل الواجهة: القائمة الجانبية والشريط العلوي ---------- */
    sideOpen: false,
    newMenu: false,
    plusOpen: false,
    accTab: 'parties',
    /* الحسابات: العملاء والموردين + الخزائن والشركاء + المصروفات والعمال تحت زرار واحد في الموبايل */
    get accTabs() { return this.tabs.filter(t => ACC_TABS.includes(t.id)); },
    get inAcc() { return ACC_TABS.includes(this.currentTab); },
    /* زرار ➕: كل العمليات متقسمة حسب نوعها، وكل واحد يشوف المسموحله بس */
    get plusGroups() {
      if (!this.canWrite) return [];
      const a = this.isAdmin, g = [
        { name: 'فواتير', items: [
          { label: 'شراء', icon: 'fa-solid fa-truck-ramp-box', cls: 'k-g', run: () => this.openTxModal('شراء') },
          { label: 'بيع', icon: 'fa-solid fa-file-invoice-dollar', cls: 'k-b', run: () => this.openTxModal('بيع') },
          { label: 'من الدفتر', icon: 'fa-solid fa-book-open', cls: 'k-n', run: () => this.openBook() }
        ].concat(a ? [{ label: 'فرز', icon: 'fa-solid fa-filter', cls: 'k-t', run: () => this.openSort() }] : []).concat(this.sortSources.length ? [{ label: 'استخلاص (خلطة قديمة)', icon: 'fa-solid fa-flask', cls: 'k-t', run: () => this.openExtractModal() }] : []) },
        { name: 'فلوس', items: [
          { label: 'قبض من عميل', icon: 'fa-solid fa-arrow-down', cls: 'k-g', run: () => this.openPaymentModal('قبض') },
          { label: 'صرف لمورد', icon: 'fa-solid fa-arrow-up', cls: 'k-r', run: () => this.openPaymentModal('صرف') },
          { label: 'مصروف', icon: 'fa-solid fa-receipt', cls: 'k-a', run: () => this.openExpenseModal() },
          { label: 'تحويل بين خزنتين', icon: 'fa-solid fa-money-bill-transfer', cls: 'k-s', run: () => this.openCashTransferModal() },
          { label: 'تحويل بين حسابين', icon: 'fa-solid fa-right-left', cls: 'k-i', run: () => this.openPartyTransfer() },
          { label: 'شيك', icon: 'fa-solid fa-money-check', cls: 'k-n', run: () => { this.openCheques(); this.newCheque('وارد'); } }
        ] },
        { name: 'مخزون', items: [
          { label: 'نقل بين مخزنين', icon: 'fa-solid fa-dolly', cls: 'k-v', run: () => this.openMoveModal('نقل') },
          { label: 'هالك', icon: 'fa-solid fa-dumpster-fire', cls: 'k-r', run: () => this.openMoveModal('هالك') }
        ].concat(a ? [{ label: 'جرد', icon: 'fa-solid fa-clipboard-check', cls: 'k-s', run: () => this.openMoveModal('جرد') }] : []) },
        { name: 'عمال', items: [
          { label: 'حضور', icon: 'fa-solid fa-calendar-check', cls: 'k-b', run: () => this.openAttendance() },
          { label: 'سلفة عامل', icon: 'fa-solid fa-hand-holding-dollar', cls: 'k-r', run: () => this.openWtxModal(null, 'سلفة') }
        ].concat(a ? [
          { label: 'حافز / خصم', icon: 'fa-solid fa-award', cls: 'k-g', run: () => this.openWtxModal(null, 'حافز') },
          { label: 'كشف الرواتب', icon: 'fa-solid fa-money-check-dollar', cls: 'k-n', run: () => this.openPayroll() }
        ] : []) }
      ];
      if (a) g.push({ name: 'شركاء', note: 'للمدير بس', items: [
        { label: 'إيداع شريك', icon: 'fa-solid fa-circle-arrow-down', cls: 'k-g', run: () => this.openPtxModal(null, 'إيداع') },
        { label: 'سحب شريك', icon: 'fa-solid fa-circle-arrow-up', cls: 'k-r', run: () => this.openPtxModal(null, 'سحب') }
      ] });
      return g;
    },
    plusRun(it) { this.plusOpen = false; it.run(); },
    navAcc() { this.go(this.inAcc ? this.currentTab : this.accTab); },
    get menuTabs() {
      const t = this.tabs.slice();
      if (this.seeAll) t.push({ id: 'reports', name: 'التقارير', icon: 'fa-solid fa-chart-column' });
      t.push({ id: 'settings', name: 'الإعدادات', icon: 'fa-solid fa-gear' });
      return t;
    },
    get pageTitle() {
      const t = this.menuTabs.find(x => x.id === this.currentTab);
      return t ? t.name : '';
    },
    get quickActions() {
      if (!this.canWrite) return [];
      return [
        { label: 'سجّل من الدفتر', icon: 'fa-solid fa-book-open', run: () => this.openBook() },
        { label: 'فاتورة شراء', icon: 'fa-solid fa-truck-ramp-box', run: () => this.openTxModal('شراء') },
        { label: 'فاتورة بيع', icon: 'fa-solid fa-file-invoice-dollar', run: () => this.openTxModal('بيع') },
        { label: 'سند قبض', icon: 'fa-solid fa-arrow-down', run: () => this.openPaymentModal('قبض') },
        { label: 'سند صرف', icon: 'fa-solid fa-arrow-up', run: () => this.openPaymentModal('صرف') },
        { label: 'مصروف', icon: 'fa-solid fa-receipt', run: () => this.openExpenseModal() },
        ...(this.isAdmin ? [{ label: 'فرز', icon: 'fa-solid fa-filter', run: () => this.openSort() }] : []),
        ...(this.sortSources.length ? [{ label: 'استخلاص (خلطة قديمة)', icon: 'fa-solid fa-flask', run: () => this.openExtractModal() }] : []),
        { label: 'نقل بين المخازن', icon: 'fa-solid fa-dolly', run: () => this.openMoveModal('نقل') },
        { label: 'هالك', icon: 'fa-solid fa-dumpster-fire', run: () => this.openMoveModal('هالك') },
        { label: 'تحويل نقدية', icon: 'fa-solid fa-money-bill-transfer', run: () => this.openCashTransferModal() },
        { label: 'تحويل بين حسابين', icon: 'fa-solid fa-right-left', run: () => this.openPartyTransfer() }
      ];
    },
    /* ---------- استهلاك Firebase (خطة Spark المجانية) ---------- */
    fbUse: null,
    refreshUsage() {
      if (!this.isCloud || !this.cloudReady) { this.fbUse = null; return; }
      try { this.fbUse = this.cloudEngine().usage(); } catch (e) { this.fbUse = null; }
    },
    usagePct(v, max) { return max ? Math.min(100, Math.round(v / max * 1000) / 10) : 0; },
    fmtBytes(b) { b = Number(b) || 0; return b >= 1048576 ? (Math.round(b / 104857.6) / 10) + ' م.ب' : Math.max(1, Math.round(b / 1024)) + ' ك.ب'; },
    get usageWarn() {
      const u = this.fbUse;
      if (!u || !this.isAdmin) return '';
      if (u.writes >= u.limits.writes * 0.8) return 'تحذير: استهلاك Firebase اليوم وصل ' + this.usagePct(u.writes, u.limits.writes) + '% من الحد المجاني للكتابة. لو وصل 100% الحفظ هيقف لحد بكرة.';
      if (u.total >= u.limits.storage * 0.8) return 'تحذير: حجم البيانات على Firebase وصل ' + this.usagePct(u.total, u.limits.storage) + '% من المساحة المجانية. اعمل إقفال فترة لتخفيف البيانات.';
      return '';
    },
    /* ---------- الكمبيوتر: جداول بأعمدة قابلة للترتيب ---------- */
    deskW: false,
    watchDesk() {
      const mq = window.matchMedia('(min-width: 1024px)');
      this.deskW = mq.matches;
      const on = e => { this.deskW = e.matches; };
      if (mq.addEventListener) mq.addEventListener('change', on); else if (mq.addListener) mq.addListener(on);
    },
    tsort: {},
    openRow: '',
    rowMenu: '',
    stOpen: '',
    get appVersion() { return APP_VERSION; },
    sortBy(id, k) {
      const s = this.tsort[id];
      this.tsort = Object.assign({}, this.tsort, { [id]: s && s.k === k ? { k, d: -s.d } : { k, d: 1 } });
    },
    sortIc(id, k) { const s = this.tsort[id]; return !s || s.k !== k ? 'fa-sort opacity-30' : (s.d > 0 ? 'fa-sort-up' : 'fa-sort-down'); },
    sorted(id, rows, cols) {
      const s = this.tsort[id];
      if (!s || !cols[s.k]) return rows;
      const f = cols[s.k];
      return rows.slice().sort((a, b) => {
        const x = f(a), y = f(b);
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar')) * s.d;
      });
    },
    get invCols() { return { type: r => r.Type, date: r => String(r.Date), party: r => r.Party, wh: r => this.whName(this.txWh(r)), total: r => this.num(r.Total), paid: r => this.num(r.Paid), rest: r => this.num(r.Total) - this.num(r.Paid), user: r => r.User }; },
    get moveCols() { return { type: r => r.Type, date: r => String(r.Date), mat: r => r.Material_Name, qty: r => this.num(r.Qty_Sent), waste: r => this.num(r.Waste_Qty), value: r => this.num(r.Cost_Value), user: r => r.User }; },
    get payCols() { return { type: r => r.Type, date: r => String(r.Date), party: r => r.Party, amount: r => this.num(r.Amount), user: r => r.User }; },
    get matCols() { return { name: r => r.Name, cat: r => r.Category || '', qty: r => this.matQty(r), buy: r => this.num(r.Buy_Price), sell: r => this.num(r.Sell_Price), cost: r => this.num(r.Avg_Cost), value: r => this.matQty(r) * this.num(r.Avg_Cost) }; },
    get partyCols() { return { name: r => r.Name, kind: r => r.Kind || '', phone: r => r.Phone || '', bal: r => r.balance }; },
    toggleRow(id) { this.openRow = this.openRow === id ? '' : id; },

    /* ---------- بحث عام (الشريط العلوي) ---------- */
    gq: '', gOpen: false, gMobile: false,
    get gResults() {
      const q = this.gq.trim().toLowerCase();
      if (q.length < 2) return [];
      const out = [], has = (...v) => this.matchText(q, ...v);
      this.allParties.filter(p => has(p.Name, p.Phone)).slice(0, 5).forEach(p => out.push({
        g: 'العملاء والموردين', icon: 'fa-solid fa-address-book', t: p.Name, s: (p.Kind || '') + (p.Phone ? ' — ' + p.Phone : '') + (this.limited ? '' : ' — ' + this.balanceText(p.balance)),
        go: () => { this.partyFilter = 'all'; this.partySearch = p.Name; this.go('parties'); }
      }));
      (this.data.Materials || []).filter(m => has(m.Name, m.Category)).slice(0, 5).forEach(m => out.push({
        g: 'الأصناف', icon: 'fa-solid fa-box', t: m.Name, s: 'الرصيد ' + this.fmt(this.matQty(m)) + ' ' + (m.Unit || ''),
        go: () => { this.stockWh = ''; this.stockCat = ''; this.matSearch = m.Name; this.go('stock'); }
      }));
      this.invoices.filter(i => has(i.ID, i.Party, i.Truck_No, i.Driver, i.Notes, ...i.lines.map(l => l.Material_Name))).sort(this.byDateDesc).slice(0, 6).forEach(i => out.push({
        g: 'الفواتير', icon: 'fa-solid fa-file-invoice', t: 'فاتورة ' + i.Type + ' — ' + i.Party, s: this.fmtDate(i.Date) + ' — ' + this.fmt(i.Total) + ' ج',
        go: () => { this.setAll(); this.txFilter = i.Type; this.txSearch = i.Party; this.openRow = i.ID; this.go('moves'); }
      }));
      (this.data.Payments || []).filter(p => has(p.Party, p.Notes)).sort(this.byDateDesc).slice(0, 4).forEach(p => out.push({
        g: 'السندات', icon: 'fa-solid fa-money-bill', t: 'سند ' + p.Type + ' — ' + p.Party, s: this.fmtDate(p.Date) + ' — ' + this.fmt(p.Amount) + ' ج',
        go: () => { this.setAll(); this.txFilter = 'pay'; this.txSearch = p.Party; this.go('moves'); }
      }));
      out.forEach((r, i) => { r.head = !i || out[i - 1].g !== r.g; });
      return out;
    },
    gPick(r) { this.gOpen = false; this.gMobile = false; this.gq = ''; r.go(); },
    go(id) {
      if (id === 'settings') this.refreshUsage();
      if (this.invModal) this.invModal.show = false;
      if (this.moveModal) this.moveModal.show = false;
      this.currentTab = id;
      if (ACC_TABS.includes(id)) this.accTab = id;
      this.sideOpen = false;
      this.newMenu = false;
      this.plusOpen = false;
      try { window.scrollTo({ top: 0 }); } catch (e) { /* */ }
    }
}));
