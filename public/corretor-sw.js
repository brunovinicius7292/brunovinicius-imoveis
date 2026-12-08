// Service worker da área do corretor. Guarda SOMENTE a tela de "sem conexão" e
// um ícone. Nenhuma página, resposta de API, dado de cliente/imóvel ou foto é
// armazenado no aparelho.
const CACHE = "corretor-casco-v2";
const ARQUIVOS = ["/corretor-offline.html", "/corretor-icones/icone-192.png?v=2"];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((nome) => nome.startsWith("corretor-") && nome !== CACHE)
            .map((nome) => caches.delete(nome))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const caminho = new URL(request.url).pathname;

  // Navegação: sempre pela rede; só em falha mostra a tela offline.
  if (request.mode === "navigate") {
    evento.respondWith(fetch(request).catch(() => caches.match("/corretor-offline.html")));
    return;
  }
  // O ícone da tela offline. Todo o resto passa direto, sem interferência.
  if (caminho === "/corretor-icones/icone-192.png") {
    evento.respondWith(caches.match(request).then((salvo) => salvo || fetch(request)));
  }
});
