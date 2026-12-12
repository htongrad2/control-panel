const scope = self.registration.scope;
const cachePrefix = `control-panel-shell:${scope}:`;
const cacheName = cachePrefix + BUILD_ID;
const urls = new Set(ASSETS.map(path => new URL(path, scope).href));
const entry = new URL("index.html", scope).href;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: "reload" }))),
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const isEntry = event.request.mode === "navigate"
    && (url.origin + url.pathname === scope || url.origin + url.pathname === entry);
  if (!isEntry && !urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(isEntry ? entry : url.href) ?? fetch(event.request);
  })());
});
