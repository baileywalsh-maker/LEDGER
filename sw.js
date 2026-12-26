const CACHE = 'ledger-v84';
const ASSETS = ['./', './index.html', './manifest.json', './favicon.svg', './favicon-32.png', './favicon-64.png', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));
});

self.addEventListener('activate', e=>{
  e.waitUntil(
    caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE && k!=='ledger-rem').map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

// Network-first for the app shell so a redeploy lands without a hard refresh;
// cache-first for everything else so icons and fonts stay instant offline.
self.addEventListener('fetch', e=>{
  const req = e.request;
  if(req.method !== 'GET') return;
  // Never touch cross-origin requests. Exchange-rate lookups must go straight
  // to the network — routing them through the cache logic below turned a
  // recoverable network error into a hard failure with no usable message.
  if(!req.url.startsWith(self.location.origin)) return;
  const isShell = req.mode === 'navigate' || req.url.includes('index.html');
  if(isShell){
    e.respondWith(
      fetch(req).then(r=>{
        // fetch() resolves for 402, 404, 503 and every other error status, so
        // without this check a paused host or a billing wall gets cached over
        // the app and served from then on, offline, forever. Only a response
        // the server actually called OK is allowed to replace the shell.
        if(!r || !r.ok) throw new Error('bad shell response ' + (r && r.status));
        const copy = r.clone();
        caches.open(CACHE).then(c=>c.put(req, copy));
        return r;
      // Offline, or the server returned something that is not the app: keep
      // running the last good copy rather than replacing it with an error.
      }).catch(()=>caches.match(req).then(r=>r || caches.match('./index.html')).then(r=> r || Response.error()))
    );
  } else {
    e.respondWith(
      caches.match(req).then(r=> r || fetch(req).then(resp=>{
        if(resp.ok && req.url.startsWith(self.location.origin)){
          const copy = resp.clone();
          caches.open(CACHE).then(c=>c.put(req, copy));
        }
        return resp;
      }).catch(()=>r || Response.error()))
    );
  }
});

// v81: the Sunday alert. The reminder helper sends only an id ("w-2026-12-27"); the words were
// written by Ledger into the ledger-rem cache. iPhone needs every push to show something.
self.addEventListener('push', e=>{
  let d = {}; try{ d = e.data ? e.data.json() : {}; }catch(x){}
  e.waitUntil((async()=>{
    let msg = null;
    try{ const c = await caches.open('ledger-rem'); const r = await c.match('./rem/' + (d.kind === 'test' ? 'test' : d.id)); if(r) msg = await r.json(); }catch(x){}
    const bill = /^b-/.test(String(d.id || ''));
    const title = msg ? msg.title : bill ? 'Ledger · leaving tomorrow' : 'Ledger · Sunday check-in';
    const body = msg ? msg.body : (d.kind === 'test' ? 'Sunday alerts are working.' : bill ? 'A bill is due tomorrow.' : 'Your check-in is ready.');
    return self.registration.showNotification(title, {body, tag: d.id || 'ledger-sunday', icon: 'icon-192.png', badge: 'icon-192.png'});
  })());
});
self.addEventListener('notificationclick', e=>{
  e.notification.close();
  const bill = /^b-/.test(String(e.notification.tag || ''));
  e.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then(ws=>{
    for(const c of ws){ if('focus' in c){ c.postMessage({type: bill ? 'open-plan' : 'open-checkin'}); return c.focus(); } }
    return clients.openWindow(bill ? './index.html#plan' : './index.html#checkin');
  }));
});
