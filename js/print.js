window.KhordaParts.push(() => ({
    /* ---------- الطباعة: كل المستندات والتقارير بقالب واحد (نفسه في نافذة الطباعة وملف PDF) ---------- */
    printCss(s) {
      // كل شركة بلونها: الخط اللي تحت الرأس، والعنوان، ورؤوس الجداول
      const c = this.coColor(this.company), tint = '#' + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(c.slice(i, i + 2), 16)) * .08).toString(16).padStart(2, '0')).join('');
      return `${s}{font-family:'Cairo',Tahoma,Arial,sans-serif;font-size:13px;line-height:1.6;color:#374151;direction:rtl;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        ${s} .pd-head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;padding-bottom:10px}
        ${s} .pd-head img{display:block;max-height:66px;max-width:210px;margin:0 0 6px}
        ${s} .pd-head h2{margin:0;font-size:20px;font-weight:700;line-height:1.4;color:${c}}
        ${s} .pd-head p{margin:0;font-size:12px;color:#6b7280;text-align:left}
        ${s} .pd-bar{height:3px;background:${c};margin:0 0 16px}
        ${s} h1{margin:0 0 2px;font-size:22px;font-weight:700;line-height:1.5;color:${c}}${s} h1 small{font-size:15px;font-weight:400;color:#374151}
        ${s} .pd-p{margin:0 0 12px}${s} .pd-p small{display:block;font-size:12px;color:#6b7280}${s} .pd-p b{display:block;font-size:16px;font-weight:700;color:#111827}${s} .pd-p span{display:block;font-size:12.5px}
        ${s} .pd-i{display:flex;flex-wrap:wrap;gap:8px 30px;margin:8px 0 14px}${s} .pd-i b{display:block;font-size:12px;font-weight:700;color:${c}}${s} .pd-i span{display:block;color:#111827}
        ${s} h3{margin:20px 0 0;font-size:15.5px;font-weight:700;color:#111827}${s} p{margin:6px 0 0}${s} p.muted{font-size:12.5px;color:#6b7280}
        ${s} table{width:100%;border-collapse:collapse;margin:6px 0 0}${s} thead{display:table-header-group}${s} tr{break-inside:avoid;page-break-inside:avoid}
        ${s} th{padding:6px 7px;border-bottom:2px solid ${c};font-size:12.5px;font-weight:700;color:#111827;text-align:right;vertical-align:bottom}
        ${s} td{padding:6px 7px;border-bottom:1px solid #e5e7eb;font-size:12.5px;text-align:right;vertical-align:top}${s} td b{font-weight:700;color:#111827}${s} td small{font-size:11.5px;color:#6b7280}
        ${s} .d{white-space:nowrap}${s} .n{text-align:left;white-space:nowrap}${s} .x{width:26px;color:#6b7280}
        ${s} tr.h td{background:${tint};font-weight:700;color:#111827}${s} tr.s td{border-top:1px solid #9ca3af;font-weight:700;color:#111827}
        ${s} tr.t td{border-top:2px solid ${c};border-bottom:0;font-size:13.5px;font-weight:700;color:#111827}${s} tr.i td:first-child{padding-right:20px}
        ${s} td.blank{border:1px solid #9ca3af;min-width:80px}
        ${s} .pd-tot{width:320px;margin:12px auto 0 0}${s} .pd-tot td{padding:5px 7px;font-size:13px}${s} .pd-tot .n{color:#111827}${s} .pd-tot tr.t td{font-size:15px;color:${c}}
        ${s} .pd-n{margin:14px 0 0}${s} .pd-n b{color:#111827}
        ${s} .sign{display:flex;gap:36px;margin:58px 0 0}${s} .sign span{flex:1;padding-top:5px;border-top:1px solid #9ca3af;font-size:12px;color:#6b7280;text-align:center}
        ${s} .pd-br{break-before:page;page-break-before:always;height:0}
        ${s} .pd-tk{max-width:440px;margin:0 auto;padding:16px;border:1px solid #d1d5db;border-radius:6px}`;
    },
    /* رأس الشركة: اللوجو والاسم من ناحية، والعنوان والتليفون ورقم التسجيل من الناحية التانية، وتحتهم خط بلونها */
    printHeader(brand) {
      const e = v => this.escape(v), logo = brand ? '' : this.logoOf(this), tax = this.taxOn ? this.setting('Tax_No', '') : '';
      const sub = brand ? brand.lines || [] : [this.setting('Shop_Address', ''), this.setting('Shop_Phone', ''), tax && 'رقم التسجيل الضريبي: \u200e' + tax].filter(Boolean);
      return `<div class="pd-head"><div>${logo ? `<img src="${logo}" alt="">` : ''}<h2>${e(brand ? brand.name : this.shopName)}</h2></div>${sub.length ? `<div>${sub.map(x => `<p>${e(x)}</p>`).join('')}</div>` : ''}</div><div class="pd-bar"></div>`;
    },
    /* مستند كامل:
     * title العنوان · no الرقم · party { l, n, x } الطرف · info [[الخانة، القيمة]] · tables [{ t, note, head, rows, cls, w }] · tot [[البند، القيمة، 't']] · notes [نص] · sign [اسم]
     * flt: الفلتر مكتوب في العنوان نفسه (no) فمبيتكررش في الخانات
     * الصف: مصفوفة خلايا، أو { k, c } (k: h عنوان مجموعة، s جمع، t إجمالي). الخلية: نص أو رقم أو { html } أو { t, s } (s عدد الأعمدة).
     * الأعمدة الرقمية بتتعرف لوحدها وبتتحط شمال. cls للي محتاج شكل خاص: x مسلسل، blank خانة فاضية للكتابة، r نص */
    docHtml(o) {
      if (this._pick) o = Object.assign({}, o, { info: (o.info || []).concat(this._pick.filter(z => !o.flt || z[0] !== 'الفلتر')) });
      if (this._xls) { this._xls.push(o); return ''; }
      const e = v => this.docEsc(v), str = v => v === null || v === undefined || v === false ? '' : typeof v === 'number' ? this.fmt(v) : v.t !== undefined ? str(v.t) : String(v);
      // علامة السالب تفضل على شمال الرقم جوه النص العربي
      const cell = v => v && v.html !== undefined ? v.html : e(str(v)).replace(/^\s*([-−+])\s?(?=[\d,.])/, '\u200e$1');
      const isNum = v => typeof v === 'number' || (!!v && v.html === undefined && /^[-−+\s]*[\d,.]+(\s?(%|ج|طن|كجم|ج\/طن|ج\/كجم|يوم))?$/.test(str(v).trim()) && !/^\d{4}-\d\d/.test(str(v)));
      const none = v => { const x = v && v.html !== undefined ? v.html : str(v).trim(); return !x || x === '—'; };
      const table = T => {
        const cols = Math.max((T.head || []).length, ...T.rows.map(r => (r.c || r).reduce((n, v) => n + ((v && v.s) || 1), 0)), 1), body = T.rows.filter(r => !r.k).map(r => r.c || r).filter(r => !r.some(v => v && v.s));
        const num = Array.from({ length: cols }, (_, j) => { const c = (T.cls || [])[j]; if (c) return c === 'n'; const vs = (body.length ? body : T.rows.map(r => r.c || r)).map(r => r[j]).filter(v => !none(v)); return vs.length > 0 && vs.every(isNum); }), day = num.map((x, j) => !x && body.some(r => /^\d{4}-\d\d-\d\d/.test(str(r[j]))));
        const cl = j => { const c = (T.cls || [])[j]; return c === 'blank' ? ' class="blank"' : c === 'x' ? ' class="x"' : num[j] ? ' class="n"' : day[j] ? ' class="d"' : ''; };
        const row = r => { let j = 0; return `<tr${r.k ? ` class="${r.k}"` : ''}>${(r.c || r).map(v => { const s = (v && v.s) || 1, h = `<td${s > 1 ? ` colspan="${s}"` : r.k && (T.cls || [])[j] === 'blank' ? '' : cl(j)}>${cell(v)}</td>`; j += s; return h; }).join('')}</tr>`; };
        return `${T.t ? `<h3>${e(T.t)}</h3>` : ''}${[].concat(T.note || []).filter(Boolean).map(n => `<p class="muted">${e(n)}</p>`).join('')}`
          + (!T.rows.length ? (T.none ? `<p class="muted">${e(T.none)}</p>` : '') : `<table>${T.head ? `<thead><tr>${T.head.map((h, j) => `<th${num[j] ? ' class="n"' : (T.cls || [])[j] === 'x' ? ' class="x"' : ''}>${e(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${T.rows.map(row).join('')}</tbody></table>`);
      };
      const info = (o.info || []).filter(x => x && !none(x[1])), tot = (o.tot || []).filter(Boolean), pt = o.party;
      const html = this.printHeader(o.brand)
        + (pt && pt.n ? `<div class="pd-p"><small>${e(pt.l)}</small><b>${e(pt.n)}</b>${(pt.x || []).filter(Boolean).map(x => `<span>${e(x)}</span>`).join('')}</div>` : '')
        + `<h1>${e(o.title)}${o.no ? ` <small>${e(o.no)}</small>` : ''}</h1>`
        + (info.length ? `<div class="pd-i">${info.map(([l, v]) => `<div><b>${e(l)}</b><span>${cell(v)}</span></div>`).join('')}</div>` : '')
        + (o.tables || []).filter(Boolean).map(table).join('')
        + (tot.length ? `<table class="pd-tot"><tbody>${tot.map(([l, v, k]) => `<tr${k ? ` class="${k}"` : ''}><td>${e(l)}</td><td class="n">${cell(v)}</td></tr>`).join('')}</tbody></table>` : '')
        + (o.notes || []).filter(Boolean).map(n => `<p class="pd-n">${n.html !== undefined ? n.html : e(n)}</p>`).join('')
        + (o.sign ? `<div class="sign">${o.sign.map(x => `<span>${e(x)}</span>`).join('')}</div>` : '');
      return o.cls ? `<div class="${o.cls}">${html}</div>` : html;
    },
    // التاريخ يفضل 2026-12-25 حتى لو قبله كلام عربي، ولو فيه تاريخين جنب بعض كل واحد يفضل في مكانه
    docEsc(v) { return this.escape(v).replace(/(^|[^\d-])(\d{4}-\d\d(?:-\d\d)?(?: \d\d:\d\d)?)(?![\d-])/g, '$1\u200e$2\u200f'); },
    docLines(a) { return { html: a.map(t => this.docEsc(t)).join('<br>') }; },
    docRange(from, to) { return !from && !to ? 'كل الفترات' : (from ? 'من ' + this.fmtDate(from) : 'من البداية') + ' ' + (to ? 'إلى ' + this.fmtDate(to) : 'لحد النهارده'); },
    /* سطر أسفل كل صفحة: الشركة وتليفونها، ووقت الإصدار، ورقم الصفحة */
    printFoot() {
      const d = new Date();
      return { co: [this.shopName, this.setting('Shop_Phone', '')].filter(Boolean).join(' · '), at: 'صدر \u200e' + this.today() + ' ' + this.pad(d.getHours()) + ':' + this.pad(d.getMinutes()) + '\u200f · ' + this.user.username };
    },
    printHtml(title, body) {
      if (this._view) { this._view.push({ title, body }); return; } // الورقة نفسها على الشاشة (شكل «كشف»)، أو أوراق كذا شركة مع بعض
      if (this._xls) return this.exportExcel(this.safeName(title), this.docSheets(this._xls), title);
      if (this._pdfNext) { this._pdfNext = false; return this.makePdf(title, body); }
      const F = this.printFoot(), q = v => '"' + String(v).replace(/["\\\n<>]/g, ' ') + '"', ft = "font:400 9px 'Cairo',Tahoma,sans-serif;color:#6b7280";
      const css = this.printCss('body') + `body{padding:20px;max-width:800px;margin:auto}
        @page{size:A4;margin:12mm 11mm 15mm;@bottom-right{content:${q(F.co)};${ft}}@bottom-center{content:${q(F.at)};${ft}}@bottom-left{content:"صفحة " counter(page) " من " counter(pages);${ft}}}
        @media print{body{padding:0;max-width:none}}`;
      if (this.isNative && this.fsPlugin) {
        const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${this.escape(title)}</title><style>${css}</style></head><body>${body}</body></html>`;
        this.saveFile('prints/' + this.safeName(title) + '-' + Date.now() + '.html', new Blob([html], { type: 'text/html' }), true);
        return;
      }
      const w = window.open('', '_blank');
      if (!w) return this.notify('اسمح بالنوافذ المنبثقة للطباعة', 'error');
      w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${this.escape(title)}</title><link rel="stylesheet" href="${new URL('vendor/cairo/cairo.css', document.baseURI).href}">
        <style>${css}</style></head>
        <body>${body}<script>window.onload=function(){(document.fonts?document.fonts.ready:Promise.resolve()).then(function(){window.print()})}<\/script></body></html>`);
      w.document.close();
    },

    /* ---------- ملف PDF ملون للمشاركة (واتساب وغيره) ---------- */
    asPdf(fn) { this._pdfNext = true; try { fn(); } finally { this._pdfNext = false; } },
    /* نفس المستند كملف Excel: كل مستند في ورقة، وجداوله تحت بعض زي المطبوع، والأرقام أرقام تتجمع مش نص */
    asXls(fn) { this._xls = []; try { fn(); } finally { this._xls = null; } },
    docSheets(docs) {
      const units = this.uniq(['%', 'ج', 'طن', 'كجم', 'يوم'].concat(this.materials.map(m => String(m.Unit || '').trim()))).filter(Boolean), names = {};
      const plain = h => { const d = document.createElement('div'); d.innerHTML = String(h).replace(/<br\s*\/?>/g, ' · '); return d.textContent; };
      const text = v => v === null || v === undefined || v === false ? '' : v.html !== undefined ? plain(v.html) : v.t !== undefined ? text(v.t) : typeof v === 'number' ? v : String(v).replace(/[\u200e\u200f]/g, '');
      // «1,250.5 طن» بتتكتب رقم 1250.5 وشكله «طن». أرقام من غير فاصلة ولا وحدة برا أعمدة الأرقام (رقم شيك، تليفون) تفضل زي ما هي
      const cell = (v, n) => {
        const t = text(v), m = typeof t === 'number' ? ['', '', String(this.round(t)), ''] : n && t.match(/^\s*([-−+]?)\s?([\d,]*\d(?:\.\d+)?)\s?(\D*)$/), u = m ? m[3].trim() : '';
        if (!m || (u && !units.includes(u)) || (n === 'auto' && typeof t !== 'number' && !u && !/[,.]/.test(m[2]))) return t;
        const x = Number(m[2].replace(/,/g, '')) * (m[1] && m[1] !== '+' ? -1 : 1), dec = Math.min((m[2].split('.')[1] || '').length, 3);
        return { t: 'n', v: u === '%' ? Math.round(x * 1e4) / 1e6 : x, z: '#,##0' + (dec ? '.' + '0'.repeat(dec) : '') + (u === '%' ? '%' : u ? ' "' + u.replace(/"/g, '') + '"' : '') };
      };
      return docs.map(o => {
        const rows = [], gap = () => { if (rows.length) rows.push([]); }, info = (o.info || []).filter(x => x && text(x[1]) !== '').map(([l, v]) => [l, cell(v, 'auto')]);
        if (o.party && o.party.n) info.unshift([o.party.l, o.party.n].concat((o.party.x || []).filter(Boolean).map(text)));
        (o.tables || []).filter(Boolean).forEach(T => {
          gap();
          if (T.t) rows.push([T.t]);
          [].concat(T.note || []).filter(Boolean).forEach(n => rows.push([text(n)]));
          if (!T.rows.length) { if (T.none) rows.push([T.none]); return; }
          if (T.head) rows.push(T.head.slice());
          T.rows.forEach(r => rows.push((r.c || r).reduce((a, v) => { const c = (T.cls || [])[a.length]; return a.concat([cell(v, c ? c === 'n' : 'auto')], Array((v && v.s > 1 ? v.s : 1) - 1).fill('')); }, [])));
        });
        if ((o.tot || []).some(Boolean)) { gap(); o.tot.filter(Boolean).forEach(([l, v]) => rows.push([l, cell(v, 'auto')])); }
        if ((o.notes || []).some(Boolean)) { gap(); o.notes.filter(Boolean).forEach(n => rows.push([text(n)])); }
        // اسم الورقة: رقم المستند لو في الملف كذا مستند
        const base = String(docs.length > 1 && o.no || o.title).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 28), k = names[base] = (names[base] || 0) + 1;
        return { name: k > 1 ? base + ' ' + k : base, info: (o.no ? [[o.title, text(o.no)]] : []).concat(info), rows };
      });
    },
    async makePdf(title, body) {
      if (this.loading) return;
      if (!document.getElementById('pdfStyle')) {
        const st = document.createElement('style'); st.id = 'pdfStyle';
        document.head.appendChild(st);
      }
      // لون الشركة المفتوحة دلوقتي
      document.getElementById('pdfStyle').textContent = this.printCss('.pdf-render') + '.pdf-render{position:fixed;top:0;left:-10000px;width:780px;background:#fff;padding:0;z-index:-1}.pdf-render .pd{padding:4px;background:#fff}';
      this.loading = true; this.loadingText = 'جاري تجهيز ملف PDF...';
      const box = document.createElement('div');
      box.className = 'pdf-render';
      box.innerHTML = '<div class="pd">' + body + '</div>';
      document.body.appendChild(box);
      try {
        await this.loadScript('vendor/html2pdf/html2pdf.bundle.min.js');
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        let blob;
        try { blob = await this.nativePdf(box.firstElementChild); }
        catch (err) { blob = await this.canvasPdf(box); }
        const name = this.safeName(title) + ' ' + this.today() + '.pdf';
        if (this.isNative && this.fsPlugin) { await this.saveFile('pdf/' + name, blob, true); return; }
        const file = new File([blob], name, { type: 'application/pdf' });
        if (this.pdfW.url) URL.revokeObjectURL(this.pdfW.url);
        this.pdfW = { show: true, file, name, title, url: URL.createObjectURL(blob), canShare: !!(navigator.canShare && navigator.canShare({ files: [file] })) };
      } catch (e) {
        this.notify('تعذّر إنشاء ملف PDF: ' + (e.message || e), 'error');
      } finally {
        box.remove();
        this.loading = false; this.loadingText = '';
      }
    },
    async toDataUrl(url) {
      const blob = await (await fetch(url)).blob();
      return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
    },
    async pdfFonts() {
      if (this._pdfFonts) return this._pdfFonts;
      let fonts = '';
      for (const w of [400, 700, 900]) {
        for (const [sub, range] of [['arabic', 'U+0600-06FF,U+0750-077F,U+200C-200E,U+FB50-FDFF,U+FE70-FEFC'], ['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2212']]) {
          const data = await this.toDataUrl('vendor/cairo/cairo-' + sub + '-' + w + '-normal.woff2');
          fonts += "@font-face{font-family:'Cairo';font-weight:" + w + ';src:url(' + data + ") format('woff2');unicode-range:" + range + ';}';
        }
      }
      return (this._pdfFonts = fonts);
    },
    async newJsPdf() {
      return html2pdf().set({ jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }, html2canvas: { scale: 1 } }).from(document.createElement('div')).toPdf().get('pdf');
    },
    /** يرسم التقرير بمحرك المتصفح نفسه (نص عربي سليم) ثم يقسّمه على صفحات A4 بدون قطع السطور */
    async nativePdf(el) {
      const W = el.offsetWidth, H = el.scrollHeight, S = Math.max(1, Math.min(2, 32000 / H));
      const top0 = el.getBoundingClientRect().top, left0 = el.getBoundingClientRect().left;
      const rects = [...el.querySelectorAll('tr, h1, h2, h3, p, .pd-head, .pd-p, .pd-i, .sign')]
        .map(x => { const r = x.getBoundingClientRect(); return { t: r.top - top0, b: r.bottom - top0 }; });
      // العنوان ما يفضلش لوحده آخر الصفحة: بينزل مع أول سطرين من جدوله
      for (const h of el.querySelectorAll('h3')) { let n = h.nextElementSibling; while (n && n.tagName === 'P') n = n.nextElementSibling; if (n && n.tagName === 'TABLE' && n.rows.length) rects.push({ t: h.getBoundingClientRect().top - top0, b: n.rows[Math.min(1, n.rows.length - 1)].getBoundingClientRect().bottom - top0 }); }
      const breaks = [...el.querySelectorAll('.pd-br')].map(x => x.getBoundingClientRect().top - top0);
      const M = { t: 10, x: 8, b: 15 };
      const pageW = 210 - 2 * M.x, pageH = 297 - M.t - M.b;
      const pagePx = Math.floor(W * pageH / pageW);
      // رأس الجدول يتكرر أعلى كل صفحة يبدأ فيها الجدول من المنتصف
      const heads = [...el.querySelectorAll('table')].map(t => {
        const r = t.getBoundingClientRect(), first = t.rows[0], th = first && first.querySelector('th') ? first.getBoundingClientRect() : null;
        return th ? { b: r.bottom - top0, ht: th.top - top0, hh: th.height } : null;
      }).filter(Boolean);
      const headAt = y => heads.find(h => y > h.ht + h.hh + 1 && y < h.b - 1);
      const cuts = [0], pageHead = [null];
      for (;;) {
        const start = cuts[cuts.length - 1], ph = pageHead[pageHead.length - 1], end = start + pagePx - (ph ? ph.hh : 0), br = breaks.find(y => y > start + 1 && y <= end);
        if (br !== undefined) { cuts.push(Math.ceil(br)); pageHead.push(null); continue; }
        if (H <= end) break;
        let cut = end, moved = true;
        while (moved) { moved = false; for (const r of rects) if (r.t < cut - 1 && r.b > cut + 1 && r.t > start + 40) { cut = r.t; moved = true; } }
        cut = Math.floor(cut);
        cuts.push(cut); pageHead.push(headAt(cut) || null);
      }
      cuts.push(H);
      const clone = el.cloneNode(true);
      const PROPS = ['display', 'box-sizing', 'width', 'min-width', 'max-width', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
        'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'border-top', 'border-right', 'border-bottom', 'border-left',
        'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
        'background-color', 'color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align',
        'direction', 'white-space', 'vertical-align', 'flex-grow', 'flex-shrink', 'flex-basis', 'flex-direction', 'flex-wrap',
        'row-gap', 'column-gap', 'align-items', 'justify-content', 'opacity', 'overflow', 'border-collapse', 'height'];
      const src = [el, ...el.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')];
      src.forEach((o, i) => { const cs = getComputedStyle(o); dst[i].setAttribute('style', PROPS.map(k => k + ':' + cs.getPropertyValue(k)).join(';')); dst[i].removeAttribute('class'); });
      clone.style.width = W + 'px';
      for (const img of clone.querySelectorAll('img')) img.setAttribute('src', await this.toDataUrl(img.getAttribute('src')));
      const css = (await this.pdfFonts()).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W * S + '" height="' + H * S + '" viewBox="0 0 ' + W + ' ' + H + '">' +
        '<foreignObject x="0" y="0" width="' + W + '" height="' + H + '"><div xmlns="http://www.w3.org/1999/xhtml" style="width:' + W + 'px;background:#fff">' +
        '<style>' + css + '</style>' + new XMLSerializer().serializeToString(clone) + '</div></foreignObject></svg>';
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('svg')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      if (img.decode) await img.decode().catch(() => {});
      await new Promise(r => setTimeout(r, 60));
      // نقطة على خط الشركة للتأكد إن المتصفح رسم المستند فعلاً، وإلا نستخدم الطريقة البديلة
      const bar = el.querySelector('.pd-bar'), br = bar && bar.getBoundingClientRect(), rgb = bar && getComputedStyle(bar).backgroundColor.match(/\d+/g).map(Number);
      const probe = br ? { x: br.left - left0 + br.width / 2, y: br.top - top0 + br.height / 2 } : null, foot = this.printFoot();
      const pdf = await this.newJsPdf();
      const blank = pdf.internal.getNumberOfPages();
      for (let i = 0; i < cuts.length - 1; i++) {
        const y = cuts[i], ph = pageHead[i], hd = ph ? ph.hh : 0, h = cuts[i + 1] - y + hd;
        const c = document.createElement('canvas');
        c.width = W * S; c.height = Math.ceil(h * S);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        if (ph) ctx.drawImage(img, 0, ph.ht * S, W * S, hd * S, 0, 0, W * S, hd * S);
        ctx.drawImage(img, 0, y * S, W * S, (h - hd) * S, 0, hd * S, W * S, (h - hd) * S);
        if (i === 0 && probe) {
          const px = ctx.getImageData(Math.round(probe.x * S), Math.round(probe.y * S), 1, 1).data;
          if (rgb.slice(0, 3).some((v, k) => Math.abs(v - px[k]) > 24)) throw new Error('render check failed');
        }
        pdf.addPage('a4', 'portrait');
        pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', M.x, M.t, pageW, h * pageW / W);
        this.pdfFoot(pdf, foot, i + 1, cuts.length - 1);
      }
      for (let k = blank; k >= 1; k--) pdf.deletePage(k);
      return pdf.output('blob');
    },
    pdfFoot(pdf, F, i, n) {
      const W = 780, H = 22, S = 2, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * S; c.height = H * S; x.scale(S, S);
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#d1d5db'; x.fillRect(0, 0, W, 1);
      x.fillStyle = '#6b7280'; x.font = "400 10.5px 'Cairo',Tahoma,sans-serif"; x.direction = 'rtl'; x.textBaseline = 'middle';
      [[F.co, 'right', W - 4], [F.at, 'center', W / 2], ['صفحة ' + i + ' من ' + n, 'left', 4]].forEach(([t, a, p]) => { x.textAlign = a; x.fillText(t, p, 13); });
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 8, 285, 194, 194 * H / W);
    },
    /* البديل: html2pdf مع وضع كل كلمة في عنصر مستقل حتى لا تضيع المسافات العربية */
    async canvasPdf(box) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), nodes = [];
      while (walker.nextNode()) if (/\S/.test(walker.currentNode.nodeValue) && /\s/.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
      nodes.forEach(n => {
        const frag = document.createDocumentFragment();
        n.nodeValue.split(/(\s+)/).forEach(part => { if (!part) return; const sp = document.createElement('span'); sp.textContent = /^\s+$/.test(part) ? ' ' : part; frag.appendChild(sp); });
        n.parentNode.replaceChild(frag, n);
      });
      const pdf = await html2pdf().set({
        margin: [10, 8, 15, 8], image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], before: '.pd-br', avoid: ['tr', 'h1', 'h3', '.pd-head', '.pd-p', '.pd-i', '.sign'] }
      }).from(box.firstElementChild).toPdf().get('pdf');
      const n = pdf.internal.getNumberOfPages(), foot = this.printFoot();
      for (let i = 1; i <= n; i++) { pdf.setPage(i); this.pdfFoot(pdf, foot, i, n); }
      return pdf.output('blob');
    },
    async sharePdf() {
      try { await navigator.share({ files: [this.pdfW.file], title: this.pdfW.title }); }
      catch (e) { if (e.name !== 'AbortError') this.notify('تعذّرت المشاركة، نزّل الملف ثم أرسله من واتساب', 'error'); }
    },
    downloadPdf() { this.download(this.pdfW.file, this.pdfW.name); },

    /* ---------- كشف الجرد: الرصيد الدفتري + عمود فاضي للجرد الفعلي ---------- */
    printStockCount() {
      const e = s => this.escape(s), mats = this.filteredMaterials;
      if (!mats.length) return this.notify('لا توجد أصناف للطباعة', 'error');
      const whs = this.stockWh ? [this.stockWh] : this.myWarehouses.map(w => w.ID);
      this.printHtml('كشف جرد ' + (this.stockWh ? this.whName(this.stockWh) : 'المخازن'), whs.map(wh => this.docHtml({
        title: 'كشف جرد', no: this.whName(wh), info: [['تاريخ الجرد', this.today()], ['التصنيف', this.stockCat], ['عدد الأصناف', mats.length]],
        tables: [{ head: ['#', 'الصنف', 'الرصيد الدفتري', 'الجرد الفعلي', 'الفرق', 'ملاحظات'], cls: ['x', 'r', 'n', 'blank', 'blank', 'blank'], rows: mats.map((m, i) => {
          const q = this.stockIn(m.ID, wh), packTxt = e(this.packText(m, q));
          return [i + 1, { html: `<b>${e(m.Name)}</b>${m.Category ? `<br><small>${e(m.Category)}</small>` : ''}` }, { html: `<b>${this.qfmt(q)}</b> ${e(m.Unit)}${packTxt ? `<br><small>${packTxt}</small>` : ''}` }, '', '', ''];
        }) }], sign: ['القائم بالجرد', 'المراجع', 'المدير']
      })).join('<div class="pd-br"></div>'));
    },
    /* الطرف في رأس المستند: اسمه وتليفونه ورقم تسجيله */
    docParty(l, name, tax) { const ph = this.partyPhone(name); return { l, n: name, x: [ph && 'ت: \u200e' + ph, tax && 'رقم التسجيل الضريبي: \u200e' + tax] }; },
    printInvoice(inv) {
      const ret = !!inv.Return_Of; if (ret) inv = this.posInv(inv);
      const e = s => this.escape(s), rest = inv.Total - inv.Paid;
      const hasScale = inv.lines.some(l => l.Gross), hasDisc = inv.lines.some(l => this.discText(l));
      this.printHtml((ret ? 'مرتجع ' : 'فاتورة ') + inv.ID, this.docHtml({
        title: (ret ? 'مرتجع ' : 'فاتورة ') + inv.Type, no: inv.ID, party: this.docParty(inv.Type === 'شراء' ? 'المورد' : 'العميل', inv.Party),
        info: [['التاريخ', this.fmtDate(inv.Date, true)], ret && ['عن فاتورة', inv.Return_Of], ['المخزن', this.whName(this.txWh(inv))], ['رقم العربية', inv.Truck_No], ['السواق', inv.Driver], ['سجّلها', inv.User]],
        tables: [{ head: ['#', 'الصنف'].concat(hasScale ? ['قائم', 'فارغ'] : [], ['الكمية', 'السعر'], hasDisc ? ['الخصم'] : [], ['القيمة']),
          cls: ['x', 'r'].concat(hasScale ? ['n', 'n'] : [], ['n', 'n'], hasDisc ? ['r'] : [], ['n']),
          rows: inv.lines.map((l, i) => {
            const bu = this.unitOf(l.Material_ID), unit = l.Pack_Name || this.unitT(bu), tk = !l.Pack_Name && this.kgU(bu);
            return [i + 1, l.Material_Name].concat(hasScale ? [l.Gross ? this.qfmt(this.numT(l.Gross, bu)) : '', l.Gross ? this.qfmt(this.numT(l.Tare, bu)) : ''] : [],
              [l.Pack_Name && !this.isTonPack(l.Pack_Name, l.Pack_Factor, bu) ? { html: `${this.fmt(l.Pack_Qty)} ${e(l.Pack_Name)}<br><small>(${e(this.qtyT(l.Qty, bu))})</small>` } : this.qtyT(l.Qty, bu), this.fmt(tk ? this.rnd(this.num(l.Unit_Price) * 1000, 2) : l.Unit_Price) + ' / ' + unit],
              hasDisc ? [this.discText(l)] : [], [this.num(l.Total)]);
          }) }],
        tot: [['الإجمالي', this.fmt(inv.Total) + ' ج', 't'], [ret ? 'اترد' : 'المدفوع', this.fmt(inv.Paid) + ' ج'], rest > 0.001 && [ret ? 'على الحساب' : 'المتبقي', this.fmt(rest) + ' ج', 's']],
        sign: ret ? ['المسلِّم', 'المستلِم'] : null,
        notes: [inv.Notes && { html: '<b>ملاحظات:</b> ' + e(inv.Notes) }]
      }));
    },
    /* تذكرة ميزان: قائم / فارغ / صافي لكل صنف + بيانات العربية */
    printTicket(inv) {
      const allKg = inv.lines.every(l => this.kgU(this.unitOf(l.Material_ID))), sum = inv.lines.reduce((s, l) => s + this.num(l.Qty), 0);
      this.printHtml('تذكرة ميزان ' + inv.ID, this.docHtml({
        cls: 'pd-tk', title: 'تذكرة ميزان', no: inv.ID, party: this.docParty(inv.Type === 'شراء' ? 'المورد' : 'العميل', inv.Party),
        info: [['التاريخ', this.fmtDate(inv.Date, true)], ['رقم العربية', inv.Truck_No || '..........'], ['السواق', inv.Driver || '..........']],
        tables: [{ head: ['الصنف', 'القائم', 'الفارغ', 'الصافي'], cls: ['r', 'n', 'n', 'n'],
          rows: inv.lines.map(l => { const u = this.unitOf(l.Material_ID); return [l.Material_Name, l.Gross ? this.qfmt(this.numT(l.Gross, u)) : '—', l.Gross ? this.qfmt(this.numT(l.Tare, u)) : '—', this.qtyT(l.Qty, u)]; })
            .concat([{ k: 't', c: [{ t: 'إجمالي الصافي', s: 3 }, allKg ? this.qtyT(sum, 'كجم') : this.fmt(sum)] }]) }],
        sign: ['الوزّان', 'السواق']
      }));
    },
    printMove(m) {
      const u = this.unitOf(m.Material_ID), q = v => this.moveQtyText(m, v), from = this.whName(m.From_Warehouse), T = m.Type;
      const t = T === 'نقل' ? { head: ['الصنف', 'مرسل', 'مستلم', 'هالك'], r: [q(m.Qty_Sent), q(m.Qty_Received), q(m.Waste_Qty)] }
        : T === 'جرد' ? { head: ['الصنف', 'دفتري', 'فعلي', 'الفرق'], r: [this.qtyT(m.Qty_Sent, u), this.qtyT(m.Qty_Received, u), this.qtyT(-this.num(m.Waste_Qty), u)] }
        : T === 'إضافة' ? { head: ['الصنف', 'الكمية المضافة'], r: [q(m.Qty_Received)] } : { head: ['الصنف', 'كمية الهالك'], r: [q(m.Waste_Qty)] };
      const title = T === 'نقل' ? 'إذن نقل بين المخازن' : T === 'هالك' ? 'محضر هالك' : T === 'إضافة' ? 'محضر إضافة مخزون' : 'محضر جرد';
      this.printHtml(title, this.docHtml({
        title, no: m.ID, info: [['التاريخ', this.fmtDate(m.Date, true)]].concat(T === 'نقل' ? [['من', from], ['إلى', this.whName(m.To_Warehouse)]] : [['المخزن', from]], [['سجّلها', m.User]]),
        tables: [{ head: t.head, cls: ['r', 'n', 'n', 'n'], rows: [[m.Material_Name].concat(t.r)] }], notes: [m.Notes && { html: '<b>ملاحظات:</b> ' + this.escape(m.Notes) }], sign: ['المسلِّم', 'المستلِم', 'المعتمد']
      }));
    },
    /* سند قبض أو صرف */
    printPayment(p) {
      const inn = p.Type === 'قبض', title = 'سند ' + p.Type;
      this.printHtml(title + ' ' + p.ID, this.docHtml({
        title, no: p.ID, party: this.docParty(inn ? 'استلمنا من' : 'صرفنا إلى', p.Party), info: [['التاريخ', this.fmtDate(p.Date, true)], [inn ? 'اتحط في' : 'اتدفع من', this.sourceLabel(p)], ['سجّله', p.User]],
        tot: [['المبلغ', this.fmt(p.Amount) + ' ج', 't']], notes: [p.Notes && { html: '<b>وذلك عن:</b> ' + this.escape(p.Notes) }], sign: inn ? ['الدافع', 'المستلم'] : ['المستلم', 'أمين الخزنة', 'المعتمد']
      }));
    },
    printLedger() {
      this.printHtml(this.ledgerTitle, this.docHtml({
        title: this.ledgerTitle, info: [['تاريخ الطباعة', this.today()], ['عدد الحركات', this.ledgerRows.filter(r => !r.opening).length]],
        tables: [{ head: ['التاريخ', 'البيان', this.ledgerCols[0], this.ledgerCols[1], 'الرصيد'], cls: ['r', 'r', 'n', 'n', 'n'],
          rows: this.ledgerRows.map(r => [r.opening ? '—' : this.fmtDate(r.date), r.desc, r.a || '', r.b || '', this.ledgerBalanceText(r.balance)]) }],
        tot: [['الرصيد النهائي', this.ledgerBalanceText(this.ledgerFinal), 't']]
      }));
    },
    printExpenses() {
      const sal = this.seeAll ? this.num(this.stats.salaries) : 0;
      this.printHtml('تقرير المصروفات', this.docHtml({
        title: 'تقرير المصروفات', info: [['الفترة', this.docRange(this.filter.from, this.filter.to)], ['المخزن', this.filter.wh && this.whName(this.filter.wh)]],
        tables: [{ head: ['التصنيف', 'العدد', 'الإجمالي'], cls: ['r', 'n', 'n'], rows: this.expenseByCategory.map(r => [r.cat, r.count, r.total]).concat(sal ? [['الرواتب والأجور', '—', sal]] : [], [{ k: 't', c: [{ t: 'الإجمالي', s: 2 }, this.expensesTotal + sal] }]) },
          { t: 'التفاصيل', head: ['التاريخ', 'التصنيف', 'البيان', 'من', 'المبلغ'], cls: ['r', 'r', 'r', 'r', 'n'], rows: this.expenseList.map(x => [this.fmtDate(x.Date), x.Category || 'غير مصنف', x.Description !== x.Category ? x.Description : '', this.sourceLabel(x), this.num(x.Amount)]) }]
      }));
    },
    printPayroll() {
      const R = this.payroll.rows;
      this.printHtml('كشف رواتب', this.docHtml({
        title: 'كشف رواتب', no: this.periodLabel(this.payroll.Period), info: [['تاريخ الطباعة', this.today()], ['عدد العمال', R.length]],
        tables: [{ head: ['العامل', 'أيام', 'المستحق', 'رصيد سابق', 'الصافي', 'المصروف', 'التوقيع'], cls: ['r', 'n', 'n', 'n', 'n', 'n', 'blank'],
          rows: R.map(r => [r.name, r.daily ? this.num(r.days) : '—', this.num(r.gross), r.balance, this.num(r.gross) + r.balance, this.num(r.amount), '']).concat([{ k: 't', c: [{ t: 'الإجمالي', s: 5 }, R.reduce((s, r) => s + this.num(r.amount), 0), { t: '', s: 1 }] }]) }]
      }));
    },
    /* بنود ملخص الفترة المقفلة: [البند، القيمة، التفاصيل، اللون] — للشاشة والطباعة */
    periodRows(s) {
      const f = v => this.fmt(v), R = [], add = (l, v, d, c) => R.push({ l, v, d: d || '', c: c || '' }), g = v => (this.num(v) < 0 ? 'neg' : ''), E = s.expenses || {}, P = s.sorting || {};
      add('المبيعات', f(s.sales.total), (s.sales.count || 0) + ' عملية');
      add('المشتريات', f(s.purchases.total), (s.purchases.count || 0) + ' عملية');
      add('مجمل ربح المبيعات', f(s.sales.profit), '', g(s.sales.profit));
      add('المصروفات', f(E.total), Object.entries(E.byCategory || {}).map(([k, v]) => k + ' ' + f(v)).join(' · '));
      add('الرواتب والأجور', f(s.salaries && s.salaries.cost));
      add('الهالك', f(s.waste && s.waste.value));
      if (P.extracts || P.settlements) add('الاستخلاص والتصفية', f(P.gain), (P.extracts || 0) + ' استخلاص بقيمة ' + f(P.extractValue || 0) + ' · ' + (P.settlements || 0) + ' تصفية لـ ' + f(P.settledQty || 0), g(P.gain));
      if (P.count) add('الفرز', f(P.gain), P.count + ' عملية · ' + this.qtyT(P.inputQty, 'كجم') + ' خام · التكلفة ' + f(P.inputCost) + ' · الناتج ' + f(P.outputValue) + ' · هالك ' + this.qtyT(P.wasteQty, 'كجم'), g(P.gain));
      if (s.partners && s.partners.goodsValue) add('ربح بضاعة الشركاء', f(s.partners.goodsValue - s.partners.goodsCost));
      if (s.assets && (s.assets.depreciation || s.assets.disposalGain)) { add('إهلاك الأصول', f(s.assets.depreciation)); add('مكسب/خسارة بيع أصول', f(s.assets.disposalGain), '', g(s.assets.disposalGain)); }
      if (s.adjustments) { add('فروق جرد الخزن', f(s.adjustments.cash), '', g(s.adjustments.cash)); add('الشطب والخصومات', f(s.adjustments.writeOffs), '', g(s.adjustments.writeOffs)); }
      return R;
    },
    periodMats(s) {
      const uOf = k => (this.materials.find(m => String(m.Name).trim() === String(k).trim()) || {}).Unit || '', q = (v, k) => this.qtyT(v, uOf(k));
      return Object.entries(s.byMaterial || {}).map(([k, r]) => [k, q(r.buyQty, k), q(r.sellQty, k), q(r.wasteQty, k), this.fmt(r.buyValue), this.fmt(r.sellValue)]);
    },
    printPeriod(p) {
      this.printHtml('ملخص فترة', this.docHtml({
        title: 'ملخص فترة مقفلة', no: 'حتى ' + this.fmtDate(p.Cutoff), info: [['من', p.s.from && this.fmtDate(p.s.from)], ['إلى', this.fmtDate(p.Cutoff)], ['أُقفلت', this.fmtDate(p.Closed_At, true)]],
        tables: [{ head: ['البند', 'التفاصيل', 'القيمة'], cls: ['r', 'r', 'n'], rows: this.periodRows(p.s).map(r => [r.l, r.d, r.v]).concat([{ k: 't', c: [{ t: 'صافي الربح', s: 2 }, this.fmt(p.s.netProfit)] }]) },
          { t: 'حركة الأصناف', head: ['الصنف', 'مشتريات', 'مبيعات', 'هالك', 'قيمة الشراء', 'قيمة البيع'], cls: ['r', 'n', 'n', 'n', 'n', 'n'], rows: this.periodMats(p.s) }]
      }));
    }
}));
