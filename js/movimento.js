// Movimento do app. Tudo aqui responde a um toque, dura pouco e nunca segura quem quer continuar.
// Quem pediu menos movimento no aparelho recebe o resultado direto, sem nada andando.
import { useLayoutEffect, useRef } from '../vendor/hooks.js';

const PARADO = matchMedia('(prefers-reduced-motion: reduce)');
export const calmo = () => PARADO.matches;
const MOLA = 'cubic-bezier(.2, .8, .2, 1)';

/** Um toque de leve no dedo, nos aparelhos que têm. */
export const vibrar = (ritmo = 8) => { if (!calmo()) try { navigator.vibrate?.(ritmo); } catch { /* sem motor */ } };

/* ---------- troca de tela ---------- */

let menuDoCelular = [], menuDoComputador = [];
/** A ordem dos menus diz para que lado a tela nova entra. */
export const ordenarTelas = (celular, computador) => { menuDoCelular = celular; menuDoComputador = computador; };

export function sentido(de, para) {
  const deitado = matchMedia('(min-width: 1000px)').matches;
  const menu = deitado ? menuDoComputador : menuDoCelular;
  const fundo = ({ tela, id }) => (menu.includes(tela) ? 0 : 1) + (id && tela !== 'dia' ? 1 : 0);
  const a = fundo(de), b = fundo(para);
  if (a !== b) return b > a ? 'dentro' : 'fora';
  if (a > 0) return 'dentro';
  const desce = menu.indexOf(para.tela) > menu.indexOf(de.tela);
  return deitado ? (desce ? 'baixo' : 'cima') : desce ? 'direita' : 'esquerda';
}

const DE_ONDE = { dentro: [36, 0], direita: [36, 0], fora: [-36, 0], esquerda: [-36, 0], baixo: [0, 24], cima: [0, -24] };
let entrando = [];
/**
 * A tela nova entra do lado para onde a pessoa foi. Só o conteúdo anda: o menu continua no lugar e aceita o toque o tempo todo.
 * (A transição pronta do navegador deixa o menu sem responder enquanto dura, e o toque cai no que está atrás dele.)
 */
export function entrarTela(conteudo, lado) {
  for (const a of entrando) a.cancel();
  entrando = [];
  if (calmo() || !conteudo || document.hidden) return;
  const [x, y] = DE_ONDE[lado];
  entrando = [...conteudo.children].filter((e) => !e.matches('.faixa')).map((e) =>
    e.animate([{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: 'none' }], { duration: 320, easing: MOLA }));
}

/* ---------- números que andam ---------- */

/** Leva um número de "de" a "ate", chamando "mostrar" a cada quadro. Devolve como parar. */
export function andarNumero(de, ate, mostrar, ms = 480) {
  if (de === ate || calmo() || document.hidden) { mostrar(ate, true); return () => {}; }
  const inicio = performance.now();
  let pedido = requestAnimationFrame(function quadro(agora) {
    const t = Math.min(1, Math.max(0, agora - inicio) / ms);
    if (t === 1) return mostrar(ate, true);
    mostrar(Math.round(de + (ate - de) * (1 - (1 - t) ** 4)), false);
    pedido = requestAnimationFrame(quadro);
  });
  return () => cancelAnimationFrame(pedido);
}

/* ---------- moedas ---------- */

function camada() {
  const c = document.createElement('div');
  c.className = 'por-cima';
  c.setAttribute('aria-hidden', 'true');
  // dentro da janela aberta, senão a moeda passa por trás dela
  (document.querySelector('dialog[open]') ?? document.body).append(c);
  return c;
}
const moeda = () => Object.assign(document.createElement('i'), { className: 'moeda', textContent: 'R$' });
const meio = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

