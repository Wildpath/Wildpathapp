// Spelunking service worker.
// App files: network first (so every update shows up the next time you open the app), cache as the offline backup.
// Map pictures and libraries: cache first (fast and works with weak signal).
const VERSION='spelunking-v4';
const APP_CACHE='app-'+VERSION;
const TILE_CACHE='wildpath-tiles-v1';
const CORE=['./','wildpath.html','styles.css','data.js','mines.js','app.js','minemap.js','landmap.js','supabase.js','manifest.json','assets/icon-192.png','assets/icon-512.png','assets/logo-mountain-white.png'];
const TILE_HOSTS=['tile.openstreetmap.org','tiles.wmflabs.org','gis.blm.gov','cdn.jsdelivr.net','fonts.gstatic.com','fonts.googleapis.com'];

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(APP_CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('app-')&&k!==APP_CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim()));
});
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting();});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin===location.origin){
    e.respondWith(fetch(req).then(r=>{
      if(r&&r.ok){const copy=r.clone();caches.open(APP_CACHE).then(c=>c.put(req,copy));}
      return r;
    }).catch(()=>caches.match(req,{ignoreSearch:true}).then(c=>c||(req.mode==='navigate'?caches.match('wildpath.html'):undefined)||new Response('',{status:503}))));
    return;
  }
  if(TILE_HOSTS.some(h=>url.hostname===h||url.hostname.endsWith('.'+h))){
    e.respondWith(caches.open(TILE_CACHE).then(cache=>cache.match(req).then(hit=>hit||fetch(req).then(r=>{
      if(r&&(r.ok||r.type==='opaque'))cache.put(req,r.clone());
      return r;
    }).catch(()=>new Response('',{status:503})))));
  }
});
