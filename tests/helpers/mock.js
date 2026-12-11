// منطق النظام (backend.js) في Node مع HOST وهمي — للاختبارات السريعة بدون متصفح
const fs=require('fs'),vm=require('vm'),crypto=require('crypto');
// جدول بنفس واجهة engine.js (صفوف وأعمدة)
class Sheet{constructor(n){this.n=n;this.rows=[];}getName(){return this.n}
 getRange(r,c,nr=1,nc=1){const s=this;return{
  setValues(v){v.forEach((row,i)=>{while(s.rows.length<r+i)s.rows.push([]);row.forEach((x,j)=>s.rows[r-1+i][c-1+j]=x)});return this},
  setFontWeight(){return this},
  clearContent(){for(let i=0;i<nr;i++){const row=s.rows[r-1+i];if(row)for(let j=0;j<nc;j++)row[c-1+j]=''}return this},
  getValues(){const o=[];for(let i=0;i<nr;i++){o.push([]);for(let j=0;j<nc;j++)o[i].push((s.rows[r-1+i]||[])[c-1+j]??'')}return o}}}
 clearContents(){this.rows=[]}
 setFrozenRows(){} appendRow(r){let last=this.getLastRow();this.rows.length=last;this.rows.push(r.slice())}
 getLastRow(){let last=this.rows.length;while(last>0&&this.rows[last-1].every(v=>v===''||v==null))last--;return last}
 getLastColumn(){return Math.max(0,...this.rows.map(r=>r.length))}
 deleteRow(r){this.rows.splice(r-1,1)} getDataRange(){const s=this,w=s.getLastColumn(),n=s.getLastRow();return{getValues:()=>s.rows.slice(0,n).map(r=>{const x=r.slice();while(x.length<w)x.push('');return x})}}}
const pad=n=>String(n).padStart(2,'0');
function fmtDate(d,tz,f){return f.replace('yyyy',d.getUTCFullYear()).replace('yy',String(d.getUTCFullYear()).slice(2)).replace('MM',pad(d.getUTCMonth()+1)).replace('dd',pad(d.getUTCDate())).replace('HH',pad(d.getUTCHours())).replace('mm',pad(d.getUTCMinutes())).replace('ss',pad(d.getUTCSeconds()));}
function makeBackend(file){
 const sheets={},order=[],props={},files={};
 const b64u=b=>Buffer.from(b).toString('base64').replace(/\+/g,'-').replace(/\//g,'_');
 const HOST={db:{getSheetByName:n=>sheets[n]||null,insertSheet:n=>{const s=new Sheet(n);sheets[n]=s;order.push(s);return s},getSheets:()=>order.slice()},
  props:{get:k=>props[k]??null,set:(k,v)=>props[k]=String(v),del:k=>delete props[k]},
  uuid:()=>crypto.randomUUID(),sha256Hex:t=>crypto.createHash('sha256').update(String(t),'utf8').digest('hex'),
  hmacB64url:(v,k)=>b64u(crypto.createHmac('sha256',k).update(v).digest()),b64url:t=>b64u(Buffer.from(String(t),'utf8')),
  unb64url:s=>Buffer.from(String(s).replace(/-/g,'+').replace(/_/g,'/'),'base64').toString('utf8'),
  formatDate:fmtDate,tz:()=>'Africa/Cairo',saveFile:(name,mime,b64)=>{const id='LOCAL-'+crypto.randomUUID();files[id]={name,mime,b64};return id}};
 const ctx={console,Date,Math,JSON,String,Number,isNaN,Object,Array,HOST};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(file,'utf8'),ctx);
 const raw=(body)=>JSON.parse(JSON.stringify(ctx.handle(JSON.parse(JSON.stringify(body)))));
 const call=(action,data,token,extra)=>raw(Object.assign({action,data,token},extra||{}));
 return {ctx,sheets,props,call,raw,files};
}
module.exports={makeBackend};
