/* المشتركين: كل شركة على البرنامج ليها كود ورابط، وتجربة مجانية وبعدها اشتراك بيتفعّل من لوحة التحكم (panel.html).
 * الشركة الأساسية (صاحب المنصة) ملهاش اشتراك. الحماية الفعلية في firestore.rules، والشاشات هنا للعرض والطلب بس. */
window.KhordaParts.push(() => ({
  joinCode: '', platInfo: null, subTick: 0,
  subW: { show: false, period: 'month', method: '', ref: '', img: '', busy: false, req: null, log: [] },

  /* ---------- الدخول على شركة: بالرابط أو بالكود ---------- */
  linkCode() { const m = /[?&]c=([^&#]+)/.exec(location.search); return m ? KhordaCloud.cleanCode(m[1]) : ''; },
  clearLink() { try { history.replaceState(history.state, '', location.pathname + location.hash); } catch (e) { /* */ } },
  async openCode() {
    if (!KhordaCloud.cleanCode(this.joinCode)) return this.notify('اكتب كود الشركة', 'error');
    this.loading = true;
    let r = null, err = '';
    try { r = await KhordaCloud.byCode(this.joinCode); } catch (e) { err = 'تعذر الاتصال، اتأكد من الإنترنت وحاول تاني'; }
    this.loading = false;
    if (!r) return this.notify(err || 'مفيش شركة بالكود ده، راجعه مع مدير الشركة', 'error');
    this.joinCode = ''; this.useMain(r); this.boot = '';
  },
  /* من شاشة الدخول: الجهاز ده هيشتغل على شركة تانية */
  leaveCompany() { if (this.isLoggedIn) return; this.company = null; this.companies = []; this.saveCompanies(); this.storageRemove(CURRENT_KEY); this.boot = 'loading'; this.initCompany(true); },

  /* ---------- كود الشركة ---------- */
  get coCode() { void this.subTick; return this.isCloud && this.cloudReady && this.isLoggedIn ? (this.cloudEngine().coDoc || {}).code || '' : ''; },
  async codeIfNeeded() {
    if (!this.isCloud || !this.isAdmin) return;
    try { await KhordaCloud.ensureCode(this.cloudEngine(), this.shopName); this.subTick++;
      const c = this.coCode; // الجهاز يفتكر كود شركته حتى بعد الخروج
      if (c && this.company && this.company.code !== c) { this.company.code = c; const m = this.companies.find(x => x.id === this.company.id); if (m) m.code = c; this.saveCompanies(); }
    } catch (e) { /* نحاول في الدخول الجاي */ }
  },

  /* ---------- الاشتراك ---------- */
  get subInfo() { void this.subTick; return this.isCloud && this.cloudReady && this.isLoggedIn ? KhordaCloud.subOf(this.cloudEngine().coDoc) : { on: false, left: 0, until: 0 }; },
  daysAr(n) { return n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n + (n <= 10 ? ' أيام' : ' يوم'); },
  get subText() {
    const s = this.subInfo; if (!s.on) return '';
    if (s.expired) return (s.trial ? 'التجربة المجانية خلصت' : 'الاشتراك خلص') + ': بياناتك محفوظة وتقدر تشوفها وتطبعها، والتسجيل واقف لحد التجديد';
    return (s.trial ? 'تجربة مجانية: باقي ' : 'الاشتراك باقي عليه ') + this.daysAr(s.left);
  },
  /* فوق الشاشة: التجربة للمدير طول الوقت، والاشتراك قبل ما يخلص بأسبوع، ولو خلص لكل الموظفين */
  get subWarn() { const s = this.subInfo; if (!s.on) return ''; return s.expired ? this.subText + (this.isAdmin ? '' : '. كلّم مدير الشركة') : this.isAdmin && (s.trial || s.left <= 7) ? this.subText : ''; },
  async openSub() {
    if (!this.isAdmin || !this.subInfo.on) return;
    this.subW = { show: true, period: 'month', method: '', ref: '', img: '', busy: true, req: null, log: [] };
    try {
      const e = this.cloudEngine(), id = this.company.id;
      const [p, r, l] = await Promise.all([KhordaCloud.platform(), e.db.collection('payreq').doc(id).get({ source: 'server' }), e.db.collection('paylog').where('cid', '==', id).get()]);
      this.platInfo = p || {};
      this.subW.req = r.exists ? r.data() : null;
      this.subW.log = l.docs.map(d => d.data()).sort((a, b) => b.at.toMillis() - a.at.toMillis()).map(d => ({ at: this.fmtDate(d.at.toDate()), until: this.fmtDate(d.until.toDate()), amount: Number(d.amount) || 0, method: d.method || '' }));
      if (!this.num(this.platInfo.priceMonth) && this.num(this.platInfo.priceYear)) this.subW.period = 'year';
    } catch (e) { this.notify('تعذر تحميل بيانات الاشتراك: ' + KhordaCloud.friendly(e).error, 'error'); }
    this.subW.busy = false;
  },
  get subPrice() { const p = this.platInfo || {}; return this.num(this.subW.period === 'year' ? p.priceYear : p.priceMonth); },
  async subPhoto(ev) {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { this.subW.img = await this.resizeImage(f, 1100, 0.6); } catch (e) { this.notify(e.message, 'error'); }
  },
  async sendSub() {
    const w = this.subW; if (w.busy) return;
    if (!w.ref.trim() && !w.img) return this.notify('اكتب رقم العملية أو ارفع صورة الإيصال', 'error');
    w.busy = true;
    try {
      const e = this.cloudEngine(), id = this.company.id;
      const d = { cid: id, name: String(this.shopName).slice(0, 120), period: w.period, amount: this.subPrice, method: w.method.trim().slice(0, 60), ref: w.ref.trim().slice(0, 120), by: String(this.user.username).slice(0, 120), img: w.img };
      await e.db.collection('payreq').doc(id).set(Object.assign({ at: firebase.firestore.FieldValue.serverTimestamp() }, d));
      w.req = d; w.ref = ''; w.img = ''; this.notify('وصل طلبك، وهيتفعّل بعد مراجعة التحويل');
    } catch (e) { this.notify(KhordaCloud.friendly(e).error, 'error'); }
    w.busy = false;
  },
  /* ---------- الباسورد: مؤقت من لوحة التحكم، أو نسيته ---------- */
  forgotW: { show: false, wa: '' },
  get tempPw() { void this.subTick; return this.isCloud && this.cloudReady && this.isLoggedIn && !!this.cloudEngine().tempPw; },
  /* كل مدير بيعرف إن إدارة البرنامج عملت باسورد لحد من شركته */
  get resetNote() {
    void this.subTick;
    if (!this.isAdmin || !this.isCloud || !this.cloudReady || !this.isLoggedIn) return '';
    const r = (this.cloudEngine().coDoc || {}).lastReset, at = r && r.at && r.at.toMillis ? r.at.toMillis() : 0;
    return at && at > Date.now() - 14 * 864e5 && Number(this.storageGet(this.ck('khorda_reset_seen')) || 0) < at ? 'إدارة البرنامج عملت باسورد جديد للمستخدم «' + r.user + '» يوم ' + this.fmtDate(new Date(at), true) + '. لو محدش عندك طلب كده غيّر باسورده وكلّمنا' : '';
  },
  resetSeen() { this.storageSet(this.ck('khorda_reset_seen'), String(this.cloudEngine().coDoc.lastReset.at.toMillis())); this.subTick++; },
  async openForgot() {
    this.forgotW = { show: true, wa: '' };
    try {
      const p = await KhordaCloud.platform(), n = p && this.waNumber(p.whatsapp || '');
      const c = this.company || {}, u = this.loginForm.username.trim();
      if (n) this.forgotW.wa = 'https://wa.me/' + n + '?text=' + encodeURIComponent('نسيت باسورد البرنامج\nالشركة: ' + (c.name || '') + (c.code ? ' (كود ' + c.code + ')' : '') + (u ? '\nاسم المستخدم: ' + u : ''));
    } catch (e) { /* من غير رقم: الكلام المكتوب كفاية */ }
  },

  subWa() { this.waOpen((this.platInfo || {}).whatsapp || '', 'اشتراك شركة ' + this.shopName + ' (كود ' + this.coCode + ')'); }
}));
