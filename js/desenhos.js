// Desenhos do app. O frasco mostra o dinheiro do médico: cada camada é uma situação, e o rosto diz se está tudo bem.
import { useState } from '../vendor/hooks.js';
import { html } from './ui.js';
import { ORDEM_PARTES, PARTES, realCurto } from './dominio.js';

const CORPO = 'M42 26H78V38C78 47 110 51 110 73V146A16 16 0 0 1 94 162H26A16 16 0 0 1 10 146V73C10 51 42 47 42 38Z';
const FUNDO = 162, CHEIO = 118;
let frascos = 0;
const BOCAS = { feliz: 'M48 115Q60 128 72 115', atento: 'M50 119H70', preocupado: 'M49 122Q60 112 71 122' };

/** Calmo quando nada falta; preocupado quando um pagamento veio menor. */
export const humorDe = (partes) => (partes.faltando > 0 ? 'preocupado' : partes.atrasado > 0 ? 'atento' : 'feliz');

/** Altura de cada camada. Uma camada pequena ganha altura mínima, senão some do desenho. */
function camadas(partes, minimo = 7) {
  const lista = ORDEM_PARTES.filter((p) => partes[p] > 0);
  const total = lista.reduce((s, p) => s + partes[p], 0);
  if (!total) return [];
  const finas = lista.filter((p) => (partes[p] / total) * CHEIO < minimo);
  const resto = lista.filter((p) => !finas.includes(p)).reduce((s, p) => s + partes[p], 0);
  let y = FUNDO;
  return lista.map((p) => {
    const h = finas.includes(p) ? minimo : (partes[p] / resto) * (CHEIO - finas.length * minimo);
    y -= h;
    return { p, y, h };
  });
}

export function Frasco({ partes, humor = humorDe(partes), altura = 168, enfeite }) {
  const [corte] = useState(() => `frasco-${++frascos}`); // cada desenho precisa do próprio recorte
  const lista = camadas(partes);
  const descricao = `Frasco do seu dinheiro: ${lista.map(({ p }) => `${PARTES[p].nome} ${realCurto(partes[p])}`).join(', ') || 'vazio'}`;
  return html`<svg class="frasco" width=${(altura * 120) / 168} height=${altura} viewBox="0 0 120 168" role=${enfeite ? undefined : 'img'} aria-hidden=${enfeite ? 'true' : undefined} aria-label=${enfeite ? undefined : descricao}>
    <clipPath id=${corte}><path d=${CORPO} /></clipPath>
    <path class="frasco-vidro" d=${CORPO} />
    <g clip-path=${`url(#${corte})`}><g class="frasco-liquido">${lista.map(({ p, y, h }, i) => html`<rect key=${p} class=${`marca p-${p}`} x="0" y=${y} width="120" height=${Math.max(1, h - (i ? 2 : 0))} />`)}</g></g>
    <path class="frasco-borda" d=${CORPO} />
    <rect class="frasco-tampa" x="33" y="4" width="54" height="20" rx="6" />
    <rect class="frasco-rotulo" x="25" y="82" width="70" height="52" rx="12" />
    <g class="frasco-rosto"><circle cx="46" cy="103" r="4.5" /><circle cx="74" cy="103" r="4.5" /><path d=${BOCAS[humor]} />
      ${humor === 'preocupado' && html`<path d="M40 95L50 92M80 95L70 92" />`}</g>
  </svg>`;
}
export const Ajudante = ({ altura = 52 }) => html`<${Frasco} enfeite altura=${altura} humor="feliz" partes=${{ recebido: 70, aReceber: 30 }} />`;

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
