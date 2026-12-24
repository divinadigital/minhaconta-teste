// Estado do app, conversa com o servidor e funcionamento sem internet.
import { useLayoutEffect, useState } from '../vendor/hooks.js';
import { hojeISO, montarRepasses } from './dominio.js';
import { pedir } from './servidor.js';

const ler = (chave, padrao) => {
  try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
};
const guardar = (chave, valor) => {
  try { valor == null ? localStorage.removeItem(chave) : localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* sem espaço: segue sem cópia local */ }
};

let estado = {
  pronto: false,
  dados: null,
  fila: ler('mc.fila', []), // lançamentos feitos sem internet, esperando envio
  semRede: false,
  tema: ler('mc.tema', 'auto'),
  letra: ler('mc.letra', 'normal'),
  filtros: { meses: 6, mes: null, unidadeId: '', convenioId: '', uf: '' },
  aviso: null,
};
const ouvintes = new Set();
export const obter = () => estado;
export function definir(parcial) {
  estado = { ...estado, ...(typeof parcial === 'function' ? parcial(estado) : parcial) };
  for (const f of ouvintes) f();
}
export function usarLoja() {
  const [, avisar] = useState(0);
  const vista = estado;
  useLayoutEffect(() => {
    const f = () => avisar((n) => n + 1);
    ouvintes.add(f);
    if (vista !== estado) f(); // mudou entre desenhar e começar a escutar
    return () => ouvintes.delete(f);
  }, []);
  return estado;
}

/* ---------- dados derivados: recalcula só quando algo muda ---------- */

let ultima = {};
export function usarDados() {
  const { dados, fila } = usarLoja();
  return dados ? derivar(dados, fila) : null;
}
function derivar(dados, fila) {
  const hoje = hojeISO();
  if (ultima.dados === dados && ultima.fila === fila && ultima.hoje === hoje) return ultima.saida;
  const ids = new Set(dados.lancamentos.map((l) => l.id));
  const lancamentos = [...dados.lancamentos, ...fila.flatMap((f) => f.lista).filter((l) => !ids.has(l.id)).map((l) => ({ ...l, pendente: true }))];
  const completos = { ...dados, lancamentos };
  const mapa = (lista) => new Map(lista.map((x) => [x.id, x]));
  const unidades = mapa(dados.unidades), convenios = mapa(dados.convenios), procedimentos = mapa(dados.procedimentos);
  const locais = new Map(dados.unidades.flatMap((u) => u.locais.map((l) => [l.id, { ...l, unidadeId: u.id }])));
  const nomes = {
    unidade: (id) => unidades.get(id)?.nome ?? 'Unidade removida',
    convenio: (id) => convenios.get(id)?.nome ?? 'Convênio removido',
    procedimento: (id) => procedimentos.get(id)?.nome ?? 'Procedimento removido',
    local: (id) => { const l = locais.get(id); return l ? `${l.nome ? `${l.nome}, ` : ''}${l.cidade}/${l.uf}` : 'Local removido'; },
    uf: (id) => locais.get(id)?.uf ?? '',
  };
  const saida = { ...completos, hoje, nomes, mapas: { unidades, convenios, procedimentos, locais }, repassesCalculados: montarRepasses(completos, hoje) };
  ultima = { dados, fila, hoje, saida };
  return saida;
}

/* ---------- servidor ---------- */

export async function api(metodo, caminho, corpo) {
  let r;
  try {
    r = await pedir(metodo, caminho, corpo);
  } catch {
    definir({ semRede: true });
    throw Object.assign(new Error('Sem conexão com a internet. Tente de novo quando o sinal voltar.'), { rede: true });
  }
  if (estado.semRede) definir({ semRede: false });
  if (r.status === 401 && estado.dados) esquecer();
  if (!r.ok) throw Object.assign(new Error(r.dados.erro || 'Algo falhou. Tente de novo.'), { status: r.status });
  return r.dados;
}

export async function recarregar() {
  const dados = await api('GET', 'dados');
  guardar('mc.dados', dados);
  definir({ dados });
}

/** Grava e atualiza a tela. Devolve a resposta do servidor. */
export async function gravar(metodo, caminho, corpo) {
  const r = await api(metodo, caminho, corpo);
  await recarregar();
  return r;
}

