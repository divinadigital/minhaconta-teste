// Regras do que pode ser gravado. Usadas pelo servidor e pela versão de teste, que grava no navegador.

export class Erro extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}
export const recusar = (msg, status = 400) => { throw new Erro(status, msg); };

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
/** O que veio em cada item do pagamento. Sem detalhe, a lista é vazia. */
export const lerItens = (itens) => (Array.isArray(itens) ? (soObjetos(itens) ? itens.slice(0, 200) : recusar('Não entendi os itens desse pagamento.')) : []);
export function lerAcao(corpo) {
  const chaves = lerLista(corpo.chaves, 'Escolha um repasse.');
  const quando = data(corpo.quando, 'data');
  const acao = umDe(corpo.acao, ACOES, 'ação');
  const valor = acao === 'recuperar' ? inteiro(corpo.valor, 'valor recuperado', { min: 1 }) : null;
  if (acao === 'recuperar' && chaves.length > 1) recusar('Registre a recuperação de um repasse por vez.');
  // Criado no aparelho: se a resposta se perder no caminho e a pessoa tentar de novo, o valor não soma duas vezes.
  const pedido = corpo.pedido == null ? null : temId(corpo.pedido) ? corpo.pedido : recusar('Pedido sem identificação.');
  return { chaves, quando, acao, valor, pedido };
}
const temId = (id) => typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id);
export const idDeLancamento = (id) => (temId(id) ? id : recusar('Lançamento sem identificação.'));

export const EM_USO = 'Você já anotou atendimentos com esse cadastro. Desligue em vez de excluir, assim o histórico continua certo.';
