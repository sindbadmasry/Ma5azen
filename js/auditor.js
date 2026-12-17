/* المراجع الذكي (المدير والمراقب): تقرير بكل الملاحظات على الشغل، ولكل ملاحظة تفاصيل وأرقام ومقترح */
const AUD_CATS = [
  { id: 'money', n: 'الفلوس والخزن', icon: 'fa-vault' },
  { id: 'price', n: 'الأسعار والربح', icon: 'fa-tags' },
  { id: 'stock', n: 'المخزون', icon: 'fa-boxes-stacked' },
  { id: 'debt', n: 'العملاء والموردين', icon: 'fa-users' },
  { id: 'exp', n: 'المصروفات', icon: 'fa-receipt' },
  { id: 'work', n: 'العمال والعهد', icon: 'fa-helmet-safety' },
  { id: 'data', n: 'أخطاء التسجيل', icon: 'fa-bug' }
];
const AUD_LVL = { r: 'مهم', a: 'تحذير', i: 'للعلم' };
window.KhordaParts.push(() => ({
  aud: { show: false, cat: '', open: '' },
  audCats: AUD_CATS,
  audLvl(l) { return AUD_LVL[l] || ''; },
  openAuditor() {
    if (!this.seeAll) return;
    this.plusOpen = false; this.rowMenu = '';
    this.aud = { show: true, cat: '', open: '' };
  },
  audBack(n) { const d = new Date(this.today() + 'T12:00:00'); d.setDate(d.getDate() - n); return this.dateKey(d); },
  audAgo(v) { const k = this.dateKey(v); return k ? Math.max(0, Math.round((new Date(this.today() + 'T12:00:00') - new Date(k + 'T12:00:00')) / 864e5)) : null; },
  audDay(v) { const n = this.audAgo(v); return n === null ? '—' : this.shortDay(v) + (n ? ' (من ' + n + ' يوم)' : ' (النهارده)'); },
  audN(n, one, two, many) { return n === 1 ? one : n === 2 ? two : n + ' ' + (n <= 10 ? many : one.split(' ')[0]); },
  audPct(v) { return this.fmt(Math.round(v * 10) / 10) + '%'; },
  /* أقدم مبلغ لسه ما اتسدّش (الأقدم بيتسدّ الأول) */
  audOldest(rows, debit, credit) {
    let rem = rows.reduce((s, r) => s + this.num(r[credit]), 0);
    for (const r of rows.filter(x => this.num(x[debit]) > 0)) {
      const v = this.num(r[debit]);
      if (rem >= v - 0.01) rem -= v; else return r.opening ? '' : r.date;
    }
    return '';
  },
  get audOverview() {
    return memo('audOverview:' + this.today(), this.data, () => {
      const s = this.profitStats(this.audBack(29), this.today(), '');
      return [
        { l: 'النقدية في الخزن', v: this.totalCash, neg: this.totalCash < 0 },
        { l: 'لينا عند العملاء', v: this.totalReceivable },
        { l: 'علينا للموردين', v: this.totalPayable },
        { l: 'البضاعة بالتكلفة', v: this.stockValue('') },
        { l: 'مبيعات آخر 30 يوم', v: s.sellTotal },
        { l: 'صافي ربح آخر 30 يوم', v: s.netProfit, neg: s.netProfit < 0, note: s.sellTotal ? 'هامش مجمل ' + this.audPct(s.grossProfit / s.sellTotal * 100) : '' }
      ].map(k => Object.assign(k, { v: this.round(k.v) }));
    });
  },
  get audAll() {
    return memo('audAll:' + this.today() + ':' + JSON.stringify(this.pricingCfg), this.data, () => {
      const out = [], add = o => out.push(Object.assign({ tables: [], why: [], acts: [] }, o));
      const T = this.today(), f30 = this.audBack(29), f60 = this.audBack(59), e30 = this.audBack(30), f90 = this.audBack(89);
      const fm = v => this.fmt(this.round(v)), dk = v => this.dateKey(v), d = this.data;
      const sales = this.transactions.filter(t => t.Type !== 'شراء');
      const lastSale = {};
      sales.forEach(t => { const k = dk(t.Date); if (!lastSale[t.Material_ID] || k > lastSale[t.Material_ID]) lastSale[t.Material_ID] = k; });
      const sold30 = {};
      sales.filter(t => dk(t.Date) >= f30).forEach(t => { sold30[t.Material_ID] = (sold30[t.Material_ID] || 0) + this.num(t.Qty); });
      const A = this.profitStats(f30, T, ''), B = this.profitStats(f60, e30, '');
      // المقارنة بالـ30 يوم اللي قبلها بس لو الشركة كانت بتسجّل من أولها
      const first = [this.transactions, d.Expenses || []].reduce((m, L) => L.reduce((x, r) => { const k = dk(r.Date); return k && (!x || k < x) ? k : x; }, m), '');
      const hasPrev = !!first && first <= f60;

      /* ========== الأسعار والربح ========== */
      const under = this.pricingAll.filter(r => r.st === 'loss' || r.st === 'thin');
      if (under.length) {
        const loss = under.filter(r => r.st === 'loss').length;
        add({ key: 'p-under', cat: 'price', lvl: loss ? 'r' : 'a', icon: 'fa-tag', t: this.audN(under.length, 'صنف واحد', 'صنفين', 'أصناف') + ' سعر بيعه تحت التكلفة',
          s: under.slice(0, 3).map(r => r.name).join('، ') + (under.length > 3 ? ' و' + (under.length - 3) + ' كمان' : ''),
          why: ['سعر البيع المسجّل للصنف هو اللي بيتملي في الفاتورة تلقائي. لو التكلفة زادت والسعر ما اتحدّثش، كل بيعة بتطلع بخسارة من غير ما حد ياخد باله.',
            (loss ? loss + ' صنف سعره أقل من تكلفة الشراء نفسها' : '') + (loss && under.length - loss ? '، و' : '') + (under.length - loss ? (under.length - loss) + ' صنف بيغطي تكلفة البضاعة بس من غير نصيبه من المصروفات' : '') + '.'],
          tables: [{ h: ['الصنف', 'التكلفة الكاملة', 'سعر البيع', 'الفرق', 'المقترح'], rows: under.map(r => [r.name, fm(r.full), fm(r.cur), fm(r.cur - r.full), fm(r.sug)]), neg: 3 }],
          tip: 'افتح التسعير الذكي وراجع السعر المقترح لكل صنف وطبّقه.', acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }] });
      }
      const buyOver = this.materials.filter(m => this.num(m.Sell_Price) > 0 && this.num(m.Buy_Price) > this.num(m.Sell_Price) + 1e-9);
      if (buyOver.length) add({ key: 'p-lastbuy', cat: 'price', lvl: 'r', icon: 'fa-arrow-trend-up', t: 'آخر شراء لـ' + this.audN(buyOver.length, 'صنف واحد', 'صنفين', 'أصناف') + ' أغلى من سعر البيع',
        s: buyOver.slice(0, 3).map(m => m.Name).join('، '),
        why: ['الصنف اتشرى آخر مرة بسعر أعلى من سعر البيع المسجّل. حتى لو التكلفة المتوسطة لسه أقل، البضاعة الجديدة دي هتتباع بخسارة لما القديمة تخلص.'],
        tables: [{ h: ['الصنف', 'آخر سعر شراء', 'سعر البيع', 'الفرق'], rows: buyOver.map(m => [m.Name, fm(m.Buy_Price), fm(m.Sell_Price), fm(this.num(m.Sell_Price) - this.num(m.Buy_Price))]), neg: 3 }],
        tip: 'ارفع سعر البيع قبل ما تبيع من الشحنة الجديدة، أو راجع سعر الشراء مع المورد.', acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }] });
      const lossLines = sales.filter(t => dk(t.Date) >= f90 && this.num(t.Cost_Total) > 0 && this.num(t.Total) < this.num(t.Cost_Total) - 0.01)
        .map(t => ({ t, loss: this.num(t.Cost_Total) - this.num(t.Total) }));
      const lossAmt = lossLines.reduce((s, x) => s + x.loss, 0);
      if (lossAmt >= 1) {
        const by = (f) => { const m = {}; lossLines.forEach(x => { const k = f(x.t) || '—'; m[k] = (m[k] || 0) + x.loss; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
        const byMat = by(t => t.Material_Name), byUser = by(t => t.User);
        const last = lossLines.map(x => x.t).sort(this.byDateDesc)[0];
        const inv = this.invoices.find(i => i.ID === (last.Invoice_ID || last.ID));
        add({ key: 'p-losslines', cat: 'price', lvl: lossAmt >= 1000 ? 'r' : 'a', icon: 'fa-arrow-trend-down', t: 'بيع تحت التكلفة: خسارة ' + fm(lossAmt) + ' ج في آخر 90 يوم',
          s: lossLines.length + ' سطر بيع · أكتر صنف ' + byMat[0][0],
          why: ['كل سطر بيع بيتسجل معاه تكلفته وقت البيع (التكلفة المتوسطة للصنف). السطور دي اتباعت بأقل من تكلفتها.',
            'السبب غالباً واحد من اتنين: سعر البيع المسجّل قديم وما اتحدّثش بعد ما التكلفة زادت، أو البيّاع نزّل السعر بإيده في الفاتورة.',
            'حسب البيّاع: ' + byUser.map(([u, v]) => u + ' ' + fm(v) + ' ج').join('، ') + '.'],
          tables: [{ title: 'حسب الصنف', h: ['الصنف', 'الخسارة'], rows: byMat.map(([n, v]) => [n, fm(v)]), neg: 1 },
            { title: 'أكبر السطور', h: ['التاريخ', 'الصنف', 'العميل', 'البيّاع', 'اتباع بـ', 'التكلفة', 'الخسارة'], neg: 6,
              rows: lossLines.sort((a, b) => b.loss - a.loss).slice(0, 15).map(({ t, loss }) => { const q = this.num(t.Qty) || 1; return [this.shortDay(t.Date), t.Material_Name, t.Party, t.User || '', fm(this.num(t.Total) / q), fm(this.num(t.Cost_Total) / q), fm(loss)]; }) }],
          tip: 'حدّث أسعار البيع من التسعير الذكي، واتكلم مع البيّاع اللي عنده أكبر خسارة.',
          acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }].concat(inv ? [{ label: 'آخر فاتورة', icon: 'fa-file-invoice', edit: true, run: () => this.openEdit({ type: 'inv', rec: inv }) }] : []) });
      }
      if (hasPrev && A.sellTotal > 0 && B.sellTotal > 0) {
        const ma = A.grossProfit / A.sellTotal * 100, mb = B.grossProfit / B.sellTotal * 100;
        if (mb - ma >= 3) {
          const per = (from, to) => { const m = {}; sales.filter(t => dk(t.Date) >= from && dk(t.Date) <= to).forEach(t => { const r = m[t.Material_ID] || (m[t.Material_ID] = { n: t.Material_Name, s: 0, c: 0 }); r.s += this.num(t.Total); r.c += this.num(t.Cost_Total); }); return m; };
          const pa = per(f30, T), pb = per(f60, e30);
          const drops = Object.keys(pa).filter(k => pb[k] && pa[k].s && pb[k].s).map(k => ({ n: pa[k].n, a: (pa[k].s - pa[k].c) / pa[k].s * 100, b: (pb[k].s - pb[k].c) / pb[k].s * 100 })).filter(x => x.b - x.a >= 1).sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, 8);
          add({ key: 'p-margin', cat: 'price', lvl: 'a', icon: 'fa-chart-line', t: 'هامش الربح نزل من ' + this.audPct(mb) + ' لـ ' + this.audPct(ma),
            s: 'آخر 30 يوم مقارنة بالـ30 يوم اللي قبلها',
            why: ['الهامش = (المبيعات − تكلفة البضاعة المباعة) ÷ المبيعات. نزوله معناه إن التكلفة بتزيد أسرع من الأسعار، أو إنك بتبيع أكتر من الأصناف الأقل ربح.'],
            tables: [{ h: ['الفترة', 'المبيعات', 'تكلفة البضاعة', 'مجمل الربح', 'الهامش'], rows: [['الـ30 يوم اللي قبلها', fm(B.sellTotal), fm(B.sellTotal - B.grossProfit), fm(B.grossProfit), this.audPct(mb)], ['آخر 30 يوم', fm(A.sellTotal), fm(A.sellTotal - A.grossProfit), fm(A.grossProfit), this.audPct(ma)]] }]
              .concat(drops.length ? [{ title: 'أصناف هامشها نزل', h: ['الصنف', 'قبل', 'دلوقتي'], rows: drops.map(x => [x.n, this.audPct(x.b), this.audPct(x.a)]) }] : []),
            tip: 'راجع أسعار الأصناف اللي هامشها نزل، وقارن آخر أسعار شراء بالأسعار القديمة.', acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }] });
        }
      }
      if (A.sellTotal > 0 && A.netProfit < 0) {
        const parts = [['مجمل ربح المبيعات', A.grossProfit], ['ربح الفرز', A.sortGain], ['ربح بضاعة الشركاء', A.partnerGoods], ['المصروفات', -A.expenses], ['الرواتب', -A.salaries], ['الهالك', -A.wasteLoss], ['فروق جرد الخزن', A.cashDiff], ['الشطب والخصومات', A.writeOffs], ['إهلاك الأصول', -A.depreciation], ['مكسب/خسارة بيع أصول', A.assetGain]].filter(([, v]) => Math.abs(v) >= 0.5);
        add({ key: 'p-net', cat: 'price', lvl: 'r', icon: 'fa-scale-unbalanced-flip', t: 'خسارة صافية ' + fm(-A.netProfit) + ' ج في آخر 30 يوم',
          s: 'المصروفات والتكاليف أكبر من ربح المبيعات',
          why: ['صافي الربح = ربح المبيعات + أي مكاسب − المصروفات والرواتب والهالك والإهلاك. الأرقام تحت بتوضح مين اللي ساحب الربح.'],
          tables: [{ h: ['البند', 'المبلغ'], rows: parts.map(([n, v]) => [n, fm(v)]).concat([['صافي الربح', fm(A.netProfit)]]), neg: 1 }],
          tip: 'ابدأ بأكبر بند بالسالب: لو المصروفات، شوف ملاحظات المصروفات؛ لو ربح المبيعات قليل، راجع الأسعار.', acts: [{ label: 'التقارير', icon: 'fa-chart-pie', run: () => { this.aud.show = false; this.go('reports'); } }] });
      }
      const noPrice = this.materials.filter(m => this.num(m.Stock) > 0 && !this.num(m.Sell_Price));
      if (noPrice.length) add({ key: 'p-noprice', cat: 'price', lvl: 'a', icon: 'fa-circle-question', t: this.audN(noPrice.length, 'صنف واحد', 'صنفين', 'أصناف') + ' في المخزن من غير سعر بيع',
        s: noPrice.slice(0, 3).map(m => m.Name).join('، '),
        why: ['لما الصنف مالوش سعر بيع، الفاتورة بتفتح والسعر فاضي والبيّاع بيكتبه من دماغه، وده أكتر مكان بيحصل فيه بيع تحت التكلفة.'],
        tables: [{ h: ['الصنف', 'الرصيد', 'التكلفة المتوسطة'], rows: noPrice.map(m => [m.Name, fm(m.Stock) + ' ' + (m.Unit || ''), fm(this.matAvg(m.ID))]) }],
        tip: 'حط سعر بيع لكل صنف، والتسعير الذكي بيقترحلك سعر من التكلفة.', acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }] });

      /* ========== المخزون ========== */
      const stockVal = this.stockValue('');
      const dead = this.materials.map(m => {
        const q = this.num(m.Stock), v = q * this.matAvg(m.ID), ls = lastSale[m.ID];
        const firstIn = this.transactions.filter(t => t.Type === 'شراء' && String(t.Material_ID) === String(m.ID)).map(t => dk(t.Date)).sort()[0] || dk(m.Created_At);
        const since = ls || firstIn;
        return { m, q, v, ls, days: since ? this.audAgo(since) : null };
      }).filter(x => x.q > 0 && x.v >= 1 && x.days !== null && x.days >= 60).sort((a, b) => b.v - a.v);
      if (dead.length) {
        const dv = dead.reduce((s, x) => s + x.v, 0);
        add({ key: 's-dead', cat: 'stock', lvl: stockVal && dv / stockVal >= 0.15 ? 'a' : 'i', icon: 'fa-hourglass-half', t: 'بضاعة واقفة بقيمة ' + fm(dv) + ' ج',
          s: this.audN(dead.length, 'صنف واحد', 'صنفين', 'أصناف') + ' ماتباعش منه حاجة من 60 يوم أو أكتر' + (stockVal ? ' · ' + this.audPct(dv / stockVal * 100) + ' من قيمة المخزن' : ''),
          why: ['البضاعة اللي مابتتحركش فلوس محبوسة: مش بتجيب ربح، وبتاخد مكان، وممكن قيمتها تقل.'],
          tables: [{ h: ['الصنف', 'الرصيد', 'القيمة', 'آخر بيع'], rows: dead.map(x => [x.m.Name, fm(x.q) + ' ' + (x.m.Unit || ''), fm(x.v), x.ls ? this.audDay(x.ls) : 'ماتباعش (' + x.days + ' يوم)']) }],
          tip: 'وقّف شرا الأصناف دي، وفكّر تبيعها بسعر أقل شوية عشان تفك الفلوس.', acts: [{ label: 'المخازن', icon: 'fa-warehouse', run: () => { this.aud.show = false; this.stockWh = ''; this.go('stock'); } }] });
      }
      const low = this.materials.filter(m => this.num(m.Min_Stock) > 0 && this.num(m.Stock) <= this.num(m.Min_Stock));
      if (low.length) add({ key: 's-low', cat: 'stock', lvl: 'a', icon: 'fa-battery-quarter', t: this.audN(low.length, 'صنف واحد', 'صنفين', 'أصناف') + ' وصل للحد الأدنى',
        s: low.slice(0, 3).map(m => m.Name).join('، '),
        why: ['الرصيد بقى أقل من أو قد الحد الأدنى اللي محدده للصنف.'],
        tables: [{ h: ['الصنف', 'الرصيد', 'الحد الأدنى', 'بيع يومي'], rows: low.map(m => [m.Name, fm(m.Stock), fm(m.Min_Stock), fm((sold30[m.ID] || 0) / 30)]) }],
        tip: 'اطلب من الموردين قبل ما الصنف يخلص.', acts: [{ label: 'المخازن', icon: 'fa-warehouse', run: () => { this.aud.show = false; this.stockWh = ''; this.go('stock'); } }] });
      const cover = this.materials.filter(m => sold30[m.ID] > 0 && !low.includes(m)).map(m => ({ m, daily: sold30[m.ID] / 30, q: Math.max(this.num(m.Stock), 0) })).map(x => Object.assign(x, { days: x.q / x.daily })).filter(x => x.days < 7).sort((a, b) => a.days - b.days);
      if (cover.length) add({ key: 's-cover', cat: 'stock', lvl: cover.some(x => x.days < 2) ? 'a' : 'i', icon: 'fa-hourglass-end', t: this.audN(cover.length, 'صنف واحد', 'صنفين', 'أصناف') + ' هيخلص خلال أسبوع',
        s: 'حسب متوسط البيع في آخر 30 يوم',
        why: ['يكفي كام يوم = الرصيد ÷ متوسط البيع اليومي في آخر 30 يوم.'],
        tables: [{ h: ['الصنف', 'الرصيد', 'بيع يومي', 'يكفي'], rows: cover.map(x => [x.m.Name, fm(x.q), fm(x.daily), x.days < 1 ? 'أقل من يوم' : Math.floor(x.days) + ' يوم']) }],
        tip: 'جهّز الشرا من دلوقتي عشان ماتقفش البيع.', acts: [] });
      const waste = {};
      (d.StockMoves || []).filter(m => dk(m.Date) >= f90 && this.num(m.Waste_Qty) > 0).forEach(m => { const r = waste[m.Material_ID] || (waste[m.Material_ID] = { n: m.Material_Name, q: 0, v: 0, buy: 0 }); r.q += this.num(m.Waste_Qty); r.v += this.num(m.Cost_Value); });
      this.transactions.filter(t => t.Type === 'شراء' && dk(t.Date) >= f90 && waste[t.Material_ID]).forEach(t => { waste[t.Material_ID].buy += this.num(t.Qty); });
      const wl = Object.values(waste).filter(r => r.buy > 0 ? r.q / r.buy >= 0.03 : r.v > 0).sort((a, b) => b.v - a.v);
      if (wl.length) add({ key: 's-waste', cat: 'stock', lvl: wl.some(r => r.buy && r.q / r.buy >= 0.08) ? 'a' : 'i', icon: 'fa-recycle', t: 'هالك عالي في ' + this.audN(wl.length, 'صنف واحد', 'صنفين', 'أصناف'),
        s: 'خسارة ' + fm(wl.reduce((s, r) => s + r.v, 0)) + ' ج في آخر 90 يوم',
        why: ['نسبة الهالك = كمية الهالك ÷ الكمية اللي اتشرت في نفس الفترة. أكتر من 3% محتاج تشوف سببه.'],
        tables: [{ h: ['الصنف', 'اتشرى', 'هالك', 'النسبة', 'القيمة'], rows: wl.map(r => [r.n, fm(r.buy), fm(r.q), r.buy ? this.audPct(r.q / r.buy * 100) : '—', fm(r.v)]) }],
        tip: 'راجع التخزين والنقل والوزن عند الاستلام للأصناف دي.', acts: [] });

      /* ========== العملاء والموردين ========== */
      const parties = this.allParties;
      const aged = parties.filter(p => p.balance > 1).map(p => { const rows = this.partyRows(p.Name), old = this.audOldest(rows, 'a', 'b'), pay = rows.filter(r => r.ref && r.ref.type === 'pay' && this.num(r.b) > 0).map(r => r.date).sort((a, b) => new Date(b) - new Date(a))[0]; return { p, old, days: old ? this.audAgo(old) : null, pay }; })
        .filter(x => x.days !== null && x.days > 30).sort((a, b) => b.p.balance - a.p.balance);
      if (aged.length) {
        const tot = aged.reduce((s, x) => s + x.p.balance, 0);
        add({ key: 'd-aging', cat: 'debt', lvl: aged.some(x => x.days > 90) ? 'r' : 'a', icon: 'fa-clock', t: fm(tot) + ' ج متأخرة أكتر من شهر عند ' + this.audN(aged.length, 'عميل واحد', 'عميلين', 'عملاء'),
          s: aged.slice(0, 3).map(x => x.p.Name).join('، '),
          why: ['أقدم مديونية = أقدم فاتورة لسه ما اتسددتش بالكامل، على أساس إن أي فلوس بتتحصّل بتسدّ الأقدم الأول.', 'كل ما المديونية تقدم، احتمال تحصيلها يقل.'],
          tables: [{ h: ['العميل', 'عليه', 'أقدم مديونية', 'آخر تحصيل'], rows: aged.map(x => [x.p.Name, fm(x.p.balance), this.audDay(x.old), x.pay ? this.audDay(x.pay) : 'مفيش']), runs: aged.map(x => () => this.openLedger('party', x.p.Name)) }],
          tip: 'ابدأ تحصيل بالأقدم والأكبر، ووقّف البيع الآجل للي متأخر أكتر من 60 يوم.', acts: [{ label: 'العملاء', icon: 'fa-users', run: () => { this.aud.show = false; this.partyFilter = 'debt'; this.go('parties'); } }] });
      }
      const debtors = parties.filter(p => p.balance > 1).sort((a, b) => b.balance - a.balance);
      if (debtors.length >= 3 && this.totalReceivable > 0 && debtors[0].balance / this.totalReceivable >= 0.4) add({ key: 'd-conc', cat: 'debt', lvl: 'i', icon: 'fa-user-tag', t: debtors[0].Name + ' عليه ' + this.audPct(debtors[0].balance / this.totalReceivable * 100) + ' من فلوسك برة',
        s: fm(debtors[0].balance) + ' ج من ' + fm(this.totalReceivable) + ' ج',
        why: ['لما عميل واحد عليه أغلب الديون، أي تأخير منه بيأثر على الشغل كله.'],
        tables: [{ h: ['العميل', 'عليه', 'النسبة'], rows: debtors.slice(0, 5).map(p => [p.Name, fm(p.balance), this.audPct(p.balance / this.totalReceivable * 100)]), runs: debtors.slice(0, 5).map(p => () => this.openLedger('party', p.Name)) }],
        tip: 'حط حد للآجل للعميل ده.', acts: [{ label: 'كشف حسابه', icon: 'fa-file-lines', run: () => this.openLedger('party', debtors[0].Name) }] });
      if (this.totalReceivable >= 5000 && this.totalReceivable > 2 * Math.max(this.totalCash, 0)) add({ key: 'd-cash', cat: 'debt', lvl: 'a', icon: 'fa-hand-holding-dollar', t: 'فلوسك عند العملاء أكتر من ضعف اللي في الخزنة',
        s: fm(this.totalReceivable) + ' ج برة مقابل ' + fm(this.totalCash) + ' ج نقدية',
        why: ['الشغل بيكسب على الورق، لكن الفلوس محبوسة عند العملاء ومش متاحة للشرا والمصاريف.'],
        tables: [{ h: ['', 'المبلغ'], rows: [['النقدية في الخزن', fm(this.totalCash)], ['لينا عند العملاء', fm(this.totalReceivable)], ['علينا للموردين', fm(this.totalPayable)]] }],
        tip: 'ركّز على التحصيل وقلّل البيع الآجل لحد ما النسبة تتظبط.', acts: [{ label: 'العملاء', icon: 'fa-users', run: () => { this.aud.show = false; this.partyFilter = 'debt'; this.go('parties'); } }] });
      const owe = parties.filter(p => p.balance < -1).map(p => { const old = this.audOldest(this.partyRows(p.Name), 'b', 'a'); return { p, old, days: old ? this.audAgo(old) : null }; }).filter(x => x.days !== null && x.days > 45).sort((a, b) => a.p.balance - b.p.balance);
      if (owe.length) add({ key: 'd-owe', cat: 'debt', lvl: 'i', icon: 'fa-truck-ramp-box', t: 'عليك ' + fm(-owe.reduce((s, x) => s + x.p.balance, 0)) + ' ج لـ' + this.audN(owe.length, 'مورد واحد', 'موردين', 'موردين') + ' من أكتر من 45 يوم',
        s: owe.slice(0, 3).map(x => x.p.Name).join('، '),
        why: ['التأخير الطويل مع الموردين ممكن يرفع أسعارهم عليك أو يوقف التوريد.'],
        tables: [{ h: ['المورد', 'ليه', 'أقدم مستحق'], rows: owe.map(x => [x.p.Name, fm(-x.p.balance), this.audDay(x.old)]), runs: owe.map(x => () => this.openLedger('party', x.p.Name)) }],
        tip: 'رتّب جدول سداد للموردين المهمين.', acts: [] });

      /* ========== الفلوس والخزن ========== */
      const daily = (A.expenses + A.salaries) / 30;
      if (daily > 0 && this.totalCash / daily < 10) add({ key: 'm-runway', cat: 'money', lvl: this.totalCash <= 0 ? 'r' : 'a', icon: 'fa-gauge-high', t: this.totalCash <= 0 ? 'الخزن فاضية أو بالسالب' : 'النقدية تكفي المصاريف ' + Math.floor(this.totalCash / daily) + ' يوم بس',
        s: 'مصروف يومي متوسط ' + fm(daily) + ' ج (مصروفات ورواتب آخر 30 يوم)',
        why: ['يكفي كام يوم = النقدية في كل الخزن ÷ متوسط المصروفات والرواتب اليومية في آخر 30 يوم، من غير حساب الشرا.'],
        tables: [{ h: ['', 'المبلغ'], rows: [['النقدية في الخزن', fm(this.totalCash)], ['مصروفات آخر 30 يوم', fm(A.expenses)], ['رواتب آخر 30 يوم', fm(A.salaries)], ['لينا عند العملاء', fm(this.totalReceivable)]] }],
        tip: 'حصّل من العملاء وأجّل أي مصروف مش ضروري.', acts: [{ label: 'الخزائن', icon: 'fa-vault', run: () => { this.aud.show = false; this.go('cash'); } }] });
      const holders = this.holders.map(h => { const rows = this.holderRows(h); return { h, b: this.holderBalance(h), last: rows.length ? rows[rows.length - 1].date : '' }; }).filter(x => x.b > 1 && x.last && this.audAgo(x.last) > 14).sort((a, b) => b.b - a.b);
      if (holders.length) add({ key: 'm-holders', cat: 'money', lvl: 'a', icon: 'fa-wallet', t: 'عهد ما اتسوّتش: ' + fm(holders.reduce((s, x) => s + x.b, 0)) + ' ج مع ' + this.audN(holders.length, 'شخص واحد', 'شخصين', 'أشخاص'),
        s: holders.slice(0, 3).map(x => x.h).join('، '),
        why: ['العهدة فلوس الشركة مع حد. لو عدّى عليها أكتر من أسبوعين من غير حركة، لازم تتسوّى أو ترجع الخزنة.'],
        tables: [{ h: ['الشخص', 'معاه', 'آخر حركة'], rows: holders.map(x => [x.h, fm(x.b), this.audDay(x.last)]), runs: holders.map(x => () => this.openLedger('holder', x.h)) }],
        tip: 'اطلب تسوية العهد أو رجّعها للخزنة.', acts: [{ label: 'الخزائن', icon: 'fa-vault', run: () => { this.aud.show = false; this.go('cash'); } }] });
      const counts = (d.Cashboxes || []).map(c => { const last = (d.CashCounts || []).filter(x => String(x.Cashbox_ID) === String(c.ID)).map(x => dk(x.Date)).sort().pop() || ''; return { c, b: this.cashboxBalance(c.ID), last }; }).filter(x => x.b > 100 && (!x.last || this.audAgo(x.last) > 30));
      if (counts.length) add({ key: 'm-count', cat: 'money', lvl: 'i', icon: 'fa-calculator', t: counts.length === 1 ? counts[0].c.Name + ' ما اتعدّتش من أكتر من شهر' : counts.length + ' خزن ما اتعدّوش من أكتر من شهر',
        s: 'آخر جرد فعلي للفلوس',
        why: ['جرد الخزنة = تعدّ الفلوس اللي فيها فعلاً وتقارنها بالرصيد في البرنامج. ده اللي بيكشف العجز أو الغلط بدري.'],
        tables: [{ h: ['الخزنة', 'الرصيد في البرنامج', 'آخر جرد'], rows: counts.map(x => [x.c.Name, fm(x.b), x.last ? this.audDay(x.last) : 'ما اتعملش']), runs: counts.map(x => () => this.openLedger('cashbox', x.c.ID)) }],
        tip: 'اعمل جرد للخزنة مرة في الأسبوع على الأقل.', acts: [{ label: 'الخزائن', icon: 'fa-vault', run: () => { this.aud.show = false; this.go('cash'); } }] });

      /* ========== المصروفات ========== */
      const cats = (from, to) => { const m = {}; (d.Expenses || []).filter(e => e.In_Cost !== 'نعم' && dk(e.Date) >= from && dk(e.Date) <= to).forEach(e => { const c = String(e.Category || '').trim() || 'غير مصنف'; m[c] = (m[c] || 0) + this.num(e.Amount); }); return m; };
      const ca = cats(f30, T), cb = cats(f60, e30), opexA = A.expenses + A.salaries;
      const spikes = Object.keys(ca).map(c => ({ c, a: ca[c], b: cb[c] || 0 })).filter(x => x.a - x.b >= Math.max(500, opexA * 0.05) && (x.b === 0 ? x.a >= 1000 : x.a / x.b >= 1.5)).sort((x, y) => (y.a - y.b) - (x.a - x.b));
      if (hasPrev && spikes.length) add({ key: 'e-spike', cat: 'exp', lvl: 'a', icon: 'fa-chart-column', t: 'مصروفات زادت: ' + spikes.slice(0, 2).map(x => x.c).join(' و'),
        s: 'زيادة ' + fm(spikes.reduce((s, x) => s + x.a - x.b, 0)) + ' ج عن الـ30 يوم اللي قبلها',
        why: ['مقارنة كل بند في آخر 30 يوم بنفس البند في الـ30 يوم اللي قبلها. البنود اللي زادت 50% أو أكتر بمبلغ ملحوظ.'],
        tables: [{ h: ['البند', 'قبل', 'آخر 30 يوم', 'الزيادة'], rows: spikes.map(x => [x.c, fm(x.b), fm(x.a), fm(x.a - x.b)]) }],
        tip: 'افتح مصروفات البند ده وشوف إيه الجديد.', acts: [{ label: 'المصروفات', icon: 'fa-receipt', run: () => { this.aud.show = false; this.filter.from = f30; this.filter.to = T; this.txFilter = 'exp'; this.expFilter.cat = spikes[0].c === 'غير مصنف' ? '' : spikes[0].c; this.go('moves'); } }] });
      if (A.sellTotal > 0 && opexA / A.sellTotal >= 0.2) add({ key: 'e-ratio', cat: 'exp', lvl: 'a', icon: 'fa-percent', t: 'المصروفات ' + this.audPct(opexA / A.sellTotal * 100) + ' من المبيعات',
        s: fm(opexA) + ' ج مصروفات ورواتب على ' + fm(A.sellTotal) + ' ج مبيعات في آخر 30 يوم',
        why: ['لو المصروفات بتاكل خمس المبيعات أو أكتر، أي صنف هامشه أقل من النسبة دي بيخسرك.'],
        tables: [{ h: ['البند', 'المبلغ'], rows: Object.entries(ca).sort((a, b) => b[1] - a[1]).map(([c, v]) => [c, fm(v)]).concat(A.salaries ? [['الرواتب', fm(A.salaries)]] : []) }],
        tip: 'يا إما تقلّل أكبر بند، يا إما ترفع الهامش في التسعير.', acts: [{ label: 'التسعير الذكي', icon: 'fa-wand-magic-sparkles', run: () => this.openPricing() }] });
      const uncat = (d.Expenses || []).filter(e => dk(e.Date) >= f90 && !String(e.Category || '').trim() && e.In_Cost !== 'نعم');
      if (uncat.length >= 3) add({ key: 'e-uncat', cat: 'exp', lvl: 'i', icon: 'fa-folder-open', t: uncat.length + ' مصروف من غير تصنيف',
        s: 'بمبلغ ' + fm(uncat.reduce((s, e) => s + this.num(e.Amount), 0)) + ' ج في آخر 90 يوم',
        why: ['من غير تصنيف مش هتعرف المصروفات رايحة فين ولا أي بند بيزيد.'],
        tables: [{ h: ['التاريخ', 'البيان', 'المبلغ', 'بواسطة'], rows: uncat.slice().sort(this.byDateDesc).slice(0, 15).map(e => [this.shortDay(e.Date), e.Description || '', fm(e.Amount), e.User || '']) }],
        tip: 'عدّل المصروفات دي وحط لكل واحد تصنيف.', acts: [] });

      /* ========== العمال والعهد ========== */
      const monthly = w => { const r = this.num(w.Rate); return w.Pay_Type === 'شهري' ? r : w.Pay_Type === 'أسبوعي' ? r * 4 : r * 26; };
      const wAdv = (d.Workers || []).map(w => ({ w, b: this.workerBalance(w.ID), last: this.workerTxs(w.ID).filter(t => t.Type === 'سلفة').map(t => dk(t.Date)).sort().pop() || '' })).filter(x => x.b < -1).sort((a, b) => a.b - b.b);
      if (wAdv.length) add({ key: 'w-adv', cat: 'work', lvl: wAdv.some(x => monthly(x.w) && -x.b > monthly(x.w) / 2) ? 'a' : 'i', icon: 'fa-hand-holding-hand', t: 'سلف على ' + this.audN(wAdv.length, 'عامل واحد', 'عاملين', 'عمال') + ': ' + fm(-wAdv.reduce((s, x) => s + x.b, 0)) + ' ج',
        s: wAdv.slice(0, 3).map(x => x.w.Name).join('، '),
        why: ['السلفة بتتخصم من الراتب. لو السلفة أكبر من نص الراتب الشهري، الخصم هيبقى صعب والفلوس ممكن تضيع لو العامل مشي.'],
        tables: [{ h: ['العامل', 'عليه', 'الراتب الشهري تقريباً', 'آخر سلفة'], rows: wAdv.map(x => [x.w.Name + (x.w.Active === 'لا' ? ' (مش شغال)' : ''), fm(-x.b), monthly(x.w) ? fm(monthly(x.w)) : '—', x.last ? this.audDay(x.last) : '—']), runs: wAdv.map(x => () => this.openLedger('worker', x.w.ID)) }],
        tip: 'خصم السلف على أقساط من الرواتب، ووقّف سلف جديدة للي عليه أكتر من نص راتبه.', acts: [{ label: 'العمال', icon: 'fa-helmet-safety', run: () => { this.aud.show = false; this.go('exp'); } }] });
      const wDue = (d.Workers || []).filter(w => w.Active !== 'لا').map(w => ({ w, b: this.workerBalance(w.ID) })).filter(x => x.b > 1).sort((a, b) => b.b - a.b);
      if (wDue.length) add({ key: 'w-due', cat: 'work', lvl: 'i', icon: 'fa-money-bill-wave', t: 'مستحقات عمال ما اتصرفتش: ' + fm(wDue.reduce((s, x) => s + x.b, 0)) + ' ج',
        s: wDue.slice(0, 3).map(x => x.w.Name).join('، '),
        why: ['الرصيد ده للعمال (رواتب أو حوافز اتسجلت وما اتصرفتش كلها).'],
        tables: [{ h: ['العامل', 'له'], rows: wDue.map(x => [x.w.Name, fm(x.b)]), runs: wDue.map(x => () => this.openLedger('worker', x.w.ID)) }],
        tip: 'اصرف المستحقات أو راجع لو فيه راتب متسجل غلط.', acts: [{ label: 'العمال', icon: 'fa-helmet-safety', run: () => { this.aud.show = false; this.go('exp'); } }] });

      /* ========== أخطاء التسجيل (نفس تنبيهات المراجعة) ========== */
      this.revAlertsAll.filter(a => !a.key.startsWith('under:')).forEach(a => add({ key: 'x-' + a.key, rk: a.fixed ? '' : a.key, cat: 'data', lvl: a.lvl === 'r' ? 'r' : 'a', icon: (a.icon || 'fa-bug'), t: a.t, s: a.s,
        why: [a.s, 'دي ملاحظة على التسجيل نفسه: غالباً رقم أو تاريخ أو مخزن اتكتب غلط، وتصليحها بيظبط الأرصدة والتقارير.'],
        tip: a.act ? 'افتح العملية وصلّحها، والملاحظة هتختفي لوحدها.' : 'راجع العملية وصلّحها.',
        acts: a.act ? [{ label: a.act.label, icon: 'fa-arrow-up-right-from-square', edit: !!a.act.edit, run: () => { this.aud.show = false; a.act.run(); } }] : [] }));

      const rank = { r: 0, a: 1, i: 2 };
      return out.sort((x, y) => rank[x.lvl] - rank[y.lvl]);
    });
  },
  /* تنبيهات المراجعة اللي المدير خفاها بتتحط في قسم لوحدها ومش بتتعد */
  get audHidden() { const h = this.reviewHideSet; return this.audAll.filter(f => f.rk && h.has(f.rk)); },
  get audShown() { const h = this.reviewHideSet; return this.audAll.filter(f => !(f.rk && h.has(f.rk))); },
  get audCounts() {
    const a = this.audShown, c = { r: 0, a: 0, i: 0, cat: {} };
    a.forEach(f => { c[f.lvl]++; c.cat[f.cat] = (c.cat[f.cat] || 0) + 1; });
    return c;
  },
  get audList() { const c = this.aud.cat; return c === 'hidden' ? this.audHidden : c ? this.audShown.filter(f => f.cat === c) : this.audShown; },
  get audF() { return this.audAll.find(f => f.key === this.aud.open) || null; },
  audActs(f) { return (f.acts || []).filter(a => !a.edit || this.isAdmin); },
  audRun(a) { this.aud.open = ''; a.run(); },
  audRow(t, i) { const fn = t.runs && t.runs[i]; if (fn) { this.aud.open = ''; fn(); } },
  /* إعادة حساب التكلفة المتوسطة بترتيب التواريخ: الأول يوري اللي هيتغير وبعدين يطبّق بعد التأكيد */
  async rebuildCostsRun() {
    if (!this.isAdmin) return;
    this.loading = true;
    const res = await this.callApi('rebuildCosts', { dry: true });
    this.loading = false;
    if (!res || !res.success) return this.notify((res && res.error) || 'حدث خطأ', 'error');
    const skip = res.skipped ? ' (' + res.skipped + ' صنف اتقفلت فترته قبل التحديث ده فمتحسبش)' : '';
    if (!res.rows.length) return this.notify('تكلفة كل الأصناف مظبوطة' + skip);
    const lines = res.rows.slice(0, 4).map(r => r.name + ' ' + this.fmt(r.from) + ' ← ' + this.fmt(r.to) + (r.lines ? ' (' + r.lines + ' سطر بيع/هالك)' : '')).join('، ') + (res.rows.length > 4 ? ' و' + (res.rows.length - 4) + ' كمان' : '');
    const diff = this.round(res.rows.reduce((s, r) => s + r.diff, 0));
    this.confirmAction('هيتعدل ' + res.rows.length + ' صنف: ' + lines + '. تكلفة البضاعة المباعة هتتغير ' + (diff >= 0 ? '+' : '') + this.fmt(diff) + ' ج، والربح عكسها' + skip,
      () => this.run('rebuildCosts', {}, 'اتعادت حسابات تكلفة ' + res.rows.length + ' صنف'), 'أيوه، أعد الحساب');
  },
  printAuditor() {
    const e = s => this.escape(s), list = this.audShown;
    const ov = this.audOverview.map(k => `<tr><td>${e(k.l)}</td><td>${this.fmt(k.v)}</td></tr>`).join('');
    const body = list.map(f => `<h3 style="text-align:right">[${e(this.audLvl(f.lvl))}] ${e(f.t)}</h3><p class="muted" style="text-align:right">${e(f.s || '')}</p>`
      + f.why.filter(Boolean).map(w => `<p style="font-size:13px">${e(w)}</p>`).join('')
      + f.tables.map(t => `${t.title ? `<p style="font-weight:700;margin:8px 0 0">${e(t.title)}</p>` : ''}<table><tr>${t.h.map(h => `<th>${e(h)}</th>`).join('')}</tr>${t.rows.map(r => `<tr>${r.map(c => `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</table>`).join('')
      + (f.tip ? `<p style="font-size:13px"><b>المقترح:</b> ${e(f.tip)}</p>` : '')).join('<hr>');
    this.printHtml('تقرير المراجع الذكي', `${this.printHeader()}<h3>تقرير المراجع الذكي</h3><p class="muted">${e(this.fmtDate(this.today()))} · ${this.audCounts.r} مهم · ${this.audCounts.a} تحذير · ${this.audCounts.i} للعلم</p><table>${ov}</table>${body || '<p class="muted">مفيش ملاحظات</p>'}`);
  }
}));
