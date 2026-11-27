/* Service worker de Paracaidismo: la app funciona sin conexión y guarda las imágenes satelitales ya vistas.
   Al publicar una versión nueva se cambia VERSION y la app ofrece "Actualizar". */
const VERSION = "2026-11-27-4";
const APP = "paraca-app-" + VERSION, TILES = "paraca-tiles", MAX_TILES = 3000;
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./vendor/leaflet/leaflet.js", "./vendor/leaflet/leaflet.css",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/icon-180.png", "./icons/icon-maskable-512.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL))); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("paraca-app-") && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });

async function trimTiles(){ const c = await caches.open(TILES), keys = await c.keys(); for (let i = 0; i < keys.length - MAX_TILES; i++) await c.delete(keys[i]); }

self.addEventListener("fetch", e => {
  const req = e.request; if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Imágenes satelitales: primero la copia guardada, si no, internet (y se guarda)
  if (url.hostname.endsWith("arcgisonline.com")) {
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req); if (hit) return hit;
      try { const res = await fetch(req); if (res.ok || res.type === "opaque") { c.put(req, res.clone()); trimTiles(); } return res; }
      catch (err) { return new Response("", { status: 504 }); }
    }));
    return;
  }
  // Archivos de la app: copia guardada al instante; se actualiza en segundo plano
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(APP).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === "navigate" ? await c.match("./index.html") : null);
      const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await net) || new Response("Sin conexión", { status: 503 });
    }));
  }
  // Pronóstico, búsqueda de lugares y enlaces externos: siempre por internet
});
