// A release-specific offline bundle; keep prior app's DB and storage untouched.
const CACHE_NAME='engineering-expense-v2.0.6';
const CORE=['./index.html','./db.js','./v2-core.js','./v2-app.js','./v2.css','./guide.js','./reminder.js','./guide-receipts.webp','./guide-scan.webp','./guide-organizer.webp','./libs/jsQR.js','./manifest.json','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
   const c=await caches.open(CACHE_NAME);
   await c.addAll(CORE.map(p=>new Request(p,{cache:'reload'})));
 })());
 // Do not force a waiting update on top of an active form.
});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Only remove app-owned old caches after the new bundle has installed.
 for(const k of await caches.keys())if(k.startsWith('engineering-expense-')&&k!==CACHE_NAME)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(self.registration.scope))return;
 if(r.mode==='navigate'){
   event.respondWith(caches.open(CACHE_NAME).then(c=>c.match('./index.html')).then(res=>res||fetch(r)));return;
 }
 const core=CORE.map(p=>new URL(p,self.registration.scope).href);
 if(core.includes(u.href))event.respondWith(caches.open(CACHE_NAME).then(c=>c.match(r)).then(res=>res||fetch(r)));
});
