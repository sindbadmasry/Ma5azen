#!/usr/bin/env node
/**
 * يشغّل كل الاختبارات: node tests/run.js [backend|ui|firebase|all]
 * - backend: منطق النظام في Node (سريع، بدون متصفح)
 * - ui: التطبيق في متصفح Chromium (Playwright) على شركة أوفلاين
 * - firebase: النظام الأونلاين على محاكي Firebase (يحتاج firebase-tools و Java)
 * الاختبار ينجح لو انتهى بـ "N passed, 0 failed" أو "N ok, 0 failed" وكود خروج 0.
 */
const { spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = __dirname, root = path.join(dir, '..');
const which = process.argv[2] || 'all';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.js')).sort()
  .filter(f => which === 'all' || f.startsWith(which + '-') || f === which + '.test.js');
if (!files.length) { console.error('لا توجد اختبارات لـ ' + which); process.exit(1); }

function runOne(f) {
  const file = path.join(dir, f);
  if (f.startsWith('firebase')) {
    const bin = path.join(root, 'node_modules', '.bin', 'firebase');
    const cmd = fs.existsSync(bin) ? bin : 'firebase';
    return spawnSync(cmd, ['emulators:exec', '--only', 'firestore,auth', '--project', 'demo-k', 'node ' + JSON.stringify(file)],
      { cwd: root, encoding: 'utf8', timeout: 600000 });
  }
  return spawnSync(process.execPath, [file], { cwd: root, encoding: 'utf8', timeout: 300000 });
}

let bad = 0;
const summary = [];
for (const f of files) {
  const t = Date.now();
  const r = runOne(f);
  const out = (r.stdout || '') + (r.stderr || '');
  const m = /(\d+) (?:passed|ok), (\d+) failed/g;
  let last = null, x;
  while ((x = m.exec(out))) last = x;
  const pass = !r.error && r.status === 0 && !!last && Number(last[2]) === 0;
  if (!pass) {
    bad++;
    console.log(out.split('\n').filter(l => !l.startsWith('✓ ')).slice(-40).join('\n'));
  }
  const line = (pass ? '✓ ' : '✗ ') + f + (last ? ' — ' + last[1] + ' ناجح، ' + last[2] + ' فشل' : ' — لم يكتمل') + ' (' + Math.round((Date.now() - t) / 1000) + 'ث)';
  console.log(line); summary.push(line);
}
console.log('\n' + (bad ? bad + ' من ' + files.length + ' ملف فشل' : 'كل الاختبارات نجحت (' + files.length + ' ملف)'));
process.exit(bad ? 1 : 0);
