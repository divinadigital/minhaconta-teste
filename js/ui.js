// Peças de interface usadas em todas as telas.
import { h, Fragment } from '../vendor/preact.js';
import { useEffect, useLayoutEffect, useRef, useState } from '../vendor/hooks.js';
import htm from '../vendor/htm.js';
import { ICONES } from './icones.js';
import { definir, usarLoja } from './loja.js';
import { dinheiroParaCampo, lerDinheiro, PARTES, real } from './dominio.js';
import { andarNumero, arrastarParaFechar, calmo, despedir, entrarTela, sentido, usarAcomodar, vibrar } from './movimento.js';

export const html = htm.bind(h);
export { Fragment };

/* ---------- navegação ---------- */

export const ir = (rota) => { location.hash = `#/${rota}`; };
/** Troca de aba dentro da mesma tela: o botão Voltar do celular sai da tela em vez de passar por cada aba. */
export const trocarRota = (rota) => location.replace(`#/${rota}`);
const decodificar = (t) => { try { return decodeURIComponent(t); } catch { return t; } }; // endereço colado pela metade
export const lerRota = (hash = location.hash) => {
  const [caminho, busca = ''] = hash.replace(/^#\/?/, '').split('?');
  const [tela = '', ...resto] = caminho.split('/').map(decodificar);
  return { tela: tela || 'inicio', id: resto[0], busca: Object.fromEntries(new URLSearchParams(busca)) };
};
/* Um lugar só escuta o endereço e avisa quem usa a rota. Assim a tela inteira muda de uma vez. */
let rota = lerRota(), ponto = history.state?.ponto ?? 0; // ponto: este lugar no histórico do navegador
const ouvintes = new Set(), alturas = new Map();
history.scrollRestoration = 'manual';
/** Alguns gráficos só ganham altura no quadro seguinte: tenta de novo até chegar no ponto. */
const parar = (y, vezes = 4) => { scrollTo(0, y); if (y && vezes && Math.abs(scrollY - y) > 2) requestAnimationFrame(() => parar(y, vezes - 1)); };
addEventListener('hashchange', async () => {
  const de = rota, voltou = history.state?.ponto;
  alturas.set(ponto, scrollY);
  ponto = voltou ?? Math.random();
  if (voltou == null) history.replaceState({ ponto }, '');
  rota = lerRota();
  for (const f of ouvintes) f(rota);
  if (rota.tela === de.tela && (rota.id === de.id || rota.tela === 'dia')) return; // outra aba ou outro dia: a mesma tela, no mesmo ponto
  await null; // a tela nova já está desenhada, e o navegador ainda não mostrou
  parar(voltou == null ? 0 : alturas.get(ponto) ?? 0); // o Voltar do celular cai no mesmo ponto da lista
  entrarTela(document.getElementById('conteudo'), sentido(de, rota));
});
export function usarRota() {
  const [atual, mudar] = useState(rota);
  useLayoutEffect(() => {
    mudar(rota);
    ouvintes.add(mudar);
    return () => ouvintes.delete(mudar);
  }, []);
  return atual;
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
    ${icone && !ocupado && html`<${Icone} nome=${icone} />`}<span>${ocupado ? html`Aguarde<i class="pontos" aria-hidden="true"><i /><i /><i /></i>` : children}</span>
  </button>`;
}
/** Código único de cada anotação. randomUUID só existe em endereço seguro (https ou localhost); no teste pela rede local vale o outro. */
export const novoId = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

export const BotaoIcone = ({ nome, rotulo, ...resto }) =>
  html`<button type="button" class="botao-icone" aria-label=${rotulo} title=${rotulo} ...${resto}><${Icone} nome=${nome} /></button>`;

/** O estilo de um nome que pode ter uma palavra bem comprida (Esofagogastroduodenoscopia): o que está ao lado desce, em vez de a palavra partir. */
export function palavraComprida(nome) {
  const maior = Math.max(0, ...[nome].flat().filter((x) => typeof x === 'string').join(' ').split(/\s+/).map((x) => x.length));
  return { '--letras': maior, ...(maior > 18 && { hyphens: 'auto', WebkitHyphens: 'auto' }) }; // se nem assim couber, parte na sílaba, com hífen
}
export function Interruptor({ ligado, aoMudar, rotulo, ajuda, escondeRotulo }) {
  return html`<button type="button" role="switch" aria-checked=${String(Boolean(ligado))} aria-label=${escondeRotulo ? rotulo : undefined} class="interruptor" onClick=${() => aoMudar(!ligado)}>
    ${!escondeRotulo && html`<span class="interruptor-texto" style=${palavraComprida(rotulo)}><span>${rotulo}</span>${ajuda && html`<small>${ajuda}</small>`}</span>`}
    <span class="trilho"><span class="pino" /></span>
  </button>`;
}

/** aoMudar recebe a quantidade e, quando foi um toque no +, o botão tocado. */
export function Contador({ valor, aoMudar, rotulo, max = 9999 }) {
  const limitar = (n) => Math.max(0, Math.min(max, Number.isFinite(n) ? n : 0));
  const caixa = useRef();
  const tocar = (passo) => (e) => {
    const n = limitar(valor + passo);
    if (n === valor) return;
    vibrar();
    if (!calmo()) caixa.current.animate([{ transform: `translateY(${passo * 34}%)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 190, easing: 'cubic-bezier(.2, .8, .2, 1)' });
    aoMudar(n, passo > 0 ? e.currentTarget : undefined);
  };
  return html`<div class=${`contador ${valor ? 'tem' : ''}`} role="group" aria-label=${rotulo}>
    <button type="button" aria-label=${`Tirar 1 de ${rotulo}`} aria-disabled=${String(!valor)} onClick=${tocar(-1)}><${Icone} nome="minus" /></button>
    <input ref=${caixa} inputmode="numeric" aria-label=${`Quantidade de ${rotulo}`} value=${valor} onFocus=${(e) => e.target.select()}
      onInput=${(e) => { const n = limitar(parseInt(e.target.value.replace(/\D/g, ''), 10)); e.target.value = n; aoMudar(n); }} />
    <button type="button" aria-label=${`Somar 1 em ${rotulo}`} onClick=${tocar(1)}><${Icone} nome="plus" /></button>
  </div>`;
}

