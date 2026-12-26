/* Service worker de Mi Nómina · Turnos
   Guarda la app completa en el dispositivo para que funcione sin conexión.
   Al publicar una versión nueva basta con cambiar CACHE: el navegador
   descarta la anterior y se queda con la nueva. */

const CACHE = "minomina-v15-43";

const ARCHIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

/* Solo vale como copia una página de la app de verdad: respuesta 200 y con
   el código de la app dentro. Una página de error de GitHub no sustituye a
   la copia buena. */
function esPaginaValida(resp) {
  if (!resp || !resp.ok || resp.type === "opaque") return Promise.resolve(false);
  return resp.clone().text().then(function (t) {
    return t.indexOf("const VERSION") >= 0 && t.indexOf("Mi Nómina") >= 0;
  }).catch(function () { return false; });
}

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* La página principal es imprescindible: si no llega bien, la
         instalación falla y se sigue usando la versión anterior. */
      return fetch(new Request("./index.html", { cache: "reload" })).then(function (resp) {
        return esPaginaValida(resp).then(function (ok) {
          if (!ok) throw new Error("index.html no válido");
          return c.put("./index.html", resp);
        });
      }).then(function () {
        /* Los iconos y el manifest, si fallan, no impiden instalar. */
        return Promise.all(ARCHIVOS.filter(function (a) { return a !== "./index.html"; }).map(function (a) {
          return c.add(a).catch(function () {});
        }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (claves) {
        /* Solo se borran las copias antiguas de esta app. */
        return Promise.all(claves.filter(function (k) {
          return k.indexOf("minomina-") === 0 && k !== CACHE;
        }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const origen = url.origin;

  /* Las tipografías vienen de Google. Se guardan la primera vez que hay
     cobertura para que la app no dependa de internet después; si nunca se
     llegan a descargar, el navegador usa las del sistema y no pasa nada. */
  if (origen === "https://fonts.googleapis.com" || origen === "https://fonts.gstatic.com") {
    e.respondWith(
      caches.match(req).then(function (r) {
        return r || fetch(req).then(function (resp) {
          if (resp && (resp.ok || resp.type === "opaque")) {
            const copia = resp.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copia); });
          }
          return resp;
        }).catch(function () { return r; });
      })
    );
    return;
  }
  if (origen !== self.location.origin) return;

  /* Peticiones con parámetros (la comprobación de versión nueva): van
     directas a la red y no se guardan, para no llenar la memoria. */
  if (url.search && req.mode !== "navigate") return;

  /* Navegación: se intenta la red para recoger una versión nueva y, si no
     hay cobertura o la respuesta no es buena, se sirve la copia guardada. */
  if (req.mode === "navigate") {
    /* cache: "no-cache" obliga a preguntar al servidor y salta la caché
       del navegador (GitHub guarda la página hasta 10 minutos). */
    e.respondWith(
      fetch(url.origin + url.pathname, { cache: "no-cache", credentials: "same-origin" })
        .then(function (resp) {
          return esPaginaValida(resp).then(function (ok) {
            if (!ok) throw new Error("respuesta no válida");
            const copia = resp.clone();
            return caches.open(CACHE)
              .then(function (c) { return c.put("./index.html", copia); })
              .catch(function () {})
              .then(function () { return resp; });
          });
        })
        .catch(function () {
          return caches.match("./index.html").then(function (r) {
            return r || caches.match("./").then(function (r2) {
              return r2 || fetch(req);
            });
          });
        })
    );
    return;
  }

  /* El resto (iconos, manifest): primero lo guardado, que no cambia. */
  e.respondWith(
    caches.match(req).then(function (r) {
      return r || fetch(req).then(function (resp) {
        if (resp && resp.status === 200) {
          const copia = resp.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copia); });
        }
        return resp;
      });
    })
  );
});
