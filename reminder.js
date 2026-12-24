/* Local-first expense reminders. No push server, no expense writes. */
(function(root){
'use strict';
const KEY='yamao-reminder-v1';
const DAY=86400000;
const pad=n=>String(n).padStart(2,'0');
const dateString=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const timeOK=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&dateString(new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10)))===s;
const atTime=(day,time)=>new Date(+day.slice(0,4),+day.slice(5,7)-1,+day.slice(8,10),+time.slice(0,2),+time.slice(3,5),0,0);
const ordinal=day=>Date.UTC(+day.slice(0,4),+day.slice(5,7)-1,+day.slice(8,10))/DAY;
function addDays(day,n){const d=atTime(day,'12:00');d.setDate(d.getDate()+n);return dateString(d)}
function defaultSettings(){return {enabled:false,mode:'interval',days:7,monthDay:'25',time:'17:30',nextDate:''}}
function normalize(raw){const d=defaultSettings();if(!raw||typeof raw!=='object')return d;const num=Number(raw.days),m=String(raw.monthDay);return {enabled:raw.enabled===true,mode:raw.mode==='monthly'?'monthly':'interval',days:Number.isInteger(num)&&num>=1&&num<=365?num:d.days,monthDay:m==='last'||/^(?:[1-9]|1\d|2[0-8])$/.test(m)?m:d.monthDay,time:timeOK(raw.time)?raw.time:d.time,nextDate:validDay(raw.nextDate)?raw.nextDate:''}}
function monthlyDate(y,m,day){const d=new Date(y,m+1,0,12);if(day!=='last')d.setDate(+day);return dateString(d)}
function firstDate(settings,now=new Date(),includeCurrentMinute=true){
 const d=dateString(now);
 // Saving at HH:mm:ss must include the selected HH:mm in that same minute.
 const cutoff=includeCurrentMinute?new Date(now.getFullYear(),now.getMonth(),now.getDate(),now.getHours(),now.getMinutes(),0,0):now;
 const isNext=day=>includeCurrentMinute?atTime(day,settings.time)>=cutoff:atTime(day,settings.time)>cutoff;
 if(settings.mode==='monthly'){
  const t=monthlyDate(now.getFullYear(),now.getMonth(),settings.monthDay);
  return isNext(t)?t:monthlyDate(now.getFullYear(),now.getMonth()+1,settings.monthDay);
 }
 return isNext(d)?d:addDays(d,1);
}
function followingDate(settings,now=new Date()){
 const base=settings.nextDate;if(!validDay(base))return firstDate(settings,now,false);
 if(atTime(base,settings.time)>now)return base;
 if(settings.mode==='monthly')return firstDate(settings,now,false);
 const delta=ordinal(dateString(now))-ordinal(base);
 let n=Math.max(1,Math.floor(delta/settings.days));
 let day=addDays(base,n*settings.days);
 if(atTime(day,settings.time)<=now)day=addDays(day,settings.days);
 return day;
}
function summary(rows,now=new Date()){
 const month=dateString(now).slice(0,7),current={count:0,invoices:0,amount:0},older={count:0,invoices:0,amount:0};
 for(const x of rows||[]){
  if(!x||x.status==='entered'||!validDay(x.date))continue;
  const m=x.date.slice(0,7),bucket=m===month?current:m<month?older:null;if(!bucket)continue;
  bucket.count++;const a=Number(x.amount);if(Number.isFinite(a))bucket.amount+=a;
  const t=String(x.receiptType||''),n=String(x.invoiceNo||'').replace(/[-\s]/g,'').toUpperCase();
  if(t==='1'||(t!=='4'&&/^[A-Z]{2}\d{8}$/.test(n)))bucket.invoices++;
 }
 for(const b of [current,older])b.amount=Math.round(b.amount*100)/100;
 return {month,current,older};
}
function calendarFile(settings,now=new Date(),uid='yamao-'+now.getTime()){
 const day=followingDate(settings,now),dt=day.replace(/-/g,'')+'T'+settings.time.replace(':','')+'00';
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const rrule=settings.mode==='monthly'?'FREQ=MONTHLY;BYMONTHDAY='+(settings.monthDay==='last'?'-1':settings.monthDay):'FREQ=DAILY;INTERVAL='+settings.days;
 // Floating time means the calendar's local clock. No personal expense info in exported calendar.
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yamao//Expense Reminder//ZH-TW','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+uid+'@yamao-expense','DTSTAMP:'+stamp,'DTSTART:'+dt,'DURATION:PT5M','RRULE:'+rrule,'SUMMARY:ㄚ貓報帳：整理待輸入 ERP 費用','DESCRIPTION:開啟 ㄚ貓報帳查看待輸入 ERP 的本月費用、發票及金額。','BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY','DESCRIPTION:記得整理報帳紀錄','END:VALARM','END:VEVENT','END:VCALENDAR'];
 // RFC 5545: fold lines at 75 octets without splitting a UTF-8 character.
 const encoder=new TextEncoder();
 return lines.map(line=>{let out='',len=0;for(const char of line){const n=encoder.encode(char).length;if(len+n>75){out+='\r\n ';len=1}out+=char;len+=n}return out}).join('\r\n')+'\r\n';
}
const api={KEY,defaultSettings,normalize,summary,firstDate,followingDate,calendarFile,atTime};
if(typeof module==='object'&&module.exports){module.exports=api;return}
root.YamaoReminder=api;
let settings=defaultSettings(),access=true,ctx=null,rows=[],timer=0,initialized=false;
const $=id=>document.getElementById(id);
const money=n=>'NT$'+Number(n||0).toLocaleString('zh-TW',{maximumFractionDigits:2});
const statusText=t=>{$('reminderSaveStatus').textContent=t};
function load(){try{const raw=localStorage.getItem(KEY);settings=normalize(raw?JSON.parse(raw):null);if(settings.enabled&&!settings.nextDate)settings.nextDate=firstDate(settings)}catch{access=false;settings=defaultSettings();statusText('提醒設定無法讀取；本次不啟用自動提醒。費用資料不受影響。')}}
function persist(next){try{localStorage.setItem(KEY,JSON.stringify(next));settings=next;access=true;return true}catch{access=false;statusText('手機儲存空間或瀏覽器設定限制，未能儲存提醒。請稍後再試。');return false}}
function frequency(s){return s.mode==='monthly'?(s.monthDay==='last'?'每月最後一天':'每月 '+s.monthDay+' 日'):(s.days===1?'每天':'每 '+s.days+' 天')}
function fillForm(){
 $('reminderEnabled').checked=settings.enabled;$('reminderMode').value=settings.mode;$('reminderDays').value=settings.days;$('reminderMonthDay').value=settings.monthDay;$('reminderTime').value=settings.time;
 updateFields();
}
function updateFields(){const monthly=$('reminderMode').value==='monthly';$('reminderIntervalField').hidden=monthly;$('reminderMonthlyField').hidden=!monthly;$('reminderDays').disabled=monthly;$('reminderMonthDay').disabled=!monthly}
function showSchedule(){const text=settings.enabled&&access?'已啟用 · '+frequency(settings)+' '+settings.time+' · 下次 '+settings.nextDate:'未啟用定期提醒';$('reminderSchedule').textContent=text;$('reminderHomeStatus').textContent=settings.enabled&&access?'已設定 '+frequency(settings)+'提醒':'尚未設定提醒';$('reminderCalendar').disabled=!settings.enabled||!access;}
function updateTotals(t){
 $('reminderMonthLabel').textContent=t.month.slice(0,4)+' 年 '+Number(t.month.slice(5,7))+' 月';
 $('reminderMonthCount').textContent=t.current.count+' 筆';$('reminderInvoiceCount').textContent=t.current.invoices+' 筆';$('reminderMonthAmount').textContent=money(t.current.amount);
 $('reminderOlder').hidden=!t.older.count;$('reminderOlderText').textContent='以前月份另有 '+t.older.count+' 筆待輸入 · '+money(t.older.amount);
 $('reminderViewMonth').disabled=!t.current.count;$('reminderViewAll').hidden=!t.older.count;
 $('reminderPopupMonth').textContent=Number(t.month.slice(5,7))+' 月待輸入 ERP';
 $('reminderPopupCount').textContent=t.current.count+' 筆費用（其中發票 '+t.current.invoices+' 筆）';
 $('reminderPopupAmount').textContent=money(t.current.amount);
 $('reminderPopupOlder').hidden=!t.older.count;$('reminderPopupOlder').textContent='以前月份另有 '+t.older.count+' 筆 · '+money(t.older.amount);
 $('reminderPopupViewMonth').hidden=!t.current.count;
}
function displayPopup(t,test=false){
 const d=$('reminderDialog');
 if(document.querySelector('dialog[open]'))return false;
 updateTotals(t);
 $('reminderDialogTitle').textContent=test?'報帳提醒測試':'該整理報帳囉！';
 $('reminderDialogCopy').textContent=test?'這是測試提醒，不會變更你的定期提醒時間。':'記得將尚未輸入 ERP 的費用及憑證整理完成。';
 $('reminderDismiss').textContent=test?'關閉測試':'下次再提醒';
 try{d.showModal();return true}catch{return false}
}
const systemText=t=>{$('reminderSystemStatus').textContent=t};
function systemAvailable(){return Boolean(root.Notification&&typeof root.Notification.requestPermission==='function'&&root.navigator?.serviceWorker?.getRegistration)}
async function showSystemNotification(t,test=false){
 if(!systemAvailable()||root.Notification.permission!=='granted')return false;
 const registration=await root.navigator.serviceWorker.getRegistration();
 if(!registration?.active||typeof registration.showNotification!=='function')throw Error('通知服務尚未就緒');
 const body=test?'手機通知測試成功。定期提醒時間維持不變。':('本月 '+t.current.count+' 筆待輸入 ERP（發票 '+t.current.invoices+' 筆）'+(t.older.count?'，以前月份另有 '+t.older.count+' 筆':'')+'。');
 await registration.showNotification(test?'ㄚ貓報帳｜測試通知':'ㄚ貓報帳｜報帳提醒',{body,icon:new URL('./icons/icon-192.png',registration.scope).href,tag:test?'yamao-reminder-test':'yamao-reminder',data:{yamaoReminder:true}});
 return true;
}
async function testSystemNotification(){
 if(!systemAvailable()){systemText('此瀏覽器不支援手機通知，可使用 APP 內提醒或行事曆。');return}
 const b=$('reminderSystemTest');b.disabled=true;
 try{
  // The permission request must start directly from this deliberate button press.
  const permission=root.Notification.permission==='default'?await root.Notification.requestPermission():root.Notification.permission;
  if(permission!=='granted'){systemText('通知尚未授權，請檢查手機通知設定；APP 內提醒仍可用。');return}
  const sent=await showSystemNotification(summary(rows),true);
  systemText(sent?'已送出測試通知，請查看通知中心。':'無法送出測試通知，請使用 APP 內提醒。');
 }catch(e){systemText('手機通知未送出，請確認已從主畫面開啟 APP、通知權限及離線快取；APP 內提醒仍可用。')}
 finally{b.disabled=false}
}
function tick(now=new Date()){
 if(!initialized||!ctx.isReady()||document.hidden)return;
 const t=summary(rows,now);updateTotals(t);showSchedule();
 if(!access||!settings.enabled||!validDay(settings.nextDate)||now<atTime(settings.nextDate,settings.time))return;
 if(!ctx.canInterrupt()||document.querySelector('dialog[open]'))return;
 if(!t.current.count&&!t.older.count){persist({...settings,nextDate:followingDate(settings,now)});showSchedule();return}
 if(!displayPopup(t))return;
 // Advance only after a popup was displayed. Never modify expense records.
 persist({...settings,nextDate:followingDate(settings,now)});showSchedule();
 showSystemNotification(t).catch(()=>{});
}
function enqueue(){clearTimeout(timer);timer=setTimeout(()=>tick(),100)}
api.refresh=function(next){rows=Array.isArray(next)?next:[];if(initialized){updateTotals(summary(rows));enqueue()}};
api.check=enqueue;
api.setup=function(options){
 if(initialized)return;ctx=options;initialized=true;load();fillForm();showSchedule();updateTotals(summary(rows));
 $('reminderMode').addEventListener('change',updateFields);
 $('reminderForm').addEventListener('submit',e=>{
  e.preventDefault();if(!ctx.isReady())return;
  const raw={enabled:$('reminderEnabled').checked,mode:$('reminderMode').value,days:Number($('reminderDays').value),monthDay:$('reminderMonthDay').value,time:$('reminderTime').value};
  if((raw.mode==='interval'&&(!Number.isInteger(raw.days)||raw.days<1||raw.days>365))||!timeOK(raw.time)){statusText('請輸入 1 至 365 天與有效的提醒時間。');return}
  const next=normalize(raw);
  const same=settings.enabled&&next.enabled&&settings.mode===next.mode&&settings.time===next.time&&(next.mode==='interval'?settings.days===next.days:settings.monthDay===next.monthDay)&&validDay(settings.nextDate);
  next.nextDate=next.enabled?(same?settings.nextDate:firstDate(next)):'';
  if(persist(next)){statusText(next.enabled?'提醒設定已儲存。':'已關閉定期提醒。');showSchedule();fillForm();enqueue()}
 });
 $('reminderTest').addEventListener('click',()=>{if(ctx.isReady())displayPopup(summary(rows),true)});
 $('reminderSystemTest').addEventListener('click',testSystemNotification);
 $('reminderCalendar').addEventListener('click',()=>{
  if(!settings.enabled||!access)return;
  const uid=root.crypto?.randomUUID?.()||'calendar-'+Date.now();
  ctx.download(calendarFile(settings,new Date(),uid),'text/calendar;charset=utf-8','ㄚ貓報帳_定期提醒.ics');
  statusText('已建立行事曆檔。請在行事曆匯入或依下次提醒日期手動新增重複事件，並確認已設通知。');
 });
 $('reminderSettings').addEventListener('click',()=>ctx.openSettings());
 const go=(all=false)=>{if($('reminderDialog').open)$('reminderDialog').close();ctx.openPending(all?'':dateString(new Date()).slice(0,7))};
 $('reminderViewMonth').addEventListener('click',()=>go());$('reminderViewAll').addEventListener('click',()=>go(true));
 $('reminderPopupViewMonth').addEventListener('click',()=>go());$('reminderPopupViewAll').addEventListener('click',()=>go(true));
 $('reminderDismiss').addEventListener('click',()=>$('reminderDialog').close());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)enqueue()});
 window.addEventListener('pageshow',enqueue);window.addEventListener('focus',enqueue);
 document.addEventListener('close',enqueue,true);
 setInterval(()=>tick(),1000*5);
 enqueue();
};
})(typeof window!=='undefined'?window:globalThis);
