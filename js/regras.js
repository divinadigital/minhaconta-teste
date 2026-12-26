// Regras do que pode ser gravado. Usadas pelo servidor e pela versão de teste, que grava no navegador.

export class Erro extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}
export const recusar = (msg, status = 400) => { throw new Erro(status, msg); };

/* ---------- quanto cabe em uma conta ---------- */

// Muito acima do que um médico usa: 30 mil anotações são uns 6 anos de quem anota 20 por dia de trabalho.
// Sem isto, uma conta só enche a memória do servidor e deixa todos os outros médicos sem o app. Para aumentar, mude aqui.
export const TETOS = {
  anotacoes: 30000, letras: 2e6, unidades: 200, locais: 600, convenios: 300, procedimentos: 1000, valores: 10000, excecoes: 5000,
  repasses: 10000, itens: 40000, eventos: 40000, eventosDoRepasse: 300,
};
/** A conta de exemplo é aberta sem cadastro nenhum: cabe um décimo. */
export const TETOS_EXEMPLO = { ...Object.fromEntries(Object.entries(TETOS).map(([k, v]) => [k, v / 10])), eventosDoRepasse: TETOS.eventosDoRepasse };
const O_QUE = {
  anotacoes: 'anotações', letras: 'letras em guias e observações', unidades: 'lugares', locais: 'endereços', convenios: 'convênios cadastrados por você', procedimentos: 'procedimentos', valores: 'valores combinados', excecoes: 'regras de convênio nos lugares',
  repasses: 'pagamentos', itens: 'itens de pagamento', eventos: 'registros nos pagamentos', eventosDoRepasse: 'registros em um pagamento só',
};
export function conferirTeto(oQue, quantos, exemplo) {
  const teto = (exemplo ? TETOS_EXEMPLO : TETOS)[oQue];
  if (quantos > teto) recusar(exemplo ? 'Esta conta de exemplo está cheia. Crie a sua para continuar.' : `Sua conta chegou a ${teto.toLocaleString('pt-BR')} ${O_QUE[oQue]}, o máximo que cabe. Escreva para o atendimento.`, 409);
}

const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const TIPOS_PROC = new Set(['consulta', 'exame', 'procedimento', 'plantao']);
const TIPOS_UNIDADE = new Set(['hospital', 'clinica', 'laboratorio', 'consultorio', 'outro']);
const TURNOS = new Set(['', 'manha', 'tarde', 'noite']);
const ACOES = new Set(['cobrar', 'recuperar', 'encerrar', 'reabrir']);
export const CAMPOS = ['valor', 'turno', 'referencia', 'observacao'];
export const LEMBRETES_PADRAO = { hora: 19, prazo: true, pagamento: true, anotar: true, resumo: true };
export const PROCEDIMENTOS_INICIAIS = [
  ['Consulta', 'consulta'], ['Retorno', 'consulta'], ['Consulta em pronto-socorro', 'consulta'], ['Visita hospitalar', 'consulta'],
  ['Exame', 'exame'], ['Procedimento ambulatorial', 'procedimento'], ['Plantão 12 horas', 'plantao'],
];

/** Não são operadoras: já vêm ligados em toda conta nova. O plantão quem paga é o próprio lugar. Código e nome iguais aos de servidor/catalogo.js. */
export const CONVENIOS_DE_TODOS = [['cat-particular', 'Particular'], ['cat-pago-pela-unidade-plantao-ou-fixo', 'Pago pela unidade (plantão ou fixo)']];
export const PARTICULAR = CONVENIOS_DE_TODOS[0][0];
export const PAGO_PELA_UNIDADE = CONVENIOS_DE_TODOS[1][0];

