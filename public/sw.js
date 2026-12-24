// Solo muestra la página "sin conexión" cuando una navegación falla.
// A propósito no guarda páginas, precios ni datos de cuentas en el teléfono. Los archivos de la app ya los guarda el navegador.
const CACHE = "surtidom-1"; // súbelo si cambias sin-conexion.html
const PAGINA = "/sin-conexion.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGINA, { cache: "reload", credentials: "omit" }))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.registration.navigationPreload?.enable(); // sin esperar a que arranque este archivo
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate" || e.request.method !== "GET") return;
  e.respondWith((async () => {
    try {
      return (await e.preloadResponse) ?? (await fetch(e.request));
    } catch {
      return (await caches.match(PAGINA)) ?? Response.error();
    }
  })());
});