let voando = 0;
/** Cada + joga uma moeda no total: mostra de onde o dinheiro veio. */
export function jogarMoeda(de, para) {
  if (calmo() || !de || !para || voando >= 5) return;
  const [x0, y0] = meio(de), [x1, y1] = meio(para);
  const c = camada(), anda = document.createElement('span'), m = moeda();
  anda.append(m);
  c.append(anda);
  voando += 1;
  anda.style.cssText = `left:${x0}px;top:${y0}px`;
  anda.animate([{ transform: 'none' }, { transform: `translateX(${x1 - x0}px)` }], { duration: 460, easing: 'cubic-bezier(.4, 0, .7, 1)', fill: 'forwards' });
  m.animate([{ transform: 'translateY(0) scale(.5)' }, { transform: `translateY(${Math.min(-34, (y1 - y0) * 0.2 - 20)}px) scale(1)`, offset: 0.32, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: `translateY(${y1 - y0}px) scale(.55)`, opacity: 0.7 }], { duration: 460, easing: 'ease-out', fill: 'forwards' })
    .finished.catch(() => {}).finally(() => {
      c.remove();
      voando -= 1;
      para.animate?.([{ transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 220, easing: MOLA });
    });
}

/** O dinheiro chegou: as moedas saltam de onde a pessoa tocou. A janela que ela tocou pode já ter fechado. */
export function festejar(de) {
  vibrar([14, 50, 22]);
  if (calmo()) return;
  const lugar = de?.isConnected ? meio(de) : [innerWidth / 2, innerHeight * 0.55];
  setTimeout(() => saltar(...lugar), 40);
}
function saltar(x, y) {
  const c = camada();
  const idas = Array.from({ length: 16 }, (_, i) => {
    const m = moeda();
    m.style.cssText = `left:${x}px;top:${y}px`;
    c.append(m);
    const lado = (i / 15 - 0.5) * 2 + (Math.random() - 0.5) * 0.3, longe = lado * (90 + Math.random() * 90), alto = 150 + Math.random() * 170, giro = lado * (180 + Math.random() * 360);
    const quadros = Array.from({ length: 13 }, (__, k) => {
      const t = k / 12, sobe = -alto * 4 * t * (1 - t) + 420 * t * t * t; // sobe, para no alto e cai
      return { transform: `translate(${longe * t}px, ${sobe}px) rotate(${giro * t}deg) scale(${t < 0.1 ? 0.5 + t * 5 : 1})`, opacity: t > 0.8 ? (1 - t) * 5 : 1 };
    });
    return m.animate(quadros, { duration: 950 + Math.random() * 350, delay: Math.random() * 90, fill: 'both' }).finished.catch(() => {});
  });
  Promise.all(idas).finally(() => c.remove());
}

/* ---------- o que sai da tela ---------- */

/** Uma cópia do que acabou de sair, só para a despedida. O elemento de verdade já foi embora. */
export function despedir(elemento, quadros, { ms = 200, curva = 'ease-in', fundo, caixa, dentroDe = '' } = {}) {
  if (calmo() || !elemento || document.hidden) return;
  const r = caixa ?? elemento.getBoundingClientRect();
  if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return;
  const janela = elemento.localName === 'dialog';
  const c = document.createElement('div'), copia = document.createElement(janela ? 'div' : elemento.localName);
  c.className = `por-cima ${dentroDe}`; // o estilo de alguns itens depende de quem está em volta
  c.inert = true;
  c.setAttribute('aria-hidden', 'true');
  copia.className = `copia ${elemento.className}`;
  copia.append(...[...elemento.childNodes].map((n) => n.cloneNode(true)));
  copia.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
  const campos = elemento.querySelectorAll('input, textarea, select');
  copia.querySelectorAll('input, textarea, select').forEach((e, i) => { e.removeAttribute('name'); if (e.type !== 'file') e.value = campos[i].value; });
  copia.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  c.append(copia);
  document.body.append(c);
  if (fundo) c.animate([{ backgroundColor: fundo }, { backgroundColor: 'transparent' }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  copia.animate(quadros, { duration: ms, easing: curva, fill: 'forwards' }).finished.catch(() => {}).finally(() => c.remove());
}

/**
 * Lista que se acomoda: quem ficou desliza até o lugar novo, quem chegou aparece e quem saiu vai para o lado.
 * Põe a referência no elemento que contém os itens.
 */
export function usarAcomodar() {
  const ref = useRef(), antes = useRef(null);
  useLayoutEffect(() => {
    const pai = ref.current;
    if (!pai) { antes.current = null; return; }
    const agora = new Map([...pai.children].map((e) => [e, { x: e.offsetLeft, y: e.offsetTop, l: e.offsetWidth, a: e.offsetHeight }]));
    const velho = antes.current;
    antes.current = agora;
    if (!velho || calmo()) return;
    const canto = pai.getBoundingClientRect(), solto = getComputedStyle(pai).position === 'static'; // a posição dos filhos conta a partir de quem tem posição
    const ajusteX = canto.left - (solto ? pai.offsetLeft : 0), ajusteY = canto.top - (solto ? pai.offsetTop : 0);
    let saiu = false;
    for (const [e, p] of velho) {
      if (agora.has(e)) continue;
      saiu = true;
      despedir(e, [{ opacity: 1 }, { opacity: 0, transform: 'translateX(56px)' }], { ms: 170, curva: 'cubic-bezier(.3, 0, .8, .6)', dentroDe: pai.className, caixa: new DOMRect(p.x + ajusteX, p.y + ajusteY, p.l, p.a) });
    }
    for (const [e, p] of agora) {
      const v = velho.get(e);
      if (!v) e.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: MOLA });
      else if (v.x !== p.x || v.y !== p.y) e.animate([{ transform: `translate(${v.x - p.x}px, ${v.y - p.y}px)` }, { transform: 'none' }], { duration: 340, delay: saiu ? 90 : 0, fill: 'backwards', easing: MOLA });
    }
  });
  return ref;
}

/* ---------- dedo ---------- */

/** Arrastar a janela para baixo fecha; soltar no meio do caminho devolve. Só com o dedo, a partir do topo da janela. */
export function arrastarParaFechar(janela, topo, fechar) {
  let y0 = null, dy = 0, quando = 0;
  const comecar = (e) => {
    if (e.pointerType !== 'touch' || e.target.closest('button') || matchMedia('(min-width: 600px)').matches) return;
    [y0, dy, quando] = [e.clientY, 0, e.timeStamp];
    topo.setPointerCapture(e.pointerId);
  };
  const mover = (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.clientY - y0);
    janela.style.translate = `0 ${dy}px`;
  };
  const soltar = (e) => {
    if (y0 == null) return;
    const rapido = dy > 40 && dy / Math.max(1, e.timeStamp - quando) > 0.5;
    y0 = null;
    if (e.type === 'pointerup' && (rapido || dy > Math.min(160, janela.offsetHeight * 0.35))) return fechar();
    const de = janela.style.translate;
    janela.style.translate = '';
    if (dy && !calmo()) janela.animate([{ translate: de }, { translate: '0 0' }], { duration: 260, easing: MOLA });
  };
  topo.addEventListener('pointerdown', comecar);
  topo.addEventListener('pointermove', mover);
  topo.addEventListener('pointerup', soltar);
  topo.addEventListener('pointercancel', soltar);
}

