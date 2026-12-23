// Bump CACHE and the HTML marker together for new app shells.
'use strict';
const ORIGIN='https://keepbook.co.kr';
const CACHE='keepbook-shell-n12r1';
const MARKER='<meta name="keepbook-shell" content="N12">';
const ROOT=ORIGIN+'/';
const ASSETS=new Map([
  ['/manifest.json?v=n12r1','json'],['/keepbook-serif-v1.woff2','woff2'],
  ...['icon-192','icon-512','apple-touch-icon','favicon-16','favicon-32'].map(name=>['/icons/'+name+'.png','png'])
]);
const fresh={cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
let warming;
async function prepare(){
  if(self.location.origin!==ORIGIN)throw Error('Wrong origin');
  const cache=await caches.open(CACHE);
  const response=await fetch(ROOT,fresh);
  if(response.status!==200||!response.headers.get('content-type')?.includes('text/html'))throw Error('Unavailable shell');
  const html=await response.clone().text();
  if(!html.slice(0,2048).includes(MARKER)||!html.trimEnd().endsWith('</html>'))throw Error('Wrong shell');
  await cache.put(ROOT,response);
  // A missing icon must not prevent offline reading. Never cache a hosting fallback page.
  await Promise.allSettled([...ASSETS].map(async ([path,kind])=>{
    const item=await fetch(ORIGIN+path,{...fresh,signal:AbortSignal.timeout(12000)});
    if(item.status===200&&item.headers.get('content-type')?.includes(kind))await cache.put(ORIGIN+path,item);
  }));
}
function warm(){
  if(!warming)warming=prepare().finally(()=>{warming=null});
  return warming;
}
self.addEventListener('install',e=>e.waitUntil(warm().then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  await self.clients.claim();
  for(const key of await caches.keys()){
    if(key.startsWith('keepbook-shell-')&&key!==CACHE)await caches.delete(key);
  }
})()));
self.addEventListener('message',e=>{
  if(e.data!=='ready-n12r1'||!e.ports[0]||e.origin!==ORIGIN)return;
  e.waitUntil((async()=>{
    let ok=false;
    try{
      const cache=await caches.open(CACHE);
      if(!(await cache.match(ROOT)))await warm();
      ok=!!(await cache.match(ROOT));
    }catch{}
    e.ports[0].postMessage(ok);
  })());
});
async function navigate(request){
  // Prefer the online deployment so the cache cannot pin users to an old release.
  try{
    const response=await fetch(request);
    if(response.status<500)return response;
    return (await caches.match(ROOT,{cacheName:CACHE}))||response;
  }catch(err){
    const saved=await caches.match(ROOT,{cacheName:CACHE});
    if(saved)return saved;
    throw err;
  }
}
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==ORIGIN||req.headers.has('Authorization')||req.headers.has('Range'))return;
  if(req.mode==='navigate'&&(u.pathname==='/'||u.pathname==='/index.html')){
    if(['code','state','error','access_token','token'].some(k=>u.searchParams.has(k)))return;
    e.respondWith(navigate(req));return;
  }
  if(u.pathname==='/manifest.json'&&(u.search==='?v=n12r1'||!u.search)){
    e.respondWith(fetch(req).catch(async err=>{
      const saved=await caches.match(ORIGIN+'/manifest.json?v=n12r1',{cacheName:CACHE});
      if(saved)return saved;
      throw err;
    }));
    return;
  }
  if(!u.search&&ASSETS.has(u.pathname))e.respondWith(caches.match(req,{cacheName:CACHE}).then(hit=>hit||fetch(req)));
});
