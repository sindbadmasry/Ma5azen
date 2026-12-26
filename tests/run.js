#!/usr/bin/env node
/**
 * يشغّل كل الاختبارات: node tests/run.js [backend|ui|firebase|all] [جزء من اسم الملف]
 * - backend: منطق النظام في Node (سريع، بدون متصفح)
 * - ui: التطبيق في متصفح Chromium (Playwright) على شركات محفوظة على الجهاز
 * - firebase: النظام الأونلاين على محاكي Firebase (يحتاج firebase-tools و Java)
 * الملفات بتشتغل مع بعض (JOBS=عدد، الافتراضي ضعف عدد المعالجات بحد أقصى 8)، واللي بيستخدم نفس البورت بيستنى دوره.
 * الاختبار ينجح لو انتهى بـ "N passed, 0 failed" أو "N ok, 0 failed" وكود خروج 0.
 */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const dir = __dirname, root = path.join(dir, '..');
const which = process.argv[2] || 'all', part = process.argv[3] || '';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort()
  .filter(f => which === 'all' || f.startsWith(which + '-') || f === which + '.test.js')
  .filter(f => !part || f.includes(part));
if (!files.length) { console.error('لا توجد اختبارات لـ ' + which); process.exit(1); }
const JOBS = Math.max(1, Number(process.env.JOBS) || Math.min(8, os.cpus().length * 2)); // معظم وقت اختبارات الواجهة انتظار مش حساب

// كل ملف محتاج إيه لوحده: بورت السيرفر، والمحاكي لاختبارات Firebase
const locksOf = f => {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const l = (src.match(/helpers\/server'\)\((\d+)\)/g) || []).map(x => 'port' + /(\d+)/.exec(x)[1]);
  if (f.startsWith('firebase')) l.push('emulator');
  return [...new Set(l)];
};
// الأطول الأول عشان الوقت الكلي يقل
const SLOW = ['ui-fuzz-balance.test.js', 'ui-report-views.test.js', 'ui-reports.test.js', 'ui-edit-select.test.js', 'firebase.test.js', 'firebase-limits.test.js', 'firebase-multi.test.js', 'ui-setup.test.js', 'ui-partners-sorting.test.js'];
const rank = f => { const i = SLOW.indexOf(f); return i < 0 ? SLOW.length : i; };

function runOne(f) {
  return new Promise(resolve => {
    const file = path.join(dir, f), t = Date.now();
    let cmd = process.execPath, args = [file];
    if (f.startsWith('firebase')) {
      const bin = path.join(root, 'node_modules', '.bin', 'firebase');
      cmd = fs.existsSync(bin) ? bin : 'firebase';
      args = ['emulators:exec', '--only', 'firestore,auth', '--project', 'demo-k', 'node ' + JSON.stringify(file)];
    }
    const p = spawn(cmd, args, { cwd: root });
    let out = '';
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
    const kill = setTimeout(() => { out += '\n(تعدّى الوقت المسموح)'; p.kill('SIGKILL'); }, f.startsWith('firebase') ? 600000 : 300000);
    const done = (status, err) => {
      clearTimeout(kill);
      const re = /(\d+) (?:passed|ok), (\d+) failed/g;
      let last = null, x;
      while ((x = re.exec(out))) last = x;
      const pass = !err && status === 0 && !!last && Number(last[2]) === 0;
      if (!pass) console.log('── ' + f + '\n' + out.split('\n').filter(l => !l.startsWith('✓ ')).slice(-40).join('\n') + (err ? '\n' + err.message : ''));
      console.log((pass ? '✓ ' : '✗ ') + f + (last ? ' — ' + last[1] + ' ناجح، ' + last[2] + ' فشل' : ' — لم يكتمل') + ' (' + Math.round((Date.now() - t) / 1000) + 'ث)');
      resolve({ pass, n: last ? Number(last[1]) : 0 });
    };
    p.on('error', e => done(1, e));
    p.on('close', code => done(code));
  });
}

(async () => {
  const t = Date.now(), queue = files.slice().sort((a, b) => rank(a) - rank(b)), held = new Set(), res = [];
  const locks = Object.fromEntries(files.map(f => [f, locksOf(f)]));
  await new Promise(resolve => {
    let running = 0;
    const next = () => {
      if (!queue.length && !running) return resolve();
      while (running < JOBS) {
        const i = queue.findIndex(f => !locks[f].some(l => held.has(l)));
        if (i < 0) return;
        const f = queue.splice(i, 1)[0];
        locks[f].forEach(l => held.add(l)); running++;
        runOne(f).then(r => { res.push(r); locks[f].forEach(l => held.delete(l)); running--; next(); });
      }
    };
    next();
  });
  const bad = res.filter(r => !r.pass).length, n = res.reduce((s, r) => s + r.n, 0);
  console.log('\n' + (bad ? bad + ' من ' + files.length + ' ملف فشل' : 'كل الاختبارات نجحت (' + files.length + ' ملف، ' + n + ' فحص)') + ' — ' + Math.round((Date.now() - t) / 1000) + 'ث');
  process.exit(bad ? 1 : 0);
})();
