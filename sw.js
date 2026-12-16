/* Heldenbogen PWA: verified, versioned offline cache. Generated using tests/build.py. */
'use strict';
const VERSION="1.0.0";
const BUILD="e8a961c4327ce6a7";
const FILES={
  "index.html": "6633aca881fc5a27bc9b6a3338f62fc1d68cb9c3fb6e747eb429d23878300bf8",
  "manifest.webmanifest": "bcf28ed1a23eabcd4ce1292893d42c6edc500ddae0aae860124b06a8e065abca",
  "storage.js": "be0af811046871865ef5232d5618b39f12536538e304a3e129aa34c8b4ed6598",
  "legacy-actions.js": "5724caa7573b627c52fb9c9db109aec92532e00d00addcd09e29c457b52cfad5",
  "pwa.js": "ffdc51b9f798779af962827eb8955431b98010a41a65763f5b804e7bfd2d8e99",
  "pwa.css": "e0e980b2d3879e18569d33dfe31c4c8da32c9e3f062178b59e0dcb2602abd7d0",
  "offline.html": "ed77bb5cfaf9f122ddcecf1177811fd74f4eea4a8f902a99ce3e5d5931c822e5",
  "icons/icon-48.png": "a18b160b52c1ad2ed62c42904225b41044abed74ecc7307a2b1337fc77624edf",
  "icons/icon-72.png": "8f25d876e275f6ea706d0f88e0bd9182c13e8227edf97fec201ee3e03195c15d",
  "icons/icon-96.png": "37ed192693d48313944cfe3944f144567a98c8b8bac03aabb00a0d1d870492b9",
  "icons/icon-128.png": "864cf9d34dcec14a8aa25f5a56f312cee54e7a4aa64bd80ef154c709f8ba64c0",
  "icons/icon-144.png": "346bff2a3c6bcd061860aa8c90173632cae95f56980fdf7ca9df323da4ee2f4b",
  "icons/icon-152.png": "c4e56234e88de8b7901575e62ef66e0b45d5488cea96345bf07c669029b1e1f3",
  "icons/icon-180.png": "5d5cb7680c8ef230ca05a893579b2887c63a2c28e8c04867f10f4ed1d0686a3c",
  "icons/icon-192.png": "bd51188ccc3696245fa891e0d49749411e08a9a600efb5a468693c76c8dda4dd",
  "icons/icon-384.png": "d3a1c29f1f87ed0771a54d6983561bbd175a4c3852fe5be5fb8df073c8009d86",
  "icons/icon-512.png": "40b0b7a7d11b6232df567fe15407888688c03432c2dcce0715c7accee33b994d",
  "icons/icon-1024.png": "a708dddf0084d76cf515588a4b2521b3b8044bceadd17567d2a1ffaa8c7f23e2",
  "icons/maskable-192.png": "7e3ac4d386afd76e349948cb80ea8c391a2a4c24a9253d7be4277f36dedfe52d",
  "icons/maskable-512.png": "332ffc44ecb1344d697d1f913ab6291f07db3305a9dffc72da78a97e95dc86bc",
  "icons/apple-touch-icon.png": "5d5cb7680c8ef230ca05a893579b2887c63a2c28e8c04867f10f4ed1d0686a3c"
};
const SCOPE=self.registration.scope;
const PREFIX='ritterkorn-heldenbogen:'+SCOPE+':';
const CACHE=PREFIX+VERSION+':'+BUILD;
const resolve=p=>new URL(p,SCOPE).href;
const urls=new Map(Object.entries(FILES).map(([p,sha])=>[resolve(p),{p,sha}]));
const index=resolve('index.html'), fallback=resolve('offline.html');
const marker=resolve('__hb-cache-ready__');
async function sha256(data){
 const hash=await crypto.subtle.digest('SHA-256',data);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
async function verified(url,record){
 const response=await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'error'});
 if(!response.ok||response.type==='opaque')throw Error('HTTP '+response.status+' für '+record.p);
 const digest=await sha256(await response.clone().arrayBuffer());
 if(digest!==record.sha)throw Error('Integritätsprüfung fehlgeschlagen: '+record.p);
 return response;
}
async function complete(cache){
 if(!(await cache.match(marker)))return false;
 for(const url of urls.keys())if(!(await cache.match(url)))return false;
 return true;
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  // Each release has a unique cache name. Never delete or overwrite the active release.
  const cache=await caches.open(CACHE);
  if(await complete(cache))return;
  try{
   for(const [url,record] of urls)await cache.put(url,await verified(url,record));
   await cache.put(marker,new Response(VERSION));
  }catch(e){await caches.delete(CACHE);throw e;}
  // Do not call skipWaiting: an existing session remains on the previous version.
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  if(!await complete(cache))throw Error('Unvollständige App-Version');
  // Keep old caches until no old controlled client can need them; activate only after
  // all old windows close or one explicitly requests installation.
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,u=new URL(request.url);
 if(request.method!=='GET'||u.origin!==new URL(SCOPE).origin||!u.href.startsWith(SCOPE))return;
 if(request.mode==='navigate'){
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   try{
    if(!await complete(cache)){
      // Repair only missing resources of the same verified release before rendering.
      for(const [url,record] of urls)if(!(await cache.match(url)))await cache.put(url,await verified(url,record));
      await cache.put(marker,new Response(VERSION));
    }
    const hit=await cache.match(index);if(!hit)throw Error('Startdatei fehlt');
    return hit;
   }
   catch{return await cache.match(fallback)||new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Heldenbogen</title><body style="background:#050a12;color:#f1f5fb;font:16px Arial;padding:24px"><h1>Heldenbogen offline nicht verfügbar</h1><p>Bitte online öffnen. Charakterdaten wurden nicht gelöscht.</p><a style="color:#dfaf62" href="./">Erneut versuchen</a>',{status:503,headers:{'Content-Type':'text/html;charset=utf-8'}});}
  })());return;
 }
 // Only deliver files from this release. No arbitrary runtime/user data caching.
 const record=urls.get(u.href);
 if(!record)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);const hit=await cache.match(u.href);
  if(hit)return hit;
  try{const r=await verified(u.href,record);await cache.put(u.href,r.clone());return r;}
  catch{return new Response('Ressource offline nicht verfügbar.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});}
 })());
});
self.addEventListener('message',event=>{
 const p=event.ports?.[0],source=event.source;
 if(!p||!source?.url?.startsWith(SCOPE))return;
 if(event.data?.type==='CACHE_STATUS')event.waitUntil((async()=>{
  p.postMessage({version:VERSION,complete:await complete(await caches.open(CACHE))});
 })());
 if(event.data?.type==='ACTIVATE_UPDATE')event.waitUntil((async()=>{
  const windows=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>c.url.startsWith(SCOPE));
  if(windows.length>1){p.postMessage({ok:false,reason:'other-windows'});return;}
  if(!await complete(await caches.open(CACHE))){p.postMessage({ok:false,reason:'incomplete'});return;}
  p.postMessage({ok:true});await self.skipWaiting();
 })());
});
