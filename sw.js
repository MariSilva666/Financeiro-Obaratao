// Recebe os avisos com o app fechado e mostra na tela do celular.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",e=>{
  let d={};try{d=e.data?e.data.json():{}}catch(x){}
  e.waitUntil(self.registration.showNotification(d.title||"⚠️ Pagamento pendente",{
    body:d.body||"Abra o app para ver.",
    icon:"icone.png",badge:"icone.png",
    tag:"avisos-pagamentos",renotify:true,requireInteraction:true,
    vibrate:[300,150,300,150,300],data:{url:self.registration.scope}
  }));
});
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  const u=(e.notification.data&&e.notification.data.url)||"./";
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(l=>{
    for(const c of l){if("focus" in c)return c.focus()}
    return self.clients.openWindow(u)}));
});

// Uso sem internet: guarda a página e as bibliotecas depois do primeiro acesso.
const CACHE_OFFLINE="obaratao-offline-v1";
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET")return;
  const u=new URL(r.url);
  const ok=u.origin===location.origin||u.hostname==="www.gstatic.com"||u.hostname==="fonts.googleapis.com"||u.hostname==="fonts.gstatic.com";
  if(!ok)return;
  e.respondWith(
    fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(CACHE_OFFLINE).then(k=>k.put(r,c))}return res})
      .catch(()=>caches.match(r,{ignoreSearch:true}))
  );
});