/** Muda a tela na hora e desfaz se o servidor recusar. Bom para interruptores. */
let vez = Promise.resolve(); // um envio por vez, na ordem dos toques
export async function gravarNaHora(mudar, metodo, caminho, corpo) {
  const antes = estado.dados;
  const dados = mudar(antes);
  definir({ dados });
  try {
    const envio = vez.then(() => api(metodo, caminho, corpo));
    vez = envio.catch(() => {});
    await envio;
    guardar('mc.dados', estado.dados);
  } catch (e) {
    if (estado.dados === dados) definir({ dados: antes });
    else await recarregar().catch(() => {});
    avisar(e.message, { erro: true });
  }
}

let catalogo;
export function carregarCatalogo() {
  catalogo ??= api('GET', 'catalogo').catch((e) => { catalogo = null; throw e; });
  return catalogo;
}

/* ---------- lançar mesmo sem internet ---------- */

const salvarFila = (fila) => { guardar('mc.fila', fila.length ? fila : null); definir({ fila }); };

export async function lancar(lista) {
  salvarFila([...estado.fila, { lista }]);
  const r = await enviarFila();
  if (r.erro) {
    // O servidor recusou: tira da fila e devolve o motivo para a tela.
    salvarFila(estado.fila.filter((f) => f.lista !== lista));
    throw r.erro;
  }
  return { guardadoNoAparelho: r.semRede };
}

let enviando = null;
export function enviarFila() {
  enviando ??= (async () => {
    try {
      let erro = null;
      for (const f of [...estado.fila]) {
        try {
          await api('POST', 'lancamentos', { lista: f.lista });
          // Coloca nos dados antes de tirar da fila, para os totais não piscarem.
          definir((e) => ({ dados: { ...e.dados, lancamentos: [...e.dados.lancamentos, ...f.lista] } }));
          salvarFila(estado.fila.filter((x) => x !== f));
        } catch (e) {
          if (e.rede || e.status === 401 || e.status === 429 || e.status >= 500) return { semRede: true };
          erro = e;
          salvarFila(estado.fila.map((x) => (x === f ? Object.assign(f, { recusado: e.message }) : x)));
        }
      }
      guardar('mc.dados', estado.dados);
      return { erro };
    } finally { enviando = null; }
  })();
  return enviando;
}
export const descartarFila = () => salvarFila([]);

/* ---------- sessão ---------- */

export function esquecer() {
  for (const k of ['mc.dados', 'mc.rascunho', 'mc.local']) guardar(k, null);
  catalogo = null;
  // O "Desfazer" de um aviso não vale para a próxima conta.
  definir({ dados: null, aviso: estado.aviso?.acao ? null : estado.aviso, filtros: { meses: 6, mes: null, unidadeId: '', convenioId: '', uf: '' } });
}
export async function entrar(caminho, corpo) {
  await api('POST', caminho, corpo);
  await recarregar();
}
export async function sair() {
  await api('DELETE', 'sessao');
  salvarFila([]);
  location.hash = '#/'; // quem entrar depois começa pelo Início
  definir({ aviso: null }); // um "Desfazer" de antes não vale mais
  esquecer();
}
export async function iniciar() {
  const copia = ler('mc.dados', null);
  if (copia) definir({ dados: copia, pronto: true });
  try {
    await recarregar();
    if (estado.fila.length) await enviarFila();
  } catch (e) {
    if (e.status === 401) esquecer();
  }
  definir({ pronto: true });
  addEventListener('online', () => { recarregar().then(enviarFila).catch(() => {}); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && estado.dados) recarregar().then(() => estado.fila.length && enviarFila()).catch(() => {});
  });
}

/* ---------- avisos, tema e rascunho ---------- */

let relogio;
export function avisar(texto, { erro = false, acao = null } = {}) {
  clearTimeout(relogio);
  definir({ aviso: { texto, erro, acao, id: Date.now() } });
  relogio = setTimeout(() => definir({ aviso: null }), acao || erro ? 8000 : 3500);
}
/** Envolve uma ação: mostra o erro em vez de falhar em silêncio. */
export async function tentar(fn) {
  try { return await fn(); } catch (e) { avisar(e.message, { erro: true }); return undefined; }
}
export function trocarTema(tema) {
  guardar('mc.tema', tema);
  definir({ tema });
  aplicarTema(tema);
}
export function aplicarTema(tema = estado.tema) {
  if (tema === 'auto') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = tema;
}
export function trocarLetra(letra) {
  guardar('mc.letra', letra);
  definir({ letra });
  aplicarLetra(letra);
}
export function aplicarLetra(letra = estado.letra) {
  if (letra === 'normal') delete document.documentElement.dataset.letra;
  else document.documentElement.dataset.letra = letra;
}
export const memoria = { ler, guardar };