export function texto(v, nome, { max = 120, obrigatorio = true } = {}) {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t && obrigatorio) recusar(`Preencha: ${nome}.`);
  if (t.length > max) recusar(`${nome} passou de ${max} caracteres.`);
  return t;
}
export function inteiro(v, nome, { min = 0, max = 1e10, opcional = false } = {}) {
  if (opcional && (v === null || v === undefined || v === '')) return null;
  if (!Number.isInteger(v) || v < min || v > max) recusar(`Valor inválido em ${nome}.`);
  return v;
}
/** CPF ou CNPJ com os dígitos conferidos. Devolve só os números e, no CNPJ novo, as letras. */
export function lerDocumento(v) {
  const t = String(v ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const digito = (n, maiorPeso) => { // soma as n primeiras posições; o peso desce até 2 e volta ao maior
    let soma = 0;
    for (let i = 0; i < n; i++) soma += (t.charCodeAt(i) - 48) * (((n - 1 - i) % (maiorPeso - 1)) + 2);
    return String(soma % 11 < 2 ? 0 : 11 - (soma % 11));
  };
  const cpf = /^\d{11}$/.test(t) && !/^(.)\1+$/.test(t), cnpj = /^[0-9A-Z]{12}\d{2}$/.test(t) && !/^(.)\1+$/.test(t);
  const n = cpf ? 9 : 12, peso = cpf ? 11 : 9;
  if ((!cpf && !cnpj) || digito(n, peso) !== t[n] || digito(n + 1, peso) !== t[n + 1]) recusar('Confira o CPF ou CNPJ: algum número não bate.');
  return t;
}
export function data(v, nome) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) recusar(`Data inválida em ${nome}.`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v || v < '2000-01-01' || v > '2100-01-01') recusar(`Data inválida em ${nome}.`);
  return v;
}
export function mes(v) {
  if (typeof v !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(v)) recusar('Mês inválido.');
  return v;
}
const umDe = (v, conjunto, nome) => (conjunto.has(v) ? v : recusar(`Opção inválida em ${nome}.`));

/* ---------- cada cadastro, na ordem em que o banco guarda ---------- */

export const lerUnidade = (c) => ({
  nome: texto(c.nome, 'nome da unidade'), tipo: umDe(c.tipo ?? 'hospital', TIPOS_UNIDADE, 'tipo'),
  prazoDias: inteiro(c.prazoDias ?? 30, 'prazo de pagamento', { max: 365 }), prazoContestacaoDias: inteiro(c.prazoContestacaoDias, 'prazo para contestar', { min: 1, max: 365, opcional: true }),
  contatoNome: texto(c.contatoNome, 'contato', { obrigatorio: false }), contatoEmail: texto(c.contatoEmail, 'e-mail do contato', { obrigatorio: false, max: 200 }),
  contatoWhatsapp: texto(c.contatoWhatsapp, 'WhatsApp do contato', { obrigatorio: false, max: 30 }),
});
export const lerLocal = (l) => ({ nome: texto(l?.nome, 'nome do local', { obrigatorio: false }), cidade: texto(l?.cidade, 'cidade'), uf: umDe(l?.uf, UFS, 'estado') });
export const lerProcedimento = (c) => ({ nome: texto(c.nome, 'nome do procedimento'), tipo: umDe(c.tipo, TIPOS_PROC, 'tipo'), codigo: texto(c.codigo, 'código', { obrigatorio: false, max: 30 }) });
export const lerLancamento = (l) => ({
  data: data(l.data, 'data do atendimento'), unidadeId: l.unidadeId, localId: l.localId, convenioId: l.convenioId, procedimentoId: l.procedimentoId,
  qtd: inteiro(l.qtd, 'quantidade', { min: 1, max: 9999 }), valorUnit: inteiro(l.valorUnit, 'valor', { max: 1e9 }),
  turno: umDe(l.turno ?? '', TURNOS, 'turno'),
  referencia: texto(l.referencia, 'referência', { obrigatorio: false, max: 500 }), observacao: texto(l.observacao, 'observação', { obrigatorio: false, max: 500 }),
});
export const lerCampos = (novos, antes) => Object.fromEntries(CAMPOS.map((c) => [c, Boolean(novos?.[c] ?? antes[c])]));
export const lerLembretes = (novos, antes) => Object.fromEntries(Object.keys(LEMBRETES_PADRAO).map((c) => [c, c === 'hora' ? inteiro(novos?.hora ?? antes.hora, 'hora do lembrete', { max: 23 }) : Boolean(novos?.[c] ?? antes[c])]));
/** Retrato do médico: JPEG pequeno, já cortado no aparelho. Vazio tira a foto. */
export function lerFoto(v) {
  if (v === '') return '';
  if (typeof v !== 'string' || v.length > 80e3 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v)) recusar('Não consegui guardar essa foto. Tente outra.');
  return v;
}
export const lerLocais = (lista) => {
  if (!Array.isArray(lista) || !lista.length) recusar('Informe pelo menos uma cidade onde a unidade atende.');
  if (lista.length > 60) recusar('São locais demais de uma vez só.');
  return lista;
};
const soObjetos = (lista) => lista.every((x) => x && typeof x === 'object' && !Array.isArray(x));
/** Lista de até 300 itens, ou a recusa com o motivo. */
export const lerLista = (lista, motivo) => (Array.isArray(lista) && lista.length && lista.length <= 300 && soObjetos(lista) ? lista : recusar(motivo));
/** Junta o que é do mesmo procedimento. */
function juntarItens(itens) {
  const m = new Map();
  for (const { procedimentoId, qtdPaga, valorPago } of itens) {
    const i = m.get(procedimentoId);
    m.set(procedimentoId, { procedimentoId, qtdPaga: qtdPaga + (i?.qtdPaga ?? 0), valorPago: valorPago + (i?.valorPago ?? 0) });
  }
  return [...m.values()];
}
/** O que veio em cada item do pagamento. Sem detalhe, a lista é vazia. */
const lerItens = (itens) => juntarItens((Array.isArray(itens) ? (soObjetos(itens) ? itens.slice(0, 200) : recusar('Não entendi os itens desse pagamento.')) : [])
  .map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: inteiro(i.qtdPaga, 'quantidade paga', { max: 1e5 }), valorPago: inteiro(i.valorPago, 'valor pago') })));
