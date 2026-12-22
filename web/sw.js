// Release-scoped, integrity-checked offline pack. The source worker cannot install;
// Pages preparation injects a release ID and manifest for the exact deployed bytes.
const OWLFLY_RELEASE = "__OWLFLY_RELEASE__";
const OWLFLY_CACHE_PREFIX = "owlfly-release-";
const OWLFLY_CACHE = OWLFLY_CACHE_PREFIX + OWLFLY_RELEASE;
const OWLFLY_SCOPE = new URL(self.registration.scope);

function ownRequest(url) {
  return url.origin === OWLFLY_SCOPE.origin && url.pathname.startsWith(OWLFLY_SCOPE.pathname);
}
async function digestHex(response) {
  const bytes=await response.arrayBuffer();
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    if(!/^[a-f0-9]{40}$/.test(OWLFLY_RELEASE))throw Error("Offline pack requires a prepared release");
    const manifestResponse=await fetch(new URL("offline-manifest.json",OWLFLY_SCOPE),{cache:"no-store",credentials:"same-origin"});
    if(!manifestResponse.ok)throw Error("Offline manifest unavailable");
    const manifest=await manifestResponse.json();
    if(manifest.version!==1||manifest.revision!==OWLFLY_RELEASE||!Array.isArray(manifest.entries)||
       manifest.entries.length<8||manifest.entries.length>300)throw Error("Wrong offline manifest");
    const cache=await caches.open(OWLFLY_CACHE);
    try{
      for(const entry of manifest.entries){
        const url=new URL(entry.url,OWLFLY_SCOPE);
        if(!ownRequest(url)||!(/^[a-f0-9]{64}$/.test(entry.sha256)))throw Error("Invalid offline pack entry");
        const response=await fetch(url,{cache:"reload",credentials:"same-origin",redirect:"error"});
        if(!response.ok||await digestHex(response.clone())!==entry.sha256)throw Error("Offline pack integrity: "+url.pathname);
        await cache.put(url,response);
      }
      await self.skipWaiting();
    }catch(error){await caches.delete(OWLFLY_CACHE);throw error;}
  })());
});
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for(const name of await caches.keys())if(name.startsWith(OWLFLY_CACHE_PREFIX)&&name!==OWLFLY_CACHE)await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=="GET"||!ownRequest(url))return;
  event.respondWith((async()=>{
    try{return await fetch(event.request);}
    catch{
      const cache=await caches.open(OWLFLY_CACHE);
      // Only navigation aliases ignore a query; JS/CSS must match the exact revision.
      const lookup=event.request.mode==="navigate"?new URL(url.pathname.endsWith("/")?url.pathname+"index.html":url.pathname,url.origin):url;
      return await cache.match(lookup)??Response.error();
    }
  })());
});
