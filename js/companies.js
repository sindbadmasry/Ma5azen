window.KhordaParts.push(() => ({
    /* ---------- الشركة ---------- */
    ck(k) { return k + ':' + (this.company ? this.company.id : ''); },
    get isOffline() { return !!(this.company && this.company.mode === 'offline'); },
    get isCloud() { return !!(this.company && this.company.mode === 'cloud'); },
    get cloudReady() { return !!(window.KhordaCloud && KhordaCloud.available); },
    cloudEngine() { return KhordaCloud.engine(this.company.id); },
    engineOf(c) { return c.mode === 'cloud' ? KhordaCloud.engine(c.id) : KhordaLocal.engine(c.id); },
    coById(id) { return this.companies.find(c => c.id === id) || null; },
    /* أول حرف مميز من اسم الشركة (من غير «شركة» و«ال») */
    coIni(c) { return String(c && c.name || '').trim().replace(/^(شركة|مؤسسة|مصنع|محل|محلات|مكتب|مجموعة)\s+/, '').replace(/^ال(?=\S{2})/, '').slice(0, 1) || '؟'; },
    coColor(c) { return CO_COLORS[(Number(c && c.color) || 0) % CO_COLORS.length]; },
    saveCompanies() { this.storageSet(COMPANIES_KEY, JSON.stringify(this.companies)); },
    /* جلسة الشركة على الجهاز: { user, token } */
    sessionOf(id) { try { const s = JSON.parse(this.storageGet(SESSION_KEY + ':' + id) || 'null'); return s && s.user && s.token ? s : null; } catch (e) { return null; } },
    saveSession(id, user, token) { this.storageSet(SESSION_KEY + ':' + id, JSON.stringify({ user, token })); this.coTick++; },
    dropSession(id) { this.storageRemove(SESSION_KEY + ':' + id); this.storageRemove(CACHE_KEY + ':' + id); this.coTick++; },

    /* تحديث تلقائي لما جهاز آخر يعدّل البيانات */
    hookCloud(c) {
      if (c.mode !== 'cloud' || !this.cloudReady) return;
      let e; try { e = KhordaCloud.engine(c.id); } catch (x) { return; }
      e.onChange = async () => {
        if (!this.isLoggedIn || !this.company || this.company.id !== c.id) return;
        // الدور أو المخزن اتغيّروا من المدير على جهاز تاني
        if (e.me && (e.me.role !== this.user.role || (e.me.warehouse || '') !== (this.user.warehouse || ''))) { this.user = Object.assign({}, e.me); this.saveSession(c.id, this.user, 'firebase'); }
        if (this.loading) return;
        const r = await this.callApi('getAllData');
        if (!r || !r.success || (this.readMode && this.readMode.on) || !this.company || this.company.id !== c.id) return;
        const before = this.pendingApprovals.map(x => x.ID);
        this.applyData(r);
        const fresh = this.pendingApprovals.filter(x => !before.includes(x.ID));
        if (this.isOwner && fresh.length) this.notify('طلب موافقة جديد من ' + fresh[0].User + ': ' + fresh[0].Summary, 'error');
        if (this.seeAll) this.loadAlertAudit();
      };
      e.onSub = () => { if (this.company && this.company.id === c.id) this.subTick++; };
      e.onAuthLost = () => { if (this.isLoggedIn && this.company && this.company.id === c.id) { this.notify('تم إيقاف حسابك أو حذفه', 'error'); this.logout(); } };
    },

    /* فتح الشركة: بياناتها من نسخة الجهاز فوراً، وبعدها من القاعدة. opts.keep = يفضل في نفس الشاشة */
    selectCompany(c, opts) {
      opts = opts || {};
      Object.keys(FORMS0).forEach(k => { this[k] = JSON.parse(FORMS0[k]); });
      this.company = c; this.boot = '';
      this.storageSet(CURRENT_KEY, c.id);
      this.hookCloud(c);
      this.isLoggedIn = false; this.token = ''; this.user = { username: '', role: '' };
      this.data = EMPTY_DATA(); this.rawData = null; this.localPhotos = {}; this.offlineSnaps = []; this.backupReminder = ''; this.alertAudit = []; this.revAudit = [];
      try { this.gdrive = Object.assign({ email: '', folderId: '', last: '', token: '', exp: 0 }, JSON.parse(this.storageGet('khorda_gdrive:' + c.id) || '{}')); } catch (e) { this.gdrive = { email: '', folderId: '', last: '', token: '', exp: 0 }; }
      this.openRow = ''; this.filter.wh = ''; this.stockWh = ''; this.stockCat = '';
      this.defaultWh = this.storageGet(this.ck('scrap_default_wh')) || '';
      this.revCardLoad();
      this.loadWorkCtx();
      try { this.queue = JSON.parse(this.storageGet(this.ck(QUEUE_KEY)) || '[]'); this.failedQueue = JSON.parse(this.storageGet(this.ck(FAILED_KEY)) || '[]'); } catch (e) { this.queue = []; this.failedQueue = []; }
      const s = this.sessionOf(c.id);
      if (!s) return Promise.resolve(false);
      this.user = s.user; this.token = s.token; this.isLoggedIn = true;
      try { const cache = JSON.parse(this.storageGet(this.ck(CACHE_KEY)) || 'null'); if (cache && cache.user === s.user.username) this.applyData(cache.data, false); } catch (e) {}
      if (opts.keep && this.scr) this.navKeep(); else this.landing();
      return this.fetchData().then(() => {
        if (!this.company || this.company.id !== c.id || !this.isLoggedIn) return false;
        this.flushQueue(); this.afterLogin(!!opts.quiet);
        return true;
      });
    },
    /* ---------- الشركة اللي الجهاز ده شغال عليها ---------- */
    /* boot: 'loading' جاري معرفة الشركة، 'pick' كود الشركة أو شركة جديدة، 'setup' أول شركة على المشروع، 'error' تعذر الاتصال، '' جاهز
     * رابط الدعوة (?c=الكود) بيفتح الشركة على طول. من غيره: الشركة المحفوظة على الجهاز، أو شاشة الاختيار. */
    async initCompany(fresh) {
      if (!this.cloudReady) {
        // وضع تجريبي (بدون إعدادات Firebase): شركة واحدة على الجهاز
        const local = this.companies.find(c => c.mode === 'offline');
        if (local) this.selectCompany(local); else this.boot = 'setup';
        return;
      }
      const saved = this.companies.find(c => c.mode === 'cloud' && c.id === this.storageGet(CURRENT_KEY)) || this.companies.find(c => c.mode === 'cloud');
      const code = fresh ? '' : this.linkCode();
      if (code && !(saved && saved.code === code)) {
        this.boot = 'loading';
        let r = null, bad = false;
        try { r = await KhordaCloud.byCode(code); } catch (e) { bad = true; }
        if (r) {
          this.clearLink();
          if (saved && saved.id === r.cid) { saved.code = code; this.saveCompanies(); } else { this.useMain(r); this.boot = ''; return; }
        } else if (bad && !saved) { this.boot = 'error'; return; }
        else if (!bad) { this.clearLink(); this.notify('الرابط ده مش لشركة مسجلة، راجعه مع مدير الشركة', 'error'); }
      } else if (code) this.clearLink();
      if (saved) this.selectCompany(saved); else this.boot = 'loading';
      let m, plat = null;
      try {
        m = await KhordaCloud.mainCompany();
        if (m && m.cid && (!saved || saved.id !== m.cid)) plat = await KhordaCloud.platform();
      } catch (e) { if (!saved) this.boot = 'error'; return; }
      if (m && m.cid) {
        this.claimPending = false;
        if (plat) { this.platInfo = plat; this.boot = saved ? '' : 'pick'; return; }
        // لوحة التحكم لسه ما اتفتحتش: شركة واحدة زي الأول
        if (!saved || saved.id !== m.cid) this.useMain(m);
        this.boot = '';
      } else if (saved) {
        this.claimPending = true; this.boot = '';
      } else {
        this.boot = 'setup';
        this.openWizard('cloud');
      }
    },
    useMain(m) {
      const c = { id: m.cid, name: m.name || 'الشركة', mode: 'cloud' };
      if (m.code) c.code = m.code;
      this.companies = [c]; this.saveCompanies();
      this.selectCompany(c);
    },
    retryBoot() { this.boot = 'loading'; this.initCompany(); },
    /* شركة أُنشئت قبل نظام الشركة الواحدة: أول دخول للمدير يسجّلها كشركة المشروع */
    async claimIfNeeded() {
      if (!this.claimPending || !this.isCloud || !this.isAdmin) return;
      try {
        const m = await KhordaCloud.claimMain(this.company.id, this.shopName);
        this.claimPending = false;
        if (m && m.cid !== this.company.id) this.notify('تنبيه: المشروع مسجّل عليه شركة أخرى (' + (m.name || '') + ')', 'error');
      } catch (e) { /* نحاول في الدخول القادم */ }
    },
    /* شاشات الإدخال المفتوحة (نوافذ التطبيق كلها { show }) */
    get openForms() {
      const app = Alpine.raw(this.rootApp());
      return Object.keys(app).filter(k => {
        if (['toast', 'confirmBox', 'wizard', 'chartTip', 'rowPop'].includes(k)) return false;
        const d = Object.getOwnPropertyDescriptor(app, k);
        return !!(d && d.value && typeof d.value === 'object' && d.value.show === true);
      });
    },
    closeForms() { this.openForms.forEach(k => { this[k].show = false; }); this.queueModal = false; this.plusOpen = false; this.permEd = null; },
    /* سؤال بنعم/لا كـ Promise */
    ask(message, ok) {
      return new Promise(r => {
        this.confirmBox = { show: true, message, ok: ok || '', fn: () => r(true), no: () => r(false) };
      });
    },
    openWizard(mode) { this.wizard = { show: true, mode, name: '', adminUser: 'admin', pass: '', pass2: '', status: '', ok: false, cfg: '', color: 0, phone: '' }; },
    /* ---------- إنشاء الشركة على Firebase (أول مرة فقط) ---------- */
    saveCloudConfig(text) {
      try { KhordaCloud.saveConfig(text); this.notify('تم حفظ إعدادات Firebase'); return true; }
      catch (e) { this.notify(e.message, 'error'); return false; }
    },
    async createCloud() {
      const w = this.wizard;
      if (!this.cloudReady && !(w.cfg && this.saveCloudConfig(w.cfg))) return;
      if (!w.name.trim()) return this.notify('اكتب اسم الشركة', 'error');
      if (w.pass.length < 6) return this.notify('كلمة المرور 6 أحرف على الأقل', 'error');
      if (w.pass !== w.pass2) return this.notify('كلمتا المرور غير متطابقتين', 'error');
      if (navigator.onLine === false) return this.notify('إنشاء الشركة يحتاج إنترنت', 'error');
      this.loading = true; this.loadingText = 'جاري إنشاء الشركة...';
      let r;
      try { r = await KhordaCloud.createCompany(w.name, w.adminUser, w.pass, w.phone); }
      catch (e) {
        this.loading = false; this.loadingText = '';
        const code = e && e.code;
        if (code === 'company-exists') { this.wizard.show = false; this.useMain(e.main); this.boot = ''; return this.notify(e.message + '. سجّل الدخول بحسابك', 'error'); }
        if (code === 'signup-closed') return this.notify('التسجيل الجديد مقفول دلوقتي، كلّمنا نفتحلك حساب', 'error');
        return this.notify(code === 'auth/operation-not-allowed' ? 'فعّل Email/Password من Firebase Console ← Authentication' : code === 'permission-denied' ? 'قواعد الأمان (firestore.rules) غير منشورة على Firebase' : 'تعذر إنشاء الشركة: ' + (e.message || e), 'error');
      }
      this.loading = false; this.loadingText = '';
      const c = { id: r.cid, name: w.name.trim(), mode: 'cloud', color: Number(w.color) || 0 };
      this.companies = [c]; this.saveCompanies();
      this.wizard.show = false; this.boot = '';
      this.saveSession(c.id, r.user, 'firebase');
      await this.selectCompany(c);
      if (c.color) await this.coRequest(c.id, 'saveSetting', { key: 'Shop_Color', value: c.color }, { withData: true });
    },
    async createOffline() {
      const w = this.wizard;
      const name = w.name.trim(), u = (w.adminUser || 'admin').trim();
      if (!name) return this.notify('اكتب اسم الشركة', 'error');
      if (w.pass.length < 4) return this.notify('كلمة المرور 4 أحرف على الأقل', 'error');
      if (w.pass !== w.pass2) return this.notify('كلمتا المرور غير متطابقتين', 'error');
      const id = 'c-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      this.loading = true; this.loadingText = 'جاري إنشاء قاعدة البيانات على الجهاز...';
      try {
        const e = KhordaLocal.engine(id);
        const ok = r => { if (!r || !r.success) throw new Error(r && r.error || 'خطأ'); return r; };
        const T = ok(await e.request({ action: 'login', data: { username: 'admin', password: 'admin' } })).token;
        ok(await e.request({ action: 'saveSetting', token: T, data: { key: 'Shop_Name', value: name } }));
        if (w.color) ok(await e.request({ action: 'saveSetting', token: T, data: { key: 'Shop_Color', value: Number(w.color) } }));
        if (u === 'admin') ok(await e.request({ action: 'changePassword', token: T, data: { oldPassword: 'admin', newPassword: w.pass } }));
        else {
          ok(await e.request({ action: 'addUser', token: T, data: { username: u, password: w.pass, role: 'admin' } }));
          const T2 = ok(await e.request({ action: 'login', data: { username: u, password: w.pass } })).token;
          ok(await e.request({ action: 'deleteUser', token: T2, data: { username: 'admin' } }));
        }
      } catch (err) {
        this.loading = false; this.loadingText = '';
        if (window.KhordaLocal) await KhordaLocal.wipe(id);
        return this.notify('تعذر إنشاء الشركة: ' + err.message, 'error');
      }
      this.loading = false; this.loadingText = '';
      const c = { id, name, mode: 'offline', color: Number(w.color) || 0 };
      this.companies = this.companies.filter(x => x.mode !== 'offline').concat([c]); this.saveCompanies();
      this.wizard.show = false; this.boot = '';
      this.selectCompany(c);
      this.loginForm = { username: u, password: w.pass };
      await this.login();
      this.loginForm.password = '';
    },
    /* رابط التطبيق للموظفين: يفتحوه ويسجّلوا دخول باسم المستخدم وكلمة المرور */
    get joinLink() { return APP_URL + (this.coCode ? '?c=' + this.coCode : ''); },
    loadScript(src) {
      return new Promise((resolve, reject) => {
        if (document.querySelector('script[data-src="' + src + '"]')) return resolve();
        const sc = document.createElement('script'); sc.src = src; sc.dataset.src = src;
        sc.onload = resolve; sc.onerror = () => reject(new Error('تعذر تحميل ' + src));
        document.head.appendChild(sc);
      });
    },
    async showInvite() {
      try { await this.loadScript('vendor/qrcode.min.js'); } catch (e) { return this.notify(e.message, 'error'); }
      const qr = qrcode(0, 'M'); qr.addData(this.joinLink); qr.make();
      this.qrW = { show: true, svg: qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }), link: this.joinLink };
    },
    async copyText(text, msg) {
      try { await navigator.clipboard.writeText(text); }
      catch (e) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) {} t.remove(); }
      this.notify(msg || 'تم النسخ');
    },
    /* ---------- تحديثات التطبيق ---------- */
    async checkUpdate() {
      if (location.protocol !== 'http:' && location.protocol !== 'https:' && !this.isNative) return;
      try {
        const r = await fetch((this.isNative ? APP_URL : '') + 'version.json?t=' + Date.now(), { cache: 'no-store' });
        const v = await r.json();
        const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
        if (v && v.version && newer(v.version, APP_VERSION)) this.updateInfo = v;
      } catch (e) {}
    },
    openUpdate() {
      if (!this.isNative) return this.reloadApp();
      window.open(this.updateInfo && this.updateInfo.apk || 'https://github.com/sindbadmasry/Ma5azen/releases/latest/download/khorda.apk', '_system');
    },
    /** تحديث نسخة الويب: مسح الكاش وتحديث الـ Service Worker ثم إعادة التحميل */
    async reloadApp() {
      try { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); } catch (e) {}
      try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.update().catch(() => {}))); } catch (e) {}
      location.reload();
    },

    /* ---------- ملفات الجهاز (داخل تطبيق الأندرويد) ---------- */
    get fsPlugin() { return window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Filesystem; },
    blobToBase64(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); }); },
    async nativeWrite(path, blob) {
      const FS = this.fsPlugin, data = await this.blobToBase64(blob);
      const full = 'Khorda/' + path;
      try { await FS.writeFile({ path: full, data, directory: 'DOCUMENTS', recursive: true }); return { directory: 'DOCUMENTS', path: full, label: 'Documents/' + full }; }
      catch (e) { await FS.writeFile({ path: full, data, directory: 'DATA', recursive: true }); return { directory: 'DATA', path: full, label: 'ملفات التطبيق/' + full, internal: true }; }
    },
    async nativeShare(files, title) {
      try {
        const uris = [];
        for (const f of files) uris.push((await this.fsPlugin.getUri({ path: f.path, directory: f.directory })).uri);
        await Capacitor.Plugins.Share.share({ title: title || 'مخزن الخردة', files: uris });
      } catch (e) { /* أغلق المستخدم نافذة المشاركة */ }
    },
    safeName(s) { return String(s || 'company').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'company'; },

    /* ---------- النظام الأوفلاين: نسخ تلقائي وصور ---------- */
    async afterLogin(quiet) {
      this.updateReminder();
      this.autoGoogleUpload();
      this.subTick++;
      if (this.tempPw) this.openPw();
      this.claimIfNeeded().then(() => this.codeIfNeeded());
      this.securityAfterLogin(quiet);
      if (!this.isOffline) return;
      await this.autoLocalBackup();
      this.refreshSnaps();
    },
    async autoLocalBackup() {
      const cid = this.company.id, name = this.company.name, today = this.today();
      if (this.storageGet('khorda_lastauto:' + cid) === today) { this.updateReminder(); return; }
      try {
        const json = JSON.stringify(await KhordaLocal.engine(cid).exportJSON());
        await KhordaLocal.saveSnapshot(cid, json, 14);
        if (this.isNative) {
          const w = await this.nativeWrite(this.safeName(name) + '/auto/khorda-backup-' + today + '.json', new Blob([json], { type: 'application/json' }));
          try {
            const dir = 'Khorda/' + this.safeName(name) + '/auto';
            const list = (await this.fsPlugin.readdir({ path: dir, directory: 'DOCUMENTS' })).files.map(f => f.name || f).filter(n => /\.json$/.test(n)).sort();
            for (const n of list.slice(0, Math.max(list.length - 14, 0))) await this.fsPlugin.deleteFile({ path: dir + '/' + n, directory: 'DOCUMENTS' });
          } catch (e) {}
        }
        this.storageSet('khorda_lastauto:' + cid, today);
        if (!this.driveSyncOn) this.storageSet('khorda_lastext:' + cid, today);
      } catch (e) { /* لا نوقف العمل بسبب النسخ التلقائي */ }
      this.updateReminder();
    },
    /* ---------- Google Drive الخاص بصاحب الشركة (تسجيل دخول بحسابه هو) ---------- */
    get driveSyncOn() { return !!(window.KHORDA_CONFIG && KHORDA_CONFIG.enableDriveSync); },
    get driveReady() { return this.driveSyncOn && !!(window.KHORDA_CONFIG && KHORDA_CONFIG.googleClientId) && (!this.isNative || !!(window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.SocialLogin)); },
    saveGdrive() { this.storageSet('khorda_gdrive:' + this.company.id, JSON.stringify(this.gdrive)); },
    reminderAction() { if (this.driveReady && !this.gdrive.email) this.connectGoogle(); else if (this.driveReady) this.uploadToGoogle(true); else this.backupNow(); },
    /** يرجع توكن صالح، ولو انتهى يطلب من المستخدم تسجيل الدخول (يحتاج ضغطة من المستخدم) */
    async googleToken() {
      const g = this.gdrive;
      if (g.token && g.exp > Date.now() + 60000) return g.token;
      const clientId = KHORDA_CONFIG.googleClientId;
      const scopes = ['https://www.googleapis.com/auth/drive.file', 'https://www.googleapis.com/auth/userinfo.email'];
      let token, expiresIn = 3600;
      if (this.isNative) {
        const SL = Capacitor.Plugins.SocialLogin;
        if (!this._slReady) { await SL.initialize({ google: { webClientId: clientId } }); this._slReady = true; }
        const r = await SL.login({ provider: 'google', options: { scopes } });
        token = r && r.result && r.result.accessToken && r.result.accessToken.token;
        if (!token) throw new Error('لم يتم منح صلاحية Drive');
      } else {
        await this.loadScript('https://accounts.google.com/gsi/client');
        token = await new Promise((resolve, reject) => {
          const tc = google.accounts.oauth2.initTokenClient({
            client_id: clientId, scope: scopes.join(' '),
            callback: r => { if (r && r.access_token) { expiresIn = Number(r.expires_in) || 3600; resolve(r.access_token); } else reject(new Error(r && r.error_description || 'تم إلغاء تسجيل الدخول')); },
            error_callback: e => reject(new Error(e && e.type === 'popup_closed' ? 'تم إغلاق نافذة تسجيل الدخول' : 'تعذر فتح نافذة تسجيل الدخول'))
          });
          tc.requestAccessToken(g.email ? { prompt: '', login_hint: g.email } : { prompt: 'consent' });
        });
      }
      g.token = token; g.exp = Date.now() + expiresIn * 1000;
      this.saveGdrive();
      return token;
    },
    async gapi(url, opts = {}) {
      const token = await this.googleToken();
      const r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) }));
      if (r.status === 401) { this.gdrive.token = ''; this.gdrive.exp = 0; this.saveGdrive(); throw new Error('انتهت صلاحية الدخول، اضغط مرة أخرى'); }
      if (!r.ok) throw new Error('خطأ من Google Drive (' + r.status + ')');
      return r.status === 204 ? null : r.json();
    },
    async connectGoogle() {
      if (!this.driveReady) return;
      try {
        this.gdrive.token = ''; this.gdrive.exp = 0;
        await this.googleToken();
        const info = await this.gapi('https://www.googleapis.com/oauth2/v3/userinfo');
        this.gdrive.email = info.email || 'حساب Google';
        this.saveGdrive();
        this.notify('تم ربط ' + this.gdrive.email);
        await this.uploadToGoogle(true);
      } catch (e) { this.loading = false; this.notify(e.message || 'تعذر تسجيل الدخول', 'error'); }
    },
    async disconnectGoogle() {
      const token = this.gdrive.token;
      try {
        if (this.isNative) await Capacitor.Plugins.SocialLogin.logout({ provider: 'google' });
        else if (token && window.google && google.accounts) google.accounts.oauth2.revoke(token, () => {});
      } catch (e) {}
      this.gdrive = { email: '', folderId: '', last: '', token: '', exp: 0 };
      this.saveGdrive();
      this.notify('تم فصل حساب Google من هذا الجهاز');
    },
    async googleFolder() {
      const g = this.gdrive, api = 'https://www.googleapis.com/drive/v3/files';
      if (g.folderId) {
        try { const f = await this.gapi(api + '/' + g.folderId + '?fields=id,trashed'); if (f && !f.trashed) return g.folderId; } catch (e) { if (/انتهت/.test(e.message)) throw e; }
      }
      const name = 'نسخ مخزن الخردة - ' + (this.setting('Shop_Name', '') || this.company.name);
      const q = encodeURIComponent("mimeType='application/vnd.google-apps.folder' and trashed=false and name='" + name.replace(/'/g, "\\'") + "'");
      const found = await this.gapi(api + '?q=' + q + '&fields=files(id)&spaces=drive');
      g.folderId = found.files && found.files[0] ? found.files[0].id : (await this.gapi(api + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' }) })).id;
      this.saveGdrive();
      return g.folderId;
    },
    async googleUploadFile(folderId, name, blob) {
      const boundary = 'khorda' + Date.now().toString(36);
      const meta = JSON.stringify({ name, parents: [folderId] });
      const body = new Blob(['--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary + '\r\nContent-Type: ' + (blob.type || 'application/octet-stream') + '\r\n\r\n', blob, '\r\n--' + boundary + '--']);
      return this.gapi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body });
    },
    /** رفع نسخة (Excel + ملف استرجاع) على Drive صاحب الشركة، والاحتفاظ بآخر 30 نسخة */
    async uploadToGoogle(manual) {
      if (!this.driveReady || !this.gdrive.email) return false;
      if (manual) { this.loading = true; this.loadingText = 'جاري الرفع على Google Drive...'; }
      try {
        const res = await this.callApi('exportAll');
        if (!res || !res.success) throw new Error(res && res.error || 'تعذر تجهيز النسخة');
        await this.ensureXLSX();
        const json = JSON.stringify(res.backup), xlsx = this.buildXlsx(res.backup);
        const folderId = await this.googleFolder();
        const stamp = 'khorda-backup-' + this.stampName();
        await this.googleUploadFile(folderId, stamp + '.json', new Blob([json], { type: 'application/json' }));
        await this.googleUploadFile(folderId, stamp + '.xlsx', xlsx);
        try {
          const list = await this.gapi('https://www.googleapis.com/drive/v3/files?q=' + encodeURIComponent("'" + folderId + "' in parents and trashed=false") + '&fields=files(id,name)&pageSize=500');
          const stamps = [...new Set((list.files || []).map(f => f.name.replace(/\.(json|xlsx)$/, '')))].sort().reverse();
          const drop = stamps.slice(30);
          for (const f of (list.files || []).filter(f => drop.includes(f.name.replace(/\.(json|xlsx)$/, '')))) await this.gapi('https://www.googleapis.com/drive/v3/files/' + f.id, { method: 'DELETE' });
        } catch (e) {}
        this.gdrive.last = new Date().toISOString();
        this.saveGdrive();
        this.storageSet('khorda_lastext:' + this.company.id, this.today());
        this.updateReminder();
        if (manual) this.notify('تم رفع النسخة على Google Drive (' + this.gdrive.email + ')');
        return true;
      } catch (e) {
        if (manual) this.notify(e.message || 'فشل الرفع', 'error');
        return false;
      } finally {
        if (manual) { this.loading = false; this.loadingText = ''; }
      }
    },
    /* رفع تلقائي مرة يومياً لو تسجيل الدخول ما زال صالحاً (بدون أي نافذة) */
    autoGoogleUpload() {
      const g = this.gdrive;
      if (!this.isAdmin || !this.driveReady || !g.email || (g.last && this.dateKey(g.last) === this.today())) return;
      if (g.token && g.exp > Date.now() + 60000) this.uploadToGoogle(false);
    },
    /* تذكير يومي لمدير الشركة بأخذ نسخة على Google Drive الخاص به (في النظامين) */
    updateReminder() {
      if (!this.company || !this.isAdmin) { this.backupReminder = ''; return; }
      const last = this.storageGet('khorda_lastext:' + this.company.id);
      if (last === this.today()) { this.backupReminder = ''; return; }
      const days = last ? Math.floor((new Date(this.today()) - new Date(last)) / 864e5) : null;
      const where = this.driveSyncOn ? 'على Google Drive الخاص بك' : 'احتياطية';
      this.backupReminder = (days === null ? 'لم تأخذ أي نسخة ' + where + ' بعد' : 'آخر نسخة ' + where + ' منذ ' + days + (days === 1 ? ' يوم' : ' أيام')) + ' — خذ نسخة اليوم';
    },
    async refreshSnaps() { if (!this.isOffline) return; const id = this.company.id, l = await KhordaLocal.listSnapshots(id); if (this.company && this.company.id === id) this.offlineSnaps = l; },
    async downloadSnapshot(key) {
      const json = await KhordaLocal.getSnapshot(key);
      const name = 'khorda-backup-' + key.split(':').slice(1).join(':').slice(0, 16).replace(/[T:]/g, '_') + '.json';
      await this.saveFile(name, new Blob([json], { type: 'application/json' }), true);
    },
    async restoreSnapshot(key) {
      const b = JSON.parse(await KhordaLocal.getSnapshot(key));
      this.restoreW = { show: true, backup: b, counts: Object.keys(b.sheets).filter(n => b.sheets[n].rows.length).map(n => [SHEET_LABELS[n] || n, b.sheets[n].rows.length]), error: '', code: '', input: '' };
    },
    /** حفظ ملف: تنزيل في المتصفح، أو حفظ في ملفات الموبايل + مشاركة داخل التطبيق */
    async saveFile(name, blob, share) {
      if (this.isNative && this.fsPlugin) {
        const w = await this.nativeWrite(this.safeName(this.company ? this.company.name : '') + '/' + name, blob);
        if (share) await this.nativeShare([w], name);
        return w;
      }
      this.download(blob, name);
      return { label: 'التنزيلات/' + name };
    },

    storageGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    storageSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    storageRemove(k) { try { localStorage.removeItem(k); } catch (e) {} },
}));
