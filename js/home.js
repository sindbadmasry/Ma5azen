window.KhordaParts.push(() => ({
    /* ---------- الرئيسية: اللي بيسجّل يشوف شغل النهارده وآخر اللي سجله ---------- */
    get homeActs() {
      if (!this.canWrite) return [];
      return [
        { label: 'شراء', sub: 'عربية على الميزان', icon: 'fa-solid fa-truck-ramp-box', cls: 'k-g', run: () => this.openTxModal('شراء') },
        { label: 'بيع', sub: 'فاتورة عميل', icon: 'fa-solid fa-file-invoice-dollar', cls: 'k-b', run: () => this.openTxModal('بيع') },
        { label: 'مصروف', sub: 'نقل، لودر، كهربا', icon: 'fa-solid fa-receipt', cls: 'k-a', run: () => this.openExpenseModal() },
        { label: 'سلفة عامل', sub: this.isAdmin ? 'سلفة، حافز، خصم' : 'سلفة لعامل', icon: 'fa-solid fa-helmet-safety', cls: 'k-r', run: () => this.openWtxModal(null, 'سلفة') }
      ];
    },
    /* أرقام النهارده (في كل المخازن اللي المستخدم شايفها) */
    get homeToday() {
      const d = this.today();
      return memo('homeToday:' + d, this.data, () => {
        const day = v => this.dateKey(v) === d, o = { buy: 0, buyN: 0, buyKg: 0, sell: 0, sellN: 0, sellKg: 0, exp: 0, expN: 0, pay: 0, payN: 0 };
        this.invoices.forEach(i => {
          if (!day(i.Date)) return;
          const kg = i.lines.reduce((s, l) => s + (this.isKgMat(this.materialById(l.Material_ID)) ? this.num(l.Qty) : 0), 0);
          if (i.Type === 'شراء') { o.buy += i.Total; if (!i.Return_Of) o.buyN++; o.buyKg += kg; } else if (i.Type === 'بيع') { o.sell += i.Total; if (!i.Return_Of) o.sellN++; o.sellKg += kg; }
        });
        (this.data.Expenses || []).forEach(e => { if (day(e.Date)) { o.exp += this.num(e.Amount); o.expN++; } });
        (this.data.Payments || []).forEach(p => { if (day(p.Date)) { o.pay++; } });
        return o;
      });
    },
    homeTons(kg) { return kg ? this.qfmt(kg / 1000) + ' طن' : ''; },
    /* آخر اللي سجّله المستخدم نفسه (وفوقها اللي لسه مستني النت) */
    get homeRecent() {
      const me = String(this.user.username || '');
      const list = memo('homeRecent:' + me, this.data, () => {
        const out = [], mine = r => String(r.User || '') === me;
        this.invoices.forEach(i => { if (mine(i)) out.push({ k: 'inv' + i.ID, date: i.Date, t: (i.Return_Of ? 'مرتجع ' : '') + i.Type + ' · ' + (i.Party || '-'), s: this.invSummary(i), amt: i.Total, zero: i.Total <= 0 && i.lines.some(l => !this.num(l.Unit_Price)), ref: { type: 'inv', rec: i }, cls: i.Type === 'شراء' ? 'k-g' : 'k-b' }); });
        (this.data.Payments || []).forEach(p => { if (mine(p)) out.push({ k: 'pay' + p.ID, date: p.Date, t: 'سند ' + p.Type + ' · ' + p.Party, s: p.Notes || '', amt: this.num(p.Amount), ref: { type: 'pay', rec: p }, cls: p.Type === 'قبض' ? 'k-g' : 'k-r' }); });
        (this.data.Expenses || []).forEach(e => { if (mine(e) && !e.Ref_ID) out.push({ k: 'exp' + e.ID, date: e.Date, t: 'مصروف · ' + (e.Category || e.Description || ''), s: e.Category ? (e.Description || '') : '', amt: this.num(e.Amount), ref: { type: 'exp', rec: e }, cls: 'k-a' }); });
        (this.data.WorkerTx || []).forEach(w => { if (mine(w)) out.push({ k: 'wtx' + w.ID, date: w.Date, t: w.Type + ' · ' + this.workerName(w.Worker_ID), s: w.Notes || '', amt: this.num(w.Amount), ref: { type: 'wtx', rec: w }, cls: 'k-r' }); });
        (this.data.StockMoves || []).forEach(m => { if (mine(m)) out.push({ k: 'mv' + m.ID, date: m.Date, t: m.Type + ' · ' + m.Material_Name, s: this.qtyT(m.Qty_Sent || m.Waste_Qty || m.Qty_Received, this.unitOf(m.Material_ID)), amt: null, ref: { type: 'move', rec: m }, cls: 'k-v' }); });
        return out.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);
      });
      const q = (this.queue || []).slice(-4).reverse().map((x, i) => ({ k: 'q' + i + x.ref, wait: true, t: x.label || x.action, s: 'على الجهاز — هيتبعت أول ما النت يرجع', date: x.at }));
      return q.concat(list).slice(0, 8);
    },
    homeOpen(r) {
      if (r.wait) { this.queueModal = true; return; }
      if (this.isAdmin) return this.openEdit(r.ref);
      if (r.ref.type === 'inv') { const i = r.ref.rec; this.setAll(); this.txFilter = i.Type; this.txSearch = i.Party; this.openRow = i.ID; return this.go('moves'); }
      this.notify('التعديل للمدير بس — قوله لو فيها غلط', 'error');
    },
    homeWhen(v) {
      const k = this.dateKey(v);
      if (!k) return '';
      const d = new Date(v), t = isNaN(d) || (d.getHours() === 0 && d.getMinutes() === 0) ? '' : ((d.getHours() % 12) || 12) + ':' + this.pad(d.getMinutes()) + (d.getHours() < 12 ? ' ص' : ' م');
      return k === this.today() ? (t || 'النهارده') : (this.relDay(k) + (t ? ' · ' + t : ''));
    },
    get syncState() {
      if (!this.online) return { cls: 'off', text: this.queue.length ? this.queue.length + ' مستنيين النت' : 'مفيش نت — اللي هتسجله هيتحفظ على الجهاز' };
      if (this.queue.length) return { cls: 'wait', text: this.queue.length + ' بيتبعتوا دلوقتي' };
      if (this.failedQueue.length) return { cls: 'bad', text: this.failedQueue.length + ' اترفضوا — افتح وشوف' };
      return { cls: 'ok', text: this.isOffline ? 'محفوظ على الجهاز' : 'كله اتبعت' };
    }
}));
