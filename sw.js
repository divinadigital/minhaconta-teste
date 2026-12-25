// Guarda o app no aparelho: ele abre na hora, com sinal fraco ou sem internet.
// Cada versão tem a sua caixa, cheia de uma vez só, para nunca misturar arquivo novo com antigo.
// A versão nova espera a pessoa tocar em Atualizar, ou fechar o app. Nada de /api passa por aqui.
const VERSAO = '9664f53be55e'; // quem entrega o app troca pelo resumo dos arquivos (servidor/versao.js)
const FAMILIA = 'minhaconta-teste-'; // outros apps podem morar no mesmo endereço: só mexe no que é deste
const CAIXA = FAMILIA + VERSAO;
const EXTRAS = ['catalogo.json', 'js/exemplo.js'];
const ESSENCIAIS = [
  './', 'app.css', 'manifest.webmanifest', 'fontes/hanken-latin.woff2', 'vendor/preact.js', 'vendor/hooks.js', 'vendor/htm.js',
  'js/app.js', 'js/loja.js', 'js/servidor.js', 'js/ui.js', 'js/icones.js', 'js/graficos.js', 'js/dominio.js', 'js/desenhos.js', 'js/assistente.js', 'js/leitura.js', 'js/lembretes.js', 'js/foto.js', 'js/planos.js', 'js/regras.js', 'js/assinatura.js', 'js/movimento.js', ...EXTRAS,
  ...['calculadora', 'calendario', 'conferir', 'conversa', 'enviar', 'frasco', 'lugar', 'mao-moeda', 'presente', 'relogio', 'seguranca'].map((a) => `artes/${a}.webp`),
  ...['entrar', 'inicio', 'numeros', 'assistente', 'lembretes', 'lancar', 'repasses', 'faltando', 'lancamentos', 'cadastros', 'conta', 'assinatura', 'dia', 'menu'].map((t) => `js/telas/${t}.js`),
];
const RAIZ = new URL('./', location.href);

// "reload" pula a cópia do navegador: a caixa nova só recebe arquivo que acabou de vir da rede.
self.addEventListener('install', (e) => e.waitUntil(caches.open(CAIXA).then((c) => c.addAll(ESSENCIAIS.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('message', (e) => { if (e.data === 'atualizar') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(FAMILIA) && k !== CAIXA).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== RAIZ.origin || !url.pathname.startsWith(RAIZ.pathname) || url.pathname.startsWith('/api/')) return;
  const abreOApp = [RAIZ.pathname, `${RAIZ.pathname}index.html`].includes(url.pathname);
  if (e.request.mode === 'navigate' && !abreOApp) return; // a política de privacidade e as outras páginas vêm da rede
  e.respondWith(caches.open(CAIXA).then((c) => c.match(abreOApp ? RAIZ.href : e.request)).then((r) => r ?? fetch(e.request)));
});
