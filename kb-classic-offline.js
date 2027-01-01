'use strict';
// Network first, public application shell only. No API, OAuth, queries or personal images.
const origin='https://keepbook.co.kr';
const root=origin+'/';
const marker='<meta name="keepbook-release" content="classic-12.1-sync71">';
const cacheName='keepbook-classic-public-v2';
const publicOnly={credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'};
async function storePage(response){
  if(response.status!==200||response.redirected||!response.headers.get('content-type')?.includes('text/html'))return false;
  const html=await response.clone().text();
  if(!html.slice(0,500).includes(marker)||!html.trimEnd().endsWith('</html>'))return false;
  const cache=await caches.open(cacheName);
  await cache.put(root,response);
  return true;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  if(self.location.origin!==origin||!await storePage(await fetch(root,publicOnly)))throw Error('No verified classic page');
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.mode!=='navigate'||request.method!=='GET'||![root,root+'index.html'].includes(request.url)||
      request.headers.has('Authorization')||request.headers.has('Range'))return;
  const network=fetch(request);
  event.respondWith(network.catch(async error=>{
    const cached=await caches.match(root,{cacheName});
    if(!cached)throw error;
    return cached;
  }));
  // Refresh from a credential-free request only when the public version changes.
  event.waitUntil(network.then(async response=>{
    if(response.status!==200||response.redirected||!response.headers.get('content-type')?.includes('text/html'))return;
    const previous=await caches.match(root,{cacheName});
    const tag=response.headers.get('etag');
    if(tag&&previous?.headers.get('etag')===tag)return;
    const fresh=await fetch(root,publicOnly);
    if(!await storePage(fresh)&&fresh.ok&&previous){
      const html=await fresh.text();
      if(html.startsWith('<!DOCTYPE html>')&&html.trimEnd().endsWith('</html>')&&!html.includes(marker)){
        await (await caches.open(cacheName)).delete(root);
        await self.registration.unregister();
      }
    }
  }).catch(()=>{}));
});
