// Spelunking service worker.
// App files: instant from the saved copy, refreshed in the background (fast start, works with no signal).
// A new release shows the "update ready" banner. Map libraries: saved after the first visit.
// Downloaded offline map tiles (USGS Topo) are served from their own cache.
const VERSION='spelunking-75014214';
const APP_CACHE='app-'+VERSION;
const TILE_CACHE='wildpath-tiles-v1';
const LIB_CACHE='spelunking-libs-v1';
const OFFLINE_CACHE='spelunking-offline-tiles-v1';
const CORE=["./","wildpath.html","app.js?v=94d5d2b0","data.js?v=8c922336","mines.js?v=d8998d16","minemap.js?v=f19ba11c","landmap.js?v=e40d6a03","offline.js?v=449ba428","styles.css?v=4ac6e926","supabase.js","manifest.json","assets/icon-192.png","assets/icon-512.png","assets/logo-mountain-white.png"];
const LIBS=[
  'https://api.mapbox.com/mapbox-gl-js/v3.6.0/mapbox-gl.js',
  'https://api.mapbox.com/mapbox-gl-js/v3.6.0/mapbox-gl.css',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.11.0/dist/tabler-icons.min.css'
];
const TILE_HOSTS=['gis.blm.gov','cdn.jsdelivr.net','fonts.gstatic.com','fonts.googleapis.com'];
const USGS_HOST='basemap.nationalmap.gov';
// 1x1 transparent PNG, shown for a map tile that is not downloaded when there is no signal
const BLANK=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),c=>c.charCodeAt(0));

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(caches.open(APP_CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))));
  // Save the map libraries too, but never hold up the install on a slow connection
  caches.open(LIB_CACHE).then(l=>LIBS.forEach(async u=>{try{if(await l.match(u))return;const r=await fetch(u,{mode:'no-cors'});await l.put(u,r);}catch(err){}}));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('app-')&&k!==APP_CACHE).map(k=>caches.delete(k)))).then(()=>clients.claim()));
});
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting();});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);

  // Our own files: saved copy first, refresh in the background
  if(url.origin===location.origin){
    e.respondWith((async()=>{
      const cache=await caches.open(APP_CACHE);
      const hit=await cache.match(req);
      const net=fetch(req).then(r=>{if(r&&r.ok)cache.put(req,r.clone());return r;}).catch(()=>null);
      if(hit){e.waitUntil(net);return hit;}
      const r=await net;if(r)return r;
      const alt=await cache.match(req,{ignoreSearch:true});if(alt)return alt;
      if(req.mode==='navigate'){const home=await cache.match('wildpath.html');if(home)return home;}
      return new Response('',{status:503});
    })());
    return;
  }

  // Downloaded USGS Topo tiles
  if(url.hostname===USGS_HOST){
    e.respondWith((async()=>{
      const off=await caches.open(OFFLINE_CACHE);
      const hit=await off.match(req.url);
      if(hit)return hit;
      try{return await fetch(req);}catch(err){return new Response(BLANK,{status:200,headers:{'Content-Type':'image/png'}});}
    })());
    return;
  }

  // Map libraries: saved after the first visit
  const isLib=LIBS.includes(req.url)||(url.hostname==='api.mapbox.com'&&url.pathname.startsWith('/mapbox-gl-js/'));
  if(isLib){
    e.respondWith(caches.open(LIB_CACHE).then(c=>c.match(req.url).then(hit=>hit||fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req.url,r.clone());return r;}))));
    return;
  }

  // Land tiles, icon fonts, text fonts
  if(TILE_HOSTS.some(h=>url.hostname===h||url.hostname.endsWith('.'+h))){
    e.respondWith(caches.open(TILE_CACHE).then(cache=>cache.match(req).then(hit=>hit||fetch(req).then(r=>{
      if(r&&(r.ok||r.type==='opaque'))cache.put(req,r.clone());
      return r;
    }).catch(()=>new Response('',{status:503})))));
  }
});