/** Criado no aparelho: se a resposta se perder no caminho e a pessoa tentar de novo, o valor não soma duas vezes. */
const lerPedido = (v, obrigatorio) => (v == null && !obrigatorio ? null : temId(v) ? v : recusar('Pedido sem identificação.'));

export const somaPaga = (p) => p.totalPago ?? p.itens.reduce((s, i) => s + i.valorPago, 0);
/** Um pagamento que caiu, por item ou só o total. "somar" é mais uma parte de um pagamento que já tinha caído. */
export function lerPagamento(c) {
  const recebidoEm = data(c.recebidoEm, 'data do pagamento'), totalPago = inteiro(c.totalPago, 'total recebido', { opcional: true }), somar = c.somar === true;
  const parte = { recebidoEm, totalPago, motivo: texto(c.motivo, 'motivo', { obrigatorio: false, max: 40 }), itens: totalPago === null ? lerItens(c.itens) : [] };
  if (somar && !somaPaga(parte)) recusar('Digite quanto caiu.');
  return { parte, somar, pedido: lerPedido(c.pedido, somar) };
}
/** Mais uma parte caiu: vale a data mais recente, e o detalhe por item só continua se as duas partes tiverem. */
export function juntarPartes(antes, parte) {
  const porItem = antes.totalPago == null && parte.totalPago == null;
  return {
    recebidoEm: parte.recebidoEm > antes.recebidoEm ? parte.recebidoEm : antes.recebidoEm, motivo: parte.motivo || antes.motivo,
    totalPago: porItem ? null : somaPaga(antes) + somaPaga(parte), itens: porItem ? juntarItens([...antes.itens, ...parte.itens]) : [],
  };
}

/**
 * Cobrar, desistir, voltar a cobrar ou recuperar. Cada repasse leva o seu valor: ao cobrar e ao desistir, é o que a pessoa
 * viu em aberto naquela hora (sem ele, vale tudo o que faltar); ao recuperar, é o que caiu.
 */
export function lerAcao(corpo) {
  const lista = lerLista(corpo.chaves, 'Escolha um repasse.');
  const quando = data(corpo.quando, 'data');
  const acao = umDe(corpo.acao, ACOES, 'ação');
  if (acao === 'recuperar' && lista.length > 1 && lista.some((c) => c.valor == null)) recusar('Registre a recuperação de um repasse por vez.');
  const comValor = lista.map((c) => ({ ...c, valor: acao === 'recuperar' ? inteiro(c.valor ?? corpo.valor, 'valor recuperado', { min: 1 }) : acao === 'reabrir' ? null : inteiro(c.valor, 'valor em aberto', { max: Number.MAX_SAFE_INTEGER, opcional: true }) }));
  const chaves = [...new Map(comValor.map((c) => [[c.unidadeId, c.localId, c.convenioId, c.competencia].join('|'), c])).values()]; // repetido na lista vale uma vez
  return { chaves, quando, acao, pedido: lerPedido(corpo.pedido) };
}
const temId = (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id);
export const idDeLancamento = (id) => (temId(id) ? id : recusar('Lançamento sem identificação.'));

export const EM_USO = 'Você já anotou atendimentos com esse cadastro. Desligue em vez de excluir, assim o histórico continua certo.';
