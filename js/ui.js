window.KhordaParts.push(() => ({
    /* ---------- هيكل الواجهة: القائمة الجانبية والشريط العلوي ---------- */
    sideOpen: false,
    newMenu: false,
    get menuTabs() {
      const t = this.tabs.slice();
      if (this.isAdmin) t.push({ id: 'reports', name: 'التقارير', icon: 'fa-solid fa-chart-column' });
      t.push({ id: 'settings', name: 'الإعدادات', icon: 'fa-solid fa-gear' });
      return t;
    },
    get pageTitle() {
      const t = this.menuTabs.find(x => x.id === this.currentTab);
      return t ? t.name : '';
    },
    get quickActions() {
      return [
        { label: 'فاتورة شراء', icon: 'fa-solid fa-truck-ramp-box', run: () => this.openTxModal('شراء') },
        { label: 'فاتورة بيع', icon: 'fa-solid fa-file-invoice-dollar', run: () => this.openTxModal('بيع') },
        { label: 'سند قبض', icon: 'fa-solid fa-arrow-down', run: () => this.openPaymentModal('قبض') },
        { label: 'سند صرف', icon: 'fa-solid fa-arrow-up', run: () => this.openPaymentModal('صرف') },
        { label: 'مصروف', icon: 'fa-solid fa-receipt', run: () => this.openExpenseModal() },
        { label: 'نقل بين المخازن', icon: 'fa-solid fa-dolly', run: () => this.openMoveModal('نقل') },
        { label: 'هالك', icon: 'fa-solid fa-dumpster-fire', run: () => this.openMoveModal('هالك') },
        { label: 'تحويل نقدية', icon: 'fa-solid fa-money-bill-transfer', run: () => this.openCashTransferModal() }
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
    go(id) {
      if (id === 'settings') this.refreshUsage();
      this.currentTab = id;
      this.sideOpen = false;
      this.newMenu = false;
      try { window.scrollTo({ top: 0 }); } catch (e) { /* */ }
    }
}));