export const Campo = ({ rotulo, ajuda, children, class: classe = '' }) =>
  html`<label class=${`campo ${classe}`}><span class="campo-rotulo">${rotulo}</span>${children}${ajuda && html`<small>${ajuda}</small>`}</label>`;

/** Recebe e devolve centavos; null quando está vazio ou não parece dinheiro. Aceita "110", "110,50" e "1.110,50". */
export function CampoDinheiro({ valor, aoMudar, aoSair, rotulo, ...resto }) {
  const [texto, setTexto] = useState(dinheiroParaCampo(valor));
  const foco = useRef(false);
  useEffect(() => { if (!foco.current) setTexto(dinheiroParaCampo(valor)); }, [valor]);
  const invalido = texto.trim() !== '' && lerDinheiro(texto) == null;
  return html`<span class=${`dinheiro ${invalido ? 'invalido' : ''}`}><span aria-hidden="true">R$</span>
    <input inputmode="decimal" autocomplete="off" aria-label=${rotulo} aria-invalid=${invalido ? 'true' : undefined} value=${texto} placeholder="0,00"
      onFocus=${(e) => { foco.current = true; e.target.select(); }}
      onInput=${(e) => { setTexto(e.target.value); aoMudar?.(lerDinheiro(e.target.value)); }}
      onBlur=${(e) => {
        foco.current = false;
        const v = lerDinheiro(e.target.value), vazio = !e.target.value.trim();
        if (v != null || (vazio && !aoSair)) setTexto(dinheiroParaCampo(v ?? valor)); // vazio volta a mostrar o valor que está valendo
        aoSair?.(v, !vazio && v == null);
      }}
      onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }} ...${resto} /></span>`;
}

/** Algum valor digitado não parece dinheiro? Leva o cursor até ele. Confira antes de salvar. */
export const valorInvalido = (onde = document) => { const e = onde.querySelector?.('.dinheiro.invalido input'); e?.focus(); return Boolean(e); };
export const VALOR_INVALIDO = 'Esse valor não parece dinheiro. Use, por exemplo, 110,00.';

