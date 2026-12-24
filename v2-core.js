'use strict';
const V2_VERSION='2.0.6';
const BASE_CATEGORIES=[
 ['A010','專-交通費_載有稅額 (機票 /高鐵 /台鐵 /客運/停車)','交通費','2'],
 ['A011','專-交通費_收據 (機票 /高鐵 /台鐵 /客運/停車)','交通費','3'],
 ['A020','專-交通車資-計程車','交通費','3'],
 ['A030','專-住宿_發票','旅費-國內','1'],
 ['A041','專-交際餐飲_收據/發票','交際費','3'],
 ['A050','專-膳雜費_無憑證','旅費-國內','4'],
 ['A052','專-單日跨縣市公出補貼_無憑證','旅費-國內','4'],
 ['A060','專-加油單','交通費','1']
].map(([code,name,account,receiptType])=>({code,name,account,receiptType}));
const OLD_CATEGORIES=['交通費','油資','停車費','餐費','住宿費','採購費','工程雜支','其他費用'];
const ERP_COLUMNS=['序號','出差費用類別代號','出差費用類別名稱','憑証類別','發票憑證/號碼','會計科目名稱','賣方統一編號','費用發生日期','憑証日期','申報年月','金額','本幣稅額','本幣未稅金額','本幣總金額','數量/天數','扣抵本幣金額','專案代號','專案名稱','起始地點','到達地點','里程(公里)','備註','費用地區名稱','沖銷原幣金額','借支單別單號'];
const localDate=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const [y,m,d]=s.split('-').map(Number),v=new Date(y,m-1,d);return v.getFullYear()===y&&v.getMonth()===m-1&&v.getDate()===d}
function rocDate(s){return validDate(s)?String(Number(s.slice(0,4))-1911).padStart(3,'0')+'/'+s.slice(5,7)+'/'+s.slice(8,10):''}
function parseInvoiceQR(raw){
 const s=String(raw||'').trim();
 const m=/^([A-Z]{2}\d{8})(\d{7})(\d{4})([0-9a-fA-F]{8})([0-9a-fA-F]{8})(\d{8})(\d{8})([^\r\n]{24})(?=:|$)/.exec(s);
 if(!m)throw Error('不是可辨識的電子發票左側 QR Code。');
 const date=String(Number(m[2].slice(0,3))+1911)+'-'+m[2].slice(3,5)+'-'+m[2].slice(5,7);
 if(!validDate(date)||m[7]==='00000000')throw Error('發票日期或賣方統編格式異常，請手動確認。');
 const amount=parseInt(m[5],16),net=parseInt(m[4],16);
 if(!Number.isSafeInteger(amount)||amount<=0)throw Error('發票總金額無法辨識或為零，請手動輸入。');
 const knownNet=net>0&&net<=amount;
 return {invoiceNo:m[1],receiptDate:date,sellerTaxId:m[7],amount,netAmount:knownNet?net:null,taxAmount:knownNet?amount-net:null};
}
function createERPNote(x){return [x.site,x.work,rocDate(x.date),x.title,x.note].filter(Boolean).join(' ')}
function erpRow(x,i){return [i+1,x.categoryCode||'',x.category||'',x.receiptType||'',x.invoiceNo||'',x.account||'',x.sellerTaxId||'',x.date||'',x.receiptDate||'',x.declareMonth||'',x.erpAmount??'',x.taxAmount??'',x.netAmount??'',x.amount??'',x.quantity??'',x.deductAmount??'',x.projectCode||'',x.projectName||x.project||'',x.startPlace||'',x.endPlace||'',x.mileage??'',x.erpNote||createERPNote(x),x.region||'',x.offsetAmount??'',x.advanceNo||'']}
function csvCell(v){let s=String(v??'');if(typeof v!=='number'&&/^[\s\u0000-\u001f]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function makeCSV(rows){return '\uFEFF'+[ERP_COLUMNS,...rows.map(erpRow)].map(r=>r.map(csvCell).join(',')).join('\r\n')}
const EXTRA_KEY='engineering-expense-v2-settings';
function defaultExtra(){return {projects:[{code:'00000000',name:'非專案費用報銷'}],sites:[],works:['現場勘查','施工監工','設備安裝','收資測試','故障排除','教育訓練'],trips:[],customCategories:[]}}
function loadExtra(){const raw=localStorage.getItem(EXTRA_KEY);if(!raw)return defaultExtra();const a=JSON.parse(raw);if(!a||typeof a!=='object')throw Error('設定檔格式異常');return {...defaultExtra(),...a}}
function writeExtra(a){localStorage.setItem(EXTRA_KEY,JSON.stringify(a))}
function uid(){return crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2)}
function photoOK(s){return typeof s==='string'&&/^data:image\/(?:jpeg|jpg|png|gif|webp|heic|heif|bmp|avif|tiff|x-icon);base64,[a-z0-9+/=\s]+$/i.test(s)}
function downloadBlob(content,type,name){const u=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
// Same database and store as V1.1.3, merge only, one transaction, never overwrite existing IDs.
async function mergeExpenses(rows){const db=await openDatabase();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,'readwrite'),store=tx.objectStore(STORE_NAME);let inserted=0,skipped=0;tx.oncomplete=()=>{db.close();resolve({inserted,skipped})};tx.onabort=()=>{db.close();reject(tx.error||Error('備份匯入失敗'))};for(const row of rows){const get=store.get(row.id);get.onsuccess=()=>{if(get.result!==undefined){skipped++;return}store.add(row);inserted++}}})}
if(typeof module!=='undefined')module.exports={parseInvoiceQR,validDate,rocDate,createERPNote,erpRow,makeCSV,ERP_COLUMNS,BASE_CATEGORIES};
