// Desenhos do app. O frasco mostra o dinheiro do médico: cada camada é uma situação, e o rosto diz se está tudo bem.
import { useEffect, useRef, useState } from '../vendor/hooks.js';
import { html } from './ui.js';
import { calmo } from './movimento.js';
import { ORDEM_PARTES, PARTES, realCurto } from './dominio.js';

const CORPO = 'M42 26H78V38C78 47 110 51 110 73V146A16 16 0 0 1 94 162H26A16 16 0 0 1 10 146V73C10 51 42 47 42 38Z';
const FUNDO = 162, CHEIO = 118;
let frascos = 0;
const BOCAS = { feliz: 'M48 115Q60 128 72 115', atento: 'M50 119H70', preocupado: 'M49 122Q60 112 71 122' };

/** Calmo quando nada falta; preocupado quando um pagamento veio menor. */
export const humorDe = (partes) => (partes.faltando > 0 ? 'preocupado' : partes.atrasado > 0 ? 'atento' : 'feliz');

/** Altura de cada camada. Uma camada pequena ganha altura mínima, senão some do desenho. */
function camadas(partes, cheio = 1, minimo = 7) {
  const alto = CHEIO * cheio;
  const lista = ORDEM_PARTES.filter((p) => partes[p] > 0);
  const total = lista.reduce((s, p) => s + partes[p], 0);
  if (!total) return [];
  const finas = lista.filter((p) => (partes[p] / total) * alto < minimo);
  const resto = lista.filter((p) => !finas.includes(p)).reduce((s, p) => s + partes[p], 0);
  let y = FUNDO;
  return lista.map((p) => {
    const h = finas.includes(p) ? minimo : (partes[p] / resto) * (alto - finas.length * minimo);
    y -= h;
    return { p, y, h };
  });
}

/** O que cada frasco mostrava da última vez: ao voltar para a tela, o líquido sai dali e vai até o valor de agora. */
const vistos = new Map();
const ONDA = 'M-90 0Q-82.5-5-75 0T-60 0T-45 0T-30 0T-15 0T0 0T15 0T30 0T45 0T60 0T75 0T90 0T105 0T120 0V9H-90Z';

