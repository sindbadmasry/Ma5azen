/* الميزان المحاسبي: قيود مدين/دائن بتتحسب من العمليات المسجلة (من غير ما تتخزن)
 * كل عملية = قيد متوازن. منه: ميزان المراجعة، دفتر الأستاذ، قائمة الدخل، الميزانية،
 * ومطابقة كل حساب مع الرصيد اللي البرنامج بيحسبه في الشاشات (الخزن، العملاء، المخزون...). */
window.KhordaParts.push(() => ({
  /* تقارير الميزان (js/odoo-reports.js) كلها بالفترة المختارة فوق. النهاية الفاضية = النهارده */
  openLedgerReport(tab) { this.openRep({ pl: 'ledpl', cf: 'ledcf', bs: 'ledbs', rc: 'ledrc' }[tab] || 'ledtb'); },
  get ledFrom() { return this.filter.from; },
  get ledEnd() { return this.filter.to || this.today(); },

  /* ---------- دليل الحسابات ---------- */
  // type: A أصول ، L خصوم ، Q حقوق ملكية ، R إيرادات ، X مصروفات
  ledAccInfo(key) {
    const [k, ...rest] = String(key).split(':'), id = rest.join(':');
    const fixed = {
      inv: ['المخزون', 'A', 'المخزون'], chqin: ['شيكات تحت التحصيل', 'A', 'الشيكات'], chqout: ['شيكات صادرة لسه ما اتصرفتش', 'L', 'الشيكات'], pend: ['مستخلص من خلطات لسه ما اتصفتش', 'A', 'المخزون'],
      holdout: ['بضاعة عند العملاء للمعاينة', 'A', 'المخزون'], holdin: ['بضاعة موردين تحت المعاينة', 'L', 'المخزون'],
      fa: ['الأصول الثابتة (بالتكلفة)', 'A', 'الأصول الثابتة'], accdep: ['مجمع الإهلاك', 'A', 'الأصول الثابتة'],
      opening: ['أرصدة افتتاحية (رأس مال البداية)', 'Q', 'حقوق الملكية'], dist: ['أرباح وخسائر موزعة على الشركاء', 'Q', 'حقوق الملكية'],
      sales: ['المبيعات', 'R', 'الإيرادات'], sortgain: ['مكسب / خسارة الفرز', 'R', 'الإيرادات'], pgoods: ['مكسب بضاعة سحبها الشركاء', 'R', 'الإيرادات'],
      cashover: ['زيادة جرد الخزنة', 'R', 'الإيرادات'], woearned: ['خصم مكتسب', 'R', 'الإيرادات'], assetgain: ['أرباح / خسائر بيع أصول', 'R', 'الإيرادات'],
      cogs: ['تكلفة البضاعة المباعة', 'X', 'التكاليف'], wages: ['الأجور والرواتب', 'X', 'المصروفات'], waste: ['الهالك وفروق الجرد', 'X', 'التكاليف'],
      cashshort: ['عجز جرد الخزنة', 'X', 'المصروفات'], wo: ['خصم مسموح وديون معدومة', 'X', 'المصروفات'], dep: ['الإهلاك', 'X', 'المصروفات']
    };
    if (fixed[k]) return { key, name: fixed[k][0], type: fixed[k][1], group: fixed[k][2], sub: false };
    if (k === 'cash') return { key, name: this.cbName(id) || id, type: 'A', group: 'الخزائن', sub: true };
    if (k === 'holder') return { key, name: id, type: 'A', group: 'العُهد والسلف', sub: true };
    if (k === 'party') return { key, name: id, type: 'A', group: 'العملاء والموردين', sub: true };
    if (k === 'worker') return { key, name: this.workerName(id) || id, type: 'L', group: 'حسابات العمال', sub: true };
    if (k === 'loan') return { key, name: this.partnerName(id), type: 'L', group: 'القروض', sub: true };
    if (k === 'partner') return { key, name: this.partnerName(id), type: 'Q', group: 'حسابات الشركاء الجارية', sub: true };
    if (k === 'exp') return { key, name: id, type: 'X', group: 'المصروفات', sub: true };
    return { key, name: key, type: 'X', group: 'أخرى', sub: false };
  },
  ledPartnerAcc(id) { return (this.partnerKind(id) === 'مُقرض' ? 'loan:' : 'partner:') + id; },
  /* مصدر الفلوس في أي عملية: آجل على طرف / شريك / سلفة / خزنة */
  ledSrc(r) {
    if (r.Credit === 'نعم' && String(r.Party || '').trim()) return 'party:' + String(r.Party).trim();
    if (r.Partner_ID) return this.ledPartnerAcc(r.Partner_ID);
    if (String(r.Advance_Holder || '').trim()) return 'holder:' + String(r.Advance_Holder).trim();
    return 'cash:' + (r.Cashbox_ID || this.generalCb);
  },
  ledCutDay(k) { return k ? this.prevDay(k) : ''; },

  /* ---------- القيود ---------- */
  /* cuts: أيام قفل الإهلاك (قبل بداية الفترة ونهايتها) */
  ledJournal(cuts) {
    return memo('ledJournal:' + (cuts || []).join(','), this.data, () => {
      const J = [], r2 = v => Math.round(this.num(v) * 100) / 100, OPEN = '2000-01-01';
      // add(date, desc, ref, [[acc, مدين], ...]) — الموجب مدين والسالب دائن، والقيد لازم يتوازن
      // by = السجل اللي عمل القيد (لصفحة السجل ودفتر اليومية)
      const add = (date, desc, ref, lines, by) => {
        const ls = lines.map(([acc, v]) => [acc, r2(v)]).filter(([acc, v]) => acc && v);
        if (ls.length) J.push({ date, desc, ref: ref || null, lines: ls, by: by || (ref && ref.rec) || null });
      };
      const D = this.data;
      // أرصدة افتتاحية
      (D.Cashboxes || []).forEach(c => add(OPEN, 'رصيد افتتاحي: ' + c.Name, null, [['cash:' + c.ID, c.Opening_Balance], ['opening', -this.num(c.Opening_Balance)]]));
      (D.Parties || []).forEach(p => { const n = String(p.Name).trim(); add(OPEN, 'رصيد سابق: ' + n, null, [['party:' + n, p.Opening_Balance], ['opening', -this.num(p.Opening_Balance)]]); });
      (D.Workers || []).forEach(w => add(OPEN, 'رصيد سابق للعامل: ' + w.Name, null, [['worker:' + w.ID, -this.num(w.Opening_Balance)], ['opening', w.Opening_Balance]]));
      (D.Partners || []).forEach(p => add(OPEN, 'رصيد سابق: ' + p.Name, null, [[this.ledPartnerAcc(p.ID), -this.num(p.Opening_Balance)], ['opening', p.Opening_Balance]]));
      const osv = this.num(this.setting('Opening_Stock_Value', 0));
      add(OPEN, 'بضاعة أول المدة', null, [['inv', osv], ['opening', -osv]]);
      // الفواتير
      this.invoices.forEach(i => {
        const party = 'party:' + String(i.Party || '').trim(), ref = { type: 'inv', rec: i }, ret = !!i.Return_Of, what = (ret ? 'مرتجع ' : 'فاتورة ') + i.Type + ' - ' + i.Party;
        const src = i.Partner_ID ? this.ledPartnerAcc(i.Partner_ID) : String(i.Advance_Holder || '').trim() ? 'holder:' + String(i.Advance_Holder).trim() : 'cash:' + (i.Cashbox_ID || this.generalCb);
        if (i.Type === 'شراء') {
          add(i.Date, what, ref, [['inv', i.Total], [party, -i.Total]]);
          // فرق قيمة المرتجع عن التكلفة اللي خرج بيها
          if (ret) add(i.Date, 'فرق تكلفة ' + what, ref, [['waste', i.Total - i.Cost], ['inv', i.Cost - i.Total]]);
          add(i.Date, (ret ? 'استلام ' : 'دفع ') + what, ref, [[party, i.Paid], [src, -i.Paid]]);
        } else {
          add(i.Date, what, ref, [[party, i.Total], ['sales', -i.Total]]);
          add(i.Date, 'تكلفة ' + what, ref, [['cogs', i.Cost], ['inv', -i.Cost]]);
          add(i.Date, (ret ? 'رد ' : 'تحصيل ') + what, ref, [[src, i.Paid], [party, -i.Paid]]);
        }
      });
      (D.Payments || []).forEach(p => {
        const party = 'party:' + String(p.Party).trim(), src = this.ledSrc({ ...p, Credit: '' }), v = this.num(p.Amount), ref = { type: 'pay', rec: p };
        if (p.Type === 'قبض') add(p.Date, 'سند قبض من ' + p.Party, ref, [[src, v], [party, -v]]);
        else add(p.Date, 'سند صرف لـ ' + p.Party, ref, [[party, v], [src, -v]]);
      });
      (D.PartyTransfers || []).forEach(t => add(t.Date, 'تحويل من ' + t.From_Party + ' إلى ' + t.To_Party, { type: 'pt', rec: t },
        [['party:' + String(t.To_Party).trim(), t.Amount], ['party:' + String(t.From_Party).trim(), -this.num(t.Amount)]]));
      (D.Expenses || []).forEach(e => {
        const cat = String(e.Category || '').trim() || 'غير مصنف', v = this.num(e.Amount);
        add(e.Date, 'مصروف: ' + (e.Description || cat), { type: 'exp', rec: e }, [[e.In_Cost === 'نعم' ? 'inv' : 'exp:' + cat, v], [this.ledSrc(e), -v]]);
      });
      (D.Advances || []).forEach(a => {
        const h = 'holder:' + String(a.Holder).trim(), cb = 'cash:' + (a.Cashbox_ID || this.generalCb), v = this.num(a.Amount), ref = { type: 'adv', rec: a };
        if (a.Type === 'افتتاحي') add(a.Date || OPEN, 'رصيد مرحّل: ' + a.Holder, null, [[h, v], ['opening', -v]]);
        else if (a.Type === 'صرف') add(a.Date, 'سلفة لـ ' + a.Holder, ref, [[h, v], [cb, -v]]);
        else add(a.Date, 'رد سلفة من ' + a.Holder, ref, [[cb, v], [h, -v]]);
      });
      (D.CashTransfers || []).forEach(t => add(t.Date, 'تحويل من ' + this.cbName(t.From_Cashbox) + ' إلى ' + this.cbName(t.To_Cashbox), { type: 'ct', rec: t },
        [['cash:' + t.To_Cashbox, t.Amount], ['cash:' + t.From_Cashbox, -this.num(t.Amount)]]));
      (D.WorkerTx || []).forEach(t => {
        const w = 'worker:' + t.Worker_ID, n = this.workerName(t.Worker_ID), v = this.num(t.Amount), ref = { type: 'wtx', rec: t };
        const src = String(t.Advance_Holder || '').trim() ? 'holder:' + String(t.Advance_Holder).trim() : 'cash:' + (t.Cashbox_ID || this.generalCb);
        if (t.Type === 'سلفة') add(t.Date, 'سلفة عامل: ' + n, ref, [[w, v], [src, -v]]);
        else if (t.Type === 'حافز') add(t.Date, 'حافز: ' + n, ref, [['wages', v], [w, -v]]);
        else if (t.Type === 'خصم') add(t.Date, 'خصم: ' + n, ref, [[w, v], ['wages', -v]]);
        else {
          add(t.Date, 'راتب ' + (t.Period || '') + ': ' + n, ref, [['wages', t.Gross], [w, -this.num(t.Gross)]]);
          add(t.Date, 'صرف راتب: ' + n, ref, [[w, v], [src, -v]]);
        }
      });
      (D.PartnerTx || []).forEach(r => {
        const p = this.ledPartnerAcc(r.Partner_ID), n = this.partnerName(r.Partner_ID), v = this.num(r.Amount), cb = 'cash:' + (r.Cashbox_ID || this.generalCb), ref = { type: 'ptx', rec: r };
        if (r.Type === 'إيداع') add(r.Date, 'إيداع / قرض من ' + n, ref, [[cb, v], [p, -v]]);
        else if (r.Type === 'سحب') add(r.Date, 'سحب / سداد لـ ' + n, ref, [[p, v], [cb, -v]]);
        else if (r.Type === 'بضاعة') add(r.Date, 'بضاعة سحبها ' + n + ': ' + r.Material_Name, ref, [[p, v], ['inv', -this.num(r.Cost_Value)], ['pgoods', this.num(r.Cost_Value) - v]]);
        else if (r.Type === 'أرباح') add(r.Date, 'نصيب ' + n + ' من ' + (v >= 0 ? 'الأرباح' : 'الخسائر'), null, [['dist', v], [p, -v]]);
      });
      // المخزون: هالك ونقل وجرد وإضافات قديمة (Cost_Value موجب = خسارة، سالب = زيادة)
      (D.StockMoves || []).forEach(m => {
        const c = this.num(m.Cost_Value);
        add(m.Date, m.Type + ' ' + m.Material_Name, { type: 'move', rec: m }, [['waste', c], ['inv', -c]]);
      });
      // تحت المعاينة: قيمتها في حساب وسيط لحد الاعتماد أو الرجوع
      this.pendingHolds.forEach(h => {
        const buy = h.Type === 'شراء';
        add(h.Date, 'تحت المعاينة: ' + h.Type + ' - ' + h.Party, null, [['inv', buy ? h.Value : -h.Value], [buy ? 'holdin' : 'holdout', buy ? -h.Value : h.Value]], h);
      });
      const batches = {};
      (D.Sorts || []).forEach(r => { const b = batches[r.Batch_ID || r.ID] || (batches[r.Batch_ID || r.ID] = { date: r.Date, raw: '', v: 0, rec: r }); if (r.Role === 'خام') b.raw = r.Material_Name; b.v += (r.Role === 'خام' ? -1 : 1) * this.num(r.Value); });
      Object.values(batches).forEach(b => add(b.date, 'فرز ' + (b.raw || ''), { type: 'sort', rec: b.rec }, [['inv', b.v], ['sortgain', -b.v]]));
      (D.Extracts || []).forEach(r => {
        const v = this.num(r.Value), g = this.num(r.Gain);
        add(r.Date, 'استخلاص ' + r.Material_Name + ' من ' + r.Source_Name, { type: 'ex', rec: r }, [['inv', v], ['pend', -(v - g)], ['sortgain', -g]]);
      });
      (D.Settlements || []).forEach(s => {
        const ov = this.num(s.Out_Value), e = this.num(s.Early_Gain), c = this.num(s.Cost);
        add(s.Date, 'تصفية ' + s.Source_Name, null, [['pend', ov - e], ['inv', -c], ['sortgain', -(ov - e - c)]], s);
      });
      (D.CashCounts || []).forEach(c => {
        const v = this.num(c.Amount), cb = 'cash:' + c.Cashbox_ID;
        if (c.Type === 'زيادة') add(c.Date, 'زيادة جرد خزنة', null, [[cb, v], ['cashover', -v]], c);
        else add(c.Date, 'عجز جرد خزنة', null, [['cashshort', v], [cb, -v]], c);
      });
      (D.WriteOffs || []).forEach(w => {
        const v = this.num(w.Amount), party = 'party:' + String(w.Party).trim();
        if (w.Type === 'خصم مكتسب') add(w.Date, 'خصم مكتسب من ' + w.Party, null, [[party, v], ['woearned', -v]], w);
        else add(w.Date, w.Type + ': ' + w.Party, null, [['wo', v], [party, -v]], w);
      });
      // الضريبة: بتتحمل على العميل/المورد وتتقيد لحساب مصلحة الضرائب، ولو اتدفعت مع الفاتورة بتعدّي على الخزنة
      (D.Taxes || []).forEach(t => {
        const party = 'party:' + String(t.Party).trim(), auth = 'party:' + this.TAX_PARTY, v = this.num(t.Amount), pd = this.num(t.Paid), cb = 'cash:' + (t.Cashbox_ID || this.generalCb), sale = t.Kind === 'مبيعات';
        const tag = 'ضريبة ' + t.Kind + ' - ' + t.Party;
        add(t.Date, tag, null, sale ? [[party, v], [auth, -v]] : [[auth, v], [party, -v]], t);
        if (pd) add(t.Date, 'دفع ' + tag, null, sale ? [[cb, pd], [party, -pd]] : [[party, pd], [cb, -pd]], t);
      });
      // الشيكات: الوارد بيبقى أصل تحت التحصيل لحد ما يتصرف، والصادر التزام لحد ما يتصرف
      (D.Cheques || []).forEach(c => {
        const inn = c.Direction !== 'صادر', v = this.num(c.Amount), party = 'party:' + String(c.Party).trim(), cb = 'cash:' + (c.Cashbox_ID || this.generalCb);
        const tag = 'شيك ' + (inn ? 'وارد من ' : 'صادر لـ ') + c.Party + (c.Number ? ' رقم ' + c.Number : '');
        if (inn) add(c.Date, tag, null, [['chqin', v], [party, -v]], c); else add(c.Date, tag, null, [[party, v], ['chqout', -v]], c);
        if (c.Status === 'اتصرف') add(c.Settle_Date || c.Date, 'صرف ' + tag, null, inn ? [[cb, v], ['chqin', -v]] : [['chqout', v], [cb, -v]], c);
        if (c.Status === 'مرتجع') add(c.Settle_Date || c.Date, 'رجوع ' + tag, null, inn ? [[party, v], ['chqin', -v]] : [['chqout', v], [party, -v]], c);
      });
      // الأصول الثابتة
      this.assets.forEach(a => {
        const buy = (D.AssetTx || []).find(t => String(t.Asset_ID) === String(a.ID) && t.Type === 'شراء');
        const sell = (D.AssetTx || []).find(t => String(t.Asset_ID) === String(a.ID) && t.Type === 'بيع');
        if (buy) add(buy.Date, 'شراء أصل: ' + a.Name, null, [['fa', buy.Amount], [this.ledSrc(buy), -this.num(buy.Amount)]], a);
        else add(a.Purchase_Date || OPEN, 'أصل موجود: ' + a.Name, null, [['fa', a.Cost], ['opening', -this.num(a.Cost)]], a);
        let prev = 0;
        (cuts || []).filter(Boolean).forEach(day => {
          const acc = this.assetAccum(a, day), d = acc - prev;
          if (d > 0.001) add(day + 'T23:59:59', 'إهلاك ' + a.Name + ' حتى ' + day, null, [['dep', d], ['accdep', -d]], a);
          prev = Math.max(prev, acc);
        });
        if (a.Status === 'مباع' && this.dateKey(a.Disposal_Date)) {
          const dd = this.dateKey(a.Disposal_Date), acc = this.assetAccum(a, dd), price = sell ? this.num(sell.Amount) : this.num(a.Disposal_Price);
          const cost = buy ? this.num(buy.Amount) : this.num(a.Cost);
          add(a.Disposal_Date, (price ? 'بيع أصل: ' : 'تكهين أصل: ') + a.Name, null,
            [[sell ? this.ledSrc(sell) : '', sell ? price : 0], ['accdep', acc], ['fa', -cost], ['assetgain', cost - acc - (sell ? price : 0)]], a);
        }
      });
      J.forEach(j => { j.day = this.dateKey(j.date); });
      J.sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0));
      return J;
    });
  },
  get ledCuts() { return [this.ledCutDay(this.ledFrom), this.ledEnd].filter(Boolean); },
  get ledEntries() { return this.ledJournal(this.ledCuts); },

  /* ---------- ميزان المراجعة ---------- */
  get ledTB() { return this.ledTBOf(this.ledFrom, this.ledEnd); },
  ledTBOf(from, end) {
    return memo('ledTB:' + from + ':' + end, this.data, () => {
      const acc = {};
      const row = k => acc[k] || (acc[k] = { ...this.ledAccInfo(k), open: 0, dr: 0, cr: 0 });
      let unbalanced = 0;
      this.ledJournal([this.ledCutDay(from), end].filter(Boolean)).forEach(j => {
        if (j.day > end) return;
        const s = j.lines.reduce((a, l) => a + l[1], 0);
        if (Math.abs(s) > 0.02) unbalanced++;
        const before = from && j.day < from;
        j.lines.forEach(([k, v]) => { const r = row(k); if (before) r.open += v; else if (v > 0) r.dr += v; else r.cr -= v; });
      });
      const rows = Object.values(acc).map(r => ({ ...r, open: this.round(r.open), dr: this.round(r.dr), cr: this.round(r.cr), bal: this.round(r.open + r.dr - r.cr) }));
      const T = rows.reduce((t, r) => ({ dr: t.dr + r.dr, cr: t.cr + r.cr, bal: t.bal + r.bal }), { dr: 0, cr: 0, bal: 0 });
      return { rows, dr: this.round(T.dr), cr: this.round(T.cr), bal: this.round(T.bal), unbalanced };
    });
  },
  ledOrder: ['الخزائن', 'العُهد والسلف', 'العملاء والموردين', 'الشيكات', 'المخزون', 'الأصول الثابتة', 'حسابات العمال', 'القروض', 'حسابات الشركاء الجارية', 'حقوق الملكية', 'الإيرادات', 'التكاليف', 'المصروفات', 'أخرى'],
  get ledGroups() {
    const g = {};
    this.ledTB.rows.forEach(r => {
      const x = g[r.group] || (g[r.group] = { name: r.group, type: r.type, dr: 0, cr: 0, bal: 0, rows: [] });
      x.dr += r.dr; x.cr += r.cr; x.bal += r.bal; x.rows.push(r);
    });
    return this.ledOrder.filter(n => g[n]).map(n => ({ ...g[n], dr: this.round(g[n].dr), cr: this.round(g[n].cr), bal: this.round(g[n].bal),
      rows: g[n].rows.filter(r => r.dr || r.cr || Math.abs(r.bal) > 0.005).sort((a, b) => Math.abs(b.bal) - Math.abs(a.bal)) }))
      .filter(x => x.rows.length);
  },
  get ledOk() { const t = this.ledTB; return Math.abs(t.dr - t.cr) < 0.05 && Math.abs(t.bal) < 0.05 && !t.unbalanced; },
  ledSide(v) { return Math.abs(v) < 0.005 ? '—' : this.fmt(Math.abs(v)) + (v > 0 ? ' مدين' : ' دائن'); },

  /* ---------- دفتر الأستاذ لحساب ---------- */
  ledAccRows(k) {
    if (!k) return [];
    const from = this.ledFrom, end = this.ledEnd;
    let bal = 0;
    const out = [];
    this.ledEntries.forEach(j => {
      if (j.day > end) return;
      const v = j.lines.filter(l => l[0] === k).reduce((a, l) => a + l[1], 0);
      if (!v) return;
      if (from && j.day < from) { bal += v; return; }
      if (!out.length && Math.abs(bal) > 0.005) out.push({ op: true, day: from, desc: 'رصيد أول الفترة', dr: 0, cr: 0, bal: this.round(bal), ref: null });
      bal += v;
      out.push({ day: j.day, desc: j.desc, dr: v > 0 ? v : 0, cr: v < 0 ? -v : 0, bal: this.round(bal), ref: j.ref });
    });
    return out;
  },
  ledPeriod(t) { return t === 'bs' || t === 'rc' ? 'في ' + (t === 'rc' ? this.today() : this.ledEnd) : (this.ledFrom ? 'من ' + this.ledFrom : 'من البداية') + ' إلى ' + this.ledEnd; },
  /* التقرير كجدول واحد (k: h عنوان مجموعة، s جمع، t إجمالي) ← للطباعة و PDF و Excel. pick: حسابات مختارة بس، أو مفتاح الحساب في دفتر الأستاذ */
  ledSheet(t, pick) {
    const R = [], add = (k, ...c) => R.push({ k, c }), out = (title, head) => ({ title, head, rows: R });
    if (t === 'acc') { this.ledAccRows(pick).forEach(r => add('', r.day === '2000-01-01' ? 'افتتاحي' : r.day, r.desc, r.dr || '', r.cr || '', this.ledSide(r.bal))); return out('دفتر أستاذ: ' + this.ledAccInfo(pick).name, ['التاريخ', 'البيان', 'مدين', 'دائن', 'الرصيد']); }
    if (t === 'pl') {
      const P = this.ledPL; add('h', 'الإيرادات', P.revT); P.rev.forEach(r => add('', r.name, r.v)); add('h', 'التكاليف والمصروفات', -P.expT); P.exp.forEach(r => add('', r.name, -r.v));
      add('s', 'مجمل الربح (المبيعات − تكلفتها)', P.gross); add('t', P.net >= 0 ? 'صافي الربح' : 'صافي الخسارة', Math.abs(P.net)); return out('قائمة الدخل', ['البيان', 'المبلغ']);
    }
    if (t === 'cf') {
      const F = this.ledCF; add('h', 'النقدية أول الفترة', F.open); F.groups.forEach(g => { add('h', 'صافي ' + g.name, g.total); g.rows.forEach(r => add('', r[0], r[1])); });
      add('s', 'صافي التغير في النقدية', F.net); add('t', 'النقدية آخر الفترة (كل الخزن)', F.close); return out('قائمة التدفقات النقدية', ['البيان', 'المبلغ']);
    }
    if (t === 'bs') {
      const B = this.ledBS, part = (h, l, n, v) => { add('h', h, ''); l.forEach(x => add('', x[0], x[1])); add('s', n, v); };
      part('الأصول (اللي عندنا)', B.assets, 'إجمالي الأصول', B.A); part('الخصوم (اللي علينا)', B.liab, 'إجمالي الخصوم', B.L); part('حقوق الملكية', B.equity, 'إجمالي حقوق الملكية', B.E);
      add('t', 'الخصوم + حقوق الملكية', this.round(B.L + B.E)); return out('الميزانية (المركز المالي)', ['البيان', 'المبلغ']);
    }
    if (t === 'rc') { this.ledRecon.filter(r => !pick || pick.includes(r.acc)).forEach(r => add('', r.name, r.book, r.app, r.ok ? '✓' : r.diff)); return out('مطابقة الأرصدة', ['الحساب', 'في الميزان', 'في البرنامج', 'الفرق']); }
    const sum = (l, k) => this.round(l.reduce((a, r) => a + r[k], 0)), tot = l => [sum(l, 'dr'), sum(l, 'cr'), this.ledSide(sum(l, 'bal'))], all = [];
    this.ledGroups.forEach(g => { const l = g.rows.filter(r => !pick || pick.includes(r.key)); if (!l.length) return; all.push(...l); add('h', g.name, ...tot(l)); l.forEach(r => add('', r.name, r.dr, r.cr, this.ledSide(r.bal))); });
    add('t', 'الإجمالي', ...tot(all)); return out('ميزان المراجعة', ['الحساب', 'مدين', 'دائن', 'الرصيد']);
  },
  printLed(t, pick) { const S = this.ledSheet(t, pick), v = c => typeof c === 'number' ? this.fmt(c) : c; this.printHtml(S.title, this.docHtml({ title: S.title, info: [['الفترة', this.ledPeriod(t)]], tables: [{ head: S.head, rows: S.rows.map(r => ({ k: r.k, c: r.c.map(v) })) }] })); },
  exportLed(t, pick) { const S = this.ledSheet(t, pick); return this.exportExcel('ledger', [{ name: S.title, head: S.head, rows: S.rows.map(r => r.c.map((c, i) => typeof c === 'number' ? this.xn(c) : !i && !r.k && t !== 'acc' ? '   ' + c : c)) }], S.title + ' — ' + this.ledPeriod(t)); },

  /* ---------- قائمة الدخل (حركة الفترة) ---------- */
  get ledPL() {
    const rows = this.ledTB.rows.filter(r => r.type === 'R' || r.type === 'X').map(r => ({ ...r, v: this.round(r.cr - r.dr) })).filter(r => Math.abs(r.v) > 0.005);
    const rev = rows.filter(r => r.type === 'R').sort((a, b) => b.v - a.v), exp = rows.filter(r => r.type === 'X').sort((a, b) => a.v - b.v);
    const sum = l => this.round(l.reduce((a, r) => a + r.v, 0));
    const sales = rows.filter(r => r.key === 'sales').reduce((a, r) => a + r.v, 0), cogs = rows.filter(r => r.key === 'cogs').reduce((a, r) => a + r.v, 0);
    return { rev, exp, revT: sum(rev), expT: sum(exp), gross: this.round(sales + cogs), net: sum(rows) };
  },
  get ledPLCheck() {
    const s = this.profitStats(this.ledFrom, this.ledEnd, '');
    return { app: this.round(s.netProfit), diff: this.round(this.ledPL.net - s.netProfit) };
  },

  /* ---------- قائمة التدفقات النقدية: الفلوس جت منين وراحت فين ---------- */
  ledCFLabel(acc, v) {
    const k = acc.split(':')[0];
    if (k === 'party') return ['التشغيل', v > 0 ? 'تحصيل من العملاء' : 'دفع للموردين'];
    if (k === 'chqin' || k === 'chqout') return ['التشغيل', v > 0 ? 'شيكات اتصرفت لنا' : 'شيكات اتصرفت علينا'];
    if (k === 'exp' || k === 'inv') return ['التشغيل', 'مصروفات ونقل'];
    if (k === 'worker' || k === 'wages') return ['التشغيل', 'رواتب وسلف العمال'];
    if (k === 'holder') return ['التشغيل', 'عُهد وسلف الموظفين'];
    if (k === 'cashover' || k === 'cashshort') return ['التشغيل', 'فروق جرد الخزنة'];
    if (k === 'sales') return ['التشغيل', 'مبيعات كاش'];
    if (k === 'fa' || k === 'accdep' || k === 'assetgain') return ['الاستثمار', v > 0 ? 'بيع أصول' : 'شراء أصول'];
    if (k === 'loan') return ['التمويل', v > 0 ? 'قروض استلمناها' : 'سداد قروض'];
    if (k === 'partner' || k === 'dist') return ['التمويل', v > 0 ? 'إيداعات الشركاء' : 'سحوبات الشركاء'];
    if (k === 'opening') return ['التمويل', 'أرصدة افتتاحية'];
    return ['التشغيل', 'أخرى'];
  },
  get ledCF() {
    const from = this.ledFrom, end = this.ledEnd;
    let open = 0;
    const G = { 'التشغيل': {}, 'الاستثمار': {}, 'التمويل': {} };
    this.ledEntries.forEach(j => {
      if (j.day > end) return;
      const cash = j.lines.filter(l => l[0].startsWith('cash:')).reduce((a, l) => a + l[1], 0);
      if (Math.abs(cash) < 0.005) return;
      if (from && j.day < from) { open += cash; return; }
      const other = j.lines.filter(l => !l[0].startsWith('cash:')).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      if (!other) return;
      const [g, lbl] = this.ledCFLabel(other[0], cash);
      G[g][lbl] = (G[g][lbl] || 0) + cash;
    });
    const groups = Object.keys(G).map(name => { const rows = Object.entries(G[name]).map(([k, v]) => [k, this.round(v)]).filter(r => Math.abs(r[1]) > 0.005).sort((a, b) => b[1] - a[1]); return { name, rows, total: this.round(rows.reduce((a, r) => a + r[1], 0)) }; }).filter(g => g.rows.length);
    const net = this.round(groups.reduce((a, g) => a + g.total, 0));
    const close = this.round(open + net);
    const tbCash = this.round(this.ledTB.rows.filter(r => r.key.startsWith('cash:')).reduce((a, r) => a + r.bal, 0));
    return { open: this.round(open), groups, net, close, ok: Math.abs(close - tbCash) < 1 };
  },

  /* ---------- الميزانية (المركز المالي في آخر يوم) ---------- */
  get ledBS() {
    const R = this.ledTB.rows, b = k => R.filter(r => r.key === k).reduce((a, r) => a + r.bal, 0);
    const pre = p => R.filter(r => r.key.startsWith(p));
    const pos = l => this.round(l.reduce((a, r) => a + Math.max(r.bal, 0), 0)), neg = l => this.round(l.reduce((a, r) => a + Math.max(-r.bal, 0), 0));
    const cash = pre('cash:'), holders = pre('holder:'), parties = pre('party:'), workers = pre('worker:');
    const assets = [
      ['الخزائن', this.round(cash.reduce((a, r) => a + r.bal, 0))],
      ['العُهد مع الموظفين', pos(holders)],
      ['العملاء (عليهم)', pos(parties)],
      ['سلف العمال (عليهم)', pos(workers)],
      ['شيكات تحت التحصيل', this.round(b('chqin'))],
      ['المخزون', this.round(b('inv') + b('pend'))],
      ['بضاعة عند العملاء للمعاينة', this.round(b('holdout'))],
      ['الأصول الثابتة (بعد الإهلاك)', this.round(b('fa') + b('accdep'))]
    ];
    const liab = [
      ['الموردين (لهم)', neg(parties)],
      ['مستحقات العمال', neg(workers)],
      ['شيكات صادرة لسه ما اتصرفتش', this.round(-b('chqout'))],
      ['بضاعة موردين تحت المعاينة', this.round(-b('holdin'))],
      ['القروض', this.round(-pre('loan:').reduce((a, r) => a + r.bal, 0))],
      ['صرف من جيبه (لموظفين)', neg(holders)]
    ];
    const profit = this.round(-R.filter(r => r.type === 'R' || r.type === 'X').reduce((a, r) => a + r.bal, 0));
    const equity = [
      ['رأس مال البداية (أرصدة افتتاحية)', this.round(-b('opening'))],
      ['حسابات الشركاء الجارية', this.round(-pre('partner:').reduce((a, r) => a + r.bal, 0))],
      ['أرباح متراكمة', profit],
      ['أرباح وزعت على الشركاء', this.round(-b('dist'))]
    ];
    const t = l => this.round(l.reduce((a, x) => a + x[1], 0));
    return { assets: assets.filter(x => Math.abs(x[1]) > 0.005), liab: liab.filter(x => Math.abs(x[1]) > 0.005), equity: equity.filter(x => Math.abs(x[1]) > 0.005),
      A: t(assets), L: t(liab), E: t(equity), diff: this.round(t(assets) - t(liab) - t(equity)) };
  },

  /* ---------- المطابقة مع أرصدة البرنامج (النهارده، مهما كانت الفترة المختارة) ---------- */
  get ledRecon() {
    const R = {}; this.ledTBOf('', this.today()).rows.forEach(r => { R[r.key] = r.bal; });
    const g = k => this.round(R[k] || 0), out = [];
    const chk = (name, book, app, acc) => { const d = this.round(book - app); out.push({ name, book: this.round(book) || 0, app: this.round(app) || 0, diff: d || 0, ok: Math.abs(d) < 1, acc }); };
    this.cashboxes.forEach(c => chk('خزنة: ' + c.Name, g('cash:' + c.ID), this.cashboxBalance(c.ID), 'cash:' + c.ID));
    const pb = this.balances.party;
    Object.keys(pb).forEach(n => { if (Math.abs(pb[n]) > 0.005 || Math.abs(g('party:' + n)) > 0.005) chk(n, g('party:' + n), pb[n], 'party:' + n); });
    this.holders.forEach(h => chk('عهدة: ' + h, g('holder:' + h), this.holderBalance(h), 'holder:' + h));
    this.workers.forEach(w => chk('عامل: ' + w.Name, -g('worker:' + w.ID), this.workerBalance(w.ID), 'worker:' + w.ID));
    this.partners.forEach(p => chk((p.Kind === 'مُقرض' ? 'قرض: ' : 'شريك: ') + p.Name, -g(this.ledPartnerAcc(p.ID)), this.partnerBalance(p.ID), this.ledPartnerAcc(p.ID)));
    chk('المخزون (الكمية × متوسط التكلفة)', g('inv'), this.stockValue(''), 'inv');
    if ((this.data.Cheques || []).length) { chk('شيكات وارد معلقة', g('chqin'), this.chequesPending('وارد'), 'chqin'); chk('شيكات صادر معلقة', -g('chqout'), this.chequesPending('صادر'), 'chqout'); }
    if (this.pendingHolds.length) chk('بضاعة تحت المعاينة', g('holdout') + g('holdin'), this.holdsNet, 'holdout');
    chk('مستخلص لسه ما اتصفاش', -g('pend'), this.deferredSortGain, 'pend');
    if (this.assets.length) chk('الأصول الثابتة بعد الإهلاك', g('fa') + g('accdep'), this.assets.filter(a => this.dateKey(a.Purchase_Date) <= this.today()).reduce((s, a) => s + this.assetBook(a), 0), 'fa');
    return out.sort((a, b) => (a.ok - b.ok) || Math.abs(b.diff) - Math.abs(a.diff));
  },
  get ledReconBad() { return this.ledRecon.filter(r => !r.ok); }
}));
