const COMPANIES_KEY = 'khorda_companies', CURRENT_KEY = 'khorda_current';
/* ألوان الشركة (رقم اللون محفوظ في إعداد Shop_Color) */
const CO_COLORS = ['#714b67', '#017e84', '#d9822b', '#2f7de1', '#c0392b', '#2e8b57', '#8e44ad', '#b7791f', '#0e7490', '#be185d', '#4b5563', '#1f2d5c'];
// رابط التطبيق على الويب (للدعوات وفحص التحديثات): من الإعدادات، أو الموقع المفتوح منه الآن، أو GitHub Pages
const APP_URL = (window.KHORDA_CONFIG && KHORDA_CONFIG.appUrl) ||
  (location.protocol === 'https:' && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname.replace(/[^/]*$/, '') : 'https://sindbadmasry.github.io/Ma5azen/');
const APP_VERSION = '8.0.0';
const SESSION_KEY = 'scrap_session';
const XLSX_URL = 'vendor/xlsx.full.min.js';
const SHEET_LABELS = {
  Warehouses: 'المخازن', Cashboxes: 'الخزائن', Materials: 'الأصناف', Stock: 'أرصدة المخازن', Transactions: 'البيع والشراء', Holds: 'فواتير تحت المعاينة',
  StockMoves: 'النقل والهالك والجرد والإضافة', Payments: 'السندات', Expenses: 'المصروفات', Advances: 'السلف والعهد', CashTransfers: 'تحويلات الخزائن', PartyTransfers: 'تحويلات بين الحسابات',
  Approvals: 'طلبات الموافقة', Cheques: 'الشيكات', Vehicles: 'العربيات', Taxes: 'الضرايب', Workers: 'العمال', WorkerTx: 'حركات العمال والرواتب', Attendance: 'الحضور', Parties: 'العملاء والموردين', Sorts: 'الفرز (قديم)', Extracts: 'الاستخلاص', Settlements: 'تصفيات الفرز', CashCounts: 'جرد الخزن', WriteOffs: 'الشطب والخصومات', Assets: 'الأصول الثابتة', AssetTx: 'شراء وبيع الأصول', Partners: 'الشركاء والمُقرضين', PartnerTx: 'حركات الشركاء والقروض', Prices: 'سجل الأسعار', Periods: 'الفترات المقفلة', AuditLog: 'سجل التعديلات', Users: 'المستخدمين', Settings: 'الإعدادات'
};
const EMPTY_DATA = () => ({ InterCompany: [], Approvals: [], Cheques: [], Vehicles: [], Taxes: [], Warehouses: [], Cashboxes: [], Materials: [], Stock: [], Transactions: [], Holds: [], StockMoves: [], Payments: [], Expenses: [], Advances: [], CashTransfers: [], PartyTransfers: [], Workers: [], WorkerTx: [], Attendance: [], Parties: [], Sorts: [], Extracts: [], Settlements: [], CashCounts: [], WriteOffs: [], Assets: [], AssetTx: [], Partners: [], PartnerTx: [], Prices: [], Periods: [], Settings: [], Users: [] });
const SHEET_AR = Object.assign({}, SHEET_LABELS, { Transactions: 'فاتورة بيع/شراء', AuditLog: 'السجل', Attendance: 'الحضور', Prices: 'الأسعار', 'الكل': 'كل البيانات' });
const STATUS_DAYS = { 'حاضر': 1, 'نصف يوم': 0.5, 'غائب': 0 };
const QUEUE_KEY = 'scrap_queue', FAILED_KEY = 'scrap_failed', CACHE_KEY = 'scrap_cache';
/* حساب مرة واحدة لكل نسخة بيانات (يُعاد عند تحميل بيانات جديدة):
   المفتاح هو كائن البيانات نفسه، فبيتمسح من الذاكرة لوحده لما البيانات تتغيّر */
