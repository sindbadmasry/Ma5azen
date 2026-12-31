/* التسعير الذكي (المدير والمراقب يشوفوا، والمدير بس يطبّق): سعر بيع مقترح لكل صنف = (التكلفة المتوسطة + نصيبه من المصروفات) + هامش ثابت */
window.KhordaParts.push(() => ({
  /* edits: أسعار المدير كتبها ولسه ما اتطبقتش، why: الصنف المفتوح «ليه السعر ده؟» */
  pricing: { show: false, edits: {}, why: '' }, prSet: { show: false },
  get pricingCfg() {
    let c = {};
    try { c = JSON.parse(this.setting('Pricing', '{}')) || {}; } catch (e) {}
    const margin = Number(c.margin);
    return { margin: isFinite(margin) && c.margin !== '' && c.margin !== null && c.margin !== undefined ? margin : 15, days: [30, 90, 180, 365].includes(Number(c.days)) ? Number(c.days) : 90, load: c.load !== false };
  },
  pricingSet(k, v) {
    if (!this.isAdmin) return;
    if (k === 'margin') { v = this.num(v); if (v < 0 || v > 500) return this.notify('الهامش لازم يكون بين 0 و 500%', 'error'); }
    this.revPut('Pricing', JSON.stringify(Object.assign({}, this.pricingCfg, { [k]: v })));
    this.vwTick();
  },
  openPricing() {
    if (!this.seeAll) return;
    this.pricing = { show: false, edits: {}, why: '' };
    this.openRep('pricing');
  },
  pricingAsk(id) { this.pricing.why = id; this.pricing.show = true; },
  pricingBack() { this.pricing.why = ''; this.pricing.show = false; },
  /* نسبة المصروفات على تكلفة البضاعة المباعة في الفترة: كل 100 جنيه بضاعة بنبيعها بتشيل كام جنيه مصروفات */
  get pricingLoad() {
    const cfg = this.pricingCfg;
    return memo('pricingLoad:' + cfg.days, this.data, () => {
      const d = new Date(this.today() + 'T12:00:00'); d.setDate(d.getDate() - cfg.days + 1);
      const from = this.dateKey(d), to = this.today();
      const s = this.profitStats(from, to, '');
      const cogs = s.sellTotal - s.grossProfit;
      const parts = [['مصروفات', s.expenses], ['رواتب وحوافز', s.salaries], ['هالك', s.wasteLoss], ['إهلاك أصول', s.depreciation]].map(([n, v]) => ({ n, v: this.round(v) })).filter(p => p.v);
      const opex = parts.reduce((a, p) => a + p.v, 0);
      return { from, to, days: cfg.days, cogs: this.round(cogs), sales: this.round(s.sellTotal), opex: this.round(opex), parts, rate: cogs > 0 && opex > 0 ? opex / cogs : 0 };
    });
  },
  pricingNice(v, k) {
    if (!(v > 0)) return 0;
    const step = k === 1000 ? (v < 5000 ? 10 : v < 50000 ? 50 : 100) : v < 10 ? 0.25 : v < 50 ? 0.5 : v < 500 ? 1 : v < 5000 ? 5 : 10;
    return this.round(Math.ceil(v / step - 1e-9) * step);
  },
  get pricingAll() {
    const cfg = this.pricingCfg, load = this.pricingLoad;
    return memo('pricingAll:' + JSON.stringify(cfg), this.data, () => {
      const sales = {};
      this.transactions.forEach(t => {
        if (t.Type === 'شراء' || t.Return_Of) return;
        const r = sales[t.Material_ID] || (sales[t.Material_ID] = { qty: 0, total: 0, cost: 0, n: 0, loss: 0, lossAmt: 0 });
        if (this.dateKey(t.Date) < load.from) return;
        const total = this.num(t.Total), cost = this.num(t.Cost_Total);
        r.qty += this.num(t.Qty); r.total += total; r.cost += cost; r.n++;
        if (cost > 0 && total < cost - 0.01) { r.loss++; r.lossAmt += cost - total; }
      });
      return this.sortedMaterials.map(m => {
        // الأصناف اللي بالكيلو: كل الأسعار هنا للطن (k = 1000)
        const k = this.isKgMat(m) ? 1000 : 1, avg = this.num(m.Avg_Cost) * k, buy = this.num(m.Buy_Price) * k;
        const cost = avg || buy, src = avg ? 'avg' : buy ? 'buy' : '';
        const extra = cfg.load ? cost * load.rate : 0, full = cost + extra;
        const target = full * (1 + cfg.margin / 100), sug = this.pricingNice(target, k);
        const cur = this.rnd(this.num(m.Sell_Price) * k, 4), s = sales[m.ID] || { qty: 0, total: 0, cost: 0, n: 0, loss: 0, lossAmt: 0 };
        let st = 'ok';
        if (!cost) st = 'none';
        else if (!cur) st = 'noprice';
        else if (cur < cost - 1e-9) st = 'loss';
        else if (cur < full - 1e-9) st = 'thin';
        else if (cur < sug - 1e-9) st = 'low';
        else if (cur > sug * 1.25) st = 'high';
        return {
          id: m.ID, name: m.Name, unit: m.Unit || '', k, pu: k === 1000 ? 'طن' : (m.Unit || ''), stock: this.num(m.Stock), mix: m.For_Sorting === 'نعم', packs: this.shownPacks(m),
          cost: this.round(cost, 4), src, buy, extra: this.round(extra, 4), full: this.round(full, 4), target: this.round(target, 4), sug, cur, st,
          markup: cur && full ? (cur / full - 1) * 100 : null,
          sold: { qty: this.round(s.qty), n: s.n, avg: s.qty ? this.round(s.total / s.qty * k, 2) : 0, loss: s.loss, lossAmt: this.round(s.lossAmt) }
        };
      });
    });
  },
  pricingNeed(r) { return ['noprice', 'loss', 'thin', 'low'].includes(r.st); },
  get pricingCounts() {
    const a = this.pricingAll;
    return { need: a.filter(r => this.pricingNeed(r)).length, loss: a.filter(r => r.st === 'loss' || r.st === 'thin').length, high: a.filter(r => r.st === 'high').length, all: a.length };
  },
  printPricing(rows) {
    const R = rows || this.pricingAll, c = this.pricingCfg, d = v => v ? this.round(v, 2) : '—', on = rows && this.vw ? Object.keys(this.vw.flt).filter(k => this.vw.flt[k]) : [];
    this.printHtml('التسعير الذكي', this.docHtml({
      title: 'التسعير الذكي', no: (on.length === 1 && { need: 'محتاج تعديل', loss: 'بيخسر', high: 'أعلى من المقترح' }[on[0]]) || '', flt: on.length === 1, info: [['التاريخ', this.today()], ['الهامش', c.margin + '%'], ['المصروفات على التكلفة', c.load ? '+' + this.fmt(this.round(this.pricingLoad.rate * 100, 1)) + '%' : 'لأ'], ['عدد الأصناف', R.length]],
      tables: [{ none: 'لا توجد أصناف', head: ['الصنف', 'السعر لكل', 'الرصيد', 'التكلفة', 'الحالي', 'الربح', 'المقترح', 'الموقف'], cls: ['r', 'r', 'n', 'n', 'n', 'n', 'n', 'r'],
        rows: R.map(r => [r.name, r.pu, this.qtyT(r.stock, r.unit), d(r.full), d(r.cur), r.markup === null ? '—' : this.fmt(this.round(r.markup, 1)) + '%', d(this.pricingNew(r)), this.pricingStLabel(r.st)]) }],
      notes: ['السعر المقترح = التكلفة المتوسطة' + (c.load ? ' + نصيبها من المصروفات' : '') + ' + الهامش.']
    }));
  },
  pricingStLabel(st) { return { none: 'مفيش تكلفة', noprice: 'مفيش سعر بيع', loss: 'بيتباع بخسارة', thin: 'مش مغطي المصروفات', low: 'أقل من المستهدف', high: 'أعلى من المقترح', ok: 'مظبوط' }[st]; },
  pricingNew(r) { const e = this.pricing.edits[r.id]; return e === undefined || e === '' ? r.sug : this.num(e); },
  async pricingApply(list) {
    if (!this.isAdmin) return;
    const items = list.map(r => ({ r, v: this.pricingNew(r), m: this.materialById(r.id) })).filter(x => x.m && x.v > 0 && Math.abs(x.v - x.r.cur) > 1e-9)
      .map(x => ({ Material_ID: x.r.id, Buy_Price: x.m.Buy_Price, Sell_Price: this.rnd(x.v / (x.r.k || 1), 6), scalePacks: true }));
    if (!items.length) return this.notify('مفيش أسعار هتتغير', 'error');
    if (await this.run('savePrices', { items }, items.length === 1 ? 'تم تعديل سعر ' + list[0].name : 'تم تعديل أسعار ' + items.length + ' صنف')) {
      items.forEach(i => { delete this.pricing.edits[i.Material_ID]; });
      if (this.pricing.why && items.some(i => String(i.Material_ID) === String(this.pricing.why))) this.pricingBack();
      this.vwTick();
    }
  },
  pricingApplyOne(r) {
    const v = this.pricingNew(r);
    if (!(v > 0)) return this.notify('اكتب السعر الجديد', 'error');
    if (Math.abs(v - r.cur) < 1e-9) return this.notify('السعر المقترح هو نفس السعر الحالي', 'error');
    const msg = 'سعر بيع ' + r.name + ': ' + this.fmt(r.cur) + ' ← ' + this.fmt(v) + ' ج / ' + r.pu + (r.packs.length ? ' — وأسعار العبوات هتتعدل بنفس النسبة' : '');
    this.confirmAction(msg, () => this.pricingApply([r]), 'أيوه، طبّق');
  },
  pricingApplyNeed() {
    const list = this.pricingAll.filter(r => this.pricingNeed(r) && this.pricingNew(r) > r.cur);
    if (!list.length) return this.notify('كل الأصناف عند المستهدف أو أعلى', 'error');
    this.confirmAction('رفع سعر البيع لـ ' + list.length + ' صنف للسعر المقترح؟ أسعار العبوات هتتعدل بنفس النسبة', () => this.pricingApply(list), 'أيوه، ارفعها');
  },
  /* نسخة آمنة للشاشة: بتفضل ليها شكل حتى بعد ما «ليه؟» تتقفل */
  get pw() {
    return this.pricingWhy || { r: { sug: 0, name: '', cost: 0, src: '', buy: 0, unit: '', k: 1, pu: '', extra: 0, full: 0, target: 0, cur: 0, st: '', sold: { n: 0, qty: 0, avg: 0 } }, cfg: { load: false, margin: 0 }, load: { days: 0, opex: 0, cogs: 0, parts: [], rate: 0 }, buys: [], losses: [], packs: [], newPrice: 0 };
  },
  get pricingWhy() {
    const r = this.pricingAll.find(x => String(x.id) === String(this.pricing.why));
    if (!r) return null;
    const k = r.k || 1;
    const cfg = this.pricingCfg, load = this.pricingLoad;
    const lines = this.transactions.filter(t => String(t.Material_ID) === String(r.id) && !t.Return_Of);
    const buys = lines.filter(t => t.Type === 'شراء').sort(this.byDateDesc).slice(0, 5).map(t => {
      const q = this.num(t.Qty), c = this.num(t.Cost_Total) || this.num(t.Total);
      return { date: t.Date, party: t.Party, qty: q, unit: q ? this.round(c / q * k, 2) : 0, extra: this.round(c - this.num(t.Total)) };
    });
    const losses = lines.filter(t => t.Type !== 'شراء' && this.dateKey(t.Date) >= load.from && this.num(t.Cost_Total) > 0 && this.num(t.Total) < this.num(t.Cost_Total) - 0.01)
      .sort(this.byDateDesc).slice(0, 5).map(t => { const q = this.num(t.Qty); return { date: t.Date, party: t.Party, user: t.User, qty: q, price: q ? this.round(this.num(t.Total) / q * k, 2) : 0, cost: q ? this.round(this.num(t.Cost_Total) / q * k, 2) : 0, loss: this.round(this.num(t.Cost_Total) - this.num(t.Total)) }; });
    const packs = r.packs.filter(p => this.num(p.Sell_Price) && this.num(p.Factor)).map(p => ({ name: p.Name, factor: this.num(p.Factor), price: this.num(p.Sell_Price), per: this.round(this.num(p.Sell_Price) / this.num(p.Factor) * k, 2) }));
    return { r, cfg, load, buys, losses, packs, newPrice: this.pricingNew(r) };
  }
}));
