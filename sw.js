/*
  2026 Gerencia de Seguridad Vial. Uso exclusivo interno. Prohibida su copia o modificación.
  Reporte Preliminar de Accidente · Guarda la app en el celular para que abra sin internet.
  Al publicar una versión nueva, cambia VERSION para que los celulares la descarguen.
*/
const VERSION = "preliminar-v2-2026-12";
const LOCALES = [
  "./",
  "index.html",
  "manifest.json",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "icons/logo-sv-blanco.png",
];
const EXTERNOS = [
  "https://cdn.tailwindcss.com",
  "https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.5/babel.min.js",
  "https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap",
];
// Sitios cuyos archivos se guardan para usarse sin internet
const CACHEABLES = ["cdn.tailwindcss.com", "cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

async function guardarExterno(cache, url) {
  try {
    const r = await fetch(url, { mode: "cors" });
    if (r.ok) return cache.put(url, r);
  } catch (e) {}
  try { await cache.put(url, await fetch(url, { mode: "no-cors" })); } catch (e) {}
}

self.addEventListener("install", ev => {
  ev.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(LOCALES);
    await Promise.all(EXTERNOS.map(u => guardarExterno(cache, u)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    // Solo borra versiones viejas de ESTA app (las otras apps de la Gerencia comparten el mismo sitio)
    for (const k of await caches.keys()) if (k.startsWith("preliminar-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", ev => {
  const req = ev.request;
  if (req.method !== "GET") return;               // envíos a la hoja: siempre directo
  const url = new URL(req.url);
  const propio = url.origin === self.location.origin;
  if (!propio && !CACHEABLES.includes(url.hostname)) return; // Apps Script, mapas, etc.: directo

  // Página principal: si hay buena conexión se toma la versión más nueva (máx. 3 s de espera);
  // si no, se abre la guardada en el celular.
  if (req.mode === "navigate") {
    ev.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const red = fetch(req).then(r => { if (r && r.ok) cache.put("index.html", r.clone()); return r; }).catch(() => null);
      const espera = new Promise(ok => setTimeout(() => ok(null), 3000));
      const rapida = await Promise.race([red, espera]);
      if (rapida && rapida.ok) return rapida;
      const guardada = await cache.match("index.html");
      if (guardada) { ev.waitUntil(red); return guardada; }
      return (await red) || new Response("Sin conexión", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    })());
    return;
  }
  // Librerías, íconos, etc.: se toman del celular al instante y se actualizan en segundo plano
  const clave = req;
  ev.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const guardada = await cache.match(clave);
    const red = fetch(req).then(r => {
      if (r && (r.ok || r.type === "opaque")) cache.put(clave, r.clone());
      return r;
    }).catch(() => null);
    if (guardada) { ev.waitUntil(red); return guardada; }
    return (await red) || new Response("Sin conexión", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  })());
});
