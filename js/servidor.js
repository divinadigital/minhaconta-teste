// Versão de teste: faz no navegador o que o servidor faz no app de verdade.
// Entra no lugar de public/js/servidor.js. Os dados ficam só no aparelho de quem abriu.
// testes/navegador.test.js confere se as respostas são iguais às do servidor.
import { cancelarSimulada, conferirAnotacao, conferirLugar, escolher, novaAssinatura, pagarSimulada, simular } from './assinatura.js';
import { hojeISO } from './dominio.js';
import { montarExemplo } from './exemplo.js';
import {
  data, EM_USO, Erro, idDeLancamento, inteiro, lerAcao, lerCampos, lerFoto, lerItens, lerLancamento, lerLembretes, lerLista, lerLocais, lerLocal, lerProcedimento, lerUnidade, LEMBRETES_PADRAO, mes, PROCEDIMENTOS_INICIAIS, recusar, texto,
} from './regras.js';

export const TESTE = true;
const CHAVE = 'mc.teste';

const bloqueado = () => recusar('Este navegador não deixa guardar dados. Abra em uma janela normal, fora do modo anônimo.', 403);
function abrir() {
  let t;
  try { t = localStorage.getItem(CHAVE); } catch { bloqueado(); }
  const d = t ? JSON.parse(t) : null;
  if (d && !d.assinatura) { d.assinatura = novaAssinatura(hojeISO()); salvar(d); } // de antes de existir a assinatura
  if (d) simular(d.assinatura, hojeISO());
  return d;
}
function salvar(d) {
  try { localStorage.setItem(CHAVE, JSON.stringify(d)); } catch { recusar('Acabou o espaço para guardar neste navegador. Baixe seus dados e recomece em Minha conta.', 413); }
}
/** Antes de começar: sem isto, o modo anônimo de alguns navegadores diria que acabou o espaço. */
function conferirGuarda() {
  try { localStorage.setItem(`${CHAVE}.prova`, '1'); localStorage.removeItem(`${CHAVE}.prova`); } catch { bloqueado(); }
}

let catalogo;
const lerCatalogo = () => (catalogo ??= fetch('catalogo.json').then((r) => (r.ok ? r.json() : Promise.reject(new TypeError('sem catálogo')))).catch((e) => { catalogo = null; throw e; }));

const novoId = () => crypto.randomUUID();
const achar = (lista, id, nome) => lista.find((x) => x.id === id) ?? recusar(`${nome}: esse registro não existe mais. Atualize a tela.`, 404);
const semRepetir = (d, nome, menosEste) => (d.convenios.some((c) => c.proprio && c.id !== menosEste && minusculas(c.nome) === minusculas(nome)) ? recusar('Você já cadastrou um convênio com esse nome.', 409) : nome);
const unidadeDoLocal = (d, id) => d.unidades.find((u) => u.locais.some((l) => l.id === id)) ?? recusar('Local: esse registro não existe mais. Atualize a tela.', 404);
function localDaUnidade(d, localId, unidadeId) {
  achar(d.unidades, unidadeId, 'Unidade');
  if (unidadeDoLocal(d, localId).id !== unidadeId) recusar('Esse local é de outra unidade.');
}
const MESMO = ['unidadeId', 'localId', 'convenioId', 'competencia'];
function chave(d, c) {
  localDaUnidade(d, c?.localId, c?.unidadeId);
  achar(d.convenios, c.convenioId, 'Convênio');
  return { unidadeId: c.unidadeId, localId: c.localId, convenioId: c.convenioId, competencia: mes(c.competencia) };
}
const acharRepasse = (d, k) => d.repasses.find((r) => MESMO.every((c) => r[c] === k[c]));
function garantirRepasse(d, k) {
  const r = acharRepasse(d, k) ?? { ...k, recebidoEm: null, totalPago: null, situacao: 'aberto', motivo: '', contestadoEm: null, recuperado: 0, itens: [], eventos: [] };
  if (!d.repasses.includes(r)) d.repasses.push(r);
  return r;
}
/** Só apaga o que nunca foi usado; o resto se desativa, para o histórico continuar fechando. */
function semUso(d, campo, id) {
  const usado = d.lancamentos.some((l) => l[campo] === id) || d.repasses.some((r) => (campo === 'procedimentoId' ? r.itens.some((i) => i.procedimentoId === id) : r[campo] === id && r.recebidoEm));
  if (usado) recusar(EM_USO, 409);
  // Uma cobrança marcada sem nenhum atendimento não segura o cadastro.
  if (campo !== 'procedimentoId') d.repasses = d.repasses.filter((r) => r[campo] !== id);
}
const lancamento = (d, l) => {
  localDaUnidade(d, l.localId, l.unidadeId);
  achar(d.convenios, l.convenioId, 'Convênio');
  achar(d.procedimentos, l.procedimentoId, 'Procedimento');
  return lerLancamento(l);
};
const minusculas = (t) => t.replace(/[A-Z]/g, (c) => c.toLowerCase()); // mesma ordem do banco
const comparar = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const ligados = (d) => d.unidades.filter((u) => u.ativo).length;
const podeLigarLugar = (d) => conferirLugar(d.assinatura, ligados(d), hojeISO());

