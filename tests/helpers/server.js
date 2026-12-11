const http=require('http'),fs=require('fs'),path=require('path');const R=require('path').join(__dirname,'..','..');
const T={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml','.gs':'text/plain'};
// config.js بيتقدّم من غير إعدادات Firebase الحقيقية: الاختبارات ما تلمسش المشروع الحقيقي أبداً.
// اختبارات الواجهة تشتغل في الوضع التجريبي (على الجهاز)، واختبارات Firebase بتحط إعدادات المحاكي في localStorage.
const NO_REAL_FIREBASE='\nwindow.KHORDA_CONFIG.firebase = null;\n';
module.exports=port=>new Promise(r=>{const s=http.createServer((q,res)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(R,u==='/'?'index.html':u);if(!f.startsWith(R)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':T[path.extname(f)]||'application/octet-stream'});if(u==='/config.js')return res.end(fs.readFileSync(f,'utf8')+NO_REAL_FIREBASE);fs.createReadStream(f).pipe(res);}).listen(port,'127.0.0.1',()=>r(s));});
// لاختبارات page.route: نفس الملف لكن config.js من غير Firebase الحقيقي
module.exports.file=f=>path.basename(f)==='config.js'&&path.dirname(f)===R?{body:fs.readFileSync(f,'utf8')+NO_REAL_FIREBASE,contentType:'application/javascript'}:{path:f};
