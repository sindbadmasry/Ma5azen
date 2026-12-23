/* سجّل من الدفتر: فواتير يوم كامل (أو مصاريفه) سطر ورا سطر زي الدفتر.
 * - المخزن والتاريخ والخزنة والدفع ثابتين فوق لكل السطور
 * - الخانة الفاضية بتاخد قيمة السطر اللي فوقها (الاسم والصنف والسعر) — تكتب الوزن بس
 * - كل سطر بيتراجع قبل الحفظ (سعر صفر، سعر غريب، المتاح في المخزن، متسجلة قبل كده...)
 * - الحفظ بيسجل السطور الجاهزة بس، ولو النت قطع بتتحفظ على الجهاز وتتبعت لما يرجع
 * - السطور اللي لسه ما اتحفظتش بتفضل على الجهاز لو التطبيق اتقفل */
let BOOK_KEY = 0;
const BOOK_TYPES = ['شراء', 'بيع', 'مصروف'];
/* نتيجة حساب السطور: بتتحسب مرة واحدة لكل تعديل (مش مرة لكل خانة في الشاشة) */
const BOOK_CACHE = {};
window.KhordaParts.push(() => ({
    book: { show: false, type: 'شراء', wh: '', date: '', pay: 'cash', src: '', ton: false, rows: { 'شراء': [], 'بيع': [], 'مصروف': [] }, carry: {}, saved: '', busy: false, ver: 0 },

    bookRow() { return { k: ++BOOK_KEY, party: '', mat: '', qty: '', price: '', cat: '', desc: '', amt: '', ack: false, err: '' }; },
    bookTyped(r) { return !!r && ['party', 'mat', 'qty', 'price', 'cat', 'desc', 'amt'].some(k => String(r[k] == null ? '' : r[k]).trim() !== ''); },
    bookPending(t) { return (this.book.rows[t] || []).filter(r => this.bookTyped(r)).length; },
    get bookPendingAll() { return BOOK_TYPES.reduce((s, t) => s + this.bookPending(t), 0); },
    openBook(type) {
      if (!this.canWrite) return;
      if (!this.bookPendingAll) this.bookRestore();
      const pending = this.bookPendingAll > 0, b = this.book;
      const t = BOOK_TYPES.includes(type) ? type : (pending ? b.type : 'شراء');
      BOOK_TYPES.forEach(x => { if (!b.rows[x] || !b.rows[x].length) b.rows[x] = [this.bookRow()]; });
      if (!pending) b.carry = {};
      Object.assign(b, {
        show: true, type: t, saved: '', busy: false,
        wh: this.myWarehouses.some(w => w.ID === b.wh) ? b.wh : this.workWh,
        date: pending && b.date && b.date <= this.today() ? b.date : this.entryDate,
        ton: pending ? b.ton : this.priceTon
      });
      this.bookSetSrc(); this.bookBump();
      // على الكمبيوتر بس: المؤشر في أول خانة فاضية (على الموبايل الكيبورد يغطي التاريخ والمخزن)
      if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) {
        const i = this.bookList.length - 1;
        this.$nextTick(() => this.bookFocus(i, t === 'مصروف' ? 'cat' : (i || b.carry[t] ? 'qty' : 'party')));
      }
    },
    bookSetType(t) {
      const b = this.book;
      if (b.type === t) return;
      b.type = t; b.saved = '';
      if (!this.bookList.length) b.rows[t] = [this.bookRow()];
      this.bookSetSrc(); this.bookBump(); this.bookPersist();
    },
    bookSetSrc() {
      const b = this.book, opts = this.bookSrcOptions;
      if (opts.some(o => o.v === b.src)) return;
      b.src = this.entrySrc(b.wh, b.type === 'بيع' ? 'get' : 'pay');
      if (!opts.some(o => o.v === b.src)) b.src = 'CB:' + this.whCashbox(b.wh);
    },
    get bookSrcOptions() { const t = this.book.type; return this.moneyOptions(t !== 'بيع', t === 'بيع' ? 'get' : 'pay'); },
    bookWhChange() { if (!/^(ADV|PRT):/.test(this.book.src)) this.book.src = 'CB:' + this.whCashbox(this.book.wh); this.bookPersist(); },
    get bookList() { return this.book.rows[this.book.type] || []; },
    get bookIsExp() { return this.book.type === 'مصروف'; },
    bookShift(n) {
      const d = new Date((this.book.date || this.today()) + 'T12:00:00');
      d.setDate(d.getDate() + n);
      const k = this.dateKey(d);
      if (k > this.today()) return;
      this.book.date = k; this.bookPersist();
    },
    bookPick(el) { try { if (el.showPicker) el.showPicker(); } catch (e) { /* المتصفح بيفتح التاريخ لوحده */ } },
    /* السعر للكيلو أو للطن: الأسعار المكتوبة بتتحول عشان معناها مايتغيرش */
    bookSetTon(on) {
      const b = this.book;
      if (!!b.ton === on) return;
      ['شراء', 'بيع'].forEach(t => {
        const list = b.rows[t] || [], mats = this.bookMatChain(list);
        list.forEach((r, i) => {
          if (!this.isKgMat(mats[i])) return;
          const p = this.bookNum(r.price), q = this.bookNum(r.qty);
          if (String(r.price).trim() !== '' && !isNaN(p)) r.price = String(on ? this.rnd(p * 1000, 4) : this.rnd(p / 1000, 6));
          if (String(r.qty).trim() !== '' && !isNaN(q)) r.qty = String(on ? this.rnd(q / 1000, 6) : this.rnd(q * 1000, 3));
        });
      });
      b.ton = on; this.priceTon = on; this.saveWorkCtx(); this.bookBump(); this.bookPersist();
    },
    /* الأرقام: يقبل 36,400 و ٣٦٤٠٠ و 16٫5 */
    bookNum(s) {
      const t = String(s == null ? '' : s).trim()
        .replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0)
        .replace(/٫/g, '.').replace(/[,،٬\s]/g, '');
      if (!t) return 0;
      const n = Number(t);
      return isFinite(n) ? n : NaN;
    },
    /* الأرقام العربي (٣٦٤٠٠) تتحول لأرقام عادية لما تسيب الخانة */
    bookNorm(r, k) {
      const s = String(r[k] == null ? '' : r[k]);
      const t = s.replace(/[٠-٩]/g, c => c.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 0x6F0).replace(/٫/g, '.').replace(/[٬،]/g, ',').trim();
      if (t !== s) { r[k] = t; this.bookBump(); this.bookPersist(); }
    },
    /* سطر جديد فاضي في الآخر أول ما تكتب في آخر سطر */
    bookTouch(i) {
      const list = this.bookList, r = list[i];
      if (r) { r.err = ''; r.ack = false; }
      if (i === list.length - 1 && this.bookTyped(r)) list.push(this.bookRow());
      this.bookBump(); this.bookPersist();
    },
    bookDel(i) {
      const list = this.bookList;
      if (!this.bookTyped(list[i])) return;
      this.confirmAction('تمسح السطر ' + (i + 1) + '؟', () => {
        list.splice(i, 1);
        if (!list.length || this.bookTyped(list[list.length - 1])) list.push(this.bookRow());
        this.bookBump(); this.bookPersist();
      }, 'امسح');
    },
    bookClear() {
      const n = this.bookPending(this.book.type);
      if (!n) return;
      this.confirmAction('تمسح ' + (n === 1 ? 'السطر اللي' : 'الـ ' + n + ' سطور اللي') + ' لسه ما اتحفظتش؟', () => { this.book.rows[this.book.type] = [this.bookRow()]; this.bookBump(); this.bookPersist(); }, 'امسح');
    },
    bookFocus(i, field) {
      setTimeout(() => {
        const el = document.querySelector('[data-bk="' + i + '-' + field + '"]');
        if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' }); }
      }, 30);
    },
    /* Enter: الوزن ← وزن السطر اللي بعده (لو باقي السطر متاخد من اللي فوقه)، وإلا الخانة اللي بعدها */
    bookNext(i, field) {
      const exp = this.bookIsExp;
      const order = exp ? ['cat', 'desc', 'amt'] : ['party', 'mat', 'qty', 'price'];
      const v = this.bookView[i];
      if (!exp && field === 'qty' && v && v.matObj && v.price !== null) return this.bookFocus(i + 1, 'qty');
      const j = order.indexOf(field);
      if (j < order.length - 1) return this.bookFocus(i, order[j + 1]);
      this.bookFocus(i + 1, exp ? 'cat' : 'qty');
    },
    /* أول سطر محتاج مراجعة */
    bookGoBad() {
      const v = this.bookBad[0];
      if (!v) return;
      const f = Object.keys(v.cell).find(k => v.cell[k] === 'err') || (this.bookIsExp ? 'amt' : 'qty');
      this.bookFocus(v.i, f);
    },

    /* ---------- الأصناف بالاسم ---------- */
    bookMat(name) {
      const n = String(name || '').trim().replace(/\s+/g, ' ');
      if (!n) return null;
      const map = memo('bookMatMap', this.data.Materials, () => new Map(this.materials.map(m => [String(m.Name).trim().replace(/\s+/g, ' '), m])));
      return map.get(n) || null;
    },
    bookMatGuess(name) {
      const n = String(name || '').trim();
      if (!n) return null;
      const list = this.materials.filter(m => String(m.Name).includes(n) || n.includes(String(m.Name).trim()));
      return list.length === 1 ? list[0] : null;
    },
    /* الصنف الفعلي لكل سطر (الفاضي بياخد اللي فوقه) */
    bookMatChain(list) {
      let last = '';
      return list.map(r => {
        const n = String(r.mat || '').trim() || last;
        if (this.bookTyped(r)) last = n;
        return this.bookMat(n);
      });
    },
    get bookMatNames() { return this.sortedMaterials.filter(m => m.For_Sorting !== 'نعم' || this.book.type === 'شراء').map(m => m.Name); },
    get bookAllKg() { return this.materials.length > 0 && this.materials.every(m => this.isKgMat(m)); },

    /* أي تعديل في السطور لازم ينادي دي عشان الحساب يتعاد */
    bookBump() { this.book.ver++; },
    get bookView() {
      const b = this.book, d = this.data, list = this.bookList, c = BOOK_CACHE;
      const key = b.ver + '|' + b.type + '|' + b.date + '|' + b.pay + '|' + b.wh + '|' + b.ton;
      if (c.view && c.key === key && c.list === list && c.tx === d.Transactions && c.st === d.Stock && c.ex === d.Expenses && c.mt === d.Materials && c.wh === d.Warehouses) return c.view;
      // السطر اللي ما اتغيرش بيفضل نفس الأوبجكت عشان الشاشة ما ترسمهوش تاني
      const old = c.byK || {}, byK = {};
      const view = this.bookCompute().map(v => {
        const sig = this.bookSig(v), o = old[v.r.k];
        const keep = o && o.sig === sig && o.v.r === v.r ? o.v : v;
        byK[v.r.k] = { sig, v: keep };
        return keep;
      });
      Object.assign(c, { key, list, tx: d.Transactions, st: d.Stock, ex: d.Expenses, mt: d.Materials, wh: d.Warehouses, view, byK });
      return view;
    },
    bookSig(v) {
      return JSON.stringify([v.i, v.typed, v.party, v.partyGhost, v.matName, v.matGhost, v.qty, v.shown, v.priceGhost, v.priceRef, v.total, v.state, v.warn, v.acked, v.ackable, v.cell,
        v.issues.map(x => [x.lvl, x.t, x.fix ? x.fix.label : '']), v.cat, v.desc, v.amt]);
    },
    /* ---------- السطور بعد ما تاخد من اللي فوقها + التنبيهات ---------- */
    bookCompute() {
      const b = this.book, type = b.type, sale = type === 'بيع', list = this.bookList;
      const out = [];
      const seen = new Map();
      if (type === 'مصروف') {
        list.forEach((r, i) => {
          const v = { i, r, typed: this.bookTyped(r), issues: [] };
          v.cat = String(r.cat || '').trim(); v.desc = String(r.desc || '').trim();
          const a = this.bookNum(r.amt);
          v.amt = isNaN(a) ? 0 : a;
          if (v.typed) {
            if (!v.cat && !v.desc) v.issues.push({ lvl: 'err', f: 'cat', t: 'اكتب البند (بنزين، أكل، صيانة...)' });
            if (isNaN(a)) v.issues.push({ lvl: 'err', f: 'amt', t: 'المبلغ «' + r.amt + '» مش رقم' });
            else if (!(v.amt > 0)) v.issues.push({ lvl: 'err', f: 'amt', t: 'اكتب المبلغ' });
            if (this.numericText(v.desc) || this.numericText(v.cat)) v.issues.push({ lvl: 'err', ack: true, f: this.numericText(v.cat) ? 'cat' : 'desc', t: 'البيان رقم بس — المبلغ ليه خانته' });
            const dup = v.amt > 0 && (this.data.Expenses || []).find(e => !e.Ref_ID && String(e.Category || '').trim() === v.cat && this.sameAmt(e.Amount, v.amt) && this.sameDay(e.Date, b.date));
            if (dup) v.issues.push({ lvl: 'err', ack: true, dup: true, t: 'فيه مصروف ' + (v.cat || v.desc) + ' بنفس المبلغ متسجل في نفس اليوم — مش بتسجله مرتين؟' });
            const sk = v.cat + '|' + v.desc + '|' + v.amt;
            if (v.amt > 0 && seen.has(sk)) { if (!dup) v.issues.push({ lvl: 'warn', t: 'نفس السطر ' + (seen.get(sk) + 1) }); } else if (v.amt > 0) seen.set(sk, i);
          }
          this.bookState(v);
          out.push(v);
        });
        return out;
      }
      const used = {};
      const c = b.carry[type];
      let prev = c ? { party: c.party, matName: c.matName, matObj: this.bookMat(c.matName), shown: c.shown } : null;
      list.forEach((r, i) => {
        const v = { i, r, typed: this.bookTyped(r), issues: [] };
        const pParty = prev ? prev.party : '', pMat = prev ? prev.matName : '';
        v.party = String(r.party || '').trim() || pParty;
        v.partyGhost = String(r.party || '').trim() ? '' : pParty;
        v.matName = String(r.mat || '').trim() || pMat;
        v.matGhost = String(r.mat || '').trim() ? '' : pMat;
        v.matObj = this.bookMat(v.matName);
        v.kg = this.isKgMat(v.matObj);
        const q = this.bookNum(r.qty);
        const f = b.ton && v.kg ? 1000 : 1;
        // بالطن: الوزن والسعر بالطن، والكمية بتتحسب بالكيلو
        v.qty = isNaN(q) ? 0 : Math.round(q * f * 1000) / 1000;
        // السعر: المكتوب، وإلا سعر السطر اللي فوقه لنفس الصنف، وإلا آخر سعر للصنف
        let shown = null, badPrice = false;
        if (String(r.price).trim() !== '') { shown = this.bookNum(r.price); if (isNaN(shown)) { shown = null; badPrice = true; } }
        else if (prev && prev.matObj && v.matObj && prev.matObj.ID === v.matObj.ID && prev.shown !== null) { shown = prev.shown; v.priceGhost = prev.shown; }
        else if (v.matObj) {
          const ref = this.refPrice(v.matObj.ID, type, v.party);
          if (ref) { shown = this.rnd(ref.p * f, 4); v.priceGhost = shown; v.priceRef = true; }
        }
        v.shown = shown;
        v.price = shown === null ? null : shown / f;
        v.total = v.price === null ? 0 : this.round(v.qty * v.price);
        if (v.typed) {
          const show = x => this.fmt(this.rnd(x * f, 4)), pu = b.ton && v.kg ? 'للطن' : this.perUnit(v.matObj ? v.matObj.Unit : '');
          if (!v.matName) v.issues.push({ lvl: 'err', f: 'mat', t: 'اكتب الصنف' });
          else if (!v.matObj) {
            const g = this.bookMatGuess(v.matName);
            v.issues.push({ lvl: 'err', f: 'mat', t: 'مفيش صنف اسمه «' + v.matName + '»' + (v.matGhost ? ' (من السطر اللي فوق)' : ''), fix: g && !v.matGhost ? { label: 'قصدك ' + g.Name + '؟', fn: () => { r.mat = g.Name; } } : null });
          }
          if (isNaN(q)) v.issues.push({ lvl: 'err', f: 'qty', t: (v.kg ? 'الوزن' : 'الكمية') + ' «' + r.qty + '» مش رقم' });
          else if (!(v.qty > 0)) v.issues.push({ lvl: 'err', f: 'qty', t: 'اكتب ' + (v.kg ? 'الوزن' : 'الكمية') });
          else if (f === 1000 && q >= 1000) v.issues.push({ lvl: 'err', ack: true, f: 'qty', t: 'الوزن ' + this.fmt(q) + ' طن — ده كتير جداً. قصدك ' + this.fmt(q) + ' كيلو = ' + this.fmt(this.rnd(q / 1000, 3)) + ' طن؟',
            fix: { label: 'أيوه، يبقى ' + this.fmt(this.rnd(q / 1000, 3)) + ' طن', fn: () => { r.qty = String(this.rnd(q / 1000, 6)); } } });
          if (badPrice) v.issues.push({ lvl: 'err', f: 'price', t: 'السعر «' + r.price + '» مش رقم' });
          else if (v.matObj && v.price === null) v.issues.push({ lvl: 'err', f: 'price', t: 'اكتب السعر' });
          if (b.pay === 'credit' && !v.party) v.issues.push({ lvl: 'err', f: 'party', t: 'اكتب اسم ' + (sale ? 'العميل' : 'المورد') + ' — الفاتورة آجل' });
          if (v.party && this.warehouses.some(w => String(w.Name).trim() === v.party)) v.issues.push({ lvl: 'warn', f: 'party', t: '«' + v.party + '» اسم مخزن عندك — لو دي نقلة استخدم «نقل بين المخازن»' });
          if (v.matObj && v.qty > 0 && v.price !== null) {
            const m = v.matObj, p = v.price, cost = this.matAvg(m.ID), own = String(r.price).trim() !== '';
            const fx = x => own ? x : null;
            const ref = this.refPrice(m.ID, type, v.party);
            if (p === 0) {
              v.issues.push({ lvl: 'err', ack: true, f: 'price', t: sale ? 'السعر صفر — البضاعة هتخرج ببلاش' + (cost > 0 ? ' (تكلفتها ' + this.fmt(this.round(v.qty * cost)) + ' ج)' : '') : 'السعر صفر — البضاعة هتدخل ببلاش',
                fix: fx(ref ? { label: 'استخدم ' + show(ref.p), fn: () => { r.price = String(this.rnd(ref.p * f, 4)); } } : null) });
            } else {
              const base = ref ? ref.p : (sale && cost > 0 ? cost : this.num(m.Buy_Price));
              if (base > 0) {
                const k = p / base, what = ref ? 'آخر سعر (' + show(ref.p) + ')' : 'التكلفة (' + show(base) + ')';
                if (k >= 50) {
                  const asKg = v.kg && !b.ton, t = this.rnd(p / 1000, 6);
                  v.issues.push({ lvl: 'err', ack: true, f: 'price', t: 'السعر ' + show(p) + ' ' + pu + ' أكبر ' + this.fmt(Math.round(k)) + ' مرة من ' + what + (asKg ? ' — ده سعر الطن؟' : ''),
                    fix: fx(asKg ? { label: 'أيوه، يبقى ' + this.fmt(t) + ' للكيلو', fn: () => { r.price = String(t); } } : (ref ? { label: 'استخدم ' + show(ref.p), fn: () => { r.price = String(this.rnd(ref.p * f, 4)); } } : null)) });
                } else if (k <= 1 / 50) {
                  const asTon = v.kg && b.ton, t = this.rnd(v.shown * 1000, 4);
                  v.issues.push({ lvl: 'err', ack: true, f: 'price', t: 'السعر ' + show(p) + ' ' + pu + ' أقل بكتير من ' + what + (asTon ? ' — ده سعر الكيلو؟' : ''),
                    fix: fx(asTon ? { label: 'أيوه، يبقى ' + this.fmt(t) + ' للطن', fn: () => { r.price = String(t); } } : (ref ? { label: 'استخدم ' + show(ref.p), fn: () => { r.price = String(this.rnd(ref.p * f, 4)); } } : null)) });
                } else if (k >= 4 || k <= 0.25) {
                  // غالباً صفر زيادة أو ناقص
                  const big = k >= 4, alt = big ? p / 10 : p * 10, near = Math.abs(alt / base - 1) <= 0.3, sv = this.rnd(alt * f, 4);
                  v.issues.push({ lvl: 'err', ack: true, f: 'price', t: 'السعر ' + show(p) + ' ' + pu + ' ' + (big ? 'أكبر ' : 'أقل ') + this.fmt(this.rnd(big ? k : 1 / k, 1)) + ' مرات من ' + what,
                    fix: fx(near ? { label: 'قصدك ' + this.fmt(sv) + '؟', fn: () => { r.price = String(sv); } } : (ref ? { label: 'استخدم ' + show(ref.p), fn: () => { r.price = String(this.rnd(ref.p * f, 4)); } } : null)) });
                } else if (ref && Math.abs(k - 1) > 0.3) {
                  v.issues.push({ lvl: 'warn', f: 'price', t: (k > 1 ? 'أعلى' : 'أقل') + ' من آخر سعر (' + show(ref.p) + ') بـ ' + Math.round(Math.abs(k - 1) * 100) + '%' });
                }
              }
              if (sale && cost > 0 && p < cost - 1e-9 && !v.issues.some(x => x.lvl === 'err')) v.issues.push({ lvl: 'warn', f: 'price', t: 'أقل من التكلفة (' + show(cost) + ') — خسارة ' + this.fmt(this.round((cost - p) * v.qty)) + ' ج' });
            }
            // البيع: المتاح في المخزن (مع السطور اللي فوقه)
            if (sale) {
              const had = used[m.ID] || 0, avail = this.stockIn(m.ID, b.wh) - had;
              if (v.qty > avail + 0.0001) v.issues.push({ lvl: 'err', f: 'qty', t: 'المتاح من ' + m.Name + ' في ' + this.whName(b.wh) + ' ' + this.qtyNice(m, Math.max(this.rnd(avail, 3), 0)) + ' بس' + (had ? ' (بعد السطور اللي فوق)' : '') });
              used[m.ID] = had + v.qty;
            }
            // متسجلة قبل كده؟
            const who = v.party || (sale ? 'عميل نقدي' : 'مورد نقدي');
            const dup = this.bookDupIndex.has(who + '|' + m.ID + '|' + this.rnd(v.qty, 3));
            if (dup) v.issues.push({ lvl: 'err', ack: true, dup: true, t: 'فيه فاتورة بنفس الاسم والصنف والوزن متسجلة في اليوم ده — مش بتسجلها مرتين؟' });
            const sk = v.party + '|' + m.ID + '|' + this.rnd(v.qty, 3);
            if (!seen.has(sk)) seen.set(sk, i); else if (!dup) v.issues.push({ lvl: 'warn', t: 'نفس السطر ' + (seen.get(sk) + 1) + ' (نفس الاسم والصنف والوزن)' });
          }
        }
        this.bookState(v);
        out.push(v);
        if (v.typed) prev = v;
      });
      return out;
    },
    /* فواتير اليوم ده (للكشف عن التكرار) */
    get bookDupIndex() {
      const b = this.book;
      return memo('bookDup:' + b.type + ':' + b.date, this.data.Transactions, () => {
        const s = new Set();
        this.transactions.forEach(t => { if (t.Type === b.type && this.dateKey(t.Date) === b.date) s.add(String(t.Party || '').trim() + '|' + t.Material_ID + '|' + this.rnd(t.Qty, 3)); });
        return s;
      });
    },
    bookState(v) {
      if (v.r.err) v.issues.unshift({ lvl: 'err', t: v.r.err });
      const errs = v.issues.filter(x => x.lvl === 'err');
      v.ackable = errs.length > 0 && errs.every(x => x.ack);
      v.acked = v.ackable && !!v.r.ack;
      v.state = !v.typed ? 'empty' : (errs.length && !v.acked ? 'bad' : 'ready');
      v.warn = v.issues.some(x => x.lvl === 'warn');
      v.cell = {};
      v.issues.forEach(x => { if (x.f && v.cell[x.f] !== 'err') v.cell[x.f] = x.lvl === 'err' && !v.acked ? 'err' : 'warn'; });
    },
    get bookReady() { return this.bookView.filter(v => v.state === 'ready'); },
    get bookBad() { return this.bookView.filter(v => v.state === 'bad'); },
    get bookDateIssue() {
      const d = this.daysAgo(this.book.date);
      if (d < 0) return { lvl: 'err', t: 'التاريخ في المستقبل — اختار اليوم الصح' };
      if (d > 7) return { lvl: 'warn', t: 'التاريخ ' + this.relDay(this.book.date) + ' — اتأكد إنه اليوم اللي في الدفتر' };
      return null;
    },
    get bookSum() {
      const rs = this.bookReady;
      if (this.bookIsExp) return { n: rs.length, amt: this.round(rs.reduce((s, v) => s + v.amt, 0)), qty: '' };
      const amt = this.round(rs.reduce((s, v) => s + v.total, 0));
      const allKg = rs.length && rs.every(v => v.kg);
      const q = rs.reduce((s, v) => s + v.qty, 0);
      return { n: rs.length, amt, qty: allKg ? this.fmt(this.rnd(q / 1000, 3)) + ' طن' : '' };
    },
    get bookReadyText() {
      const n = this.bookSum.n, exp = this.bookIsExp;
      if (!n) return this.bookBad.length ? 'مفيش سطور جاهزة' : (exp ? 'اكتب المصاريف سطر سطر' : 'اكتب الفواتير سطر سطر');
      if (exp) return n === 1 ? 'مصروف جاهز' : n + (n <= 10 ? ' مصاريف جاهزة' : ' مصروف جاهز');
      return n === 1 ? 'فاتورة جاهزة' : n + (n <= 10 ? ' فواتير جاهزة' : ' فاتورة جاهزة');
    },
    get bookSaveLabel() {
      const n = this.bookSum.n, exp = this.bookIsExp;
      if (!n) return exp ? 'حفظ المصاريف' : 'حفظ الفواتير';
      if (exp) return n === 1 ? 'حفظ المصروف' : 'حفظ الـ ' + n + (n <= 10 ? ' مصاريف' : ' مصروف');
      return n === 1 ? 'حفظ الفاتورة' : 'حفظ الـ ' + n + (n <= 10 ? ' فواتير' : ' فاتورة');
    },

    /* ---------- السطور اللي ما اتحفظتش بتفضل على الجهاز ---------- */
    bookPersist() {
      const b = this.book, rows = {};
      BOOK_TYPES.forEach(t => { rows[t] = (b.rows[t] || []).filter(r => this.bookTyped(r)).map(r => ({ party: r.party, mat: r.mat, qty: r.qty, price: r.price, cat: r.cat, desc: r.desc, amt: r.amt })); });
      this.storageSet(this.ck('scrap_book'), JSON.stringify({ type: b.type, wh: b.wh, date: b.date, pay: b.pay, src: b.src, ton: b.ton, rows }));
    },
    bookRestore() {
      let c = null;
      try { c = JSON.parse(this.storageGet(this.ck('scrap_book')) || 'null'); } catch (e) { c = null; }
      if (!c || !c.rows) return;
      if (c.pay === 'credit' || c.pay === 'cash') this.book.pay = c.pay;
      if (!BOOK_TYPES.some(t => (c.rows[t] || []).length)) return;
      const rows = {};
      BOOK_TYPES.forEach(t => { rows[t] = (c.rows[t] || []).map(x => Object.assign(this.bookRow(), x)); });
      Object.assign(this.book, { type: BOOK_TYPES.includes(c.type) ? c.type : 'شراء', wh: c.wh || '', date: c.date || '', src: c.src || '', ton: !!c.ton, rows });
    },

    /* ---------- الحفظ: السطور الجاهزة بس، واحدة ورا التانية ---------- */
    bookPayload(v) {
      const b = this.book, src = this.parseSource(b.src);
      if (this.bookIsExp) return { Category: v.cat, Description: v.desc, Amount: v.amt, Notes: '', Date: this.dateParam(b.date), Warehouse_ID: src.Advance_Holder ? b.wh : '', ...src };
      const p = { Type: b.type, Warehouse_ID: b.wh, Party: v.party, Paid: b.pay === 'credit' ? 0 : '', Notes: '', Truck_No: '', Driver: '', Photos: '', Date: this.dateParam(b.date), ...src,
        lines: [{ Material_ID: v.matObj.ID, Gross: '', Tare: '', Qty: v.qty, Pack_Name: '', Pack_Factor: '', Pack_Qty: '', Unit_Price: this.rnd(v.price, 6) }] };
      if (v.price === 0) p.Zero_OK = true;
      return p;
    },
    async bookSave() {
      const b = this.book;
      if (b.busy) return;
      if (this.bookDateIssue && this.bookDateIssue.lvl === 'err') return this.notify(this.bookDateIssue.t, 'error');
      const ready = this.bookReady;
      if (!ready.length) return this.notify(this.bookBad.length ? 'كل السطور محتاجة مراجعة — شوف التنبيه الأحمر تحت كل سطر' : 'اكتب سطر واحد على الأقل', 'error');
      const exp = this.bookIsExp, action = exp ? 'saveExpense' : 'saveInvoice';
      const rows = ready.map(v => ({ v, p: this.bookPayload(v), label: exp ? 'مصروف ' + (v.cat || v.desc) + ' (' + this.fmt(v.amt) + ' ج)' : 'فاتورة ' + b.type + (v.party ? ' - ' + v.party : '') + ' (' + this.fmt(v.total) + ' ج)', amt: exp ? v.amt : v.total }));
      b.busy = true; this.loading = true;
      let ok = 0, queued = 0, bad = 0, amt = 0, last = null;
      const done = new Set();
      for (let j = 0; j < rows.length; j++) {
        const x = rows[j];
        this.loadingText = 'بيحفظ ' + (j + 1) + ' من ' + rows.length + '...';
        const ref = this.uuid();
        const res = await this.callApi(action, x.p, null, { ref });
        if (res && res.success) { ok++; amt += x.amt; done.add(x.v.r); last = x.v; continue; }
        if (res && res.offline && !this.isOffline) {
          this.queue.push({ ref, action, data: x.p, label: x.label, at: new Date().toISOString() });
          queued++; amt += x.amt; done.add(x.v.r); last = x.v; continue;
        }
        if (res && res.authError) break;
        bad++; x.v.r.err = (res && res.error) || 'حصل خطأ';
      }
      this.bookBump();
      if (queued) this.saveQueue();
      this.loading = false; this.loadingText = ''; b.busy = false;
      // السطور اللي فضلت: تاخد قيمها الفعلية قبل ما اللي فوقها يتشال
      if (!exp) {
        this.bookView.forEach(v => {
          if (done.has(v.r) || !v.typed) return;
          if (!String(v.r.party || '').trim() && v.party) v.r.party = v.party;
          if (!String(v.r.mat || '').trim() && v.matName) v.r.mat = v.matName;
          if (String(v.r.price).trim() === '' && v.shown !== null && !v.priceRef) v.r.price = String(v.shown);
        });
        if (last) b.carry[b.type] = { party: last.party, matName: last.matName, shown: last.shown };
      }
      const list = this.bookList;
      for (let i = list.length - 1; i >= 0; i--) if (done.has(list[i])) list.splice(i, 1);
      list.forEach(r => { r.ack = false; });
      if (!list.length || this.bookTyped(list[list.length - 1])) list.push(this.bookRow());
      this.bookBump(); this.bookPersist();
      const n = ok + queued;
      if (n) {
        this.rememberCtx(b.wh, b.date, b.src);
        if (!exp) { this.priceTon = b.ton; this.saveWorkCtx(); }
        const what = exp ? (n === 1 ? 'مصروف' : n + (n <= 10 ? ' مصاريف' : ' مصروف')) : (n === 1 ? 'فاتورة ' + b.type : n + (n <= 10 ? ' فواتير ' : ' فاتورة ') + b.type);
        b.saved = 'اتسجل ' + what + ' — ' + this.fmt(this.round(amt)) + ' ج' + (queued ? ' (' + (queued === n ? 'محفوظ' : queued + ' منهم محفوظين') + ' على الجهاز لحد ما النت يرجع)' : '');
        this.notify(bad ? b.saved + '، و' + bad + ' رجعوا بخطأ' : b.saved, bad ? 'error' : 'ok');
        if (ok) await this.fetchData();
      } else if (bad) this.notify('محدش اتسجل — شوف الخطأ تحت السطور', 'error');
      this.$nextTick(() => { const sh = document.querySelector('.book-sheet'); if (sh) sh.scrollTop = 0; });
    },
    bookClose() {
      const left = this.bookPendingAll;
      if (!left) { this.book.show = false; return; }
      this.confirmAction('فيه ' + left + (left === 1 ? ' سطر' : ' سطور') + ' لسه ما اتحفظتش — هتفضل موجودة لما تفتح الدفتر تاني على الجهاز ده. تقفل؟', () => { this.book.show = false; }, 'اقفل');
    }
}));
