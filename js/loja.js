// Estado do app, conversa com o servidor e funcionamento sem internet.
import { useEffect, useLayoutEffect, useState } from '../vendor/hooks.js';
import { limites, novaAssinatura, verAssinatura } from './assinatura.js';
import { hojeISO, montarRepasses, porDeposito } from './dominio.js';
import { pedir } from './servidor.js';

const ler = (chave, padrao) => {
  try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
};
/** Devolve false quando não coube no aparelho. */
const guardar = (chave, valor) => {
  try { valor == null ? localStorage.removeItem(chave) : localStorage.setItem(chave, JSON.stringify(valor)); return true; } catch { return false; }
};

let estado = {
  pronto: false,
  dados: null,
  fila: [], // o que este médico anotou e ainda não chegou ao servidor
  semRede: false,
  sessaoVencida: false,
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
  const acesso = { ...verAssinatura(dados.assinatura, hoje), ...limites(dados.assinatura, hoje) };
  acesso.tem = (recurso) => acesso.recursos.includes(recurso);
  let repassesCalculados = montarRepasses(completos, hoje).sort((a, b) => nomes.convenio(a.convenioId).localeCompare(nomes.convenio(b.convenioId), 'pt-BR')); // a mesma ordem em toda tela e na mensagem
  if (!acesso.tem('prazos')) repassesCalculados = repassesCalculados.map((r) => ({ ...r, limiteContestacao: null }));
  const saida = { ...completos, hoje, nomes, mapas: { unidades, convenios, procedimentos, locais }, repassesCalculados, pagamentos: porDeposito(repassesCalculados), acesso };
  ultima = { dados, fila, hoje, saida };
  return saida;
}

/* ---------- servidor ---------- */

// Gravações em andamento e já feitas. Uma leitura que cruzou com uma gravação pode ter saído antes dela: não vale.
const emCurso = new Set();
let gravacoes = 0;
function acompanhar(promessa) {
  const fim = () => { emCurso.delete(promessa); gravacoes += 1; };
  emCurso.add(promessa);
  promessa.then(fim, fim);
  return promessa;
}

// Ler uma foto demora e não grava nada: não segura as outras leituras.
export const api = (metodo, caminho, corpo) => (metodo === 'GET' || caminho === 'assistente/ler' ? falar(metodo, caminho, corpo) : acompanhar(falar(metodo, caminho, corpo)));
async function falar(metodo, caminho, corpo) {
  let r;
  try {
    r = await pedir(metodo, caminho, corpo);
  } catch {
    definir({ semRede: true });
    throw Object.assign(new Error('Sem conexão com a internet. Tente de novo quando o sinal voltar.'), { rede: true });
  }
  if (estado.semRede) definir({ semRede: false });
  if (r.status === 401 && estado.dados) esquecer({ vencida: true });
  if (!r.ok) throw Object.assign(new Error(r.dados.erro || 'Algo falhou. Tente de novo.'), { status: r.status });
  return r.dados;
}

export async function recarregar() {
  let dados;
  for (let vezes = 0; vezes < 5; vezes++) {
    await Promise.allSettled(emCurso);
    const antes = gravacoes;
    dados = await api('GET', 'dados');
    if (antes === gravacoes && !emCurso.size) break;
  }
  guardar('mc.dados', dados);
  mostrar(dados);
}
function mostrar(dados) {
  const { id } = dados.usuario;
  // Cópia guardada antes de existir assinatura: nada fica barrado até chegar a resposta do servidor.
  dados.assinatura ??= { ...novaAssinatura(hojeISO()), cobranca: 'desligada', codigo: '', indicados: { entraram: 0, valeram: 0 }, cadastro: false };
  // Guardado antes de existir dono: é de quem está com o app aberto agora.
  if (id && todaFila().some((f) => !f.dono)) mudarFila((t) => t.map((f) => ({ ...f, dono: f.dono ?? id })));
  definir({ dados, fila: filaDe(id) });
}

/** Grava e atualiza a tela. Devolve a resposta do servidor. */
export async function gravar(metodo, caminho, corpo) {
  const r = await api(metodo, caminho, corpo);
  await recarregar().catch(() => {}); // já está gravado: dizer que falhou faria a pessoa gravar de novo
  return r;
}

