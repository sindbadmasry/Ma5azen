/* إدخال البيانات:
 * - سياق الشغل: المخزن والتاريخ والخزنة بيفضلوا ثابتين لكل العمليات لحد ما تغيرهم (والتاريخ بيرجع للنهارده كل يوم جديد)
 * - مساعدات الفاتورة: آخر سعر، السعر بالكيلو أو بالطن، التنبيهات قبل الحفظ، وجملة المراجعة */
const AR_DAYS = ['الحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
window.KhordaParts.push(() => ({
    workDate: '', workDay: '', workAt: 0, workSrc: '', priceTon: true,

    /* ---------- سياق الشغل ---------- */
    loadWorkCtx() {
      let c = {};
      try { c = JSON.parse(this.storageGet(this.ck('scrap_work_ctx')) || '{}') || {}; } catch (e) { c = {}; }
      this.workDate = c.date || ''; this.workDay = c.day || ''; this.workAt = Number(c.at) || 0; this.workSrc = c.src || ''; this.priceTon = c.tv === 2 ? !!c.ton : true; // الافتراضي طن (الاختيار القديم قبل التوحيد بيتلغى)
    },
    saveWorkCtx() { this.storageSet(this.ck('scrap_work_ctx'), JSON.stringify({ date: this.workDate, day: this.workDay, at: this.workAt, src: this.workSrc, ton: this.priceTon, tv: 2 })); },
    /* تاريخ العمليات الجديدة: التاريخ اللي سجلت بيه آخر عملية (لو النهارده ومن أقل من 3 ساعات)، وإلا تاريخ النهارده */
    get entryDate() { return this.workDate && this.workDay === this.today() && Date.now() - this.workAt < 3 * 3600000 ? this.workDate : this.today(); },
    setWorkDate(d) {
      d = String(d || '');
      this.workDate = d && d !== this.today() ? d : '';
      this.workDay = this.today(); this.workAt = Date.now();
      this.saveWorkCtx();
    },
    keepDate(f) { if (f && !f.ID && f.Date) this.setWorkDate(f.Date); },
    /* تأكيد مرة واحدة قبل حفظ عملية جديدة شكلها متكرر أو غلط: يرجع true لو وقف الحفظ */
    guardOnce(f, key, cond, msg, again) {
      if (f.ID || !cond || (f.okd || {})[key]) return false;
      this.confirmAction(msg, () => { f.okd = Object.assign({}, f.okd, { [key]: true }); again(); }, 'أيوه، سجّلها');
      return true;
    },
    sameDay(a, d) { return this.dateKey(a) === d; },
    sameAmt(a, b) { return Math.abs(this.num(a) - this.num(b)) < 0.01; },
    get payDup() {
      const f = this.payForm;
      return (this.data.Payments || []).find(x => x.Type === f.Type && String(x.Party).trim() === String(f.Party || '').trim() && this.sameAmt(x.Amount, f.Amount) && this.sameDay(x.Date, f.Date));
    },
    get expDup() {
      const f = this.expForm, desc = e => (e.Description === e.Category ? '' : String(e.Description || '').trim());
      return (this.data.Expenses || []).find(e => !e.Ref_ID && String(e.Category || '') === String(f.Category || '') && desc(e) === String(f.Description || '').trim() && this.sameAmt(e.Amount, f.Amount) && this.sameDay(e.Date, f.Date));
    },
    get wtxDup() {
      const f = this.wtxForm;
      return (this.data.WorkerTx || []).find(t => t.Worker_ID === f.Worker_ID && t.Type === f.Type && this.sameAmt(t.Amount, f.Amount) && this.sameDay(t.Date, f.Date));
    },
    numericText(s) { return /^[\s\d.,،٠-٩+\-]+$/.test(String(s || '')) && /[\d٠-٩]/.test(String(s || '')); },
    /* مخزن الشغل: اللي اتسجلت فيه آخر عملية على الجهاز ده، وإلا مخزن آخر فاتورة سجلها نفس المستخدم، وإلا الرئيسي */
    get workWh() {
      if (this.defaultWh && this.whById(this.defaultWh)) return this.defaultWh;
      return this.lastOwnWh || this.mainWh;
    },
    get lastOwnWh() {
      const u = this.user && this.user.username;
      if (!u) return '';
      return memo('lastOwnWh:' + u, this.data.Transactions, () => {
        let best = null;
        this.transactions.forEach(t => { if (t.User === u && t.Warehouse_ID && this.whById(t.Warehouse_ID) && (!best || new Date(t.Date) > new Date(best.Date))) best = t; });
        return best ? best.Warehouse_ID : '';
      });
    },
    setWorkWh(id) {
      if (!id || !this.myWarehouses.some(w => w.ID === id) || id === this.defaultWh) return;
      this.defaultWh = id;
      this.storageSet(this.ck('scrap_default_wh'), id);
    },
    setWorkSrc(v) { this.workSrc = v && v !== 'CB:' + this.whCashbox(this.workWh) && !String(v).startsWith('PRT:') ? v : ''; this.saveWorkCtx(); },
    /* مصدر الفلوس الافتراضي: آخر خزنة (أو سلفة) اخترتها، وإلا خزنة المخزن. kind: 'pay' دفع، 'get' استلام */
    entrySrc(wh, kind) {
      const v = this.workSrc;
      if (v && this.moneyOptions(kind !== 'get', kind === 'get' ? 'get' : 'pay').some(o => o.v === v)) return v;
      return 'CB:' + this.whCashbox(wh);
    },
    /* بعد حفظ عملية جديدة: نفتكر المخزن والتاريخ والخزنة للعملية اللي بعدها */
    rememberCtx(wh, date, src) {
      if (wh) this.setWorkWh(wh);
      if (date) this.setWorkDate(date);
      if (src !== undefined) this.setWorkSrc(src);
    },
    srcName(v) {
      v = String(v || '');
      if (v.startsWith('ADV:')) return 'سلفة ' + v.slice(4);
      if (v.startsWith('PRT:')) return 'الشريك ' + (this.partnerName ? this.partnerName(v.slice(4)) : '');
      return this.cbName(v.startsWith('CB:') ? v.slice(3) : this.generalCb);
    },
    get ctxSrcOptions() { return this.moneyOptions(true, false); },

    /* ---------- التواريخ بالكلام ---------- */
    daysAgo(dk) {
      if (!dk) return 0;
      const a = new Date(String(dk).slice(0, 10) + 'T12:00:00'), b = new Date(this.today() + 'T12:00:00');
      return isNaN(a) ? 0 : Math.round((b - a) / 86400000);
    },
    relDay(dk) {
      const n = this.daysAgo(dk);
      if (n === 0) return 'النهارده';
      if (n === 1) return 'امبارح';
      if (n === -1) return 'بكرة';
      if (n === 2) return 'من يومين';
      if (n > 2) return 'من ' + n + (n <= 10 ? ' أيام' : ' يوم');
      return 'بعد ' + (-n) + ' يوم';
    },
    dayLabel(dk) {
      const d = new Date(String(dk || this.today()).slice(0, 10) + 'T12:00:00');
      return isNaN(d) ? String(dk || '') : AR_DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + AR_MONTHS[d.getMonth()];
    },
    shortDay(v) { const d = new Date(v); return isNaN(d) ? '' : d.getDate() + '/' + (d.getMonth() + 1); },
    /* لون خانة التاريخ: أصفر لو مش النهارده */
    dateCls(dk) { return dk && dk !== this.today() ? 'date-warn' : ''; },

    /* ---------- الأسعار ---------- */
    rnd(v, d) { const k = Math.pow(10, d); return Math.round(this.num(v) * k) / k; },
    isKgMat(m) { return !!m && /كجم|كيلو|kg/i.test(String(m.Unit || '')); },
    perUnit(name) {
      const n = String(name || '').trim();
      if (/كجم|كيلو|kg/i.test(n)) return 'للكيلو';
      if (n === 'طن') return 'للطن';
      return n ? 'لكل ' + n : '';
    },
    /* آخر سعر (للوحدة الأساسية) لكل صنف، ولكل صنف مع كل عميل/مورد */
    get lastPrices() {
      return memo('lastPrices', this.data.Transactions, () => {
        const m = {};
        const newer = (a, b) => { const x = new Date(a.Date) - new Date(b.Date); return x > 0 || (x === 0 && String(a.ID) > String(b.ID)); };
        this.transactions.forEach(t => {
          const f = t.Pack_Name ? (this.num(t.Pack_Factor) || 1) : 1, p = this.num(t.Unit_Price) / f;
          if (!(p > 0) || t.Return_Of) return;
          const k1 = t.Type + '|' + t.Material_ID, k2 = k1 + '|' + String(t.Party || '').trim();
          [k1, k2].forEach(k => { if (!m[k] || newer(t, m[k].t)) m[k] = { t, p, who: String(t.Party || '').trim(), date: t.Date }; });
        });
        return m;
      });
    },
    refPrice(matId, type, party) {
      const m = this.lastPrices, k = type + '|' + matId;
      const own = party ? m[k + '|' + String(party).trim()] : null;
      if (own) return Object.assign({ own: true }, own);
      return m[k] ? Object.assign({ own: false }, m[k]) : null;
    },
    lineMatOk(l) { return !!this.lineMat(l); },
    lineTonOk(l) { return !l.Pack_Name && this.isKgMat(this.lineMat(l)); },
    /* السعر لوحدة الكمية (الكيلو أو العبوة) بعد تحويل سعر الطن */
    lineUnitPrice(l) { const v = this.num(l.Unit_Price); return l.ton && this.lineTonOk(l) ? v / 1000 : v; },
    lineBasePrice(l) { return this.lineUnitPrice(l) / (this.lineFactor(l) || 1); },
    priceShowFactor(l) { return l.Pack_Name ? this.lineFactor(l) : (l.ton && this.lineTonOk(l) ? 1000 : 1); },
    linePriceUnit(l) { return l.Pack_Name ? this.perUnit(l.Pack_Name) : (l.ton && this.lineTonOk(l) ? 'للطن' : this.perUnit(this.lineMat(l) ? this.lineMat(l).Unit : '')); },
    setLineTon(l, on) {
      if (!this.lineTonOk(l) || !!l.ton === on) return;
      const has = v => v !== '' && v !== null && v !== undefined;
      if (has(l.Unit_Price)) l.Unit_Price = on ? this.rnd(this.num(l.Unit_Price) * 1000, 4) : this.rnd(this.num(l.Unit_Price) / 1000, 6);
      ['Qty', 'Gross', 'Tare'].forEach(k => { if (has(l[k])) l[k] = on ? this.rnd(this.num(l[k]) / 1000, 6) : this.rnd(this.num(l[k]) * 1000, 3); });
      if (l.dTon !== on && has(l.Disc_Qty)) l.Disc_Qty = on ? this.rnd(this.num(l.Disc_Qty) / 1000, 6) : this.rnd(this.num(l.Disc_Qty) * 1000, 3);
      l.ton = on; l.dTon = on;
      this.priceTon = on; this.saveWorkCtx();
    },
    /* الرقم المكتوب نفسه بس للطن (لما يتكتب سعر الطن في خانة الكيلو) */
    /* الوزن بيفضل زي ما هو، والسعر بس اللي معناه بيتغير */
    meantTon(l) { const p = l.Unit_Price; this.setLineTon(l, true); l.Unit_Price = p; },
    meantKg(l) { const p = l.Unit_Price; this.setLineTon(l, false); l.Unit_Price = p; },
    setLinePrice(l, base) { l.Unit_Price = this.rnd(base * this.priceShowFactor(l), 4); },
    qtyNice(m, base, l) {
      if (l && l.Pack_Name) return this.fmt(this.lineUnits(l)) + ' ' + l.Pack_Name;
      if (this.isKgMat(m)) return this.qfmt(base / 1000) + ' طن';
      return this.fmt(base) + ' ' + (m ? m.Unit : '');
    },
    lineHintRef(l) {
      const m = this.lineMat(l);
      return m ? this.refPrice(m.ID, this.invForm.Type, String(this.invForm.Party || '').trim()) : null;
    },
    lineHint(l) {
      const r = this.lineHintRef(l), m = this.lineMat(l);
      if (!r && m && this.invForm.Type === 'بيع' && this.matAvg(m.ID) > 0) return 'أول بيع للصنف ده — تكلفته عليك <b>' + this.fmt(this.rnd(this.matAvg(m.ID) * this.priceShowFactor(l), 4)) + ' ' + this.linePriceUnit(l) + '</b>';
      if (!r) return '';
      const party = String(this.invForm.Party || '').trim();
      return 'آخر سعر ' + (this.invForm.Type === 'شراء' ? 'شراء' : 'بيع') + (r.own ? ' لـ ' + this.escape(party) : '') + ': <b>' + this.fmt(this.rnd(r.p * this.priceShowFactor(l), 4)) + ' ' + this.linePriceUnit(l) + '</b> (' + (r.own ? '' : this.escape(r.who) + ' — ') + this.shortDay(r.date) + ')';
    },
    lineHintUse(l) { const r = this.lineHintRef(l); return !!r && Math.abs(this.lineBasePrice(l) - r.p) > 1e-9; },
    useRefPrice(l) { const r = this.lineHintRef(l); if (r) this.setLinePrice(l, r.p); },
    lineAvail(l) {
      const f = this.invForm;
      let a = this.stockIn(l.Material_ID, f.Warehouse_ID);
      const old = f.ID ? this.invoices.find(i => i.ID === f.ID) : null;
      if (old && old.Type === 'بيع' && this.txWh(old) === f.Warehouse_ID) old.lines.filter(x => x.Material_ID === l.Material_ID).forEach(x => { a += this.num(x.Qty); });
      return a + this.holdBack(l.Material_ID, f.Warehouse_ID);
    },
    lineAvailText(l) { const m = this.lineMat(l); return m ? 'المتاح في ' + this.whName(this.invForm.Warehouse_ID) + ': ' + this.qtyNice(m, this.lineAvail(l)) : ''; },

    /* ---------- تنبيهات السطر: err = أحمر (محتاج تأكيد)، warn = أصفر ---------- */
    /* وزن مكتوب بالكيلو في خانة الطن (33500 بدل 33.5): ألف طن أو أكتر في سطر واحد */
    lineTonQtyIssue(l) {
      if (this.lineQK(l) !== 1000 || l.Pack_Name) return null;
      const t = this.lineTyped(l);
      if (!(t >= 1000)) return null;
      return { lvl: 'err', ack: true, qty: true, t: 'الوزن ' + this.fmt(t) + ' طن (يعني ' + this.fmt(this.round(t * 1000)) + ' كيلو) — ده كتير جداً. قصدك ' + this.fmt(t) + ' كيلو = ' + this.fmt(this.rnd(t / 1000, 3)) + ' طن؟',
        fix: { label: 'أيوه، يبقى ' + this.qfmt(t / 1000) + ' طن', fn: () => { ['Qty', 'Gross', 'Tare'].forEach(k => { if (l[k] !== '' && l[k] != null) l[k] = this.rnd(this.num(l[k]) / 1000, 6); }); } } };
    },
    lineIssues(l) {
      const out = [], m = this.lineMat(l);
      const tq = m ? this.lineTonQtyIssue(l) : null;
      if (tq) out.push(tq);
      if (!m || this.lineBase(l) <= 0 || l.Unit_Price === '' || l.Unit_Price === null || l.Unit_Price === undefined) return out;
      const f = this.invForm, sale = f.Type === 'بيع', qty = this.lineBase(l), p = this.lineBasePrice(l);
      const cost = this.matAvg(m.ID), sf = this.priceShowFactor(l), pu = this.linePriceUnit(l);
      const ref = this.refPrice(m.ID, f.Type, String(f.Party || '').trim());
      const show = v => this.fmt(this.rnd(v * sf, 4));
      if (p === 0 && f.hold) return out;
      if (p === 0) {
        const t = sale ? 'السعر صفر! الفاتورة هتطلع بـ 0 ج' + (cost > 0 ? '، والبضاعة هتخرج بخسارة ' + this.fmt(this.round(qty * cost)) + ' ج (تكلفتها ' + show(cost) + ' ' + pu + ')' : '')
                       : 'السعر صفر — البضاعة هتدخل المخزن ببلاش';
        out.push({ lvl: 'err', ack: true, zero: true, t, fix: ref ? { label: 'استخدم ' + show(ref.p), fn: () => this.setLinePrice(l, ref.p) } : null });
        return out;
      }
      // مقارنة بآخر سعر (وللبيع من غير سعر سابق: بالتكلفة) — لكشف سعر الطن المكتوب في خانة الكيلو والعكس
      const base = ref ? ref.p : (sale && cost > 0 ? cost : (this.num(m.Buy_Price) || 0));
      if (base > 0) {
        const r = p / base, what = ref ? 'آخر سعر (' + show(ref.p) + ')' : 'التكلفة (' + show(base) + ')';
        if (r >= 50) {
          const ton = this.lineTonOk(l) && !l.ton;
          out.push({ lvl: 'err', ack: true, t: 'السعر ' + show(p) + ' ' + pu + ' أكبر ' + this.fmt(Math.round(r)) + ' مرة من ' + what + (ton ? ' — قصدك ' + show(p) + ' للطن؟' : ''), fix: ton ? { label: 'أيوه، للطن', fn: () => this.meantTon(l) } : (ref ? { label: 'استخدم ' + show(ref.p), fn: () => this.setLinePrice(l, ref.p) } : null) });
        } else if (r <= 1 / 50) {
          const kg = l.ton && this.lineTonOk(l);
          out.push({ lvl: 'err', ack: true, t: 'السعر ' + show(p) + ' ' + pu + ' أقل بكتير من ' + what + (kg ? ' — قصدك ' + show(p) + ' للكيلو؟' : ''), fix: kg ? { label: 'أيوه، للكيلو', fn: () => this.meantKg(l) } : (ref ? { label: 'استخدم ' + show(ref.p), fn: () => this.setLinePrice(l, ref.p) } : null) });
        } else if (ref && Math.abs(r - 1) > 0.3) {
          out.push({ lvl: 'warn', t: (r > 1 ? 'أعلى' : 'أقل') + ' من آخر سعر (' + show(ref.p) + (ref.own ? '' : ' — ' + ref.who) + ') بـ ' + Math.round(Math.abs(r - 1) * 100) + '%' });
        }
      }
      if (sale && cost > 0 && p < cost - 1e-9 && !out.some(x => x.lvl === 'err')) out.push({ lvl: 'warn', t: 'سعر البيع أقل من التكلفة (' + show(cost) + ' ' + pu + ') — خسارة ' + this.fmt(this.round((cost - p) * qty)) + ' ج' });
      return out;
    },
    lineShort(l) { return this.invForm.Type === 'بيع' && !!l.Material_ID && this.lineBase(l) > this.lineAvail(l) + 0.0001; },

    /* ---------- تنبيهات الفاتورة كلها ---------- */
    partyByName(name) { const n = String(name || '').trim(); return n ? (this.data.Parties || []).find(p => String(p.Name).trim() === n) : null; },
    kindFits(kind, type) { kind = String(kind || ''); return !kind || (type === 'شراء' ? kind.includes('مورد') : kind.includes('عميل')); },
    get buyParties() { return (this.data.Parties || []).filter(p => this.kindFits(p.Kind, 'شراء')).map(p => p.Name); },
    get sellParties() { return (this.data.Parties || []).filter(p => this.kindFits(p.Kind, 'بيع')).map(p => p.Name); },
    get invPartyTag() {
      const f = this.invForm, n = String(f.Party || '').trim(), buy = f.Type === 'شراء';
      if (!n) return { t: buy ? 'مورد نقدي' : 'عميل نقدي', c: 's' };
      const p = this.partyByName(n);
      if (!p) return { t: 'حساب جديد', c: 'b' };
      if (!this.kindFits(p.Kind, f.Type)) return { t: String(p.Kind || ''), c: 'a' };
      return { t: (buy ? 'مورد' : 'عميل') + ' ✓', c: 'g' };
    },
    get invRecentParties() {
      const f = this.invForm, cur = String(f.Party || '').trim(), seen = new Set(), out = [];
      const add = n => { n = String(n || '').trim(); if (!n || n === 'مورد نقدي' || n === 'عميل نقدي' || seen.has(n)) return; seen.add(n); out.push(n); };
      add(f.prevParty);
      this.invoices.filter(i => i.Type === f.Type).sort((a, b) => (new Date(b.Date) - new Date(a.Date)) || String(b.ID).localeCompare(String(a.ID))).some(i => { add(i.Party); return out.length >= 4; });
      return out.filter(n => n !== cur).slice(0, 4);
    },
    get invIssues() {
      const f = this.invForm, out = [], n = String(f.Party || '').trim(), sale = f.Type === 'بيع';
      const d = this.daysAgo(f.Date);
      if (d < 0) out.push({ lvl: 'err', ack: true, t: 'التاريخ في المستقبل (' + this.dayLabel(f.Date) + ')' });
      else if (d > 7) out.push({ lvl: 'warn', t: 'التاريخ ' + this.relDay(f.Date) + ' (' + this.dayLabel(f.Date) + ') — اتأكد إنه صح' });
      if (n && this.warehouses.some(w => String(w.Name).trim() === n)) out.push({ lvl: 'warn', t: '«' + n + '» اسمه زي اسم مخزن عندك — لو بتنقل بضاعة بين مخازنك استخدم «نقل بين المخازن»' });
      const p = this.partyByName(n);
      if (p && !this.kindFits(p.Kind, f.Type)) out.push({ lvl: 'warn', t: '«' + n + '» متسجل ' + p.Kind + (sale ? ' مش عميل' : ' مش مورد') + ' — اتأكد من الاسم' });
      if (!f.ID) {
        const lines = f.lines.filter(l => l.Material_ID && this.lineBase(l) > 0);
        const dup = lines.length && this.invoices.find(i => i.Type === f.Type && this.dateKey(i.Date) === f.Date && String(i.Party).trim() === (n || (sale ? 'عميل نقدي' : 'مورد نقدي'))
          && lines.every(l => i.lines.some(x => String(x.Material_ID) === String(l.Material_ID) && Math.abs(this.num(x.Qty) - this.lineBase(l)) < 0.001)));
        if (dup) out.push({ lvl: 'err', ack: true, t: 'فيه فاتورة بنفس البيانات متسجلة قبل كده (' + dup.ID + ') — اتأكد إنك مش بتسجلها مرتين' });
      }
      const lim = f.hold ? null : this.invLimitIssue; if (lim) out.push(lim);
      return out;
    },
    get invAckItems() { return this.invForm.lines.reduce((a, l) => a.concat(this.lineIssues(l)), []).concat(this.invIssues).filter(w => w.ack); },
    get invAckSig() { return this.invAckItems.map(w => w.t).join('|'); },
    get invAckNeeded() { return this.invAckItems.length > 0; },
    get invAcked() { return !this.invAckNeeded || this.invForm.ackSig === this.invAckSig; },
    get invAckLabel() { return this.invAckItems.some(w => w.zero) ? 'متأكد إن السعر صفر (عينة أو مرتجع أو هدية)' : 'راجعت التنبيه الأحمر وده صح'; },

    /* ---------- الدفع: كاش كله / جزء / آجل ---------- */
    get invPayMode() {
      const f = this.invForm;
      if (f.part) return 'part';
      if (f.Paid === '' || f.Paid === null || f.Paid === undefined) return 'full';
      return this.num(f.Paid) === 0 ? 'credit' : 'part';
    },
    setPayMode(m) {
      const f = this.invForm;
      f.part = m === 'part';
      f.Paid = m === 'credit' ? 0 : (m === 'part' && this.invPayMode === 'part' && this.num(f.Paid) > 0 ? f.Paid : '');
    },

    /* ---------- جملة المراجعة قبل الحفظ ---------- */
    get invSentence() {
      const f = this.invForm, e = s => this.escape(s), b = s => '<b>' + e(s) + '</b>';
      const ls = f.lines.filter(l => l.Material_ID && this.lineBase(l) > 0);
      if (!ls.length) return 'اختار الصنف واكتب الكمية والسعر';
      const buy = f.Type === 'شراء', party = String(f.Party || '').trim() || (buy ? 'مورد نقدي' : 'عميل نقدي');
      let s;
      if (ls.length === 1) { const l = ls[0], m = this.lineMat(l); s = b(this.qtyNice(m, this.lineBase(l), l) + ' ' + (m ? m.Name : '')); }
      else s = b(ls.length + ' أصناف');
      s = (buy ? 'شراء ' : 'بيع ') + s + (buy ? ' من ' : ' لـ ') + b(party) + (buy ? ' ← ' : ' من ') + b(this.whName(f.Warehouse_ID));
      const total = this.invTotal;
      if (f.hold) return s + '<br>' + b('تحت المعاينة') + ' — البضاعة ' + (buy ? 'هتدخل' : 'هتخرج من') + ' المخزن دلوقتي، والحساب بيستنى السعر النهائي' + (total > 0 ? '<br>السعر المتوقع ' + e(this.fmt(total)) + ' ج' : '');
      if (ls.length === 1 && this.num(ls[0].Unit_Price) > 0) s += '<br>' + e(this.fmt(this.num(ls[0].Unit_Price)) + ' ' + this.linePriceUnit(ls[0])) + ' = ' + b(this.fmt(total) + ' ج');
      else s += '<br>الإجمالي ' + b(this.fmt(total) + ' ج');
      const mode = this.invPayMode, src = this.srcName(f.Source);
      if (mode === 'full') s += (buy ? ' كاش من ' : ' تتحصّل في ') + b(src);
      else if (mode === 'credit') s += ' — ' + b('آجل كله') + ' على ' + b(party);
      else { const paid = this.num(f.Paid); s += ' — ' + (buy ? 'مدفوع ' : 'محصّل ') + b(this.fmt(paid) + ' ج') + ' من ' + b(src) + ' والباقي ' + b(this.fmt(this.round(total - paid)) + ' ج') + ' آجل على ' + b(party); }
      const tr = this.trAmount(f.T, this.invQty);
      if (tr > 0) s += '<br>+ نقل ' + b(this.fmt(tr) + ' ج') + (f.T.Pay === 'credit' ? ' آجل على ' + e(f.T.Party || 'الناقل') : '') + (buy && f.T.In_Cost ? ' (على تكلفة البضاعة)' : '');
      s += '<br>بتاريخ ' + b(this.dayLabel(f.Date)) + ' (' + e(this.relDay(f.Date)) + ')';
      return s;
    },
    /* التبويبات: الأصناف / النقل والعربية / صور وملاحظات — والمكتوب جواها بيبان على اسم التبويب */
    get invTab() { return this.invForm.tab || 'l'; },
    get invTrNote() { const f = this.invForm, a = this.trAmount(f.T, this.invQty); return a > 0 ? this.fmt(a) + ' ج' : this.vehicleName(f.Vehicle_ID) || f.Truck_No || f.Driver || ''; },
    get invExtraNote() { const f = this.invForm, n = f.Photos.length + f.newPhotos.length; return [n ? n + (n === 1 ? ' صورة' : ' صور') : '', f.Notes ? 'ملاحظة' : ''].filter(Boolean).join(' · '); }
}));
