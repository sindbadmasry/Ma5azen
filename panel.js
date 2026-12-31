/* لوحة تحكم صاحب المنصة: الشركات والاشتراكات والتحصيل والأسعار.
 * أول حساب بيتعمل هنا بيتسجّل في config/owner مرة واحدة (firestore.rules)، وبعده مفيش غيره.
 * اللوحة بتشوف اسم الشركة واشتراكها وعدّاد استخدامها بس؛ بيانات الشركة نفسها مقفولة حتى على صاحب المنصة. */
window.panelApp = function () {
  const K = window.KhordaCloud, TS = () => firebase.firestore.Timestamp;
  let app, db, auth, stop = [];
  const ms = t => (t && t.toMillis ? t.toMillis() : t ? new Date(t).getTime() || 0 : 0), iso = n => { const d = new Date(n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  const plain = r => Object.assign({}, r, { at: ms(r.at), until: ms(r.until) });
  // نفس يوم العدّاد في firebase.js: بيتصفّر منتصف الليل بتوقيت المحيط الهادي
  const quotaDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  return {
    stage: 'load', err: '', busy: false, msg: '', bad: false, tab: 'cos', f: { user: '', pass: '', pass2: '' }, cp: { old: '', neu: '' },
    list: [], metas: {}, mainId: '', reqs: [], log: [], set: {}, q: '', flt: 'all', act: null, ask: null, pw: null, view: '',
    chips: [['all', 'الكل'], ['trial', 'تجربة'], ['paid', 'مشترك'], ['end', 'منتهي'], ['off', 'موقوف']],

    init() { this.boot(); },
    say(t, bad) { this.msg = t; this.bad = !!bad; clearTimeout(this._t); this._t = setTimeout(() => { this.msg = ''; }, bad ? 6000 : 3000); },
    async boot() {
      this.stage = 'load'; this.err = '';
      try {
        if (!K || !K.available) throw new Error('إعدادات Firebase غير موجودة');
        if (!db) {
          const cfg = K.config(); app = firebase.initializeApp(cfg, 'panel');
          db = app.firestore(); auth = app.auth();
          if (cfg.emulator) { const [h, p] = cfg.emulator.firestore.split(':'); db.useEmulator(h, Number(p)); auth.useEmulator(cfg.emulator.auth, { disableWarnings: true }); }
        }
        await new Promise(r => { const un = auth.onAuthStateChanged(() => { un(); r(); }); });
        const o = await db.collection('config').doc('owner').get({ source: 'server' });
        if (!o.exists) { this.stage = 'claim'; return; }
        if (auth.currentUser && auth.currentUser.uid === o.data().uid) return this.enter();
        if (auth.currentUser) await auth.signOut();
        this.stage = 'login';
      } catch (e) { this.err = e.code === 'permission-denied' ? 'قواعد الحماية الجديدة لسه ما اترفعتش، جرّب بعد دقايق' : K ? K.friendly(e).error : String(e.message || e); this.stage = 'err'; }
    },
    async claim() {
      const user = this.f.user.trim(), pass = this.f.pass;
      if (!user) return this.say('اكتب اسم المستخدم', true);
      if (pass.length < 8) return this.say('كلمة المرور 8 حروف أو أرقام على الأقل', true);
      if (pass !== this.f.pass2) return this.say('كلمتا المرور غير متطابقتين', true);
      if (this.busy) return; this.busy = true;
      let cred = null;
      try {
        const email = K.newEmail(); cred = await auth.createUserWithEmailAndPassword(email, pass);
        const b = db.batch();
        b.set(db.collection('config').doc('owner'), { uid: cred.user.uid, at: new Date().toISOString() });
        b.set(db.collection('names').doc(K.nameKey('panel', user)), { email });
        b.set(db.collection('config').doc('platform'), { trialDays: 14, signupOpen: true, priceMonth: 0, priceYear: 0, payInfo: '', whatsapp: '' });
        await b.commit();
        this.f = { user: '', pass: '', pass2: '' }; this.enter(); this.tab = 'set'; this.say('اللوحة بقت بتاعتك. اكتب الأسعار وبيانات التحويل');
      } catch (e) {
        if (cred) await cred.user.delete().catch(() => {});
        this.say(e.code === 'permission-denied' ? 'اللوحة ليها صاحب بالفعل' : K.friendly(e).error, true);
        if (e.code === 'permission-denied') this.boot();
      }
      this.busy = false;
    },
    async login() {
      if (this.busy || !this.f.user.trim() || !this.f.pass) return;
      this.busy = true;
      const no = 'اسم المستخدم أو كلمة المرور غير صحيحة';
      try {
        const s = await db.collection('names').doc(K.nameKey('panel', this.f.user.trim())).get();
        if (!s.exists) throw new Error(no);
        await auth.signInWithEmailAndPassword(s.data().email, this.f.pass);
        this.f = { user: '', pass: '', pass2: '' }; this.enter();
      } catch (e) { this.say(/wrong-password|invalid-credential|invalid-login|user-not-found/.test(e.code || '') ? no : K.friendly(e).error, true); }
      this.busy = false;
    },
    async logout() { this.off(); this.pw = null; this.act = null; this.list = []; this.reqs = []; this.log = []; this.metas = {}; await auth.signOut(); this.stage = 'login'; },
    off() { stop.forEach(f => f()); stop = []; },

    enter() {
      this.off(); this.stage = 'in'; this.err = '';
      const bad = e => { if (this.stage === 'in') this.err = K.friendly(e).error; };
      db.collection('config').doc('main').get().then(s => { this.mainId = s.exists ? s.data().cid : ''; }).catch(bad);
      db.collection('config').doc('platform').get().then(s => { this.set = Object.assign({}, s.data()); }).catch(bad);
      stop.push(db.collection('companies').onSnapshot(s => {
        this.list = s.docs.map(d => { const x = d.data(); return { id: d.id, name: x.name || '—', code: x.code || '', phone: x.phone || '', blocked: !!x.blocked, createdAt: ms(x.createdAt), sub: K.subOf(x) }; });
        this.loadMetas(this.list.filter(c => !(c.id in this.metas)));
      }, bad));
      stop.push(db.collection('payreq').onSnapshot(s => { this.reqs = s.docs.map(d => plain(d.data())).sort((a, b) => a.at - b.at); }, bad));
      stop.push(db.collection('paylog').orderBy('at', 'desc').limit(500).onSnapshot(s => { this.log = s.docs.map(d => Object.assign(plain(d.data()), { id: d.id })); }, bad));
    },

    /* عدّاد استخدام كل شركة: مع فتح اللوحة، وكل ما تفتح تبويب الشركات */
    loadMetas(l) { (l || this.list).forEach(c => { if (!(c.id in this.metas)) this.metas[c.id] = null; db.collection('companies').doc(c.id).collection('store').doc('_meta').get().then(m => { this.metas[c.id] = m.exists ? m.data() : null; }).catch(() => {}); }); },
    show(t) { this.tab = t; if (t === 'cos') this.loadMetas(); },

    /* ---------- العرض ---------- */
    date(v) { return v ? new Date(v).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; },
    money(v) { return (Number(v) || 0).toLocaleString('en-US') + ' ج'; },
    kindOf(c) { return c.id === this.mainId || !c.sub.on ? 'main' : c.blocked ? 'off' : c.sub.expired ? 'end' : c.sub.trial ? 'trial' : 'paid'; },
    stOf(c) {
      const k = this.kindOf(c), n = c.sub.left;
      return { main: ['شركتك: مفتوحة دايماً', 'ob-v'], off: ['موقوفة', 'ob-r'], end: [c.sub.trial ? 'التجربة خلصت' : 'الاشتراك خلص', 'ob-r'], trial: ['تجربة: باقي ' + n + ' يوم', 'ob-b'], paid: ['مشترك لحد ' + this.date(c.sub.until), n <= 7 ? 'ob-o' : 'ob-g'] }[k];
    },
    get all() { return this.list.map(c => { const m = this.metas[c.id]; return Object.assign({}, c, { main: this.kindOf(c) === 'main', kind: this.kindOf(c), st: this.stOf(c), last: m && Number(m.counter) > 1 ? ms(m.at) : 0 }); }).sort((a, b) => b.main - a.main || b.createdAt - a.createdAt); },
    get shown() { const q = this.q.trim().toLowerCase(); return this.all.filter(c => (this.flt === 'all' || c.kind === this.flt) && (!q || [c.name, c.code, c.phone].some(s => s.toLowerCase().includes(q)))); },
    count(k) { return k === 'all' ? this.list.length : this.list.filter(c => this.kindOf(c) === k).length; },
    get writes() { const d = quotaDay(); return Object.values(this.metas).reduce((s, m) => s + (m && m.day === d ? Number(m.w) || 0 : 0), 0); },
    get kpis() { return [{ l: 'مشترك', v: this.count('paid') }, { l: 'في التجربة', v: this.count('trial') }, { l: 'منتهي', v: this.count('end') }, { l: 'اتحصّل الشهر ده', v: this.money(this.sumOf('month')) }, { l: 'الكتابة النهارده من 20,000', v: this.writes.toLocaleString('en-US') }]; },
    sumOf(p) { const k = iso(Date.now()).slice(0, p === 'year' ? 4 : 7); return this.log.filter(l => iso(l.at).startsWith(k)).reduce((s, l) => s + (Number(l.amount) || 0), 0); },
    imgOk(v) { return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v || ''); },
    wa(c) { let n = String(c.phone).replace(/\D/g, ''); if (/^01\d{9}$/.test(n)) n = '2' + n; return 'https://wa.me/' + n; },

    /* ---------- الاشتراك ---------- */
    openAct(id, req) {
      const c = this.list.find(x => x.id === id); if (!c) return this.say('الشركة مش موجودة', true);
      this.act = { id, name: c.name, months: 0, until: '', amount: 0, method: req ? req.method || '' : '', ref: req ? req.ref || '' : '', req: !!req };
      this.setMonths(req && req.period === 'year' ? 12 : 1);
      if (req) this.act.amount = Number(req.amount) || 0;
    },
    setMonths(n) {
      const c = this.list.find(x => x.id === this.act.id), from = new Date(Math.max(Date.now(), c.sub.until)), d = new Date(from);
      d.setMonth(d.getMonth() + n); if (d.getDate() !== from.getDate()) d.setDate(0); // 31 يناير + شهر = آخر فبراير
      this.act.months = n; this.act.until = iso(d);
      this.act.amount = n === 12 ? Number(this.set.priceYear) || 0 : (Number(this.set.priceMonth) || 0) * n;
    },
    async activate() {
      const a = this.act; if (this.busy) return;
      const until = new Date(a.until + 'T23:59:59').getTime();
      if (!(until > Date.now())) return this.say('اختار تاريخ بعد النهارده', true);
      if (!(Number(a.amount) >= 0)) return this.say('المبلغ غير صحيح', true);
      this.busy = true;
      try {
        const b = db.batch(), T = TS();
        b.update(db.collection('companies').doc(a.id), { paidUntil: T.fromMillis(until), blocked: false });
        b.set(db.collection('paylog').doc(), { cid: a.id, name: a.name, amount: Number(a.amount) || 0, method: a.method.trim(), ref: a.ref, at: T.now(), until: T.fromMillis(until), via: 'manual' });
        if (a.req) b.delete(db.collection('payreq').doc(a.id));
        await b.commit();
        this.act = null; this.say('اتفعّل اشتراك ' + a.name + ' لحد ' + this.date(until));
      } catch (e) { this.say(K.friendly(e).error, true); }
      this.busy = false;
    },
    refuse(r) { this.ask = { t: 'ترفض طلب ' + r.name + '؟ الطلب هيتمسح ويقدر يبعت غيره.', ok: 'رفض', go: () => db.collection('payreq').doc(r.cid).delete().then(() => this.say('اتمسح الطلب')).catch(e => this.say(K.friendly(e).error, true)) }; },
    block(c) {
      const go = () => db.collection('companies').doc(c.id).update({ blocked: !c.blocked }).then(() => this.say(c.blocked ? 'الشركة اشتغلت' : 'الشركة وقفت')).catch(e => this.say(K.friendly(e).error, true));
      if (c.blocked) return go();
      this.ask = { t: 'توقف ' + c.name + '؟ كل موظفينها هيخرجوا ومحدش هيقدر يدخل، وبياناتها بتفضل محفوظة.', ok: 'إيقاف', go };
    },

    /* ---------- باسورد جديد لمدير أو موظف ---------- */
    async openUsers(c) {
      this.pw = { id: c.id, name: c.name, code: c.code, phone: c.phone, busy: true, users: [], done: null, sure: '' };
      try {
        const s = await db.collection('companies').doc(c.id).collection('members').get({ source: 'server' });
        if (!this.pw || this.pw.id !== c.id) return;
        this.pw.users = s.docs.map(d => ({ u: d.id, m: d.data() })).sort((a, b) => (b.m.Role === 'admin') - (a.m.Role === 'admin') || a.u.localeCompare(b.u, 'ar'));
      } catch (e) { this.say(K.friendly(e).error, true); }
      if (this.pw) this.pw.busy = false;
    },
    roleAr(r) { return r === 'admin' ? 'مدير' : r === 'viewer' ? 'مراقب' : 'موظف'; },
    async resetPw(x) {
      const w = this.pw; if (w.busy) return; w.busy = true;
      try {
        const pass = await K.resetPassword(app, w.id, x.u, Object.assign({}, x.m));
        const link = new URL('.', location.href).href + (w.code ? '?c=' + w.code : '');
        w.done = { u: x.u, pass, text: 'بيانات الدخول لشركة ' + w.name + ':\n' + link + (w.code ? '\nكود الشركة: ' + w.code : '') + '\nاسم المستخدم: ' + x.u + '\nباسورد مؤقت: ' + pass + '\nالبرنامج هيطلب منك تغيّره أول ما تدخل.' };
      } catch (e) { this.say(K.friendly(e).error, true); }
      w.busy = false; w.sure = '';
    },
    pwWa() { return this.wa(this.pw) + '?text=' + encodeURIComponent(this.pw.done.text); },
    async copy(t) { try { await navigator.clipboard.writeText(t); this.say('اتنسخ'); } catch (e) { this.say('ماتنسخش، علّم على الكلام وانسخه', true); } },

    /* ---------- الإعدادات ---------- */
    async saveSet() {
      const s = this.set, n = v => Math.max(0, Number(v) || 0), d = { priceMonth: n(s.priceMonth), priceYear: n(s.priceYear), trialDays: Math.min(365, Math.round(n(s.trialDays))), whatsapp: String(s.whatsapp || '').trim(), payInfo: String(s.payInfo || '').trim(), signupOpen: !!s.signupOpen };
      this.busy = true;
      try { await db.collection('config').doc('platform').set(d); this.set = d; this.say('اتحفظ'); } catch (e) { this.say(K.friendly(e).error, true); }
      this.busy = false;
    },
    async changePass() {
      if (this.cp.neu.length < 8) return this.say('الباسورد الجديد 8 حروف أو أرقام على الأقل', true);
      this.busy = true;
      try {
        const u = auth.currentUser;
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, this.cp.old));
        await u.updatePassword(this.cp.neu); this.cp = { old: '', neu: '' }; this.say('اتغيّر الباسورد');
      } catch (e) { this.say(/wrong-password|invalid-credential|invalid-login/.test(e.code || '') ? 'الباسورد الحالي غلط' : K.friendly(e).error, true); }
      this.busy = false;
    }
  };
};