/** Passar o dedo para os lados chama mudar(1) ou mudar(-1). O toque que virou gesto não conta como clique. */
export function usarDeslizar(mudar) {
  const g = useRef({ x: null, y: 0, deslizou: false }).current;
  return {
    onPointerDown: (e) => { g.deslizou = false; if (e.pointerType === 'touch') [g.x, g.y] = [e.clientX, e.clientY]; },
    onPointerUp: (e) => {
      if (g.x == null) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      g.x = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.6) { g.deslizou = true; mudar(dx < 0 ? 1 : -1); }
    },
    onPointerCancel: () => { g.x = null; },
    onClickCapture: (e) => { if (g.deslizou) { e.preventDefault(); e.stopPropagation(); g.deslizou = false; } },
  };
}

/* ---------- de que lado vem ---------- */

/** Ao trocar de aba, de convênio ou de dia, o conteúdo entra do lado para onde a pessoa foi. */
export function usarLado(indice) {
  const r = useRef({ indice, lado: '' });
  if (r.current.indice !== indice) r.current = { indice, lado: indice > r.current.indice ? 'vem-direita' : 'vem-esquerda' };
  return r.current.lado;
}

/** O gráfico que está mais embaixo espera a pessoa chegar nele para crescer. */
export function usarChegada(ref) {
  useLayoutEffect(() => {
    const e = ref.current;
    if (calmo() || !window.IntersectionObserver) return undefined;
    e.classList.add('esperando');
    const o = new IntersectionObserver((vistos) => {
      if (!vistos.some((v) => v.isIntersecting)) return;
      e.classList.replace('esperando', 'chegou');
      o.disconnect();
    }, { threshold: 0.12 });
    o.observe(e);
    return () => o.disconnect();
  }, []);
}
