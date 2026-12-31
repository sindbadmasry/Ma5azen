window.KhordaParts.push(() => ({
    /* ---------- أدوات ---------- */
    num(v) { const n = Number(v); return isNaN(n) ? 0 : n; },
    round(n) { return Math.round(this.num(n) * 100) / 100; },
    fmt(v) { return NUM_FMT.format(this.num(v)); },
    /* رقم الكمية: لحد 3 أرقام عشرية، فالوزن بالطن بيظهر بالكيلو بالظبط (الفلوس رقمين بس) */
    qfmt(v) { return QTY_FMT.format(this.num(v)); },
    pad(n) { return String(n).padStart(2, '0'); },
    today() { const d = new Date(); return d.getFullYear() + '-' + this.pad(d.getMonth() + 1) + '-' + this.pad(d.getDate()); },
    thisMonth() { return this.today().slice(0, 7); },
    dateKey(v) { if (!v) return ''; const d = new Date(v); if (isNaN(d)) return ''; return d.getFullYear() + '-' + this.pad(d.getMonth() + 1) + '-' + this.pad(d.getDate()); },
    fmtDate(v, withTime) {
      if (!v) return ''; const d = new Date(v); if (isNaN(d)) return String(v);
      let s = this.dateKey(v);
      // العمليات بتاريخ قديم بتتسجل نص الليل (UTC) من غير ساعة حقيقية — ما نعرضش ساعة لها
      const noTime = !d.getUTCHours() && !d.getUTCMinutes() && !d.getUTCSeconds() && !d.getUTCMilliseconds();
      if (withTime && !noTime && (d.getHours() || d.getMinutes())) s += ' ' + this.pad(d.getHours()) + ':' + this.pad(d.getMinutes());
      return s;
    },
    inRange(v) { const k = this.dateKey(v); if (!k) return false; return (!this.filter.from || k >= this.filter.from) && (!this.filter.to || k <= this.filter.to); },
    setToday() { this.filter.from = this.today(); this.filter.to = this.today(); },
    setMonth() { this.filter.from = this.thisMonth() + '-01'; this.filter.to = this.today(); },
    setAll() { this.filter.from = ''; this.filter.to = ''; },
    byDateDesc(a, b) { return new Date(b.Date) - new Date(a.Date); },
    notify(message, type = 'ok') {
      clearTimeout(this.toast.timer);
      this.toast.message = message; this.toast.type = type; this.toast.show = true;
      this.toast.timer = setTimeout(() => this.toast.show = false, 3500);
    },
    confirmAction(message, fn, ok) { this.confirmBox = { show: true, message, fn, ok: ok || '' }; },
    /* سؤال عادي (تسجيل/نقل) بلون التطبيق، والأحمر للحذف والإيقاف بس */
    get confirmCalm() { const t = this.confirmBox.ok || ''; return !!t && !/حذف|شيل|سيب|إيقاف|أرشف|انقل|امسح|استرجاع/.test(t); },
    runConfirm() { const fn = this.confirmBox.fn; this.confirmBox.show = false; if (fn) fn(); },
    cancelConfirm() { const no = this.confirmBox.no; this.confirmBox.show = false; if (no) no(); },
    escape(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    dateParam(d) { return d === this.today() ? '' : d; },
    /* عند التعديل: لو اليوم لم يتغير نحتفظ بالوقت الأصلي */
    editDate(orig, formDate) { return orig && this.dateKey(orig) === formDate ? orig : this.dateParam(formDate); },
    srcOf(r) { return r.Partner_ID ? 'PRT:' + r.Partner_ID : r.Advance_Holder ? 'ADV:' + r.Advance_Holder : 'CB:' + (r.Cashbox_ID || this.generalCb); },
    uniq(list) { return [...new Set(list.map(x => String(x || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar')); },

    /* ---------- الاتصال بالسكريبت ---------- */
    async callApi(action, data = {}, url, opts = {}) {
      // جلسة القراءة: النسخة القديمة معروضة على الجهاز بس، ومفيش أي كتابة
      if (this.readMode && this.readMode.on) {
        if (action === 'getAllData') return Object.assign({ success: true }, this.data);
        if (!['getAudit', 'ping', 'exportAll'].includes(action)) return { success: false, error: 'إنت في وضع القراءة (نسخة قديمة). اضغط «إنهاء القراءة» الأول عشان تسجل أو تعدّل' };
      }
      const res = await this.callApiRaw(action, data, url, opts);
      if (res && res.pending) setTimeout(() => this.notify(res.message || 'اتبعت للموافقة'), 80);
      return res;
    },
    async callApiRaw(action, data = {}, url, opts = {}) {
      const c = this.company;
      if (!c || (c.mode !== 'cloud' && c.mode !== 'offline')) return { success: false, error: 'مفيش شركة مفتوحة' };
      const cloud = c.mode === 'cloud';
      if (cloud && !this.cloudReady) return { success: false, error: 'إعدادات Firebase غير موجودة على هذا الجهاز' };
      try {
        const res = await this.engineOf(c).request({ action, data, token: this.token, ref: opts.ref || '', withData: !!opts.withData, fresh: !!opts.fresh });
        // البيانات متعلّم عليها شركتها: لو الشركة اتقفلت قبل ما ترجع ما تتعرضش مكان غيرها
        [res, res && res.data].forEach(x => { if (x && typeof x === 'object') Object.defineProperty(x, '__co', { value: c.id, configurable: true }); });
        if (cloud) this.online = !(res && res.offline);
        if (res && res.authError && this.company && this.company.id === c.id) { this.notify(res.error, 'error'); this.logout(); }
        return res;
      } catch (e) { return { success: false, error: (cloud ? 'خطأ في الاتصال بـ Firebase: ' : 'خطأ في قاعدة البيانات المحلية: ') + (e.message || e) }; }
    },
    uuid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); },
    /* opts.queue: لو انقطع الإنترنت تُحفظ العملية على الجهاز وتُرسل لاحقاً (للإضافات فقط) */
    async run(action, payload, okMsg, opts = {}) {
      const ref = this.uuid();
      this.loading = true;
      const res = await this.callApi(action, payload, null, { ref, withData: true });
      this.loading = false;
      if (res && res.success) {
        if (okMsg) this.notify(okMsg);
        if (res.data) this.applyData(res.data); else await this.fetchData();
        return true;
      }
      if (res && res.offline && opts.queue && !payload.ID && !this.isOffline) {
        this.queue.push({ ref, action, data: payload, label: opts.label || okMsg || action, at: new Date().toISOString() });
        this.saveQueue();
        this.notify('لا يوجد إنترنت: تم حفظ العملية على الجهاز وستُرسل تلقائياً عند عودة الاتصال');
        return true;
      }
      if (res && !res.authError && true) this.notify(res.error || 'حدث خطأ', 'error');
      return false;
    },
    saveQueue() { this.storageSet(this.ck(QUEUE_KEY), JSON.stringify(this.queue)); this.storageSet(this.ck(FAILED_KEY), JSON.stringify(this.failedQueue)); },
    async flushQueue() {
      if (this.flushing || (this.readMode && this.readMode.on) || !this.queue.length || !this.isLoggedIn || this.isOffline) return;
      this.flushing = true;
      const id = this.company.id, here = () => !!this.company && this.company.id === id;
      let sent = 0, failed = 0;
      while (here() && this.queue.length) {
        const it = this.queue[0];
        const res = await this.callApi(it.action, it.data, null, { ref: it.ref });
        if (!res || res.offline || res.authError || res.expired) break; // الاشتراك خلص: العمليات تستنى التجديد
        if (!here()) {
          // اتنقل لشركة تانية في النص: طابور الشركة دي محفوظ لوحده
          const q = JSON.parse(this.storageGet(QUEUE_KEY + ':' + id) || '[]').filter(x => x.ref !== it.ref);
          this.storageSet(QUEUE_KEY + ':' + id, JSON.stringify(q));
          if (!res.success) this.storageSet(FAILED_KEY + ':' + id, JSON.stringify(JSON.parse(this.storageGet(FAILED_KEY + ':' + id) || '[]').concat([{ ...it, error: res.error || 'خطأ' }])));
          break;
        }
        this.queue.shift();
        if (res.success) sent++; else { failed++; this.failedQueue.push({ ...it, error: res.error || 'خطأ' }); }
        this.saveQueue();
      }
      this.flushing = false;
      if ((sent || failed) && here()) {
        this.notify(failed ? 'تم إرسال ' + sent + ' عملية، و' + failed + ' عملية رفضها الخادم' : 'تم إرسال ' + sent + ' عملية محفوظة', failed ? 'error' : 'ok');
        await this.fetchData();
      }
    },
    retryFailed(i) { const it = this.failedQueue.splice(i, 1)[0]; this.queue.push({ ...it, ref: this.uuid(), error: undefined }); this.saveQueue(); this.flushQueue(); },
    get queueBannerText() {
      if (!this.online) return 'لا يوجد اتصال بالإنترنت' + (this.queue.length ? ' — ' + this.queue.length + ' عملية محفوظة على الجهاز' : '');
      if (this.queue.length) return this.queue.length + ' عملية في انتظار الإرسال';
      return this.failedQueue.length + ' عملية محفوظة رفضها الخادم';
    },

    /* ---------- الدخول ---------- */
    async login() {
      const f = this.loginForm;
      if (!this.company) return;
      if (!f.username || !f.password) return this.notify('أدخل اسم المستخدم وكلمة المرور', 'error');
      this.loading = true;
      const res = await this.callApi('login', f);
      this.loading = false;
      if (!res || !res.success) return this.notify(res && res.error || 'خطأ في تسجيل الدخول', 'error');
      this.saveSession(this.company.id, res.user, res.token);
      this.loginForm.password = '';
      await this.selectCompany(this.company);
    },
    logout() {
      if (this.isCloud && this.cloudReady) { try { this.cloudEngine().logout(); } catch (e) {} }
      if (this.company) this.dropSession(this.company.id);
      this.closeForms();
      this.isLoggedIn = false; this.token = ''; this.user = { username: '', role: '' };
      this.data = EMPTY_DATA(); this.rawData = null; this.navReset();
    },
    /* fresh: زرار التحديث — يقرأ من السيرفر مباشرة بدل نسخة الذاكرة */
    async fetchData(fresh) {
      if (fresh && this.loading) return;
      if (this.readMode && this.readMode.on) { if (fresh) this.notify('إنت في وضع القراءة — النسخة القديمة ثابتة'); return; }
      this.loading = true;
      const res = await this.callApi('getAllData', {}, null, { fresh: !!fresh });
      this.loading = false;
      if (res && res.success) { this.applyData(res); if (fresh) this.notify('تم تحديث البيانات'); }
      else if (res && res.offline) this.notify('لا يوجد اتصال — يتم عرض آخر بيانات محفوظة', 'error');
      else if (res && !res.authError && res.error !== 'no url') this.notify(res.error || 'تعذر تحميل البيانات', 'error');
    },
    applyData(res, cache = true) {
      if (res && res.__co && this.company && res.__co !== this.company.id) return;
      if (this.readMode && this.readMode.on) cache = false;
      // البيانات كلها في rawData، والمعروض حسب الحسابات المفتوحة (الشركة أو مخزن خاص) — js/books.js
      if (!this.rawData) this.whBook = this.storageGet('scrap_book') || '';
      this.rawData = Object.assign(EMPTY_DATA(), res);
      this.data = this.scopeData(this.rawData);
      this.refreshUsage();
      if (this.defaultWh && !this.whById(this.defaultWh)) this.defaultWh = '';
      if (!(this.readMode && this.readMode.on)) this.syncCompany();
      if (cache && !this.isOffline) { try { localStorage.setItem(this.ck(CACHE_KEY), JSON.stringify({ user: this.user.username, data: res })); } catch (e) {} }
    },

    /* اسم الشركة ولونها في قايمة الشركات من إعداداتها */
    syncCompany() {
      const c = this.company; if (!c) return;
      const name = String(this.setting('Shop_Name', '') || '').trim() || c.name, color = Number(this.setting('Shop_Color', c.color)) || 0;
      if (name === c.name && color === (Number(c.color) || 0)) return;
      c.name = name; c.color = color;
      this.saveCompanies();
    },

    /* ---------- مراجع ---------- */
    get isAdmin() { return this.user.role === 'admin'; },
    // المراقب: يرى كل البيانات والتقارير والأرباح ولا يعدّل شيئاً
    get isViewer() { return this.user.role === 'viewer'; },
    get seeAll() { return this.isAdmin || this.isViewer; },
    get canWrite() { return !this.isViewer; },
    roleName(r) { return r === 'admin' ? 'مدير' : (r === 'viewer' ? 'مراقب' : 'موظف'); },
    get limited() { return !!this.data.limited; },
    get myWarehouses() { const w = this.user.warehouse; return w && !this.isAdmin ? this.warehouses.filter(x => x.ID === w) : this.warehouses; },
    /* الفواتير: تجميع سطور الأصناف حسب رقم الفاتورة */
    get invoices() {
      return memo('invoices', this.data.Transactions, () => {
        const map = {}, list = [];
        this.transactions.forEach(t => {
          const id = t.Invoice_ID || t.ID;
          let inv = map[id];
          if (!inv) {
            inv = map[id] = { ID: id, Type: t.Type, Date: t.Date, Party: t.Party, Warehouse_ID: t.Warehouse_ID, Cashbox_ID: t.Cashbox_ID, Advance_Holder: t.Advance_Holder, Partner_ID: t.Partner_ID, Notes: t.Notes, User: t.User, Edited_By: t.Edited_By, Truck_No: t.Truck_No, Driver: t.Driver, Photos: t.Photos, Return_Of: t.Return_Of || '', lines: [], Total: 0, Paid: 0, Cost: 0 };
            list.push(inv);
          }
          inv.lines.push(t); inv.Total += this.num(t.Total); inv.Paid += this.num(t.Paid); inv.Cost += this.num(t.Cost_Total);
        });
        list.forEach(i => { i.Total = this.round(i.Total); i.Paid = this.round(i.Paid); });
        return list;
      });
    },
    /* كل الأرصدة مرة واحدة لكل تحميل بيانات (أسرع مع كثرة العمليات) */
    get balances() {
      return memo('balances', this.data, () => {
        const last = rows => rows.length ? rows[rows.length - 1].balance : 0;
        const b = { party: {}, cash: {}, holder: {}, worker: {}, partner: {} };
        const names = new Set((this.data.Parties || []).map(p => String(p.Name).trim()));
        this.transactions.forEach(t => names.add(String(t.Party).trim()));
        (this.data.Payments || []).forEach(p => names.add(String(p.Party).trim()));
        (this.data.PartyTransfers || []).forEach(t => { names.add(String(t.From_Party).trim()); names.add(String(t.To_Party).trim()); });
        (this.data.Expenses || []).forEach(e => { if (e.Credit === 'نعم') names.add(String(e.Party || '').trim()); });
        (this.data.WriteOffs || []).forEach(w => names.add(String(w.Party).trim()));
        (this.data.Cheques || []).forEach(c => names.add(String(c.Party).trim()));
        if ((this.data.Taxes || []).length) names.add(this.TAX_PARTY);
        (this.data.AssetTx || []).forEach(t => { if (t.Credit === 'نعم') names.add(String(t.Party || '').trim()); });
        names.forEach(n => { if (n) b.party[n] = last(this.partyRows(n)); });
        (this.data.Cashboxes || []).forEach(c => { b.cash[c.ID] = last(this.cashboxRows(c.ID)); });
        this.holders.forEach(h => { b.holder[h] = last(this.holderRows(h)); });
        (this.data.Workers || []).forEach(w => { b.worker[w.ID] = last(this.workerRows(w.ID)); });
        (this.data.Partners || []).forEach(p => { b.partner[p.ID] = last(this.partnerRows(p.ID)); });
        return b;
      });
    },
    setting(key, def) { const s = (this.data.Settings || []).find(x => x.Key === key); return s && s.Value !== '' ? s.Value : def; },
    get shopName() { return this.setting('Shop_Name', '') || 'مخزن الخردة'; },
    get materials() { return this.data.Materials || []; },
    get sortedMaterials() { return this.materials.slice().sort((a, b) => String(a.Category || 'ي').localeCompare(String(b.Category || 'ي'), 'ar') || String(a.Name).localeCompare(String(b.Name), 'ar')); },
    get warehouses() { return this.data.Warehouses || []; },
    get cashboxes() { return (this.data.Cashboxes || []).slice().sort((a, b) => (b.Is_General === 'نعم') - (a.Is_General === 'نعم')); },
    get transactions() { return this.data.Transactions || []; },
    get mainWh() { const w = this.warehouses.find(x => x.ID === 'WH-MAIN') || this.warehouses[0]; return w ? w.ID : ''; },
    get generalCb() { const c = (this.data.Cashboxes || []).find(x => x.Is_General === 'نعم'); return c ? c.ID : ''; },
    get workWh() { return this.defaultWh || this.mainWh; },
    whById(id) { return this.warehouses.find(w => String(w.ID) === String(id)); },
    whName(id) { const w = this.whById(id) || (this.rawData && (this.rawData.Warehouses || []).find(x => String(x.ID) === String(id))); return w ? w.Name : (id ? '؟' : '-'); },
    cbName(id) { const f = d => ((d || {}).Cashboxes || []).find(x => String(x.ID) === String(id)), c = f(this.data) || f(this.rawData); /* خزنة المخزن الخاص مش في حسابات الشركة */ return c ? c.Name : '؟'; },
    whCashbox(whId) { const w = this.whById(whId); return (w && w.Cashbox_ID) || this.generalCb; },
    materialById(id) { return this.materials.find(m => String(m.ID) === String(id)); },
    unitOf(id) { const m = this.materialById(id); return m ? m.Unit : ''; },
    matAvg(id) { const m = this.materialById(id); if (!m) return 0; const a = this.num(m.Avg_Cost); return a || (this.num(m.Stock) > 0.0001 && m.Avg_Cost !== '' && m.Avg_Cost != null ? 0 : this.num(m.Buy_Price)); },
    get selectedMaterial() { return this.materialById(this.txForm.Material_ID); },
    txWh(t) { return t.Warehouse_ID || this.mainWh; },
    moneyCb(r) { return r.Advance_Holder || r.Partner_ID || r.Credit === 'نعم' ? '' : (r.Cashbox_ID || this.generalCb); },
    /* مصروف يدخل في الأرباح والخسائر (نقل الشراء المحمّل على التكلفة لا يُحسب مرتين) */
    plExp(e) { return e.In_Cost === 'نعم' ? 0 : this.num(e.Amount); },
    sourceLabel(r) { return r.Credit === 'نعم' ? 'آجل على ' + r.Party : r.Partner_ID ? 'الشريك ' + this.partnerName(r.Partner_ID) : r.Advance_Holder ? 'سلفة ' + r.Advance_Holder : this.cbName(this.moneyCb(r)); },
    get matCategories() { return this.uniq(this.materials.map(m => m.Category)); },
    get expCategories() { return this.uniq((this.data.Expenses || []).map(e => e.Category || '')); },

    /* ---------- العبوات ---------- */
    packs(m) {
      if (!m || !m.Packages) return [];
      try { const l = typeof m.Packages === 'string' ? JSON.parse(m.Packages) : m.Packages; return Array.isArray(l) ? l : []; } catch (e) { return []; }
    },
    packOf(m, name) { return this.packs(m).find(p => p.Name === name); },
    /* عبوة «طن = 1000 كجم» لصنف بالكيلو هي نفس وحدة العرض: الكمية مابتتكتبش بيها مرة تانية */
    isTonPack(name, factor, unit) { return this.kgU(unit) && this.num(factor) === 1000 && /^(ال)?طن$|^ton$/i.test(String(name || '').trim()); },
    /* العبوات اللي بتظهر وتتختار: من غير عبوة الطن، إلا لو السطر متسجل بيها (keep) أو ليها سعر مش موجود في الصنف نفسه.
       سعر شرائها لو مختلف مابيتحسبش: الشراء بيحدّث سعر الصنف بس، فسعرها بيبقى قديم */
    shownPacks(m, keep) {
      const n = v => this.num(v), own = p => (n(p.Sell_Price) > 0 && Math.abs(n(p.Sell_Price) - n(m.Sell_Price) * 1000) > 0.01) || (n(p.Buy_Price) > 0 && !n(m.Buy_Price));
      return this.packs(m).filter(p => p.Name === keep || !this.isTonPack(p.Name, p.Factor, m.Unit) || own(p));
    },
    /* "253 قطعة" → "25 كرتونة + 3 قطعة" بأكبر عبوة */
    packText(m, qty) {
      const ps = this.packs(m).filter(p => this.num(p.Factor) > 1 && !this.isTonPack(p.Name, p.Factor, m.Unit)).sort((a, b) => b.Factor - a.Factor);
      if (!ps.length) return '';
      const p = ps[0], f = this.num(p.Factor);
      const whole = Math.trunc(qty / f), rest = this.round(qty - whole * f);
      return this.fmt(whole) + ' ' + p.Name + (rest ? ' + ' + this.fmt(rest) + ' ' + (m.Unit || '') : '');
    },
    /* كل الكميات بتتعرض بالطن للأصناف اللي بالكيلو (التخزين بيفضل بالكيلو) */
    kgU(u) { return /كجم|كيلو|kg/i.test(String(u || '')); },
    qtyT(q, unit) { return this.qfmt(this.numT(q, unit)) + ' ' + this.unitT(unit); },
    /* وحدة الصنف من رقمه أو من اسمه (سجل التعديلات بيحفظ الاسم بس) */
    unitOfRec(o) { o = o || {}; return (o.Material_ID && this.unitOf(o.Material_ID)) || ((this.materials.find(m => String(m.Name).trim() === String(o.Material_Name || '').trim()) || {}).Unit || ''); },
    unitT(unit) { return this.kgU(unit) ? 'طن' : (unit || ''); },
    numT(q, unit) { return this.kgU(unit) ? this.rnd(this.num(q) / 1000, 3) : this.num(q); },
    perT(p, unit) { return this.kgU(unit) ? this.fmt(this.rnd(this.num(p) * 1000, 2)) + ' للطن' : this.fmt(p) + (unit ? ' / ' + unit : ''); },
    /* سعر السطر: للطن للأصناف اللي بالكيلو */
    txPrice(t) { return !t.Pack_Name && this.kgU(this.unitOf(t.Material_ID)) ? this.rnd(this.num(t.Unit_Price) * 1000, 2) : this.num(t.Unit_Price); },
    txQtyText(t) {
      const unit = this.unitOf(t.Material_ID);
      if (t.Pack_Name && !this.isTonPack(t.Pack_Name, t.Pack_Factor, unit)) return this.fmt(t.Pack_Qty) + ' ' + t.Pack_Name + ' (' + this.qtyT(t.Qty, unit) + ')';
      return this.qtyT(t.Qty, unit);
    },
    moveQtyText(m, q) {
      const unit = this.unitOf(m.Material_ID), f = this.num(m.Pack_Factor);
      if (m.Pack_Name && f && !this.isTonPack(m.Pack_Name, f, unit)) return this.fmt(this.num(q) / f) + ' ' + m.Pack_Name + ' (' + this.qtyT(q, unit) + ')';
      return this.qtyT(q, unit);
    },

    /* ---------- المخزون ---------- */
    stockIn(matId, whId) {
      const r = (this.data.Stock || []).find(s => String(s.Material_ID) === String(matId) && String(s.Warehouse_ID) === String(whId));
      return r ? this.num(r.Qty) : 0;
    },
    stockBreakdown(matId) {
      return (this.data.Stock || []).filter(s => String(s.Material_ID) === String(matId) && Math.abs(this.num(s.Qty)) > 0.0001).map(s => ({ wh: s.Warehouse_ID, qty: this.num(s.Qty) }));
    },
    matQty(m) { return this.stockWh ? this.stockIn(m.ID, this.stockWh) : this.num(m.Stock); },
    isLow(m) { return this.num(m.Min_Stock) > 0 && this.matQty(m) <= this.num(m.Min_Stock); },
    stockValue(whId) {
      return this.materials.reduce((s, m) => s + Math.max(whId ? this.stockIn(m.ID, whId) : this.num(m.Stock), 0) * this.matAvg(m.ID), 0);
    },
    get filteredMaterials() {
      const q = this.matSearch.trim().toLowerCase();
      return this.sortedMaterials.filter(m => (!q || String(m.Name).toLowerCase().includes(q)) && (!this.stockCat || String(m.Category || '').trim() === this.stockCat));
    },

    /* ---------- الخزائن والسلف ---------- */
    cashboxBalance(id) { const b = this.balances.cash; if (id in b) return b[id]; const rows = this.cashboxRows(id); return rows.length ? rows[rows.length - 1].balance : 0; },
    get totalCash() { return (this.data.Cashboxes || []).reduce((s, c) => s + this.cashboxBalance(c.ID), 0); },
    get holders() {
      const set = new Set();
      (this.data.Advances || []).forEach(a => a.Holder && set.add(String(a.Holder).trim()));
      ['Transactions', 'Payments', 'Expenses', 'WorkerTx'].forEach(k => (this.data[k] || []).forEach(r => r.Advance_Holder && set.add(String(r.Advance_Holder).trim())));
      return [...set];
    },
    get holderSuggestions() { return [...new Set([...this.holders, ...(this.data.Users || []).map(u => String(u.Username))])]; },
    holderBalance(name) { name = String(name || '').trim(); const b = this.balances.holder; if (name in b) return b[name]; const rows = this.holderRows(name); return rows.length ? rows[rows.length - 1].balance : 0; },
    holderText(b) { if (Math.abs(b) < 0.01) return 'مسوّاة'; return b > 0 ? 'التزام عليه ' + this.fmt(b) : 'له ' + this.fmt(-b) + ' (صرف من جيبه)'; },
    get totalAdvances() { return this.holders.reduce((s, h) => s + Math.max(this.holderBalance(h), 0), 0); },
    /* allowPartner: 'pay' = دفعها الشريك من جيبه ، 'get' = استلمها الشريك لحسابه */
    moneyOptions(allowAdvance, allowPartner) {
      const opts = this.cashboxes.map(c => ({ v: 'CB:' + c.ID, n: c.Name }));
      if (allowAdvance) this.holders.forEach(h => opts.push({ v: 'ADV:' + h, n: 'سلفة: ' + h }));
      if (allowPartner && this.isAdmin) this.partnersOnly.forEach(p => opts.push({ v: 'PRT:' + p.ID, n: (allowPartner === 'get' ? 'استلمها الشريك: ' : 'دفعها الشريك: ') + p.Name }));
      return opts;
    },
    parseSource(s) {
      s = String(s || '');
      if (s.startsWith('PRT:')) return { Cashbox_ID: '', Advance_Holder: '', Partner_ID: s.slice(4) };
      if (s.startsWith('ADV:')) return { Cashbox_ID: '', Advance_Holder: s.slice(4), Partner_ID: '' };
      return { Cashbox_ID: s.startsWith('CB:') ? s.slice(3) : '', Advance_Holder: '', Partner_ID: '' };
    },
    get recentCashMoves() {
      const list = [];
      (this.data.CashTransfers || []).forEach(t => list.push({ ...t, title: 'تحويل: ' + this.cbName(t.From_Cashbox) + ' ← ' + this.cbName(t.To_Cashbox), del: 'deleteCashTransfer', ref: { type: 'ct', rec: t } }));
      (this.data.Advances || []).forEach(a => list.push({ ...a, title: a.Type === 'افتتاحي' ? 'رصيد مُرحّل لعهدة ' + a.Holder : (a.Type === 'صرف' ? 'صرف سلفة لـ ' : 'رد سلفة من ') + a.Holder + ' (' + this.cbName(a.Cashbox_ID) + ')', del: 'deleteAdvance', ref: a.Type === 'افتتاحي' ? null : { type: 'adv', rec: a } }));
      return list.sort(this.byDateDesc).slice(0, 30);
    },

    /* ---------- العمال ---------- */
    get workers() { return this.data.Workers || []; },
    get activeWorkers() { return this.workers.filter(w => w.Active !== 'لا'); },
    workerById(id) { return this.workers.find(w => String(w.ID) === String(id)); },
    workerName(id) { const w = this.workerById(id); return w ? w.Name : ''; },
    get filteredWorkers() {
      const q = this.workerSearch.trim().toLowerCase();
      return this.workers.filter(w => (this.showInactive || w.Active !== 'لا') && (!q || String(w.Name).toLowerCase().includes(q) || String(w.Job).toLowerCase().includes(q)));
    },
    workerTxs(id) { return (this.data.WorkerTx || []).filter(t => String(t.Worker_ID) === String(id)); },
    workerBalance(id) { const b = this.balances.worker; if (id in b) return b[id]; const rows = this.workerRows(id); return rows.length ? rows[rows.length - 1].balance : 0; },
    workerText(b) { if (Math.abs(b) < 0.01) return 'خالص'; return b > 0 ? 'له ' + this.fmt(b) : 'عليه ' + this.fmt(-b); },
    get workersLoans() { return this.workers.reduce((s, w) => s + Math.max(-this.workerBalance(w.ID), 0), 0); },
    lastSalaryText(id) {
      const s = this.workerTxs(id).filter(t => t.Type === 'راتب').sort(this.byDateDesc)[0];
      return s ? 'آخر راتب: ' + this.periodLabel(s.Period) : 'لم يُصرف راتب بعد';
    },
    payTypeLabel(t) { return { 'يومي': 'يومية', 'أسبوعي': 'أسبوعي', 'شهري': 'شهري' }[t] || 'شهري'; },
    /* الأسبوع يبدأ يوم السبت: الفترة تُحفظ بالشكل W + تاريخ أول يوم */
    weekStart(day) {
      const d = new Date((day || this.today()) + 'T12:00:00');
      d.setDate(d.getDate() - (d.getDay() + 1) % 7);
      return this.dateKey(d);
    },
    weekPeriod(day) { return 'W' + this.weekStart(day); },
    weekRange(period) {
      const from = String(period).slice(1), d = new Date(from + 'T12:00:00');
      d.setDate(d.getDate() + 6);
      return [from, this.dateKey(d)];
    },
    periodLabel(p) {
      if (!p) return '';
      if (String(p).startsWith('W')) { const [a, b] = this.weekRange(p); return 'أسبوع ' + a.slice(5).replace('-', '/') + ' إلى ' + b.slice(5).replace('-', '/'); }
      return 'شهر ' + p + (this.payStart !== 1 ? ' (' + this.shortRange(p) + ')' : '');
    },
    attendanceDaysIn(workerId, period) {
      if (!String(period).startsWith('W')) return this.attendanceDays(workerId, period);
      const [a, b] = this.weekRange(period);
      return (this.data.Attendance || []).filter(x => String(x.Worker_ID) === String(workerId) && this.dateKey(x.Date) >= a && this.dateKey(x.Date) <= b).reduce((s, x) => s + (STATUS_DAYS[x.Status] || 0), 0);
    },
    get salWeekly() { return !!(this.salWorker && this.salWorker.Pay_Type === 'أسبوعي'); },
    salaryCost(t) { return t.Type === 'راتب' ? this.num(t.Gross) : t.Type === 'حافز' ? this.num(t.Amount) : t.Type === 'خصم' ? -this.num(t.Amount) : 0; },

    /* ---------- التقارير ---------- */
    inWh(whId) { return !this.filter.wh || String(whId) === String(this.filter.wh); },
    get stats() { return this.profitStats(this.filter.from, this.filter.to, this.filter.wh); },
    /* أرقام الربح لأي فترة (تُستخدم في الرئيسية وفي توزيع أرباح الشركاء) */
    profitStats(from, to, wh) {
      const inR = v => { const k = this.dateKey(v); return !!k && (!from || k >= from) && (!to || k <= to); };
      const inW = id => !wh || String(id) === String(wh);
      const s = { buyTotal: 0, buyCount: 0, sellTotal: 0, sellCount: 0, grossProfit: 0, expenses: 0, salaries: 0, wasteLoss: 0, sortGain: 0, partnerGoods: 0, cashDiff: 0, writeOffs: 0, netProfit: 0 };
      this.invoices.filter(i => inR(i.Date) && inW(this.txWh(i))).forEach(i => {
        if (i.Type === 'شراء') { s.buyTotal += i.Total; if (i.Return_Of) s.wasteLoss += i.Total - i.Cost; else s.buyCount++; }
        else { s.sellTotal += i.Total; if (!i.Return_Of) s.sellCount++; s.grossProfit += i.Total - i.Cost; }
      });
      s.expenses = (this.data.Expenses || []).filter(e => inR(e.Date) && inW(e.Warehouse_ID)).reduce((a, e) => a + this.plExp(e), 0);
      s.salaries = (this.data.WorkerTx || []).filter(t => inR(t.Date) && inW(t.Warehouse_ID)).reduce((a, t) => a + this.salaryCost(t), 0);
      s.wasteLoss += (this.data.StockMoves || []).filter(m => inR(m.Date) && inW(m.Type === 'نقل' ? m.To_Warehouse : m.From_Warehouse)).reduce((a, m) => a + this.num(m.Cost_Value), 0);
      // مكسب الفرز: القديم بالدفعات + المكسب المبكر للاستخلاص + مكسب/خسارة التصفيات
      s.sortGain = (this.data.Sorts || []).filter(r => inR(r.Date) && inW(r.Warehouse_ID)).reduce((a, r) => a + (r.Role === 'خام' ? -1 : 1) * this.num(r.Value), 0)
        + (this.data.Extracts || []).filter(r => inR(r.Date) && inW(r.Warehouse_ID)).reduce((a, r) => a + this.num(r.Gain), 0)
        + (this.data.Settlements || []).filter(r => inR(r.Date) && inW(r.Warehouse_ID)).reduce((a, r) => a + this.num(r.Gain), 0);
      s.partnerGoods = (this.data.PartnerTx || []).filter(r => r.Type === 'بضاعة' && inR(r.Date) && inW(r.Warehouse_ID)).reduce((a, r) => a + this.num(r.Amount) - this.num(r.Cost_Value), 0);
      // جرد الخزنة (زيادة + / عجز −) والشطب (خصم مكتسب + / خصم مسموح ودين معدوم −)
      const cbWh = id => { const c = (this.data.Cashboxes || []).find(x => String(x.ID) === String(id)); return c ? c.Warehouse_ID : ''; };
      s.cashDiff = (this.data.CashCounts || []).filter(c => inR(c.Date) && inW(cbWh(c.Cashbox_ID))).reduce((a, c) => a + (c.Type === 'زيادة' ? 1 : -1) * this.num(c.Amount), 0);
      s.writeOffs = wh ? 0 : (this.data.WriteOffs || []).filter(w => inR(w.Date)).reduce((a, w) => a + (w.Type === 'خصم مكتسب' ? 1 : -1) * this.num(w.Amount), 0);
      // الأصول الثابتة: الإهلاك مصروف، وبيع الأصل بأكتر/أقل من قيمته الدفترية مكسب/خسارة
      const fa = this.assetStats(from, to, wh);
      s.depreciation = fa.depreciation; s.assetGain = fa.gain;
      s.netProfit = s.grossProfit - s.expenses - s.salaries - s.wasteLoss + s.sortGain + s.partnerGoods + s.cashDiff + s.writeOffs - s.depreciation + s.assetGain;
      return s;
    },
    get materialReport() {
      const map = {};
      const row = (id, name) => map[id] || (map[id] = { id, name, inQty: 0, outQty: 0, wasteQty: 0, inValue: 0, outValue: 0 });
      this.transactions.filter(t => this.inRange(t.Date) && this.inWh(this.txWh(t))).forEach(t => {
        const r = row(t.Material_ID, t.Material_Name);
        if (t.Type === 'شراء') { r.inQty += this.num(t.Qty); r.inValue += this.num(t.Total); }
        else { r.outQty += this.num(t.Qty); r.outValue += this.num(t.Total); }
      });
      (this.data.StockMoves || []).filter(m => this.inRange(m.Date) && this.inWh(m.Type === 'نقل' ? m.To_Warehouse : m.From_Warehouse) && this.num(m.Waste_Qty) !== 0)
        .forEach(m => { row(m.Material_ID, m.Material_Name).wasteQty += this.num(m.Waste_Qty); });
      return Object.values(map);
    },
    get periodExpenses() { return (this.data.Expenses || []).filter(e => this.inRange(e.Date) && (!this.filter.wh || String(e.Warehouse_ID) === String(this.filter.wh))).sort(this.byDateDesc); },
    get expenseList() {
      const q = this.txSearch.trim().toLowerCase();
      return this.periodExpenses.filter(e => (!this.expFilter.cat || String(e.Category || '').trim() === this.expFilter.cat) && this.matchText(q, e.Description, e.Notes, e.Category));
    },
    get expenseByCategory() {
      const q = this.txSearch.trim().toLowerCase();
      const map = {};
      this.periodExpenses.filter(e => e.In_Cost !== 'نعم' && this.matchText(q, e.Description, e.Notes, e.Category)).forEach(e => {
        const c = String(e.Category || '').trim() || 'غير مصنف';
        map[c] = map[c] || { cat: c, total: 0, count: 0 };
        map[c].total += this.num(e.Amount); map[c].count++;
      });
      return Object.values(map).sort((a, b) => b.total - a.total);
    },
    get expensesTotal() { return this.expenseByCategory.reduce((s, r) => s + r.total, 0); },
    matchText(q, ...vals) { return !q || vals.some(v => String(v || '').toLowerCase().includes(q)); },
    get filteredInvoices() {
      const q = this.txSearch.trim().toLowerCase();
      return this.invoices.filter(i => (this.txFilter === 'all' || i.Type === this.txFilter) && this.inRange(i.Date) && this.inWh(this.txWh(i)) &&
        this.matchText(q, i.Party, i.Notes, i.Truck_No, i.Driver, ...i.lines.map(l => l.Material_Name))).sort(this.byDateDesc);
    },
    get filteredMoves() {
      const q = this.txSearch.trim().toLowerCase();
      return (this.data.StockMoves || []).filter(m => this.inRange(m.Date) && (this.inWh(m.From_Warehouse) || this.inWh(m.To_Warehouse)) && this.matchText(q, m.Material_Name, m.Notes)).sort(this.byDateDesc);
    },
    get filteredPayments() {
      const q = this.txSearch.trim().toLowerCase();
      return (this.data.Payments || []).filter(p => this.inRange(p.Date) && this.matchText(q, p.Party, p.Notes)).sort(this.byDateDesc);
    },
    get periods() {
      return (this.data.Periods || []).map(p => { let s = {}; try { s = JSON.parse(p.Summary || '{}'); } catch (e) {} return { ...p, s: Object.assign({ sales: { count: 0, total: 0 }, purchases: { count: 0, total: 0 }, netProfit: 0 }, s) }; })
        .sort((a, b) => new Date(b.Cutoff) - new Date(a.Cutoff));
    },

    /* ---------- العملاء والموردين ---------- */
    partyBalance(name) { name = String(name || '').trim(); const b = this.balances.party; if (name in b) return b[name]; const rows = this.partyRows(name); return rows.length ? rows[rows.length - 1].balance : 0; },
    balanceText(b) { if (Math.abs(b) < 0.01) return 'خالص'; return this.fmt(Math.abs(b)) + (b > 0 ? ' عليه' : ' له'); },
    get allParties() {
      const map = {};
      (this.data.Parties || []).forEach(p => { map[String(p.Name).trim()] = { ...p }; });
      this.transactions.forEach(t => { const n = String(t.Party).trim(); if (n && !map[n]) map[n] = { Name: n, Kind: t.Type === 'شراء' ? 'مورد' : 'عميل', Phone: '' }; });
      (this.data.PartyTransfers || []).forEach(t => [t.From_Party, t.To_Party].forEach(x => { const n = String(x || '').trim(); if (n && !map[n]) map[n] = { Name: n, Kind: '', Phone: '' }; }));
      // العميل/المورد النقدي يظهر فقط لو عليه أو له رصيد
      return Object.values(map).map(p => ({ ...p, balance: this.partyBalance(p.Name) }))
        .filter(p => p.ID || (p.Name !== 'مورد نقدي' && p.Name !== 'عميل نقدي') || Math.abs(p.balance) > 0.001);
    },
    get filteredParties() {
      const q = this.partySearch.trim().toLowerCase();
      return this.allParties.filter(p => {
        if (!this.matchText(q, p.Name, p.Phone)) return false;
        if (this.partyFilter === 'debt') return p.balance > 0.001;
        if (this.partyFilter === 'credit') return p.balance < -0.001;
        if (this.partyFilter === 'مورد' || this.partyFilter === 'عميل') return String(p.Kind).includes(this.partyFilter);
        return true;
      }).sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    },
    get totalReceivable() { return this.allParties.reduce((s, p) => s + (p.balance > 0 ? p.balance : 0), 0); },
    get totalPayable() { return this.allParties.reduce((s, p) => s + (p.balance < 0 ? -p.balance : 0), 0); },

    /* ---------- كشوف الحساب ---------- */
    openingRow(amount, desc) { const a = this.num(amount); return a ? [{ date: '2000-01-01', opening: true, desc, a: a > 0 ? a : 0, b: a < 0 ? -a : 0 }] : []; },
    finishRows(rows) {
      rows.sort((x, y) => (y.opening ? 1 : 0) - (x.opening ? 1 : 0) || new Date(x.date) - new Date(y.date));
      let bal = 0;
      rows.forEach(r => { bal += this.num(r.a) - this.num(r.b); r.balance = this.round(bal); });
      return rows;
    },
    /* عميل/مورد: a = عليه ، b = له */
    partyRows(name) {
      name = String(name || '').trim(); if (!name) return [];
      const p = (this.data.Parties || []).find(x => String(x.Name).trim() === name);
      const rows = this.openingRow(p && p.Opening_Balance, 'رصيد سابق (افتتاحي)');
      this.invoices.filter(i => String(i.Party).trim() === name).forEach(i => {
        // كل الفواتير تظهر (حتى المدفوعة بالكامل): قيمة الفاتورة في عمود والمدفوع في العمود التاني
        const sale = i.Type === 'بيع', total = this.num(i.Total), paid = this.num(i.Paid);
        if (Math.abs(total) < 0.001 && Math.abs(paid) < 0.001) return;
        if (i.Return_Of) { const z = this.posInv(i); rows.push({ date: i.Date, desc: 'مرتجع ' + i.Type + ': ' + this.invSummary(z) + ' = ' + this.fmt(z.Total) + (z.Paid ? ' (اترد ' + this.fmt(z.Paid) + ')' : ''), a: sale ? z.Paid : z.Total, b: sale ? z.Total : z.Paid, ref: { type: 'inv', rec: i } }); return; }
        rows.push({ date: i.Date, desc: 'فاتورة ' + i.Type + ': ' + this.invSummary(i) + ' = ' + this.fmt(total) + ' (مدفوع ' + this.fmt(paid) + ')', a: sale ? total : paid, b: sale ? paid : total, ref: { type: 'inv', rec: i } });
      });
      (this.data.Payments || []).filter(p => String(p.Party).trim() === name).forEach(p => {
        rows.push({ date: p.Date, desc: 'سند ' + p.Type + (p.Notes ? ' - ' + p.Notes : ''), a: p.Type === 'صرف' ? this.num(p.Amount) : 0, b: p.Type === 'قبض' ? this.num(p.Amount) : 0, ref: { type: 'pay', rec: p } });
      });
      (this.data.PartyTransfers || []).forEach(t => {
        const n = t.Notes ? ' - ' + t.Notes : '';
        if (String(t.From_Party).trim() === name) rows.push({ date: t.Date, desc: 'تحويل إلى ' + t.To_Party + n, a: 0, b: this.num(t.Amount), ref: { type: 'pt', rec: t } });
        if (String(t.To_Party).trim() === name) rows.push({ date: t.Date, desc: 'تحويل من ' + t.From_Party + n, a: this.num(t.Amount), b: 0, ref: { type: 'pt', rec: t } });
      });
      (this.data.Expenses || []).filter(e => e.Credit === 'نعم' && String(e.Party || '').trim() === name).forEach(e => {
        rows.push({ date: e.Date, desc: 'مصاريف ' + (e.Description || e.Category), a: 0, b: this.num(e.Amount), ref: { type: 'exp', rec: e } });
      });
      (this.data.AssetTx || []).filter(t => t.Credit === 'نعم' && String(t.Party || '').trim() === name).forEach(t => rows.push(this.assetTxRow(t, t.Type === 'شراء' ? 'b' : 'a')));
      // الشيكات: الوارد بيخصم من اللي على العميل يوم ما استلمناه، والمرتجع بيرجع عليه تاني
      (this.data.Cheques || []).filter(c => String(c.Party).trim() === name).forEach(c => {
        const inn = c.Direction !== 'صادر', v = this.num(c.Amount), tag = 'شيك ' + (inn ? 'وارد' : 'صادر') + (c.Number ? ' رقم ' + c.Number : '') + ' مستحق ' + this.dateKey(c.Due_Date);
        rows.push({ date: c.Date, desc: tag, a: inn ? 0 : v, b: inn ? v : 0, ref: { type: 'chq', rec: c } });
        if (c.Status === 'مرتجع') rows.push({ date: c.Settle_Date || c.Date, desc: 'رجوع ' + tag, a: inn ? v : 0, b: inn ? 0 : v, ref: { type: 'chq', rec: c } });
      });
      this.taxPartyRows(name).forEach(r => rows.push(r));
      (this.data.WriteOffs || []).filter(w => String(w.Party).trim() === name).forEach(w => {
        const earned = w.Type === 'خصم مكتسب';
        rows.push({ date: w.Date, desc: w.Type + (w.Notes ? ' - ' + w.Notes : ''), a: earned ? this.num(w.Amount) : 0, b: earned ? 0 : this.num(w.Amount), ref: { type: 'wo', rec: w } });
      });
      return this.finishRows(rows);
    },
    /* خزنة: a = وارد ، b = منصرف */
    cashboxRows(id) {
      const cb = (this.data.Cashboxes || []).find(c => String(c.ID) === String(id));
      if (!cb) return [];
      const rows = this.openingRow(cb.Opening_Balance, 'رصيد افتتاحي');
      this.invoices.filter(i => this.moneyCb(i) === id && i.Paid).forEach(i => {
        if (i.Return_Of) { rows.push({ date: i.Date, desc: 'مرتجع ' + i.Type + ' - ' + i.Party + ' (' + this.invSummary(this.posInv(i)) + ')', a: i.Type === 'شراء' ? -i.Paid : 0, b: i.Type === 'بيع' ? -i.Paid : 0, ref: { type: 'inv', rec: i } }); return; }
        rows.push({ date: i.Date, desc: 'فاتورة ' + i.Type + ' - ' + i.Party + ' (' + this.invSummary(i) + ')', a: i.Type === 'بيع' ? i.Paid : 0, b: i.Type === 'شراء' ? i.Paid : 0, ref: { type: 'inv', rec: i } });
      });
      (this.data.Payments || []).filter(p => this.moneyCb(p) === id).forEach(p => rows.push({ date: p.Date, desc: 'سند ' + p.Type + ' - ' + p.Party, a: p.Type === 'قبض' ? this.num(p.Amount) : 0, b: p.Type === 'صرف' ? this.num(p.Amount) : 0, ref: { type: 'pay', rec: p } }));
      (this.data.Expenses || []).filter(e => this.moneyCb(e) === id).forEach(e => rows.push({ date: e.Date, desc: 'مصروف: ' + (e.Category || e.Description), a: 0, b: this.num(e.Amount), ref: { type: 'exp', rec: e } }));
      (this.data.Advances || []).filter(a => a.Type !== 'افتتاحي' && String(a.Cashbox_ID || this.generalCb) === id).forEach(a => rows.push({ date: a.Date, desc: (a.Type === 'صرف' ? 'صرف سلفة لـ ' : 'رد سلفة من ') + a.Holder, a: a.Type === 'رد' ? this.num(a.Amount) : 0, b: a.Type === 'صرف' ? this.num(a.Amount) : 0, ref: { type: 'adv', rec: a } }));
      (this.data.CashTransfers || []).forEach(t => {
        if (t.From_Cashbox === id) rows.push({ date: t.Date, desc: 'تحويل إلى ' + this.cbName(t.To_Cashbox), a: 0, b: this.num(t.Amount), ref: { type: 'ct', rec: t } });
        if (t.To_Cashbox === id) rows.push({ date: t.Date, desc: 'تحويل من ' + this.cbName(t.From_Cashbox), a: this.num(t.Amount), b: 0, ref: { type: 'ct', rec: t } });
      });
      (this.data.PartnerTx || []).filter(r => (r.Type === 'إيداع' || r.Type === 'سحب') && String(r.Cashbox_ID || this.generalCb) === id).forEach(r => {
        const lender = this.partnerKind(r.Partner_ID) === 'مُقرض';
        rows.push({ date: r.Date, desc: (r.Type === 'إيداع' ? (lender ? 'استلام قرض من ' : 'إيداع من الشريك ') : (lender ? 'سداد قرض لـ ' : 'سحب للشريك ')) + this.partnerName(r.Partner_ID), a: r.Type === 'إيداع' ? this.num(r.Amount) : 0, b: r.Type === 'سحب' ? this.num(r.Amount) : 0, ref: { type: 'ptx', rec: r } });
      });
      (this.data.WorkerTx || []).filter(t => (t.Type === 'سلفة' || t.Type === 'راتب') && this.moneyCb(t) === id && this.num(t.Amount)).forEach(t => rows.push({ date: t.Date, desc: (t.Type === 'راتب' ? 'راتب ' + t.Period + ': ' : 'سلفة عامل: ') + this.workerName(t.Worker_ID), a: 0, b: this.num(t.Amount), ref: { type: 'wtx', rec: t } }));
      (this.data.AssetTx || []).filter(t => this.moneyCb(t) === id).forEach(t => rows.push(this.assetTxRow(t, t.Type === 'بيع' ? 'a' : 'b')));
      (this.data.Cheques || []).filter(c => c.Status === 'اتصرف' && String(c.Cashbox_ID || this.generalCb) === id).forEach(c => {
        const inn = c.Direction !== 'صادر', v = this.num(c.Amount);
        rows.push({ date: c.Settle_Date || c.Date, desc: 'صرف شيك ' + (inn ? 'من ' : 'لـ ') + c.Party + (c.Number ? ' رقم ' + c.Number : ''), a: inn ? v : 0, b: inn ? 0 : v, ref: { type: 'chq', rec: c } });
      });
      (this.data.Taxes || []).filter(t => this.num(t.Paid) && String(t.Cashbox_ID || this.generalCb) === String(id)).forEach(t => rows.push({ date: t.Date, desc: 'ضريبة فاتورة ' + (t.Kind === 'مبيعات' ? 'بيع' : 'شراء') + ' - ' + t.Party, a: t.Kind === 'مبيعات' ? this.num(t.Paid) : 0, b: t.Kind === 'مبيعات' ? 0 : this.num(t.Paid), ref: { type: 'tax', rec: t } }));
      (this.data.CashCounts || []).filter(c => String(c.Cashbox_ID) === String(id)).forEach(c => rows.push({ date: c.Date, desc: 'جرد خزنة: ' + c.Type + (c.Notes ? ' - ' + c.Notes : ''), a: c.Type === 'زيادة' ? this.num(c.Amount) : 0, b: c.Type === 'عجز' ? this.num(c.Amount) : 0, ref: { type: 'cc', rec: c } }));
      return this.finishRows(rows);
    },
    /* سلفة: a = استلم ، b = صرف/رد */
    holderRows(name) {
      name = String(name || '').trim(); if (!name) return [];
      const rows = [];
      const mine = r => String(r.Advance_Holder || '').trim() === name;
      (this.data.Advances || []).filter(a => String(a.Holder).trim() === name).forEach(a => {
        if (a.Type === 'افتتاحي') { const v = this.num(a.Amount); rows.push({ date: a.Date, desc: 'رصيد مُرحّل', a: v > 0 ? v : 0, b: v < 0 ? -v : 0 }); return; }
        rows.push({ date: a.Date, desc: a.Type === 'صرف' ? 'استلام سلفة من ' + this.cbName(a.Cashbox_ID) : 'رد إلى ' + this.cbName(a.Cashbox_ID), a: a.Type === 'صرف' ? this.num(a.Amount) : 0, b: a.Type === 'رد' ? this.num(a.Amount) : 0, ref: { type: 'adv', rec: a } });
      });
      (this.data.Expenses || []).filter(mine).forEach(e => rows.push({ date: e.Date, desc: 'مصروف: ' + (e.Category || e.Description), a: 0, b: this.num(e.Amount), ref: { type: 'exp', rec: e } }));
      this.invoices.filter(i => mine(i) && i.Paid).forEach(i => rows.push({ date: i.Date, desc: (i.Return_Of ? 'رد فلوس مرتجع ' + i.Type : 'فاتورة شراء') + ' - ' + i.Party + ' (' + this.invSummary(i.Return_Of ? this.posInv(i) : i) + ')', a: 0, b: Math.abs(i.Paid), ref: { type: 'inv', rec: i } }));
      (this.data.Payments || []).filter(mine).forEach(p => rows.push({ date: p.Date, desc: 'دفع لـ ' + p.Party, a: 0, b: this.num(p.Amount), ref: { type: 'pay', rec: p } }));
      (this.data.WorkerTx || []).filter(t => mine(t) && this.num(t.Amount)).forEach(t => rows.push({ date: t.Date, desc: (t.Type === 'راتب' ? 'راتب ' : 'سلفة ') + this.workerName(t.Worker_ID), a: 0, b: this.num(t.Amount), ref: { type: 'wtx', rec: t } }));
      (this.data.AssetTx || []).filter(mine).forEach(t => rows.push(this.assetTxRow(t, t.Type === 'بيع' ? 'a' : 'b')));
      return this.finishRows(rows);
    },
    /* عامل: a = مستحق له ، b = مصروف له / عليه */
    workerRows(id) {
      const w = this.workerById(id); if (!w) return [];
      const rows = this.openingRow(w.Opening_Balance, 'رصيد سابق');
      this.workerTxs(id).forEach(t => {
        const ref = { type: 'wtx', rec: t };
        const note = t.Notes ? ' - ' + t.Notes : '';
        if (t.Type === 'سلفة') rows.push({ date: t.Date, desc: 'سلفة' + note, a: 0, b: this.num(t.Amount), ref });
        else if (t.Type === 'حافز') rows.push({ date: t.Date, desc: 'حافز' + note, a: this.num(t.Amount), b: 0, ref });
        else if (t.Type === 'خصم') rows.push({ date: t.Date, desc: 'خصم' + note, a: 0, b: this.num(t.Amount), ref });
        else rows.push({ date: t.Date, desc: 'راتب ' + t.Period + (t.Days ? ' (' + this.fmt(t.Days) + ' يوم)' : '') + ' - صُرف ' + this.fmt(t.Amount) + note, a: this.num(t.Gross), b: this.num(t.Amount), ref });
      });
      return this.finishRows(rows);
    },
    openLedger(kind, key) { this.ledger = { show: true, kind, key }; },
    get ledgerRows() {
      const { kind, key } = this.ledger;
      if (!this.ledger.show) return [];
      return { party: () => this.partyRows(key), cashbox: () => this.cashboxRows(key), holder: () => this.holderRows(key), worker: () => this.workerRows(key), partner: () => this.partnerRows(key) }[kind]();
    },
    get ledgerFinal() { const r = this.ledgerRows; return r.length ? r[r.length - 1].balance : 0; },
    get ledgerTitle() {
      const { kind, key } = this.ledger;
      return { party: 'كشف حساب: ' + key, cashbox: 'كشف خزنة: ' + this.cbName(key), holder: 'كشف سلفة: ' + key, worker: 'كشف عامل: ' + this.workerName(key), partner: (this.partnerKind(key) === 'مُقرض' ? 'كشف قرض: ' : 'كشف حساب الشريك: ') + this.partnerName(key) }[kind] || '';
    },
    get ledgerCols() { return { party: ['عليه', 'له'], cashbox: ['وارد', 'منصرف'], holder: ['استلم', 'صرف / رد'], worker: ['مستحق له', 'صُرف / عليه'], partner: ['له', 'عليه'] }[this.ledger.kind] || ['', '']; },
    ledgerBalanceText(b) {
      return { party: () => this.balanceText(b), holder: () => this.holderText(b), worker: () => this.workerText(b), partner: () => this.partnerText(b) }[this.ledger.kind]?.() ?? this.fmt(b);
    },
}));
