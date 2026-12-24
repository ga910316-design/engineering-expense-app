/* Isolated onboarding. No expenses/settings are read or changed. */
(function(){
'use strict';
const PREFIX='yamao-guide-v1:';
function detectPlatform(nav){
  const ua=String(nav.userAgent||'');
  if(/iPad|iPhone|iPod/i.test(ua)||(/Mac/i.test(String(nav.platform||''))&&Number(nav.maxTouchPoints)>1))return 'ios';
  if(/Android/i.test(ua)||String(nav.userAgentData?.platform||'').toLowerCase()==='android')return 'android';
  return 'desktop';
}
function isStandalone(nav,match){return nav.standalone===true||Boolean(match?.('(display-mode: standalone)')?.matches)||Boolean(match?.('(display-mode: fullscreen)')?.matches)||Boolean(match?.('(display-mode: window-controls-overlay)')?.matches)}
function initialScreen(standalone,platform,seen){
  if(standalone)return seen('installed-intro')?null:'intro';
  if((platform==='ios'||platform==='android')&&!seen('browser-install'))return 'install';
  return seen('browser-intro')?null:'intro';
}
if(typeof module==='object'&&module.exports){module.exports={detectPlatform,isStandalone,initialScreen};return}
const byId=id=>document.getElementById(id);
const dialog=byId('guideDialog');
if(!dialog)return;
let deferredInstall=null,nativeBusy=false,installedThisSession=false;
let screen='intro',platform=detectPlatform(navigator),selected=platform==='android'?'android':'ios',autoInstall=false,opening=false;
const sessionSeen=new Set();
const standalone=()=>isStandalone(navigator,typeof window.matchMedia==='function'?window.matchMedia.bind(window):undefined);
const introKey=()=>standalone()?'installed-intro':'browser-intro';
const seen=key=>{try{return sessionSeen.has(key)||localStorage.getItem(PREFIX+key)==='1'}catch{return sessionSeen.has(key)}};
const mark=key=>{sessionSeen.add(key);try{localStorage.setItem(PREFIX+key,'1')}catch{}};
const inApp=/Line\/|FBAN|FBAV|Instagram|MicroMessenger|GSA\//i.test(navigator.userAgent||'');
const sections={install:byId('guideInstall'),intro:byId('guideIntro'),workflow:byId('guideWorkflow'),organizer:byId('guideOrganizer')};
const titles={install:'guideTitle',intro:'guideIntroTitle',workflow:'guideWorkflowTitle',organizer:'guideOrganizerTitle'};
const footerNote=byId('guideFooterNote'),next=byId('guideNext'),back=byId('guideBack'),skip=byId('guideSkip'),nativeBtn=byId('guideNativeInstall'),installStatus=byId('guideInstallStatus');
function updateInstall(){
  byId('guideIOS').hidden=selected!=='ios';byId('guideAndroid').hidden=selected!=='android';
  for(const b of document.querySelectorAll('[data-guide-platform]'))b.setAttribute('aria-pressed',String(b.dataset.guidePlatform===selected));
  nativeBtn.hidden=selected!=='android'||platform!=='android'||!deferredInstall||standalone()||installedThisSession;
  nativeBtn.disabled=nativeBusy;
  byId('guideInstalled').hidden=!(standalone()||installedThisSession);
  byId('guideInstalled').textContent=standalone()?'目前已在獨立 App 模式中，不需要重複安裝。':'瀏覽器回報已安裝，請從手機主畫面或應用程式清單開啟。';
  byId('guideBrowserTip').hidden=!inApp||standalone();
  byId('homeInstall').hidden=standalone()||installedThisSession;
}
function show(name,focus=true){
  if(!sections[name])return;
  screen=name;
  for(const key of Object.keys(sections))sections[key].hidden=key!==screen;
  dialog.setAttribute('aria-labelledby',titles[screen]);
  byId('guideEyebrow').textContent=screen==='install'?'安裝教學':'新手指南';
  footerNote.textContent=screen==='intro'?'使用指南 1 / 3':screen==='workflow'?'使用指南 2 / 3':screen==='organizer'?'使用指南 3 / 3':'';
  back.hidden=screen!=='workflow'&&screen!=='organizer';
  next.textContent=screen==='install'?'了解使用方式':screen==='intro'?'下一步：報帳流程':screen==='workflow'?'下一步：票據收納':'開始使用';
  skip.textContent=screen==='install'?'稍後安裝，先使用網頁':'略過導覽';
  if(screen==='install')updateInstall();
  byId('guideScroll').scrollTop=0;
  if(focus)try{byId(titles[screen]).focus({preventScroll:true})}catch{}
}
function open(name,auto=false){
  if(dialog.open){show(name);return}
  if(document.querySelector('dialog[open]'))return;
  autoInstall=auto&&name==='install';
  show(name,false);
  try{opening=true;if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');show(name);opening=false}catch{opening=false}
}
function finish(){
  if(screen==='install'){mark('browser-install');if(autoInstall)mark('browser-intro')}
  else{mark(introKey());if(!standalone())mark('browser-install')}
  autoInstall=false;
  try{if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open')}catch{}
}
function toIntro(){if(!standalone())mark('browser-install');autoInstall=false;show('intro')}
for(const b of document.querySelectorAll('[data-guide-platform]'))b.addEventListener('click',()=>{selected=b.dataset.guidePlatform;updateInstall()});
byId('homeGuide').addEventListener('click',()=>open('intro'));
byId('settingsGuide').addEventListener('click',()=>open('intro'));
byId('homeInstall').addEventListener('click',()=>open('install'));
byId('settingsInstall').addEventListener('click',()=>open('install'));
byId('guideClose').addEventListener('click',finish);
skip.addEventListener('click',finish);
dialog.addEventListener('cancel',e=>{e.preventDefault();finish()});
dialog.addEventListener('close',()=>{if(opening)return;autoInstall=false});
back.addEventListener('click',()=>show(screen==='organizer'?'workflow':'intro'));
next.addEventListener('click',()=>{if(screen==='install')toIntro();else if(screen==='intro')show('workflow');else if(screen==='workflow')show('organizer');else finish()});
// Listen during page initialization. Some Android browsers expose a native prompt,
// while iOS and some Android versions require their browser menus.
window.addEventListener('beforeinstallprompt',e=>{if(platform!=='android'||standalone())return;e.preventDefault();deferredInstall=e;updateInstall()});
nativeBtn.addEventListener('click',async()=>{
 if(!deferredInstall||nativeBusy)return;
 const event=deferredInstall;
 deferredInstall=null;nativeBusy=true;updateInstall();
 try{
  await event.prompt();
  const choice=await event.userChoice;
  installStatus.hidden=false;
  if(choice?.outcome==='accepted'){
   mark('browser-install');installStatus.textContent='已接受安裝，請依手機提示完成，再從桌面開啟。';
  }else installStatus.textContent='已取消安裝，可以稍後從 Chrome 選單或設定的安裝教學重試。';
 }catch{installStatus.hidden=false;installStatus.textContent='無法開啟安裝提示，請使用 Chrome 選單手動安裝。'}
 finally{nativeBusy=false;updateInstall()}
});
window.addEventListener('appinstalled',()=>{installedThisSession=true;mark('browser-install');installStatus.hidden=false;installStatus.textContent='瀏覽器回報安裝完成，可回到主畫面開啟。';updateInstall()});
updateInstall();
const first=initialScreen(standalone(),platform,seen);
if(first)open(first,true);
})();
