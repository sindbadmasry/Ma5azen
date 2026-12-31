/* الفلوس: الشيكات، حد الائتمان، تذكير العملاء على واتساب */
window.KhordaParts.push(() => ({
  /* form: شيك بيتسجل أو بيتعدل، settle: شيك بيتصرف */
  chq: { show: false, form: null, settle: null },
  chqOff() { this.chq = { show: false, form: null, settle: null }; },

  /* ---------- الشيكات ---------- */
  get cheques() { return (this.data.Cheques || []).slice().sort((a, b) => String(this.dateKey(a.Due_Date)).localeCompare(String(this.dateKey(b.Due_Date)))); },
  chequesPending(dir) { return this.round((this.data.Cheques || []).filter(c => c.Status === 'معلق' && (c.Direction === 'صادر' ? 'صادر' : 'وارد') === dir).reduce((s, c) => s + this.num(c.Amount), 0)); },
  chequeDays(c) { return Math.round((new Date(this.dateKey(c.Due_Date)) - new Date(this.today())) / 864e5); },
  chequeDueText(c) {
    if (c.Status !== 'معلق') return c.Status + (c.Settle_Date ? ' ' + this.dateKey(c.Settle_Date) : '');
    const d = this.chequeDays(c);
    return d === 0 ? 'مستحق النهارده' : d > 0 ? 'فاضل ' + d + ' يوم' : 'متأخر ' + (-d) + ' يوم';
  },
  chequeCls(c) { if (c.Status === 'اتصرف') return 'ok'; if (c.Status === 'مرتجع') return 'no'; const d = this.chequeDays(c); return d < 0 ? 'no' : d <= 3 ? 'pend' : ''; },
  openCheques(filter) { this.openRep('cheques', { flt: { pending: { pend: true }, in: { pend: true, in: true }, out: { pend: true, out: true }, done: { done: true, back: true }, late: { late: true }, all: {} }[filter || 'pending'] }); },
  newCheque(dir, party) { this.chq.settle = null; this.chq.form = { ID: '', Direction: dir || 'وارد', Party: party || '', Amount: '', Number: '', Bank: '', Due_Date: this.today(), Date: this.today(), Cashbox_ID: this.generalCb, Notes: '' }; this.chq.show = true; },
  editCheque(c) { this.chq.settle = null; this.chq.form = { ID: c.ID, Direction: c.Direction || 'وارد', Party: c.Party, Amount: c.Amount, Number: c.Number, Bank: c.Bank, Due_Date: this.dateKey(c.Due_Date), Date: this.dateKey(c.Date), Cashbox_ID: c.Cashbox_ID || this.generalCb, Notes: c.Notes, orig: c.Date }; this.chq.show = true; },
  async saveCheque() {
    const f = this.chq.form;
    const d = { ID: f.ID, Direction: f.Direction, Party: String(f.Party || '').trim(), Amount: this.num(f.Amount), Number: f.Number, Bank: f.Bank, Due_Date: f.Due_Date, Date: f.ID ? this.editDate(f.orig, f.Date) : this.dateParam(f.Date), Cashbox_ID: f.Cashbox_ID, Notes: f.Notes };
    if (await this.run('saveCheque', d, f.ID ? 'اتعدل الشيك' : 'اتسجل الشيك')) this.chqOff();
  },
  settleCheque(c, st) {
    if (st === 'اتصرف') { this.chq = { show: true, form: null, settle: { c, Date: this.today(), Cashbox_ID: c.Cashbox_ID || this.generalCb } }; return; }
    const msg = st === 'مرتجع' ? 'الشيك ده رجع؟ مبلغه (' + this.fmt(c.Amount) + ') هيرجع على ' + c.Party + '.' : 'ترجّع الشيك معلق تاني؟';
    this.confirmAction(msg, () => this.run('setChequeStatus', { id: c.ID, Status: st, Settle_Date: this.today() }, 'تم'));
  },
  async confirmSettle() {
    const s = this.chq.settle;
    if (await this.run('setChequeStatus', { id: s.c.ID, Status: 'اتصرف', Settle_Date: this.dateParam(s.Date), Cashbox_ID: s.Cashbox_ID }, 'اتصرف الشيك')) this.chqOff();
  },
  get chequeTotals() { return { in: this.chequesPending('وارد'), out: this.chequesPending('صادر') }; },
  printCheques(rows) {
    const L = rows || this.cheques, T = this.chequeTotals, on = rows && this.vw ? Object.keys(this.vw.flt).filter(k => this.vw.flt[k]).sort().join() : '',
      no = { pend: 'المعلقة', 'in,pend': 'الواردة المعلقة', 'out,pend': 'الصادرة المعلقة', in: 'الواردة', out: 'الصادرة', 'back,done': 'اللي اتقفلت', done: 'اللي اتصرفت', back: 'المرتجعة', late: 'المتأخرة', week: 'المستحقة خلال أسبوع' }[on] || '', sum = dir => this.round(L.filter(c => (c.Direction === 'صادر') === dir).reduce((s, c) => s + this.num(c.Amount), 0)), inn = sum(false), out = sum(true);
    this.printHtml('كشف الشيكات', this.docHtml({
      title: 'كشف الشيكات', no, flt: !!no, info: [['حتى', this.today()], ['عدد الشيكات', L.length], ['وارد معلق', T.in], ['صادر معلق', T.out]],
      tables: [{ none: 'مفيش شيكات هنا', head: ['الاستحقاق', 'النوع', 'الاسم', 'رقم الشيك', 'البنك', 'الموقف', 'المبلغ'], cls: ['r', 'r', 'r', 'r', 'r', 'r', 'n'],
        rows: L.map(c => [this.dateKey(c.Due_Date), c.Direction === 'صادر' ? 'صادر' : 'وارد', c.Party, c.Number || '—', c.Bank || '—', this.chequeDueText(c), this.num(c.Amount)])
          .concat(inn ? [{ k: 's', c: [{ t: 'إجمالي الوارد', s: 6 }, inn] }] : [], out ? [{ k: 's', c: [{ t: 'إجمالي الصادر', s: 6 }, out] }] : []) }]
    }));
  },

  /* ---------- حد الائتمان ---------- */
  partyLimit(name) { const p = this.partyByName ? this.partyByName(name) : null; const v = p ? this.num(p.Credit_Limit) : 0; return v > 0 ? v : 0; },
  get overLimit() {
    return this.allParties.map(p => ({ name: p.Name, bal: this.partyBalance(p.Name), limit: this.partyLimit(p.Name) })).filter(x => x.limit && x.bal > x.limit + 0.5);
  },
  /* تنبيه في فاتورة البيع لو العميل هيعدّي حده */
  get invLimitIssue() {
    const f = this.invForm; if (!f || f.Type !== 'بيع') return null;
    const n = String(f.Party || '').trim(), limit = this.partyLimit(n); if (!limit) return null;
    const total = this.num(this.invTotal), mode = this.invPayMode, paid = mode === 'full' ? total : mode === 'credit' ? 0 : this.num(f.Paid);
    let bal = this.partyBalance(n);
    if (f.ID) { const old = this.invoices.find(i => i.ID === f.ID); if (old) bal -= old.Total - old.Paid; }
    const after = this.round(bal + total - paid);
    return after > limit + 0.5 ? { lvl: 'err', ack: true, t: n + ' هيبقى عليه ' + this.fmt(after) + ' ج، وده فوق حد الائتمان بتاعه (' + this.fmt(limit) + ' ج)' } : null;
  },

  /* ---------- تذكير العميل على واتساب ---------- */
  waReminder(name) {
    const bal = this.partyBalance(name); if (bal <= 0.5) return this.notify('مفيش فلوس على ' + name, 'error');
    const ag = (this.aging || []).find(r => r.name === name), old = ag ? this.round(ag.b[1] + ag.b[2] + ag.b[3]) : 0;
    const last = this.invoices.filter(i => String(i.Party).trim() === name && i.Type === 'بيع' && !i.Return_Of).sort(this.byDateDesc)[0];
    const pend = (this.data.Cheques || []).filter(c => c.Status === 'معلق' && c.Direction !== 'صادر' && String(c.Party).trim() === name);
    const text = ['السلام عليكم ' + name + '،', 'حسابكم عند ' + this.shopName + ' لحد ' + this.today() + ':', 'عليكم ' + this.fmt(bal) + ' ج',
      old > 0.5 ? 'منهم ' + this.fmt(old) + ' ج من أكتر من 30 يوم' : '',
      last ? 'آخر فاتورة: ' + this.dateKey(last.Date) + ' بـ ' + this.fmt(last.Total) + ' ج' : '',
      pend.length ? 'وعندنا منكم ' + pend.length + ' شيك بـ ' + this.fmt(pend.reduce((s, c) => s + this.num(c.Amount), 0)) + ' ج لسه ما اتصرفش' : '',
      '', 'برجاء السداد، وشكراً لتعاملكم معنا 🙏'].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
    this.waOpen(this.partyPhone(name), text);
  },

  /* ---------- تنبيهات الفلوس ---------- */
  get moneyAlerts() {
    const A = [], soon = (this.data.Cheques || []).filter(c => c.Status === 'معلق' && this.chequeDays(c) <= 3);
    const late = soon.filter(c => this.chequeDays(c) < 0);
    if (late.length) A.push({ k: 'chqlate', lvl: 'bad', icon: 'fa-money-check', t: late.length + ' شيك متأخر لسه ما اتصرفش', s: late.slice(0, 3).map(c => c.Party + ' ' + this.fmt(c.Amount)).join(' · '), go: () => { this.sec.show = false; this.openCheques('late'); } });
    if (soon.length > late.length) { const s = soon.filter(c => this.chequeDays(c) >= 0); A.push({ k: 'chqsoon', lvl: 'warn', icon: 'fa-money-check', t: s.length + ' شيك مستحق خلال 3 أيام', s: s.slice(0, 3).map(c => c.Party + ' ' + this.fmt(c.Amount) + ' (' + this.chequeDueText(c) + ')').join(' · '), go: () => { this.sec.show = false; this.openCheques('pending'); } }); }
    const ol = this.overLimit;
    if (ol.length) A.push({ k: 'limit', lvl: 'warn', icon: 'fa-hand', t: ol.length + ' عميل عدّى حد الائتمان', s: ol.slice(0, 3).map(x => x.name + ' ' + this.fmt(x.bal) + '/' + this.fmt(x.limit)).join(' · '), go: () => { this.sec.show = false; this.openRep('aging', { flt: { lim: true } }); } });
    const old = (this.aging || []).filter(r => r.b[3] > 0.5);
    if (old.length) A.push({ k: 'aged', lvl: 'warn', icon: 'fa-hourglass-end', t: old.length + ' عميل عليه فلوس من أكتر من 90 يوم', s: old.slice(0, 3).map(r => r.name + ' ' + this.fmt(r.b[3])).join(' · '), go: () => { this.sec.show = false; this.openRep('aging', { flt: { d90: true } }); } });
    return A;
  }
}));