/**
 * Um valor que anda do antigo ao novo. Com "lembrar", continua de onde a pessoa viu pela última vez, mesmo trocando de tela.
 * Onde o quadro é estreito a letra encolhe até caber; "letras" deixa uma lista inteira do mesmo tamanho, pelo valor mais comprido.
 */
const vistos = new Map();
export function Valor({ centavos, formato = real, lembrar, letras }) {
  const ref = useRef(), antes = useRef(lembrar ? vistos.get(lembrar) ?? 0 : centavos);
  useLayoutEffect(() => {
    const texto = ref.current.firstChild, fala = ref.current.closest('[aria-live]');
    if (lembrar) vistos.set(lembrar, centavos);
    if (antes.current !== centavos) fala?.setAttribute('aria-busy', 'true'); // o leitor de tela espera o número parar
    return andarNumero(antes.current, centavos, (v, parou) => {
      antes.current = v;
      if (parou) fala?.removeAttribute('aria-busy');
      texto.data = formato(v);
    }, lembrar && !antes.current ? 1100 : 420);
  }, [centavos, formato]);
  const escrito = formato(centavos);
  return html`<span class="anda" ref=${ref} style=${{ '--letras': letras ?? escrito.length }}>${escrito}</span>`;
}

/** Mostra que uma fileira de botões continua para o lado. */
const sinalizar = (e) => {
  if (!e) return; // a tela fechou no meio do caminho
  const sobra = e.scrollWidth - e.clientWidth;
  const lados = [e.scrollLeft > 4 && 'antes', sobra - e.scrollLeft > 4 && 'depois'].filter(Boolean).join(' ');
  if (e.dataset.mais !== lados) e.dataset.mais = lados;
};