/** cheio: que parte do frasco o total ocupa. aceso: a camada em destaque. lembrar: nome para continuar de onde estava. */
export function Frasco({ partes, humor = humorDe(partes), altura = 168, enfeite, cheio = 1, aceso, lembrar }) {
  const [corte] = useState(() => `frasco-${++frascos}`); // cada desenho precisa do próprio recorte
  const lista = camadas(partes, cheio), desenho = JSON.stringify(lista), rosto = useRef();
  const [nivel, setNivel] = useState(() => vistos.get(lembrar) ?? []);
  useEffect(() => { // um quadro depois, para o navegador ver a diferença e animar
    if (lembrar) vistos.set(lembrar, lista);
    const p = requestAnimationFrame(() => setNivel(lista));
    return () => cancelAnimationFrame(p);
  }, [desenho]);
  useEffect(() => { // o frasco pisca de vez em quando
    let relogio;
    const piscar = () => {
      relogio = setTimeout(piscar, 3200 + Math.random() * 5200);
      if (!calmo() && !document.hidden) for (const olho of rosto.current.querySelectorAll('circle')) olho.animate([{ transform: 'none' }, { transform: 'scaleY(.08)', offset: 0.45 }, { transform: 'none' }], { duration: 190, easing: 'ease-in-out' });
    };
    relogio = setTimeout(piscar, 1800 + Math.random() * 2500);
    return () => clearTimeout(relogio);
  }, []);
  const agora = lista.map(({ p }) => ({ p, y: FUNDO, h: 0, ...(calmo() ? lista : nivel).find((x) => x.p === p) }));
  const topo = lista.at(-1);
  const descricao = `Frasco do seu dinheiro: ${lista.map(({ p }) => `${PARTES[p].nome} ${realCurto(partes[p])}`).join(', ') || 'vazio'}`;
  return html`<svg class="frasco" width=${(altura * 120) / 168} height=${altura} viewBox="0 0 120 168" role=${enfeite ? undefined : 'img'} aria-hidden=${enfeite ? 'true' : undefined} aria-label=${enfeite ? undefined : descricao}>
    <clipPath id=${corte}><path d=${CORPO} /></clipPath>
    <path class="frasco-vidro" d=${CORPO} />
    <g clip-path=${`url(#${corte})`}><g class="frasco-liquido">${agora.map(({ p, y, h }, i) => html`<rect key=${p} class=${`marca p-${p} ${aceso && aceso !== p ? 'apagada' : ''}`} x="0" width="120" style=${{ y: `${y}px`, height: `${Math.max(1, h - (i ? 2 : 0))}px` }} />`)}
      ${topo && html`<g key=${desenho} class="frasco-onda" style=${{ transform: `translateY(${agora.at(-1).y}px)` }}><g><path class=${`marca p-${topo.p} ${aceso && aceso !== topo.p ? 'apagada' : ''}`} d=${ONDA} /></g></g>`}</g></g>
    <path class="frasco-borda" d=${CORPO} />
    <rect class="frasco-tampa" x="33" y="4" width="54" height="20" rx="6" />
    <rect class="frasco-rotulo" x="25" y="82" width="70" height="52" rx="12" />
    <g class="frasco-rosto" ref=${rosto}><circle cx="46" cy="103" r="4.5" /><circle cx="74" cy="103" r="4.5" /><path d=${BOCAS[humor]} />
      ${humor === 'preocupado' && html`<path d="M40 95L50 92M80 95L70 92" />`}</g>
  </svg>`;
}
const DO_AJUDANTE = { recebido: 70, aReceber: 30 };
export const Ajudante = ({ altura = 52, cheio }) => html`<${Frasco} enfeite altura=${altura} humor="feliz" cheio=${cheio} lembrar=${cheio == null ? 'ajudante' : 'passos'} partes=${DO_AJUDANTE} />`;

const CENAS = {
  // folha com o que foi feito
  atendi: html`<rect x="11" y="11" width="42" height="47" rx="7" fill="#fff" stroke="#0a2342" stroke-width="3.5" /><rect x="22" y="5" width="20" height="12" rx="4" fill="#0a2342" />
    <path d="M21 37l8 8 15-17" fill="none" stroke="#1650b8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />`,
  // moeda inteira
  recebi: html`<circle cx="32" cy="32" r="25" fill="#1650b8" /><circle cx="32" cy="32" r="19" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" /><text x="32" y="39" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">R$</text>`,
  // a mesma moeda com um pedaço que saiu
  faltou: html`<path d="M30 35L30 10A25 25 0 1 0 55 35Z" fill="#1650b8" /><path d="M36 28L36 4A24 24 0 0 1 60 28Z" fill="#c81f3a" />`,
};
export const Desenho = ({ nome, tam = 60 }) => html`<svg class="desenho" width=${tam} height=${tam} viewBox="0 0 64 64" aria-hidden="true">${CENAS[nome]}</svg>`;

/** Até que dia cada cartela já apareceu aberta: ao voltar para a tela, só saem os comprimidos que faltavam. */
const abertas = new Map();
/** Uma cartela de remédio em que cada comprimido é um dia. Os que passaram saem, e o de hoje fica marcado. */
export function Cartela({ dias, hoje, class: classe = '' }) {
  const [de] = dias, [ja] = useState(() => abertas.get(de) ?? '');
  useEffect(() => { abertas.set(de, hoje); }, [de, hoje]);
  let vez = 0;
  return html`<div class=${`cartela ${classe}`} aria-hidden="true">${dias.map((x) => {
    const foi = x < hoje, sai = foi && x >= ja;
    return html`<i key=${x} class=${foi ? `foi ${sai ? 'sai' : ''}` : x === hoje ? 'hoje' : ''} style=${sai ? { '--i': vez++ } : undefined}><b>${Number(x.slice(8))}</b></i>`;
  })}</div>`;
}
