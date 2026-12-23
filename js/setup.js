/* تجهيز الشركة (للمدير): قايمة خطوات بتفضل ظاهرة لحد ما الحسابات تبدأ صح.
 * الأساسيات: المخازن والخزن، الأصناف، العملاء والموردين، الشركاء، العمال، المستخدمين.
 * اللي كان موجود يوم البداية: فلوس البداية (رأس مال الشركاء + اللي كان في الخزنة)، بضاعة، حسابات قديمة، معدات.
 * علامات الخطوات في الإعدادات (Setup) وبتتزامن بين أجهزة المدير. */
window.KhordaParts.push(() => ({
    setupW: { show: false, open: '' },
    setupCashF: { cb: '', date: '', open: '', rows: [] },
    setupStockF: { wh: '', q: '', rows: [] },
    setupDebtF: { q: '', parties: [], workers: [] },

    get setupState() {
      try { const v = JSON.parse(this.setting('Setup', '') || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; }
    },
    setupFlag(key, value) {
      if (!this.isAdmin) return;
      const s = Object.assign({}, this.setupState, { [key]: value === undefined ? new Date().toISOString() : value });
      const r = this.revPut('Setup', JSON.stringify(s));
      const step = { solo: 'partners' }[key] || key;
      if (this.setupW.show && this.setupW.open === step) this.setupAdvance(step);
      return r;
    },
    get periodClosed() { return (this.data.Periods || []).length > 0; },

    /* أول يوم شغل في البرنامج (أقدم تاريخ عملية) */
    get setupStart() {
      return memo('setupStart', this.data, () => {
        const d = this.data;
        let min = '';
        const see = v => { const k = this.dateKey(v); if (k && (!min || k < min)) min = k; };
        ['Transactions', 'Payments', 'Expenses', 'StockMoves', 'WorkerTx', 'CashTransfers', 'PartyTransfers', 'Extracts', 'AssetTx', 'CashCounts', 'WriteOffs'].forEach(n => (d[n] || []).forEach(r => see(r.Date)));
        (d.Advances || []).filter(r => r.Type !== 'افتتاحي').forEach(r => see(r.Date));
        (d.PartnerTx || []).filter(r => r.Type !== 'أرباح').forEach(r => see(r.Date));
        return min;
      });
    },
    get setupHasOps() { return !!this.setupStart; },

    /* رصيد الخزنة في آخر كل يوم (من غير الرصيد الافتتاحي) */
    cashDays(cbId) {
      return memo('cashDays:' + cbId, this.data, () => {
        const cb = (this.data.Cashboxes || []).find(c => String(c.ID) === String(cbId));
        const rows = this.cashboxRows(cbId).filter(r => !r.opening);
        const out = [];
        let bal = 0;
        rows.forEach(r => {
          bal += this.num(r.a) - this.num(r.b);
          const k = this.dateKey(r.date), last = out[out.length - 1];
          if (last && last.day === k) last.bal = this.round(bal); else out.push({ day: k, bal: this.round(bal) });
        });
        return { open: this.num(cb && cb.Opening_Balance), days: out };
      });
    },
    /* أقل رصيد وصلته الخزنة في آخر يوم (بالرصيد الافتتاحي) */
    cashDip(cbId) {
      const s = this.cashDays(cbId);
      let min = null;
      s.days.forEach(x => { const v = this.round(s.open + x.bal); if (min === null || v < min.v) min = { v, day: x.day }; });
      return min && min.v < -0.5 ? min : null;
    },
    get cashDips() { return (this.data.Cashboxes || []).map(c => ({ c, dip: this.cashDip(c.ID) })).filter(x => x.dip); },
    get capitalDeposits() { return (this.data.PartnerTx || []).filter(r => r.Type === 'إيداع').slice().sort(this.byDateDesc || (() => 0)); },

    /* ---------- الخطوات ---------- */
    get setupSteps() {
      const st = this.setupState, d = this.data, f = n => this.fmt(n);
      const whs = this.warehouses, mats = this.materials, parties = d.Parties || [], partners = this.partners, workers = this.workers, users = d.Users || [];
      const steps = [];
      const add = (o) => steps.push(Object.assign({ optional: false, warn: '' }, o));
      const cbNames = (d.Cashboxes || []).map(c => c.Name);
      add({ id: 'wh', group: 'base', icon: 'fa-warehouse', t: 'المخازن والخزن', done: !!st.wh || whs.length > 1 || this.setupHasOps,
        sub: whs.map(w => w.Name).join('، ') + ' · ' + (cbNames.length === 1 ? cbNames[0] : cbNames.length + ' خزن') });
      add({ id: 'mat', group: 'base', icon: 'fa-boxes-stacked', t: 'الأصناف', done: mats.length > 0,
        sub: mats.length ? mats.length + (mats.length <= 10 ? ' أصناف' : ' صنف') : 'ضيف الأصناف اللي بتشتغل فيها' });
      const kinds = { s: parties.filter(p => String(p.Kind).includes('مورد')).length, c: parties.filter(p => String(p.Kind).includes('عميل')).length };
      add({ id: 'party', group: 'base', icon: 'fa-address-book', t: 'العملاء والموردين', done: parties.length > 0 || !!st.party, optional: true,
        sub: parties.length ? (kinds.s ? kinds.s + ' مورد' : '') + (kinds.s && kinds.c ? ' · ' : '') + (kinds.c ? kinds.c + ' عميل' : '') || parties.length + ' حساب' : 'بيتضافوا لوحدهم من الفواتير' });
      const owners = this.partnersOnly, shares = this.sharesTotal;
      const badShares = owners.length > 0 && Math.abs(shares - 100) > 0.01;
      add({ id: 'partners', group: 'base', icon: 'fa-handshake', t: 'الشركاء', done: partners.length > 0 ? !badShares : !!st.solo,
        warn: badShares ? 'مجموع النسب ' + f(shares) + '٪ مش 100٪' : '',
        sub: partners.length ? owners.map(p => p.Name + ' ' + f(p.Share) + '٪').concat(this.lenders.map(p => p.Name + ' (مُقرض)')).join(' · ') : (st.solo ? 'الشركة ملك شخص واحد' : 'مين شريك وبنسبة كام؟') });
      add({ id: 'workers', group: 'base', icon: 'fa-helmet-safety', t: 'العمال', done: workers.length > 0 || !!st.workers, optional: true,
        sub: workers.length ? workers.filter(w => w.Active !== 'لا').length + ' عامل شغال' : (st.workers ? 'مفيش عمال' : 'اللي بياخدوا يومية أو مرتب') });
      add({ id: 'users', group: 'base', icon: 'fa-users', t: 'المستخدمين', done: users.length > 1 || !!st.users, optional: true,
        sub: users.length > 1 ? users.map(u => u.Username).join('، ') : (st.users ? 'المدير بس' : 'لو حد غيرك بيسجّل اعمله حساب') });

      if (!this.periodClosed) {
        const dips = this.cashDips;
        const deps = this.capitalDeposits, openCash = (d.Cashboxes || []).filter(c => this.num(c.Opening_Balance));
        const cashRec = deps.length > 0 || openCash.length > 0;
        const cashParts = [];
        const byP = {};
        deps.forEach(r => { byP[r.Partner_ID] = (byP[r.Partner_ID] || 0) + this.num(r.Amount); });
        Object.keys(byP).forEach(id => cashParts.push(this.partnerName(id) + ' ' + this.fmtM(byP[id])));
        openCash.forEach(c => cashParts.push(c.Name + ' ' + this.fmtM(c.Opening_Balance)));
        add({ id: 'cash', group: 'open', icon: 'fa-sack-dollar', t: 'فلوس البداية', done: !dips.length && (cashRec || !!st.cash),
          warn: dips.length ? dips.map(x => x.c.Name + ' بتنزل لـ ' + this.fmtM(x.dip.v)).join(' · ') : '',
          sub: cashRec ? cashParts.join(' · ') : (st.cash ? 'مكانش فيه فلوس' : 'الشركاء حطوا كام؟ وكان في الخزنة كام؟') });
        const osv = this.num(this.setting('Opening_Stock_Value', 0));
        add({ id: 'stock', group: 'open', icon: 'fa-cubes', t: 'بضاعة كانت موجودة', done: !!st.stock || Math.abs(osv) > 0.001,
          sub: Math.abs(osv) > 0.001 ? 'بقيمة ' + this.fmtM(osv) + ' ج' : (st.stock ? 'مكانش فيه بضاعة' : 'خردة كانت في المخازن قبل أول فاتورة') });
        const pOpen = parties.reduce((s, p) => s + this.num(p.Opening_Balance), 0), wOpen = workers.filter(w => this.num(w.Opening_Balance)).length;
        const lana = parties.reduce((s, p) => s + Math.max(this.num(p.Opening_Balance), 0), 0), alena = parties.reduce((s, p) => s + Math.max(-this.num(p.Opening_Balance), 0), 0);
        const debtRec = parties.some(p => this.num(p.Opening_Balance)) || wOpen > 0;
        add({ id: 'debts', group: 'open', icon: 'fa-scale-unbalanced', t: 'حسابات قديمة', done: !!st.debts || debtRec,
          sub: debtRec ? [lana ? 'لينا ' + this.fmtM(lana) : '', alena ? 'علينا ' + this.fmtM(alena) : '', wOpen ? wOpen + ' عامل' : ''].filter(Boolean).join(' · ') || this.fmtM(pOpen)
            : (st.debts ? 'مفيش حسابات قديمة' : 'فلوس لينا أو علينا من قبل البرنامج') });
        const oa = this.assets.filter(a => a.Opening === 'نعم');
        add({ id: 'assets', group: 'open', icon: 'fa-truck-pickup', t: 'المعدات والعربيات', done: !!st.assets || oa.length > 0, optional: true,
          sub: oa.length ? oa.map(a => a.Name).join('، ') + ' — ' + this.fmtM(oa.reduce((s, a) => s + this.num(a.Cost), 0)) + ' ج' : (st.assets ? 'مفيش' : 'ونش، ميزان، عربية… كانت ملك الشركة') });
      }
      return steps;
    },
    get setupDoneCount() { return this.setupSteps.filter(s => s.done).length; },
    get setupLeft() { return this.setupSteps.filter(s => !s.done).length; },
    get setupPct() { const n = this.setupSteps.length; return n ? Math.round(this.setupDoneCount / n * 100) : 100; },
    /* الكارت في المراجعة: لحد ما الخطوات تخلص أو المدير يقفل القايمة */
    get setupCard() { return this.isAdmin && !this.setupState.closed && this.setupLeft > 0; },
    setupNext() { const s = this.setupSteps.find(x => !x.done && !x.optional) || this.setupSteps.find(x => !x.done); return s ? s.id : ''; },

    openSetup(step) {
      if (!this.isAdmin) return;
      this.setupW = { show: true, open: '' };
      this.setupToggle(step === undefined ? this.setupNext() : step);
    },
    setupToggle(id) {
      if (this.setupW.open === id) { this.setupW.open = ''; return; }
      this.setupW.open = id;
      if (id === 'cash') this.setupCashInit();
      if (id === 'stock') this.setupStockInit();
      if (id === 'debts') this.setupDebtInit();
      this.$nextTick(() => { const el = document.getElementById('su-' + id); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    },
    /* بعد ما خطوة تتسجل: افتح اللي بعدها (لو فيه) */
    setupAdvance(from) {
      const next = this.setupSteps.find(x => !x.done && x.id !== from && !x.optional) || this.setupSteps.find(x => !x.done && x.id !== from);
      if (next) this.setupToggle(next.id); else this.setupW.open = '';
    },

    /* ---------- فلوس البداية ---------- */
    setupCashInit(keepCb) {
      const dips = this.cashDips, lastDep = (this.data.PartnerTx || []).filter(r => r.Type === 'إيداع').slice(-1)[0];
      const cb = keepCb || (dips.length ? dips.slice().sort((a, b) => a.dip.v - b.dip.v)[0].c.ID : (lastDep && lastDep.Cashbox_ID) || this.generalCb);
      this.setupCashF = { cb, date: this.setupStart || this.today(), open: '', rows: this.partners.map(p => ({ id: p.ID, name: p.Name, lender: p.Kind === 'مُقرض', share: this.num(p.Share), amt: '' })) };
      this.setupCashCb();
    },
    setupCashCb() {
      const c = (this.data.Cashboxes || []).find(x => x.ID === this.setupCashF.cb);
      this.setupCashF.open = c && this.num(c.Opening_Balance) ? this.num(c.Opening_Balance) : '';
    },
    /* أقل رصيد للخزنة بعد اللي مكتوب في الفورم (قبل الحفظ) */
    get setupCashSim() {
      const f = this.setupCashF, s = this.cashDays(f.cb);
      const dep = f.rows.reduce((a, r) => a + Math.max(this.num(r.amt), 0), 0);
      const open = f.open === '' ? s.open : this.num(f.open);
      let min = null, before = null;
      s.days.forEach(x => {
        const v = this.round(open + x.bal + (x.day >= f.date ? dep : 0));
        if (min === null || v < min.v) min = { v, day: x.day };
        if (x.day < f.date && v < -0.5 && (!before || v < before.v)) before = { v, day: x.day };
      });
      const need = this.round(Math.max(0, -Math.min(0, ...s.days.filter(x => x.day >= f.date).map(x => open + x.bal))));
      return { min, before, dep, need, open };
    },
    /* لو كل شريك حط على قد نسبته */
    setupSplit() {
      const sim = this.setupCashSim, owners = this.setupCashF.rows.filter(r => !r.lender && r.share > 0);
      const lend = this.setupCashF.rows.filter(r => r.lender).reduce((a, r) => a + Math.max(this.num(r.amt), 0), 0);
      const need = Math.max(0, sim.need - lend), tot = owners.reduce((a, r) => a + r.share, 0);
      if (!owners.length || !(need > 0) || !tot) return;
      let left = need;
      owners.forEach((r, i) => { const v = i === owners.length - 1 ? left : Math.round(need * r.share / tot); r.amt = v; left -= v; });
    },
    async setupSaveCash() {
      const f = this.setupCashF;
      const deposits = f.rows.filter(r => this.num(r.amt) > 0).map(r => ({ Partner_ID: r.id, Amount: this.num(r.amt) }));
      if (f.rows.some(r => this.num(r.amt) < 0) || this.num(f.open) < 0) return this.notify('اكتب المبالغ بالموجب', 'error');
      const c = (this.data.Cashboxes || []).find(x => x.ID === f.cb);
      const openChanged = c && f.open !== '' && Math.abs(this.num(f.open) - this.num(c.Opening_Balance)) > 0.001;
      const openCleared = c && f.open === '' && this.num(c.Opening_Balance);
      if (!deposits.length && !openChanged && !openCleared) return this.notify('اكتب المبلغ اللي حطه كل شريك أو اللي كان في الخزنة', 'error');
      const sim = this.setupCashSim;
      const go = async () => {
        const ok = await this.run('saveOpeningCash', { Cashbox_ID: f.cb, Date: this.dateParam(f.date), Opening: f.open === '' ? 0 : this.num(f.open), deposits }, 'اتسجلت فلوس البداية');
        if (ok) { this.setupCashInit(f.cb); this.setupAdvance('cash'); }
      };
      if (sim.min && sim.min.v < -0.5) return this.confirmAction('الخزنة لسه هتنزل لـ ' + this.fmt(sim.min.v) + ' يوم ' + this.shortDay(sim.min.day) + '. تسجّل كده برضه؟', go, 'سجّل');
      return go();
    },

    /* ---------- بضاعة كانت موجودة ---------- */
    get openingStockList() { try { const v = JSON.parse(this.setting('Opening_Stock', '') || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } },
    setupStockInit() {
      this.setupStockF = { wh: this.workWh, q: '', rows: this.sortedMaterials.map(m => { const kg = this.isKgMat(m), k = kg ? 1000 : 1; return { id: m.ID, name: m.Name, unit: kg ? 'طن' : (m.Unit || ''), qty: '', cost: '', ref: this.rnd((this.num(m.Avg_Cost) || this.num(m.Buy_Price)) * k, 4), kg, k }; }) };
      // الأصناف اللي بالكيلو: الكمية والتكلفة بالطن (بتتسجل بالكيلو)
    },
    get setupStockRows() {
      const q = String(this.setupStockF.q || '').trim();
      return this.setupStockF.rows.filter(r => !q || r.name.includes(q) || this.num(r.qty));
    },
    setupStockCost(r) { return r.cost === '' ? r.ref : this.num(r.cost); },
    /* سعر الطن مكتوب في خانة الكيلو (أو العكس) */
    setupStockOdd(r) {
      const c = this.num(r.cost);
      if (!(c > 0) || !(r.ref > 0)) return '';
      if (c / r.ref >= 50) return 'big';
      if (r.ref / c >= 50) return 'small';
      return '';
    },
    get setupStockTotal() { return this.round(this.setupStockF.rows.reduce((s, r) => s + Math.max(this.num(r.qty), 0) * this.setupStockCost(r), 0)); },
    get setupStockCount() { return this.setupStockF.rows.filter(r => this.num(r.qty) > 0).length; },
    async setupSaveStock() {
      const f = this.setupStockF, rows = f.rows.filter(r => this.num(r.qty));
      if (!rows.length) return this.notify('اكتب كمية صنف واحد على الأقل', 'error');
      if (rows.some(r => this.num(r.qty) < 0 || this.num(r.cost) < 0)) return this.notify('الكميات والأسعار بالموجب', 'error');
      const noCost = rows.filter(r => !(this.setupStockCost(r) > 0));
      const go = async () => {
        const wh = f.wh;
        const ok = await this.run('saveOpeningStock', { Warehouse_ID: wh, rows: rows.map(r => ({ Material_ID: r.id, Qty: this.rnd(this.num(r.qty) * (r.k || 1), 3), Cost: r.cost === '' ? '' : this.rnd(this.num(r.cost) / (r.k || 1), 6) })) }, 'اتسجلت البضاعة في ' + this.whName(wh));
        if (ok) { this.setupStockInit(); this.setupStockF.wh = wh; }
      };
      if (noCost.length) return this.confirmAction(noCost.map(r => r.name).join('، ') + ' من غير تكلفة — هتدخل بقيمة صفر. تكمّل؟', go, 'سجّل');
      return go();
    },
    setupDelStock(r) {
      this.confirmAction('تشيل ' + this.qtyT(r.Qty, this.unitOf(r.Material_ID)) + ' ' + r.Material_Name + ' من بضاعة أول المدة في ' + this.whName(r.Warehouse_ID) + '؟', () => this.run('deleteOpeningStock', { id: r.ID }, 'اتشالت'), 'شيل');
    },

    /* ---------- حسابات قديمة ---------- */
    setupDebtInit() {
      const side = v => this.num(v) < 0 ? 'له' : 'عليه';
      this.setupDebtF = {
        q: '',
        parties: (this.data.Parties || []).map(p => ({ id: p.ID, name: p.Name, kind: p.Kind || '', amt: this.num(p.Opening_Balance) ? Math.abs(this.num(p.Opening_Balance)) : '',
          side: this.num(p.Opening_Balance) ? side(p.Opening_Balance) : (String(p.Kind || '').includes('مورد') && !String(p.Kind || '').includes('عميل') ? 'له' : 'عليه'), was: this.num(p.Opening_Balance) }))
          .sort((a, b) => Math.abs(b.was) - Math.abs(a.was) || a.name.localeCompare(b.name, 'ar')),
        workers: this.workers.filter(w => w.Active !== 'لا' || this.num(w.Opening_Balance)).map(w => ({ id: w.ID, name: w.Name, kind: w.Job || 'عامل', amt: this.num(w.Opening_Balance) ? Math.abs(this.num(w.Opening_Balance)) : '', side: this.num(w.Opening_Balance) < 0 ? 'عليه' : 'له', was: this.num(w.Opening_Balance) }))
      };
    },
    /* عميل/مورد: عليه = لينا (موجب) ، له = علينا (سالب) — عامل: له = مستحق (موجب) ، عليه = سلفة (سالب) */
    setupDebtVal(r, worker) { const a = Math.abs(this.num(r.amt)); return this.round(worker ? (r.side === 'عليه' ? -a : a) : (r.side === 'له' ? -a : a)); },
    setupDebtShow(list) { const q = String(this.setupDebtF.q || '').trim(); return list.filter(r => !q || r.name.includes(q)); },
    get setupDebtChanged() {
      const f = this.setupDebtF;
      return f.parties.filter(r => Math.abs(this.setupDebtVal(r) - r.was) > 0.001).length + f.workers.filter(r => Math.abs(this.setupDebtVal(r, true) - r.was) > 0.001).length;
    },
    get setupDebtSum() {
      const f = this.setupDebtF;
      const v = f.parties.map(r => this.setupDebtVal(r));
      return { lana: this.round(v.filter(x => x > 0).reduce((a, b) => a + b, 0)), alena: this.round(v.filter(x => x < 0).reduce((a, b) => a - b, 0)) };
    },
    async setupSaveDebts() {
      const f = this.setupDebtF;
      if (!this.setupDebtChanged) { await this.setupFlag('debts'); this.setupAdvance('debts'); return this.notify('تمام', 'ok'); }
      const parties = f.parties.filter(r => Math.abs(this.setupDebtVal(r) - r.was) > 0.001).map(r => ({ ID: r.id, Opening_Balance: this.setupDebtVal(r) }));
      const workers = f.workers.filter(r => Math.abs(this.setupDebtVal(r, true) - r.was) > 0.001).map(r => ({ ID: r.id, Opening_Balance: this.setupDebtVal(r, true) }));
      const ok = await this.run('saveOpenings', { parties, workers }, 'اتسجلت الحسابات القديمة');
      if (ok) { this.setupDebtInit(); this.setupAdvance('debts'); }
    },

    /* ---------- أصل كان موجود ---------- */
    setupNewAsset() {
      this.openAssetModal();
      this.faForm.Opening = true;
      if (this.setupStart) this.faForm.Purchase_Date = this.setupStart;
    },

    /* ---------- رأس مال البداية (للتأكيد) ---------- */
    get setupCapital() {
      const d = this.data, sum = (l, f) => (l || []).reduce((s, r) => s + this.num(f(r)), 0);
      const owners = new Set(this.partnersOnly.map(p => String(p.ID)));
      const rows = [
        ['اللي حطه الشركاء', sum((d.PartnerTx || []).filter(r => r.Type === 'إيداع' && owners.has(String(r.Partner_ID))), r => r.Amount)],
        ['فلوس كانت في الخزن', sum(d.Cashboxes, c => c.Opening_Balance)],
        ['بضاعة', this.num(this.setting('Opening_Stock_Value', 0))],
        ['معدات وعربيات', sum(this.assets.filter(a => a.Opening === 'نعم'), a => a.Cost)],
        ['لينا عند الناس − علينا', sum(d.Parties, p => p.Opening_Balance)],
        ['حسابات العمال', -sum(d.Workers, w => w.Opening_Balance)]
      ].filter(r => Math.abs(r[1]) > 0.001).map(r => [r[0], this.round(r[1])]);
      return { rows, total: this.round(rows.reduce((s, r) => s + r[1], 0)) };
    }
}));
