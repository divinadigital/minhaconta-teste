// Gráficos do painel. Uma cor por situação do dinheiro, igual em todo o app.
import { useEffect, useLayoutEffect, useRef, useState } from '../vendor/hooks.js';
import { html, Icone } from './ui.js';
import { usarChegada } from './movimento.js';
import { escala, fatiasInteiras, mesCurto, mesLongo, ORDEM_PARTES, PARTES, porcento, real } from './dominio.js';

const presentes = (partes) => ORDEM_PARTES.filter((p) => partes[p] > 0);
export const somaPartes = (partes) => ORDEM_PARTES.reduce((s, p) => s + partes[p], 0);
const compacto = (centavos) => {
  const v = centavos / 100;
  return v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${v.toLocaleString('pt-BR')}`;
};

export function usarMedida() {
  const ref = useRef();
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, largura];
}

/* ---------- dica que segue o cursor ou o foco ---------- */

const BEIRA = 8, FOLGA = 10; // distância da borda da tela e do que foi tocado
/** Onde o quadrinho cabe inteiro: em cima do que foi tocado, embaixo ou, sem espaço nos dois, ao lado e tapando o mínimo do gráfico. */
function lugarDaDica({ width: l, height: a }, alvo, x) {
  const noMeio = Math.min(Math.max(x - l / 2, BEIRA), innerWidth - BEIRA - l);
  if (alvo.top - FOLGA - a >= BEIRA) return [noMeio, alvo.top - FOLGA - a];
  const fundo = innerHeight - BEIRA - a;
  if (alvo.bottom + FOLGA <= fundo) return [noMeio, alvo.bottom + FOLGA];
  const esquerda = alvo.right + FOLGA + l <= innerWidth - BEIRA ? alvo.right + FOLGA : alvo.left - FOLGA - l >= BEIRA ? alvo.left - FOLGA - l : noMeio;
  return [esquerda, alvo.bottom - fundo < BEIRA + a - alvo.top ? Math.max(BEIRA, fundo) : BEIRA];
}
function usarDica() {
  const [dica, setDica] = useState(null), caixa = useRef();
  const abrir = (conteudo) => (e) => {
    const alvo = e.currentTarget, r = alvo.getBoundingClientRect();
    setDica({ conteudo, alvo, topo: r.top, x: e.clientX || r.left + r.width / 2 });
  };
  const fechar = () => setDica(null);
  useLayoutEffect(() => {
    if (!dica) return undefined;
    const [x, y] = lugarDaDica(caixa.current.getBoundingClientRect(), dica.alvo.getBoundingClientRect(), dica.x);
    Object.assign(caixa.current.style, { left: `${x}px`, top: `${y}px` });
    const rolou = () => { if (Math.abs(dica.alvo.getBoundingClientRect().top - dica.topo) > 4) fechar(); };
    addEventListener('scroll', rolou, { passive: true, capture: true });
    return () => removeEventListener('scroll', rolou, { capture: true });
  }, [dica]);
  return {
    alvo: (conteudo) => ({ onPointerMove: abrir(conteudo), onPointerLeave: fechar, onFocus: abrir(conteudo), onBlur: fechar }),
    ver: dica && html`<div class="dica" ref=${caixa} role="tooltip">${dica.conteudo}</div>`,
  };
}
const DicaPartes = ({ titulo, partes }) => html`<strong>${titulo}</strong>
  <dl>${presentes(partes).map((p) => html`<div key=${p}><dt><i class=${`risco p-${p}`} />${PARTES[p].nome}</dt><dd>${real(partes[p])}</dd></div>`)}
  <div class="dica-total"><dt>Total</dt><dd>${real(somaPartes(partes))}</dd></div></dl>`;

/* ---------- régua: um valor dividido entre recebido, a receber, atrasado e faltando ---------- */

export function Regua({ partes, alta, escalaMax, rotulo, aoEscolher }) {
  const { alvo, ver } = usarDica();
  const total = somaPartes(partes);
  const [ref, largura] = usarMedida();
  usarChegada(ref);
  const util = largura * (escalaMax ? total / escalaMax : 1);
  const inteiras = fatiasInteiras(presentes(partes).map((p) => partes[p]));
  const descricao = `${rotulo ? `${rotulo}: ` : ''}${presentes(partes).map((p) => `${PARTES[p].nome} ${real(partes[p])}`).join(', ') || 'sem valores'}`;
  return html`<div ref=${ref} class=${`regua ${alta ? 'alta' : ''}`} role=${aoEscolher ? 'group' : 'img'} aria-label=${descricao}>
    <div class="regua-cheia" style=${{ width: escalaMax ? `${Math.max(1, (total / escalaMax) * 100)}%` : '100%' }}>
    ${presentes(partes).map((p, i) => {
      const fatia = partes[p] / total;
      const conteudo = html`<strong>${real(partes[p])}</strong><span>${PARTES[p].nome}, ${porcento(fatia)} do total</span>`;
      const texto = alta && util * fatia > 52 ? `${inteiras[i]}%` : '';
      const estilo = { flexGrow: partes[p], flexBasis: 0 };
      return aoEscolher
        ? html`<button type="button" key=${p} class=${`fatia p-${p}`} style=${estilo} aria-label=${`${PARTES[p].nome}: ${real(partes[p])}`} onClick=${() => aoEscolher(p)} ...${alvo(conteudo)}>${texto}</button>`
        : html`<span key=${p} class=${`fatia p-${p}`} style=${estilo} ...${alvo(conteudo)}>${texto}</span>`;
    })}</div>${ver}</div>`;
}

export const Legenda = ({ partes }) =>
  html`<ul class="legenda">${partes.map((p) => html`<li key=${p}><i class=${`quadro p-${p}`} />${PARTES[p].nome}</li>`)}</ul>`;

/* ---------- moldura com troca entre gráfico e tabela ---------- */

export function Quadro({ titulo, texto, tabela, controles, children }) {
  const [emTabela, setEmTabela] = useState(false);
  return html`<section class="quadro-g">
    <header><div><h2>${titulo}</h2>${texto && html`<p>${texto}</p>`}</div>
      ${tabela && html`<button type="button" class="troca" aria-pressed=${String(emTabela)} onClick=${() => setEmTabela(!emTabela)}>
        <${Icone} nome=${emTabela ? 'chart-bar' : 'table'} tam=${18} />${emTabela ? 'Ver gráfico' : 'Ver tabela'}</button>`}
    </header>
    ${controles}
    ${emTabela ? html`<div class="rola"><table class="tabela"><thead><tr>${tabela.cabeca.map((c) => html`<th key=${c}>${c}</th>`)}</tr></thead>
      <tbody>${tabela.linhas.map((l, i) => html`<tr key=${i}>${l.map((c, j) => html`<td key=${j}>${c}</td>`)}</tr>`)}</tbody></table></div>` : children}
  </section>`;
}

/* ---------- colunas empilhadas por mês ---------- */

export function ColunasMes({ meses, escolhido, aoEscolher, altura = 220 }) {
  const [ref, largura] = usarMedida();
  usarChegada(ref);
  const { alvo, ver } = usarDica();
  const eixo = escala(Math.max(...meses.map((m) => somaPartes(m))));
  const esq = 76, base = altura - 26, topo = 10;
  const faixa = (largura - esq) / meses.length;
  const barra = Math.min(24, faixa * 0.6);
  const y = (v) => base - (v / eixo.topo) * (base - topo);
  return html`<div ref=${ref} class="grafico" style=${{ height: `${altura}px` }}>
    ${largura > 0 && html`<svg width=${largura} height=${altura} role="group" aria-label="Valores por mês de atendimento">
      ${eixo.marcas.map((m) => html`<g key=${m}><line class=${m ? 'grade' : 'eixo'} x1=${esq} x2=${largura} y1=${y(m)} y2=${y(m)} /><text class="rotulo" x=${esq - 8} y=${y(m) + 4} text-anchor="end">${compacto(m)}</text></g>`)}
      ${meses.map((m, i) => {
        const x = esq + faixa * i + (faixa - barra) / 2;
        let acumulado = 0;
        const lista = presentes(m);
        const apagado = escolhido && escolhido !== m.competencia;
        return html`<g key=${m.competencia} class=${`coluna ${apagado ? 'apagada' : ''}`} role="button" tabindex="0" aria-pressed=${String(escolhido === m.competencia)}
            aria-label=${`${mesLongo(m.competencia)}: ${real(somaPartes(m))}. ${lista.map((p) => `${PARTES[p].nome} ${real(m[p])}`).join(', ')}`}
            onClick=${() => aoEscolher(m.competencia)} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoEscolher(m.competencia); } }}
            ...${alvo(html`<${DicaPartes} titulo=${mesLongo(m.competencia)} partes=${m} />`)}>
          <rect class="toque" x=${esq + faixa * i} y=${topo} width=${faixa} height=${altura - topo} />
          <g class="cresce" style=${{ '--i': i }}>${lista.map((p, k) => {
            const y1 = y(acumulado + m[p]), y0 = y(acumulado) - (k ? 2 : 0);
            acumulado += m[p];
            const alt = Math.max(0.5, y0 - y1);
            return k === lista.length - 1
              ? html`<path key=${p} class=${`marca p-${p}`} d=${topoRedondo(x, y1, barra, alt)} />`
              : html`<rect key=${p} class=${`marca p-${p}`} x=${x} y=${y1} width=${barra} height=${alt} />`;
          })}</g>
          <text class=${`rotulo ${escolhido === m.competencia ? 'forte' : ''}`} x=${x + barra / 2} y=${altura - 8} text-anchor="middle">${mesCurto(m.competencia)}</text>
        </g>`;
      })}
    </svg>`}${ver}</div>`;
}
function topoRedondo(x, y, l, a) {
  const r = Math.min(4, a, l / 2);
  return `M${x},${y + a}V${y + r}Q${x},${y} ${x + r},${y}H${x + l - r}Q${x + l},${y} ${x + l},${y + r}V${y + a}Z`;
}

/* ---------- colunas simples: uma série só ---------- */

export function ColunasSimples({ pontos, formato, rotulo, altura = 180 }) {
  const [ref, largura] = usarMedida();
  usarChegada(ref);
  const { alvo, ver } = usarDica();
  const eixo = escala(Math.max(...pontos.map((p) => p.valor)), 3);
  const esq = 40, base = altura - 26, topo = 20;
  const faixa = (largura - esq) / pontos.length;
  const barra = Math.min(24, faixa * 0.6);
  const y = (v) => base - (v / eixo.topo) * (base - topo);
  const maior = pontos.reduce((a, p, i) => (p.valor > pontos[a].valor ? i : a), 0);
  return html`<div ref=${ref} class="grafico" style=${{ height: `${altura}px` }}>
    ${largura > 0 && html`<svg width=${largura} height=${altura} role="group" aria-label=${rotulo}>
      ${eixo.marcas.filter((m) => m % 1 === 0).map((m) => html`<g key=${m}><line class=${m ? 'grade' : 'eixo'} x1=${esq} x2=${largura} y1=${y(m)} y2=${y(m)} /><text class="rotulo" x=${esq - 8} y=${y(m) + 4} text-anchor="end">${m.toLocaleString('pt-BR')}</text></g>`)}
      ${pontos.map((p, i) => {
        const x = esq + faixa * i + (faixa - barra) / 2;
        return html`<g key=${p.chave} class="coluna" tabindex="0" role="img" aria-label=${`${p.titulo}: ${formato(p.valor)}`} ...${alvo(html`<strong>${formato(p.valor)}</strong><span>${p.titulo}</span>${p.extra && html`<span>${p.extra}</span>`}`)}>
          <rect class="toque" x=${esq + faixa * i} y=${topo} width=${faixa} height=${altura - topo} />
          ${p.valor > 0 && html`<path class="marca serie cresce" style=${{ '--i': i }} d=${topoRedondo(x, y(p.valor), barra, base - y(p.valor))} />`}
          ${i === maior && p.valor > 0 && html`<text class="rotulo forte" x=${x + barra / 2} y=${y(p.valor) - 6} text-anchor="middle">${p.valor.toLocaleString('pt-BR')}</text>`}
          <text class="rotulo" x=${x + barra / 2} y=${altura - 8} text-anchor="middle">${p.nome}</text></g>`;
      })}</svg>`}${ver}</div>`;
}

/* ---------- barras de taxa ---------- */

export function BarrasTaxa({ linhas }) {
  const { alvo, ver } = usarDica(), ref = useRef();
  usarChegada(ref);
  const maximo = Math.max(...linhas.map((l) => l.taxa), 0.01);
  return html`<ul class="taxas" ref=${ref}>${linhas.map((l, i) => html`<li key=${l.chave} tabindex="0" ...${alvo(html`<strong>${porcento(l.taxa)} a menos</strong><span>${l.nome}</span><span>Veio faltando ${real(l.faltou)} de ${real(l.base)}</span>`)}>
    <span class="taxa-nome">${l.nome}</span>
    <span class="taxa-linha"><span class="taxa-barra" style=${{ width: `${(l.taxa / maximo) * 78}%`, '--i': i }} /><span class="taxa-valor">${porcento(l.taxa)}</span></span>
  </li>`)}${ver}</ul>`;
}

