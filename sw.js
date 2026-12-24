// Guarda o app no aparelho para ele abrir sem internet.
// Busca sempre a versão nova primeiro; a cópia só entra quando a rede falha.
// Nada de /api passa por aqui: os dados do médico ficam a cargo do app, que os apaga ao sair.
const CAIXA = 'minhaconta-teste-4';
const FAMILIA = 'minhaconta-teste-'; // outros apps podem morar no mesmo endereço: só mexe no que é deste
const EXTRAS = ['catalogo.json', 'js/exemplo.js', 'js/regras.js'];
const ESSENCIAIS = [
  './', 'app.css', 'manifest.webmanifest', 'fontes/hanken-latin.woff2', 'vendor/preact.js', 'vendor/hooks.js', 'vendor/htm.js',
  'js/app.js', 'js/loja.js', 'js/servidor.js', 'js/ui.js', 'js/icones.js', 'js/graficos.js', 'js/dominio.js', 'js/desenhos.js', 'js/assistente.js', 'js/lembretes.js', 'js/foto.js', ...EXTRAS,
  ...['entrar', 'inicio', 'numeros', 'assistente', 'lembretes', 'lancar', 'repasses', 'faltando', 'lancamentos', 'cadastros', 'conta', 'dia', 'menu'].map((t) => `js/telas/${t}.js`),
];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(FAMILIA) && k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CAIXA).then((c) => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) ?? (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
