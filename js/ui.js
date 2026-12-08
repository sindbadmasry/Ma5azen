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
    go(id) {
      this.currentTab = id;
      this.sideOpen = false;
      this.newMenu = false;
      try { window.scrollTo({ top: 0 }); } catch (e) { /* */ }
    }
}));