const lembretesDe = (d) => ({ ...LEMBRETES_PADRAO, ...d.usuario.lembretes });

// Cada rota recebe os dados (d) e muda o que precisar. Se recusar no meio, nada é gravado.
const rotas = {
  'GET dados': ({ d }) => ({
    ...d, usuario: { id: 'teste', ...d.usuario, foto: d.usuario.foto ?? '', lembretes: lembretesDe(d) },
    convenios: [...d.convenios].sort((a, b) => comparar(minusculas(a.nome), minusculas(b.nome))), lancamentos: [...d.lancamentos].sort((a, b) => comparar(a.data, b.data)),
    repasses: d.repasses.map((r) => ({ ...r, eventos: r.eventos.map(({ pedido, ...e }) => e) })),
    assinatura: { ...d.assinatura, codigo: 'TESTE2', indicados: { entraram: 0, valeram: 0 }, cadastro: false },
  }),
  'GET exportar': ({ d }) => ({ ...rotas['GET dados']({ d }), whatsapp: null }),
  'PUT conta': ({ d, corpo }) => {
    const campos = lerCampos(corpo.campos, d.usuario.campos);
    Object.assign(d.usuario, { nome: texto(corpo.nome ?? d.usuario.nome, 'nome'), especialidade: texto(corpo.especialidade ?? d.usuario.especialidade, 'especialidade', { obrigatorio: false }), campos });
  },
  'PUT foto': ({ d, corpo }) => { d.usuario.foto = lerFoto(corpo.foto); },
  'PUT lembretes': ({ d, corpo }) => { d.usuario.lembretes = lerLembretes(corpo, lembretesDe(d)); },

  // Aqui a cobrança é sempre de mentira.
  'POST assinatura': ({ d, corpo }) => { simular(escolher(d.assinatura, corpo, hojeISO(), ligados(d)), hojeISO()); },
  'POST assinatura/pagar': ({ d }) => pagarSimulada(d.assinatura, hojeISO()),
  'DELETE assinatura': ({ d, corpo }) => cancelarSimulada(d.assinatura, { devolver: corpo.devolver === true }, hojeISO()),

  'POST convenios': ({ d, corpo }) => {
    const nome = semRepetir(d, texto(corpo.nome, 'nome do convênio')), id = novoId();
    d.convenios.push({ id, nome, modalidade: 'Cadastrado por você', proprio: true, ativo: true });
    return { id };
  },
  'PUT convenios/:id': ({ d, id, corpo }) => { achar(d.convenios.filter((c) => c.proprio), id, 'Convênio').nome = semRepetir(d, texto(corpo.nome, 'nome do convênio'), id); },
  'DELETE convenios/:id': ({ d, id }) => {
    achar(d.convenios.filter((c) => c.proprio), id, 'Convênio');
    semUso(d, 'convenioId', id);
    d.convenios = d.convenios.filter((c) => c.id !== id);
    d.valores = d.valores.filter((v) => v.convenioId !== id);
    for (const u of d.unidades) u.convenios = u.convenios.filter((c) => c.convenioId !== id);
  },
  'PUT convenios/:id/ativo': ({ d, id, corpo, lista }) => {
    const ativo = Boolean(corpo.ativo);
    const meu = d.convenios.find((c) => c.id === id);
    if (meu) meu.ativo = ativo;
    else { const c = achar(lista, id, 'Convênio'); d.convenios.push({ id, nome: c.nome, modalidade: c.modalidade, proprio: false, ativo }); }
  },

  'POST unidades': ({ d, corpo }) => {
    const campos = lerUnidade(corpo), locais = lerLocais(corpo.locais), id = novoId();
    podeLigarLugar(d);
    d.unidades.push({ id, ...campos, ativo: true, locais: locais.map((l) => ({ id: novoId(), ...lerLocal(l), ativo: true })), convenios: [] });
    return { id };
  },
  'PUT unidades/:id': ({ d, id, corpo }) => {
    const u = achar(d.unidades, id, 'Unidade'), ativo = Boolean(corpo.ativo ?? true), campos = lerUnidade(corpo);
    if (ativo && !u.ativo) podeLigarLugar(d);
    Object.assign(u, campos, { ativo });
  },
  'DELETE unidades/:id': ({ d, id }) => {
    achar(d.unidades, id, 'Unidade');
    semUso(d, 'unidadeId', id);
    d.unidades = d.unidades.filter((u) => u.id !== id);
    d.valores = d.valores.filter((v) => v.unidadeId !== id);
  },
  'POST unidades/:id/locais': ({ d, id, corpo }) => {
    const u = achar(d.unidades, id, 'Unidade'), novo = novoId();
    u.locais.push({ id: novo, ...lerLocal(corpo), ativo: true });
    return { id: novo };
  },
  'PUT unidades/:id/convenios': ({ d, id, corpo }) => {
    const u = achar(d.unidades, id, 'Unidade');
    achar(d.convenios, corpo.convenioId, 'Convênio');
    const regra = { convenioId: corpo.convenioId, ativo: Boolean(corpo.ativo), prazoDias: inteiro(corpo.prazoDias, 'prazo', { max: 365, opcional: true }) };
    u.convenios = [...u.convenios.filter((c) => c.convenioId !== corpo.convenioId), regra];
  },
  'PUT locais/:id': ({ d, id, corpo }) => { Object.assign(unidadeDoLocal(d, id).locais.find((l) => l.id === id), lerLocal(corpo), { ativo: Boolean(corpo.ativo ?? true) }); },
  'DELETE locais/:id': ({ d, id }) => {
    const u = unidadeDoLocal(d, id);
    if (u.locais.length === 1) recusar('A unidade precisa de pelo menos um local.', 409);
    semUso(d, 'localId', id);
    u.locais = u.locais.filter((l) => l.id !== id);
    d.valores = d.valores.filter((v) => v.localId !== id);
  },

  'POST procedimentos': ({ d, corpo }) => { const id = novoId(); d.procedimentos.push({ id, ...lerProcedimento(corpo), ativo: true }); return { id }; },
  'PUT procedimentos/:id': ({ d, id, corpo }) => { Object.assign(achar(d.procedimentos, id, 'Procedimento'), lerProcedimento(corpo), { ativo: Boolean(corpo.ativo ?? true) }); },
  'DELETE procedimentos/:id': ({ d, id }) => {
    achar(d.procedimentos, id, 'Procedimento');
    semUso(d, 'procedimentoId', id);
    d.procedimentos = d.procedimentos.filter((p) => p.id !== id);
    d.valores = d.valores.filter((v) => v.procedimentoId !== id);
  },

  'PUT valores': ({ d, corpo }) => {
    for (const v of Array.isArray(corpo.lista) ? corpo.lista.slice(0, 500) : recusar('Nada para gravar.')) {
      const geral = v?.unidadeId === null; // vale em todos os lugares
      if (!geral) achar(d.unidades, v?.unidadeId, 'Unidade');
      if (!geral && v.localId) localDaUnidade(d, v.localId, v.unidadeId);
      achar(d.convenios, v.convenioId, 'Convênio');
      achar(d.procedimentos, v.procedimentoId, 'Procedimento');
      const k = { unidadeId: v.unidadeId, localId: geral ? null : v.localId || null, convenioId: v.convenioId, procedimentoId: v.procedimentoId };
      const valor = inteiro(v.valor, 'valor', { max: 1e9, opcional: true });
      d.valores = d.valores.filter((x) => Object.keys(k).some((c) => x[c] !== k[c]));
      if (valor !== null) d.valores.push({ ...k, valor });
    }
  },

  'POST lancamentos': ({ d, corpo }) => {
    const lista = lerLista(corpo.lista, 'Nada para lançar.');
    conferirAnotacao(d.assinatura, lista.map((l) => l?.data), hojeISO());
    for (const l of lista) {
      const id = idDeLancamento(l.id), novo = lancamento(d, l);
      if (!d.lancamentos.some((x) => x.id === id)) d.lancamentos.push({ id, ...novo });
    }
  },
  'PUT lancamentos/:id': ({ d, id, corpo }) => {
    const l = achar(d.lancamentos, id, 'Lançamento');
    if (corpo.data !== l.data) conferirAnotacao(d.assinatura, [corpo.data], hojeISO()); // mudar de dia vale como anotar no dia novo
    Object.assign(l, lancamento(d, corpo));
  },
  'DELETE lancamentos/:id': ({ d, id }) => { achar(d.lancamentos, id, 'Lançamento'); d.lancamentos = d.lancamentos.filter((l) => l.id !== id); },

  'PUT repasses': ({ d, corpo }) => {
    for (const c of lerLista(corpo.lista, 'Nada para conferir.')) {
      const k = chave(d, c);
      const recebidoEm = data(c.recebidoEm, 'data do pagamento'), totalPago = inteiro(c.totalPago, 'total recebido', { opcional: true });
      const motivo = texto(c.motivo, 'motivo', { obrigatorio: false, max: 40 });
      const itens = totalPago !== null ? [] : lerItens(c.itens).map((i) => {
        achar(d.procedimentos, i.procedimentoId, 'Procedimento');
        const valorPago = inteiro(i.valorPago, 'valor pago');
        return { procedimentoId: i.procedimentoId, qtdPaga: inteiro(i.qtdPaga, 'quantidade paga', { max: 1e5 }), valorPago };
      });
      const r = garantirRepasse(d, k);
      // A cobrança de um atraso termina quando o dinheiro cai: se veio menos, é uma pendência nova.
      if (!r.recebidoEm) Object.assign(r, { contestadoEm: null, situacao: 'aberto' });
      Object.assign(r, { recebidoEm, totalPago, motivo, itens });
      r.eventos.push({ quando: recebidoEm, tipo: 'conferido', valor: totalPago ?? itens.reduce((s, i) => s + i.valorPago, 0), texto: '' });
    }
  },
  'DELETE repasses': ({ d, corpo }) => { const r = acharRepasse(d, chave(d, corpo)); d.repasses = d.repasses.filter((x) => x !== r); },
  'POST repasses/acao': ({ d, corpo }) => {
    const { chaves, quando, acao, valor, pedido } = lerAcao(corpo);
    for (const c of chaves) {
      const r = garantirRepasse(d, chave(d, c));
      if (pedido && r.eventos.some((e) => e.pedido === pedido)) continue;
      if (acao === 'cobrar') Object.assign(r, { contestadoEm: quando, situacao: 'aberto' });
      if (acao === 'recuperar') r.recuperado += valor;
      if (acao === 'encerrar') r.situacao = 'encerrado';
      if (acao === 'reabrir') r.situacao = 'aberto';
      r.eventos.push({ quando, tipo: acao, valor, texto: '', ...(pedido && { pedido }) });
    }
  },
};
const padroes = Object.entries(rotas).map(([r, fn]) => ({ fn, padrao: new RegExp(`^${r.replace(':id', '([\\w-]+)')}$`) }));