const MEMO = new WeakMap();
/* منسّق أرقام واحد لكل البرنامج: نفس ناتج toLocaleString بالظبط بس أسرع بكتير (آلاف الأرقام في كل شاشة) */
const NUM_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }), QTY_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
function memo(key, src, fn) {
  const raw = window.Alpine && Alpine.raw ? Alpine.raw(src) : src;
  if (!raw || typeof raw !== 'object') return fn();
  let m = MEMO.get(raw);
  if (!m) MEMO.set(raw, m = new Map());
  if (m.has(key)) return m.get(key);
  const val = fn();
  m.set(key, val);
  return val;
}
/* كل النوافذ والفورم زي أول ما البرنامج بيفتح: بترجع كده مع كل دخول، عشان مايفضلش فيها بيانات من الجلسة اللي قبلها */
const FORMS0 = {};
function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

/* SHA-256 بديل للمتصفحات التي لا توفر crypto.subtle (صفحة غير آمنة / ملف محلي) */
function sha256Fallback(bytes) {
  const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(total); m.set(bytes); m[len] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor(len / 0x20000000)); dv.setUint32(total - 4, (len << 3) >>> 0);
  const w = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = r(w[i-15], 7) ^ r(w[i-15], 18) ^ (w[i-15] >>> 3), s1 = r(w[i-2], 17) ^ r(w[i-2], 19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

/* تخزين بسيط لفولدر النسخ (IndexedDB) */
const kv = {
  db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('scrap-backup', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) { try { const db = await this.db(); return await new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async set(k, v) { try { const db = await this.db(); await new Promise(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; }); } catch (e) {} }
};


/* أجزاء التطبيق: كل ملف في js/ يضيف دواله هنا ثم تُدمج في كائن واحد (مع الحفاظ على الـ getters) */
window.KhordaParts = window.KhordaParts || [];
function scrapApp() {
  const app = {
    loading: false, loadingText: '',
    isLoggedIn: false,
    user: { username: '', role: '' },
    token: '',
    defaultWh: '',
    currentTab: 'home',
    tabs: [
      { id: 'home', name: 'المتابعة', icon: 'fa-solid fa-gauge-high' }, // صفحة تطبيق المتابعة (زرار «الرئيسية» اللي تحت بيفتح شاشة التطبيقات)
      { id: 'moves', name: 'الحركات', icon: 'fa-solid fa-right-left' },
      { id: 'stock', name: 'المخازن', icon: 'fa-solid fa-warehouse' },
      { id: 'parties', name: 'العملاء والموردين', short: 'عملاء وموردين', icon: 'fa-solid fa-address-book' },
      { id: 'cash', name: 'الخزائن والشركاء', short: 'خزائن وشركاء', icon: 'fa-solid fa-vault' },
      { id: 'exp', name: 'العمال والرواتب', short: 'العمال', icon: 'fa-solid fa-helmet-safety' }
    ],
    data: EMPTY_DATA(),
    loginForm: { username: '', password: '' },
    filter: { from: '', to: '', wh: '' },
    toast: { show: false, message: '', type: 'ok', timer: null },
    confirmBox: { show: false, message: '', fn: null, ok: '' },

    txSearch: '', txFilter: 'all', matSearch: '', partySearch: '', partyFilter: 'all', stockWh: '', stockCat: '',
    expFilter: { cat: '' }, workerSearch: '', showInactive: false,

    invModal: { show: false }, invForm: { Source: '', lines: [], Photos: [], newPhotos: [], T: { on: false, Mode: 'fixed', Rate: '', Amount: '', Party: '', Pay: 'now', In_Cost: false, Source: '' } }, lineKey: 0,
    priceBoard: { show: false, q: '', rows: [], scalePacks: true }, priceHist: { show: false, id: '' },
    attW: { show: false, day: '', rows: [] },
    userModal: { show: false }, queueModal: false, queue: [], failedQueue: [], online: true, flushing: false,
    showDailyTable: false,
    companies: [], company: null, boot: 'loading', claimPending: false, activeCos: [], coTick: 0, isNative: false, updateInfo: null,
    wizard: { show: false, mode: '', name: '', adminUser: 'admin', pass: '', pass2: '', status: '', ok: false, cfg: '', color: 0, phone: '' },
    pdfW: { show: false, url: '', name: '', title: '', file: null, canShare: false },
    pickW: { show: false, q: '', rows: [] },
    qrW: { show: false, svg: '', link: '' },
    localPhotos: {}, offlineSnaps: [], backupReminder: '', gdrive: { email: '', folderId: '', last: '', token: '', exp: 0 },
    moveModal: { show: false }, moveForm: { Pack_Name: '', T: { on: false, Mode: 'fixed', Rate: '', Amount: '', Party: '', Pay: 'now', In_Cost: false, Source: '' } },
    exModal: { show: false }, exForm: { outputs: [] }, stModal: { show: false }, stForm: {},
    partnerModal: { show: false }, partnerForm: {}, ptxModal: { show: false }, ptxForm: {},
    distW: { show: false, from: '', to: '', notes: '' }, ccModal: { show: false }, ccForm: {}, woModal: { show: false }, woForm: {}, faModal: { show: false }, faForm: {}, faSell: { show: false },
    matModal: { show: false }, matForm: { Packages: [] },
    whModal: { show: false }, whForm: {},
    cbModal: { show: false }, cbForm: {},
    ctModal: { show: false }, ctForm: {},
    ptModal: { show: false }, ptForm: {},
    advModal: { show: false }, advForm: {},
    payModal: { show: false }, payForm: { Source: '' },
    expModal: { show: false }, expForm: { Source: '' },
    partyModal: { show: false }, partyForm: {},
    workerModal: { show: false }, workerForm: {},
    wtxModal: { show: false }, wtxForm: { Source: '' },
    salModal: { show: false }, salForm: { Source: '' },
    payroll: { show: false, Period: '', Source: '', Date: '', rows: [] },
    ledger: { show: false, kind: '', key: '' },
    closeW: { show: false, step: 1, cutoff: '', hash: '', verified: false, where: '', verifyError: '', code: '', input: '', result: null },
    restoreW: { show: false, backup: null, counts: [], error: '', code: '', input: '' },
    backupDirName: '', lastBackup: '',
    userForm: { username: '', password: '', role: 'worker', warehouse: '', active: true },
    pwForm: { show: false, oldPassword: '', newPassword: '' },

    /* ---------- التهيئة ---------- */
    init() {
      this.isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
      this.setMonth();
      try { this.companies = JSON.parse(this.storageGet(COMPANIES_KEY) || '[]'); } catch (e) { this.companies = []; }
      kv.get('dir').then(h => { if (h) this.backupDirName = h.name; });
      this.online = navigator.onLine !== false;
      window.addEventListener('online', () => { this.online = true; this.flushQueue(); });
      window.addEventListener('offline', () => { this.online = false; });
      setInterval(() => { if (this.isLoggedIn && this.queue.length) this.flushQueue(); }, 30000);
      // شركة واحدة: لو فيه بقايا شركات قديمة على الجهاز (أوفلاين أو أكثر من شركة) نتجاهلها ونعتمد على شركة المشروع
      this.initCompany();
      this.checkUpdate();
      // التطبيق المثبت بيفضل مفتوح فترات طويلة: نشيك على التحديث كل ما يرجع للشاشة
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.checkUpdate(); });
    },
  };
  for (const part of window.KhordaParts) Object.defineProperties(app, Object.getOwnPropertyDescriptors(part()));
  Object.keys(app).forEach(k => {
    const v = Object.getOwnPropertyDescriptor(app, k).value;
    if (v && typeof v === 'object' && !Array.isArray(v) && (/Form$/.test(k) || 'show' in v) && !['toast', 'confirmBox'].includes(k)) FORMS0[k] = JSON.stringify(v);
  });
  return app;
}