/** O bolão que marca a escolha. Fica atrás dos botões e desliza até o escolhido. */
export function Bolao({ alvo: escolhido = '[aria-pressed="true"]' }) {
  const ref = useRef(), antes = useRef(null), relogio = useRef();
  const arrumar = () => {
    const b = ref.current, pai = b?.parentElement;
    if (!pai) return; // a tela fechou no meio do caminho
    const alvo = [...pai.children].find((x) => x.matches(escolhido));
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
      if (pai.scrollWidth > pai.clientWidth) pai.scrollTo({ left: x - (pai.clientWidth - largura) / 2, behavior: de && !calmo() ? 'smooth' : 'auto' });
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
  const ref = useRef();
  useEffect(() => {
    const o = new ResizeObserver(() => sinalizar(ref.current));
    o.observe(ref.current);
    for (const x of ref.current.children) o.observe(x);
    return () => o.disconnect();
  }, [opcoes.length]);
  return html`<div class="segmentos" role="group" aria-label=${rotulo} ref=${ref} onScroll=${(e) => sinalizar(e.currentTarget)}>
    ${opcoes.map(([v, nome]) => html`<button type="button" key=${v} aria-pressed=${String(v === valor)} onClick=${() => aoMudar(v)}>${nome}</button>`)}<${Bolao} />
  </div>`;
}

export const Seletor = ({ rotulo, valor, aoMudar, children, ativo }) =>
  html`<label class=${`seletor ${ativo ? 'ativo' : ''}`}><span class="so-leitor">${rotulo}</span>
    <select value=${valor} onChange=${(e) => aoMudar(e.target.value)}>${children}</select><${Icone} nome="caret-down" tam=${14} /></label>`;

export const ICONE_PARTE = { recebido: 'check-circle', aReceber: 'clock', atrasado: 'warning', faltando: 'warning-circle', perdido: 'prohibit' };
export const Etiqueta = ({ parte, children }) =>
  html`<span class=${`etiqueta p-${parte}`}><${Icone} nome=${ICONE_PARTE[parte]} tam=${16} />${children ?? PARTES[parte].nome}</span>`;

export const Arte = ({ nome, tam = 132 }) => html`<span class="arte" style=${{ '--tam': `${tam}px` }}><img src=${`artes/${nome}.webp`} width=${tam} height=${tam} alt="" /></span>`;
export const Vazio = ({ titulo, children, acao, arte }) =>
  html`<div class="vazio">${arte && html`<${Arte} nome=${arte} />`}<h3>${titulo}</h3><p>${children}</p>${acao}</div>`;

export const Cabeca = ({ titulo, voltar, children, texto }) =>
  html`<header class="cabeca"><div class="cabeca-titulo">
      ${voltar && html`<a class="voltar" href=${`#/${voltar[0]}`}><${Icone} nome="caret-left" tam=${16} />${voltar[1]}</a>`}
      <h1>${titulo}</h1>${texto && html`<p>${texto}</p>`}</div>
    ${children && html`<div class="cabeca-acoes">${children}</div>`}</header>`;

/** Lista cujos itens se acomodam quando um chega ou sai. */
export function Acomodar({ tag = 'ul', children, ...resto }) {
  return h(tag, { ...resto, ref: usarAcomodar() }, children);
}

/* ---------- janelas ---------- */

export function Janela({ titulo, aoFechar, children, rodape, larga }) {
  const ref = useRef(), fechar = useRef(aoFechar);
  fechar.current = aoFechar;
  useEffect(() => {
    const d = ref.current, antes = document.activeElement;
    d.showModal();
    arrastarParaFechar(d, d.querySelector('header'), () => fechar.current());
    return () => { // devolve o cursor a quem abriu a janela
      const outra = document.querySelectorAll('dialog[open]').length > 1, deBaixo = !matchMedia('(min-width: 600px)').matches;
      if (!outra) despedir(d, [{ opacity: 1 }, deBaixo ? { transform: 'translateY(100%)', opacity: 1 } : { transform: 'translateY(14px) scale(.98)', opacity: 0 }], { ms: deBaixo ? 220 : 140, fundo: 'rgb(7 20 42 / .55)' });
      if (d.open) d.close();
      if (antes?.isConnected) antes.focus({ preventScroll: true });
      else document.getElementById('conteudo')?.focus({ preventScroll: true });
    };
  }, []);
  return html`<dialog ref=${ref} class=${`janela ${larga ? 'larga' : ''}`} aria-label=${titulo}
      onCancel=${(e) => { e.preventDefault(); aoFechar(); }} onMouseDown=${(e) => { if (e.target === ref.current) aoFechar(); }}>
    <div class="janela-corpo">
      <header><h2>${titulo}</h2><${BotaoIcone} nome="x" rotulo="Fechar" onClick=${aoFechar} /></header>
      <div class="janela-conteudo">${children}</div>
      ${rodape && html`<footer>${rodape}</footer>`}
    </div>
    <${Aviso} />
  </dialog>`;
}

/** Pergunta antes de algo que não tem volta. Devolve true ou false. */
/** Responde true ou false. Com "senao", que é o nome do outro caminho, responde também 'senao'. */
export const confirmar = (opcoes) => new Promise((responder) => definir({ pergunta: { ...opcoes, responder } }));
export function Pergunta() {
  const { pergunta: p } = usarLoja();
  useEffect(() => { // o Voltar do celular fecha a pergunta, com resposta não
    if (!p) return undefined;
    const f = () => { definir({ pergunta: null }); p.responder(false); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, [p]);
  if (!p) return null;
  const fechar = (r) => { definir({ pergunta: null }); p.responder(r); };
  return html`<${Janela} titulo=${p.titulo} aoFechar=${() => fechar(false)} rodape=${html`
    <${Botao} estilo="secundario" onClick=${() => fechar(p.senao ? 'senao' : false)}>${p.senao ?? 'Cancelar'}<//>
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
  const travado = useRef(false);
  return {
    f, setF, ocupado, erro, setErro,
    campo: (nome) => ({ value: f[nome] ?? '', onInput: (e) => { const v = e.target.value; setF((x) => ({ ...x, [nome]: v })); } }),
    enviar: (fn) => async (e) => {
      e?.preventDefault?.();
      if (travado.current) return;
      if (e?.target && valorInvalido(e.target)) return setErro(VALOR_INVALIDO);
      travado.current = true;
      setOcupado(true);
      setErro('');
      try { await fn(f); } catch (x) { setErro(x.message); } finally { travado.current = false; setOcupado(false); }
    },
  };
}
export const ErroForm = ({ children }) => (children ? html`<p class="erro-form" role="alert"><${Icone} nome="warning-circle" />${children}</p>` : null);
