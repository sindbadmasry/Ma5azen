/* شركة واحدة بواجهة الشاشات الجديدة.
 * الشاشات (العروض والتقارير والكشوف) بتحسب على «الشركات المعروضة»؛ هنا دايماً الشركة المفتوحة بس.
 * وكمان نافذة «بيانات الشركة»: الاسم واللوجو واللون والتليفون والعنوان والرقم الضريبي اللي بيظهروا في الفواتير. */
window.KhordaParts.push(() => ({
    coEd: { show: false, name: '', color: 0, phone: '', address: '', tax: '', logo: '', busy: false },

    rootApp() { return document.body._x_dataStack[0]; },
    /* نفس التطبيق من غير تتبع تفاعلي (للحسابات الكبيرة في العروض) */
    rawApp() { return Alpine.raw(this.rootApp()); },
    /* سياق الشركة: هي التطبيق نفسه */
    coCtx(id, plain) { const root = plain ? this.rawApp() : this.rootApp(); return root.company && root.company.id === id ? root : null; },
    get viewCos() { return [this.rootApp()]; },
    get multiCo() { return false; },
    /* رقم الشركة المفتوحة (نفس شكل المجموع في الشاشات) */
    sumCos(fn) { return this.round(this.num(fn(this.rootApp()))); },
    /* السجلات كلها من الشركة المفتوحة: مفيش شركة تانية ننقل عليها */
    async switchCompany(id) { const cid = typeof id === 'string' ? id : id && id.id; return !!this.company && this.company.id === cid && this.isLoggedIn; },
    /* طلب على الشركة المفتوحة. withData بيحدّث البيانات المعروضة */
    async coRequest(id, action, data = {}, opts = {}) {
      if (!this.company || this.company.id !== id) return { success: false, error: 'الشركة دي مش مفتوحة' };
      const res = await this.callApi(action, data, null, opts);
      if (res && res.success && res.data) this.applyData(res.data);
      return res || { success: false, error: 'حدث خطأ' };
    },

    /* ---------- بيانات الشركة على الورق والشاشة ---------- */
    logoOf(x) { const v = String(x.setting('Shop_Logo', '') || ''); return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ''; },
    openCoEd() {
      const c = this.company;
      if (!c || !this.isAdmin) return this.notify('بيانات الشركة بيعدّلها المدير', 'error');
      this.coEd = { show: true, name: this.setting('Shop_Name', '') || c.name, color: Number(this.setting('Shop_Color', c.color)) || 0, phone: this.setting('Shop_Phone', ''), address: this.setting('Shop_Address', ''), tax: this.setting('Tax_No', ''), logo: this.logoOf(this), busy: false };
    },
    /* اللوجو بيتخزن مع إعدادات الشركة: صورة صغيرة بخلفية شفافة */
    async coLogoPick(ev) {
      const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
      if (!f) return;
      try {
        const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('تعذر قراءة الصورة')); i.src = URL.createObjectURL(f); });
        let k = Math.min(1, 360 / img.width, 200 / img.height), out = '';
        for (let n = 0; n < 5; n++, k *= .75) {
          const cv = document.createElement('canvas'), g = cv.getContext('2d');
          cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
          g.drawImage(img, 0, 0, cv.width, cv.height); out = cv.toDataURL('image/png');
          if (out.length < 90000) break;
        }
        URL.revokeObjectURL(img.src);
        this.coEd.logo = out;
      } catch (e) { this.notify(e.message, 'error'); }
    },
    async saveCoEd() {
      const e = this.coEd, name = String(e.name).trim();
      if (e.busy || !this.company) return;
      if (!name) return this.notify('اكتب اسم الشركة', 'error');
      const want = { Shop_Name: name, Shop_Color: Number(e.color) || 0, Shop_Phone: String(e.phone).trim(), Shop_Address: String(e.address).trim(), Tax_No: String(e.tax).trim(), Shop_Logo: e.logo };
      const keys = Object.keys(want).filter(k => String(this.setting(k, k === 'Shop_Color' ? 0 : '')) !== String(want[k]));
      e.busy = true;
      try {
        for (let i = 0; i < keys.length; i++) {
          const r = await this.coRequest(this.company.id, 'saveSetting', { key: keys[i], value: want[keys[i]] }, { withData: i === keys.length - 1 });
          if (!r || !r.success) throw new Error(r && r.error || 'تعذر الحفظ');
        }
        // الاسم في رابط الدعوة ولوحة التحكم
        if (this.isCloud && (keys.includes('Shop_Name') || keys.includes('Shop_Phone'))) KhordaCloud.renameCompany(this.cloudEngine(), name, want.Shop_Phone).catch(() => {});
        e.show = false; this.notify('اتحفظت بيانات الشركة');
      } catch (err) { this.notify(err.message, 'error'); }
      e.busy = false;
    }
}));
