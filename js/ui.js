// Peças de interface usadas em todas as telas.
import { h, Fragment } from '../vendor/preact.js';
import { useEffect, useLayoutEffect, useRef, useState } from '../vendor/hooks.js';
import htm from '../vendor/htm.js';
import { ICONES } from './icones.js';
import { definir, usarLoja } from './loja.js';
import { dinheiroParaCampo, lerDinheiro, PARTES } from './dominio.js';

export const html = htm.bind(h);
export { Fragment };

/* ---------- navegação ---------- */

export const ir = (rota) => { location.hash = `#/${rota}`; };
const lerRota = () => {
  const [caminho, busca = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [tela = '', ...resto] = caminho.split('/').map(decodeURIComponent);
  return { tela: tela || 'inicio', id: resto[0], busca: Object.fromEntries(new URLSearchParams(busca)) };
};
export function usarRota() {
  const [rota, mudar] = useState(lerRota);
  useEffect(() => {
    const f = () => { mudar(lerRota()); scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return rota;
}
export function usarLargura(consulta) {
  const [v, mudar] = useState(() => matchMedia(consulta).matches);
  useEffect(() => {
    const m = matchMedia(consulta);
    const f = () => mudar(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return v;
}
export const usarComputador = () => usarLargura('(min-width: 1000px)');

/* ---------- básicos ---------- */

export const Icone = ({ nome, tam = 20 }) =>
  html`<svg class="icone" width=${tam} height=${tam} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d=${ICONES[nome]} /></svg>`;

export function Botao({ estilo = 'principal', icone, children, ocupado, tipo = 'button', class: classe = '', ...resto }) {
  return html`<button type=${tipo} class=${`botao ${estilo} ${classe}`} disabled=${ocupado || resto.disabled} ...${resto}>
    ${icone && html`<${Icone} nome=${icone} />`}<span>${ocupado ? 'Aguarde' : children}</span>
  </button>`;
}
export const BotaoIcone = ({ nome, rotulo, ...resto }) =>
  html`<button type="button" class="botao-icone" aria-label=${rotulo} title=${rotulo} ...${resto}><${Icone} nome=${nome} /></button>`;

export function Interruptor({ ligado, aoMudar, rotulo, ajuda, escondeRotulo }) {
  return html`<button type="button" role="switch" aria-checked=${String(Boolean(ligado))} aria-label=${escondeRotulo ? rotulo : undefined} class="interruptor" onClick=${() => aoMudar(!ligado)}>
    ${!escondeRotulo && html`<span class="interruptor-texto"><span>${rotulo}</span>${ajuda && html`<small>${ajuda}</small>`}</span>`}
    <span class="trilho"><span class="pino" /></span>
  </button>`;
}

export function Contador({ valor, aoMudar, rotulo, max = 9999 }) {
  const limitar = (n) => Math.max(0, Math.min(max, Number.isFinite(n) ? n : 0));
  return html`<div class=${`contador ${valor ? 'tem' : ''}`} role="group" aria-label=${rotulo}>
    <button type="button" aria-label=${`Tirar 1 de ${rotulo}`} disabled=${!valor} onClick=${() => aoMudar(limitar(valor - 1))}><${Icone} nome="minus" /></button>
    <input inputmode="numeric" aria-label=${`Quantidade de ${rotulo}`} value=${valor} onFocus=${(e) => e.target.select()}
      onInput=${(e) => { const n = limitar(parseInt(e.target.value.replace(/\D/g, ''), 10)); e.target.value = n; aoMudar(n); }} />
    <button type="button" aria-label=${`Somar 1 em ${rotulo}`} onClick=${() => aoMudar(limitar(valor + 1))}><${Icone} nome="plus" /></button>
  </div>`;
}

export const Campo = ({ rotulo, ajuda, children, class: classe = '' }) =>
  html`<label class=${`campo ${classe}`}><span class="campo-rotulo">${rotulo}</span>${children}${ajuda && html`<small>${ajuda}</small>`}</label>`;

/** Recebe e devolve centavos. Aceita "110", "110,50" e "1.110,50". */
export function CampoDinheiro({ valor, aoMudar, aoSair, rotulo, ...resto }) {
  const [texto, setTexto] = useState(dinheiroParaCampo(valor));
  const foco = useRef(false);
  useEffect(() => { if (!foco.current) setTexto(dinheiroParaCampo(valor)); }, [valor]);
  const invalido = texto.trim() !== '' && lerDinheiro(texto) == null;
  return html`<span class=${`dinheiro ${invalido ? 'invalido' : ''}`}><span aria-hidden="true">R$</span>
    <input inputmode="decimal" autocomplete="off" aria-label=${rotulo} aria-invalid=${invalido ? 'true' : undefined} value=${texto} placeholder="0,00"
      onFocus=${(e) => { foco.current = true; e.target.select(); }}
      onInput=${(e) => { setTexto(e.target.value); const v = lerDinheiro(e.target.value); if (v != null || !e.target.value.trim()) aoMudar?.(v); }}
      onBlur=${(e) => { foco.current = false; const v = lerDinheiro(e.target.value); if (v != null) setTexto(dinheiroParaCampo(v)); aoSair?.(v, e.target.value.trim() !== '' && v == null); }}
      onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} ...${resto} /></span>`;
}

/** O bolão que marca a escolha. Fica atrás dos botões e desliza até o que está com aria-pressed. */
export function Bolao() {
  const ref = useRef(), antes = useRef(null), relogio = useRef();
  const arrumar = () => {
    const b = ref.current, pai = b?.parentElement;
    if (!pai) return; // a tela fechou no meio do caminho
    const alvo = [...pai.children].find((x) => x.getAttribute('aria-pressed') === 'true');
    const de = antes.current;
    antes.current = alvo ?? null;
    b.hidden = !alvo;
    if (!alvo) return;
    const { offsetLeft: x, offsetTop: y, offsetWidth: largura, offsetHeight: altura } = alvo;
    if (de !== alvo) {
      if (de) { // só anda quando a escolha muda; ao abrir a tela ou girar o celular, já aparece no lugar
        b.className = `bolao anda ${x < de.offsetLeft ? 'esquerda' : 'direita'}`;
        clearTimeout(relogio.current);
        relogio.current = setTimeout(() => { b.className = 'bolao'; }, 600);
      }
      if (pai.scrollWidth > pai.clientWidth) pai.scrollTo({ left: x - (pai.clientWidth - largura) / 2, behavior: de ? 'smooth' : 'auto' });
    }
    Object.assign(b.style, { left: `${x}px`, right: `${pai.clientWidth - x - largura}px`, top: `${y}px`, height: `${altura}px` });
  };
  useLayoutEffect(arrumar);
  useEffect(() => {
    const o = new ResizeObserver(arrumar);
    o.observe(ref.current.parentElement);
    for (const x of ref.current.parentElement.children) if (x !== ref.current) o.observe(x);
    return () => { o.disconnect(); clearTimeout(relogio.current); };
  }, []);
  return html`<i class="bolao" ref=${ref} aria-hidden="true" />`;
}

export function Segmentos({ opcoes, valor, aoMudar, rotulo }) {
  return html`<div class="segmentos" role="group" aria-label=${rotulo}>
    ${opcoes.map(([v, nome]) => html`<button type="button" key=${v} aria-pressed=${String(v === valor)} onClick=${() => aoMudar(v)}>${nome}</button>`)}<${Bolao} />
  </div>`;
}

export const Seletor = ({ rotulo, valor, aoMudar, children, ativo }) =>
  html`<label class=${`seletor ${ativo ? 'ativo' : ''}`}><span class="so-leitor">${rotulo}</span>
    <select value=${valor} onChange=${(e) => aoMudar(e.target.value)}>${children}</select><${Icone} nome="caret-down" tam=${14} /></label>`;

export const ICONE_PARTE = { recebido: 'check-circle', aReceber: 'clock', atrasado: 'warning', faltando: 'warning-circle', perdido: 'prohibit' };
export const Etiqueta = ({ parte, children }) =>
  html`<span class=${`etiqueta p-${parte}`}><${Icone} nome=${ICONE_PARTE[parte]} tam=${16} />${children ?? PARTES[parte].nome}</span>`;

export const Vazio = ({ titulo, children, acao }) =>
  html`<div class="vazio"><h3>${titulo}</h3><p>${children}</p>${acao}</div>`;

export const Cabeca = ({ titulo, voltar, children, texto }) =>
  html`<header class="cabeca"><div class="cabeca-titulo">
      ${voltar && html`<a class="voltar" href=${`#/${voltar[0]}`}><${Icone} nome="caret-left" tam=${16} />${voltar[1]}</a>`}
      <h1>${titulo}</h1>${texto && html`<p>${texto}</p>`}</div>
    ${children && html`<div class="cabeca-acoes">${children}</div>`}</header>`;

/* ---------- janelas ---------- */

export function Janela({ titulo, aoFechar, children, rodape, larga }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.open && d.close();
  }, []);
  return html`<dialog ref=${ref} class=${`janela ${larga ? 'larga' : ''}`} aria-label=${titulo}
      onCancel=${(e) => { e.preventDefault(); aoFechar(); }} onMouseDown=${(e) => { if (e.target === ref.current) aoFechar(); }}>
    <div class="janela-corpo">
      <header><h2>${titulo}</h2><${BotaoIcone} nome="x" rotulo="Fechar" onClick=${aoFechar} /></header>
      <div class="janela-conteudo">${children}</div>
      ${rodape && html`<footer>${rodape}</footer>`}
    </div>
  </dialog>`;
}

/** Pergunta antes de algo que não tem volta. Devolve true ou false. */
export const confirmar = (opcoes) => new Promise((responder) => definir({ pergunta: { ...opcoes, responder } }));
export function Pergunta() {
  const { pergunta: p } = usarLoja();
  if (!p) return null;
  const fechar = (r) => { definir({ pergunta: null }); p.responder(r); };
  return html`<${Janela} titulo=${p.titulo} aoFechar=${() => fechar(false)} rodape=${html`
    <${Botao} estilo="secundario" onClick=${() => fechar(false)}>Cancelar<//>
    <${Botao} estilo=${p.perigo ? 'perigo' : 'principal'} onClick=${() => fechar(true)}>${p.acao}<//>`}>
    <p>${p.texto}</p><//>`;
}

export function Aviso() {
  const { aviso } = usarLoja();
  return html`<div class="aviso-area" role="status" aria-live="polite">${aviso && html`<div key=${aviso.id} class=${`aviso ${aviso.erro ? 'erro' : ''}`}>
    <${Icone} nome=${aviso.erro ? 'warning-circle' : 'check-circle'} /><span>${aviso.texto}</span>
    ${aviso.acao && html`<button type="button" onClick=${() => { definir({ aviso: null }); aviso.acao.fazer(); }}>${aviso.acao.nome}</button>`}
  </div>`}</div>`;
}

/* ---------- utilidades ---------- */

export function baixar(nome, conteudo, tipo = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Estado de formulário: valores, atualizador por campo e envio com trava de duplo clique. */
export function usarFormulario(inicial) {
  const [f, setF] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  return {
    f, setF, ocupado, erro, setErro,
    campo: (nome) => ({ value: f[nome] ?? '', onInput: (e) => { const v = e.target.value; setF((x) => ({ ...x, [nome]: v })); } }),
    enviar: (fn) => async (e) => {
      e?.preventDefault?.();
      if (ocupado) return;
      setOcupado(true);
      setErro('');
      try { await fn(f); } catch (x) { setErro(x.message); } finally { setOcupado(false); }
    },
  };
}
export const ErroForm = ({ children }) => (children ? html`<p class="erro-form" role="alert"><${Icone} nome="warning-circle" />${children}</p>` : null);