async function atender(metodo, caminho, corpo) {
  const pedido = `${metodo} ${caminho}`;
  if (pedido === 'GET catalogo') return lerCatalogo();
  if (pedido === 'POST demo' || pedido === 'POST contas') conferirGuarda();
  if (pedido === 'POST demo') return salvar(montarExemplo(data(corpo.hoje, 'hoje')));
  if (pedido === 'POST contas') {
    return salvar({
      usuario: { nome: texto(corpo.nome, 'nome'), email: '', especialidade: texto(corpo.especialidade, 'especialidade', { obrigatorio: false }), campos: {}, demo: false },
      convenios: [{ id: 'cat-particular', nome: 'Particular', modalidade: 'Sem convênio', proprio: false, ativo: true }],
      procedimentos: PROCEDIMENTOS_INICIAIS.map(([nome, tipo]) => ({ id: novoId(), nome, tipo, codigo: '', ativo: true })),
      unidades: [], valores: [], lancamentos: [], repasses: [],
      assinatura: { ...novaAssinatura(hojeISO()), convidado: Boolean(corpo.indicacao) },
    });
  }
  if (pedido === 'DELETE conta') return localStorage.removeItem(CHAVE);

  const rota = padroes.find((p) => p.padrao.test(pedido)) ?? recusar('Endereço não encontrado.', 404);
  const lista = /^PUT convenios\/.+\/ativo$/.test(pedido) ? await lerCatalogo() : null;
  const d = abrir() ?? recusar('Escolha como começar.', 401);
  const saida = rota.fn({ d, corpo, id: rota.padrao.exec(pedido)[1], lista });
  if (metodo !== 'GET') salvar(d);
  return saida;
}

export async function pedir(metodo, caminho, corpo) {
  try {
    // A cópia impede que a tela e os dados guardados dividam o mesmo objeto.
    return { ok: true, status: 200, dados: structuredClone((await atender(metodo, caminho, structuredClone(corpo ?? {}))) ?? { ok: true }) };
  } catch (e) {
    if (e instanceof Erro) return { ok: false, status: e.status, dados: { erro: e.message } };
    throw e;
  }
}