/** Muda a tela na hora e desfaz se o servidor recusar. Bom para interruptores. */
let vez = Promise.resolve(); // um envio por vez, na ordem dos toques
export async function gravarNaHora(mudar, metodo, caminho, corpo) {
  const antes = estado.dados;
  const dados = mudar(antes);
  definir({ dados });
  try {
    const envio = acompanhar(vez.then(() => falar(metodo, caminho, corpo)));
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

/* ---------- anotar mesmo sem internet ---------- */

// Cada item é { id, dono, lista, valores, recusado } e fica no aparelho até o servidor confirmar.
// "lista" são os atendimentos; "valores", os combinados que o médico digitou junto.
let naMemoria = []; // o que não coube no aparelho: vale enquanto o app estiver aberto
const dono = () => estado.dados?.usuario.id ?? null;
const todaFila = () => [...ler('mc.fila', []).map((f) => ({ ...f, id: f.id ?? f.lista[0]?.id, valores: f.valores ?? [] })), ...naMemoria];
const filaDe = (id) => todaFila().filter((f) => (f.dono ?? null) === (id ?? null));

/** Parte sempre do que está guardado agora, porque outra aba do navegador pode ter mexido. */
function mudarFila(mudar) {
  const nova = mudar(todaFila());
  const coube = () => guardar('mc.fila', nova.length ? nova : null);
  naMemoria = [];
  if (!coube()) {
    guardar('mc.dados', null); // é só uma cópia do que está no servidor: a anotação vale mais
    if (!coube()) { const guardados = new Set(todaFila().map((f) => f.id)); naMemoria = nova.filter((f) => !guardados.has(f.id)); }
  }
  definir({ fila: filaDe(dono()) });
}
const trocarItem = (id, x) => mudarFila((t) => t.map((f) => (f.id === id ? { ...f, ...x } : f)));
const tirarItem = (id) => mudarFila((t) => t.filter((f) => f.id !== id));

/**
 * Anota os atendimentos e, se vierem, os valores combinados. Funciona sem internet.
 * Em rede lenta não prende a tela: a anotação já está guardada, e se o servidor recusar depois a faixa do topo avisa.
 */
export async function lancar(lista, valores = [], { paciencia = 3000 } = {}) {
  const { id } = lista[0];
  const meu = () => estado.fila.find((f) => f.id === id);
  mudarFila((t) => [...t, { id, dono: dono(), lista, valores }]);
  let relogio;
  const envio = (async () => { if (await enviarFila() && meu() && !meu().recusado) await enviarFila(); })(); // a segunda vez é para o que entrou quando o envio anterior já acabava
  const lenta = await Promise.race([envio.then(() => false), new Promise((ok) => { relogio = setTimeout(ok, paciencia, true); })]);
  clearTimeout(relogio);
  if (!estado.dados) throw new Error('Sua sessão venceu. O que você anotou está guardado: entre de novo e eu envio.');
  const motivo = meu()?.recusado;
  if (motivo && !lenta) { tirarItem(id); throw Object.assign(new Error(motivo), { status: 400 }); }
  const soNaMemoria = naMemoria.some((f) => f.id === id);
  if (soNaMemoria) avisar('Não coube na memória deste aparelho. Não feche o app até a internet voltar.', { erro: true });
  return { guardadoNoAparelho: Boolean(meu()?.lista.length), soNaMemoria };
}

let enviando = null;
/** Manda o que está guardado, um por vez. O que o servidor já recusou só vai de novo quando a pessoa pede. Devolve false se parou no meio. */
export function enviarFila({ tudo = false } = {}) {
  enviando ??= mandar(tudo).finally(() => { enviando = null; });
  return enviando;
}
async function mandar(tudo) {
  const quem = dono(), tentados = new Set();
  let comValor = false, seguiu = true;
  while (quem && seguiu) {
    const f = estado.fila.find((x) => !tentados.has(x.id) && (tudo || !x.recusado)); // relê a fila: pode ter entrado mais um
    if (!f || dono() !== quem) break;
    tentados.add(f.id);
    comValor ||= f.valores.length > 0;
    seguiu = await mandarUm(f);
  }
  if (comValor && dono() === quem) await recarregar().catch(() => {});
  return seguiu;
}
const passageiro = (e) => e.rede || e.status === 401 || e.status === 429 || e.status >= 500;
async function mandarUm(f) {
  if (f.lista.length) {
    try { await api('POST', 'lancamentos', { lista: f.lista }); } catch (e) {
      if (passageiro(e)) return false;
      trocarItem(f.id, { recusado: e.message });
      return true;
    }
    // Coloca nos dados antes de tirar da fila, para os totais não piscarem.
    if (dono() === f.dono) {
      const ja = new Set(estado.dados.lancamentos.map((l) => l.id));
      definir((e) => ({ dados: { ...e.dados, lancamentos: [...e.dados.lancamentos, ...f.lista.filter((l) => !ja.has(l.id))] } }));
      guardar('mc.dados', estado.dados);
    }
  }
  if (f.valores.length) {
    trocarItem(f.id, { lista: [], recusado: undefined });
    try { await api('PUT', 'valores', { lista: f.valores }); } catch (e) { if (passageiro(e)) return false; } // recusado: o atendimento já está anotado
  }
  tirarItem(f.id);
  return true;
}
export const descartarRecusados = () => mudarFila((t) => t.filter((f) => !(f.recusado && f.dono === dono())));

/** Apaga anotações: tira da fila as que ainda não foram, com os valores que iam junto, e pede ao servidor as que já foram. Devolve quantas já tinham ido. */
export async function apagarLancamentos(ids) {
  await enviando;
  const naFila = new Set(estado.fila.flatMap((f) => f.lista.map((l) => l.id)).filter((id) => ids.includes(id)));
  if (naFila.size) {
    mudarFila((t) => t.flatMap((f) => {
      const lista = f.lista.filter((l) => !naFila.has(l.id));
      return lista.length || !f.lista.length ? [{ ...f, lista }] : [];
    }));
  }
  const enviados = ids.filter((id) => !naFila.has(id));
  for (const id of enviados) await api('DELETE', `lancamentos/${id}`).catch((e) => { if (e.status !== 404) throw e; });
  if (enviados.length) await recarregar().catch(() => {});
  return enviados.length;
}

/** Manda o que está guardado e busca o que mudou em outro aparelho. */
export async function sincronizar(opcoes) {
  await enviarFila(opcoes);
  await recarregar();
  if (estado.fila.some((f) => !f.recusado)) await enviarFila();
}

/* ---------- sessão ---------- */

let conta = 0;
/** Muda a cada saída: o que a tela lembrava não vale para quem entrar depois. */
export const contaAberta = () => `${dono()}|${conta}`;

export function esquecer({ vencida = false } = {}) {
  for (const k of ['mc.dados', 'mc.local', ...(vencida ? [] : ['mc.rascunho', 'mc.plano'])]) guardar(k, null); // a contagem começada e o plano escolhido no site voltam para o mesmo médico
  catalogo = null;
  conta += 1;
  estado.pergunta?.responder(false);
  // O "Desfazer" de um aviso não vale para a próxima conta.
  definir({ dados: null, fila: [], sessaoVencida: vencida, pergunta: null, aviso: estado.aviso?.acao ? null : estado.aviso, filtros: { meses: 6, mes: null, unidadeId: '', convenioId: '', uf: '' } });
}
export async function entrar(caminho, corpo) {
  await api('POST', caminho, corpo);
  await recarregar();
  definir({ sessaoVencida: false });
  enviarFila();
}
/** Fecha a conta neste aparelho e leva junto o que não chegou a ser enviado. */
export async function sair(caminho = 'sessao', corpo) {
  const quem = dono();
  await api('DELETE', caminho, corpo);
  mudarFila((t) => t.filter((f) => f.dono !== quem));
  location.hash = '#/'; // quem entrar depois começa pelo Início
  definir({ aviso: null }); // um "Desfazer" de antes não vale mais
  esquecer();
}

export async function iniciar() {
  const copia = ler('mc.dados', null);
  if (copia) { mostrar({ ...copia, usuario: { foto: '', campos: {}, lembretes: { hora: 19, prazo: true, pagamento: true, anotar: true, resumo: true }, ...copia.usuario } }); definir({ pronto: true }); }
  const tentarDeNovo = () => { if (estado.dados) sincronizar().catch(() => {}); };
  addEventListener('online', tentarDeNovo);
  addEventListener('storage', (e) => { if (e.key === 'mc.fila') definir({ fila: filaDe(dono()) }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tentarDeNovo(); });
  // Rede de hospital cai sem avisar: enquanto faltar algo, tenta de novo sozinho. E percebe quando o dia vira.
  let dia = hojeISO();
  setInterval(() => {
    if (dia !== hojeISO()) { dia = hojeISO(); definir({}); }
    if (!document.hidden && (estado.semRede || estado.fila.some((f) => !f.recusado))) tentarDeNovo();
  }, 20e3);
  await sincronizar().catch(() => {});
  definir({ pronto: true });
}

/** Contato, política, conta de exemplo e quem vende: dependem de como o servidor foi configurado. */
let sobre = null;
export function usarSobre() {
  const [s, setS] = useState(sobre ?? { suporte: '', privacidade: false, demo: true, lefoto: false, empresa: '', site: '' });
  useEffect(() => { if (!sobre) api('GET', 'sobre').then((r) => { sobre = r; setS(r); }, () => {}); }, []);
  return s;
}

/* ---------- avisos, tema e rascunho ---------- */

let relogio;
export function avisar(texto, { erro = false, acao = null } = {}) {
  clearTimeout(relogio);
  const aviso = { texto, erro, acao, id: Date.now() };
  definir({ aviso });
  relogio = setTimeout(() => definir({ aviso: null }), acao || erro ? 8000 : 3500);
  return aviso;
}
/** Tira um aviso da tela, se ainda for ele que está lá. */
export const fecharAviso = (aviso) => { if (aviso && estado.aviso === aviso) definir({ aviso: null }); };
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
