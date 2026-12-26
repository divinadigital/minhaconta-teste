// Regras de cálculo do MinhaConta.
// Funções puras: não acessam rede, banco nem tela. Rodam no navegador e nos testes.
// Todo dinheiro é inteiro em centavos. Datas são texto AAAA-MM-DD; competência é AAAA-MM.

import { juntarPartes, somaPaga } from './regras.js';

export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

export const TIPOS = {
  consulta: { nome: 'Consulta', plural: 'Consultas' },
  exame: { nome: 'Exame', plural: 'Exames' },
  procedimento: { nome: 'Procedimento', plural: 'Procedimentos' },
  plantao: { nome: 'Plantão', plural: 'Plantões' },
};

export const PARTES = {
  recebido: { nome: 'Já recebi', ajuda: 'Caiu na sua conta' },
  aReceber: { nome: 'Vai chegar', ajuda: 'Ainda está no prazo' },
  atrasado: { nome: 'Atrasou', ajuda: 'O prazo passou e você não conferiu' },
  faltando: { nome: 'Veio faltando', ajuda: 'Pagaram menos do que deviam' },
  perdido: { nome: 'Desisti', ajuda: 'Você parou de cobrar' },
};
export const ORDEM_PARTES = Object.keys(PARTES);

export const MOTIVOS = {
  quantidade: 'Pagaram menos atendimentos do que foram feitos',
  valor: 'O valor pago por atendimento veio menor',
  glosa: 'O convênio glosou',
  nao_faturado: 'A unidade não faturou',
  sem_detalhe: 'O total veio menor, sem explicação',
  outro: 'Outro motivo',
  junto: 'Caiu em um depósito só, com outro convênio, e a divisão entre eles é uma estimativa',
};

/* ---------- datas ---------- */

export function hojeISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const competenciaDe = (data) => data.slice(0, 7);

function utc(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
}
export function somarDias(iso, dias) {
  return new Date(utc(iso) + dias * 864e5).toISOString().slice(0, 10);
}
export function diasEntre(de, ate) {
  return Math.round((utc(ate) - utc(de)) / 864e5);
}
export function somarMeses(competencia, n) {
  const [a, m] = competencia.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
export function ultimoDia(competencia) {
  return somarDias(`${somarMeses(competencia, 1)}-01`, -1);
}
export function mesesAte(competencia, quantos) {
  return Array.from({ length: quantos }, (_, i) => somarMeses(competencia, i - quantos + 1));
}

/* ---------- formatos ---------- */

/** Divide um valor em partes inteiras, na proporção dos pesos, que somam o valor exato (maior resto). */
export function repartir(valor, pesos) {
  const total = pesos.reduce((s, p) => s + p, 0);
  if (!total) return pesos.map((_, i) => (i ? 0 : valor));
  const exatas = pesos.map((p) => (p / total) * valor);
  const inteiras = exatas.map(Math.floor);
  const ordem = exatas.map((e, i) => [e - inteiras[i], i]).sort((a, b) => b[0] - a[0]);
  const sobra = valor - inteiras.reduce((s, v) => s + v, 0);
  for (const [, i] of ordem.slice(0, sobra)) inteiras[i] += 1;
  return inteiras;
}
/** Porcentagens inteiras que somam exatamente 100. */
export const fatiasInteiras = (valores) => (valores.some(Boolean) ? repartir(100, valores) : valores.map(() => 0));

const fmtReal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtRealInteiro = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const real = (centavos) => fmtReal.format(centavos / 100);
/** Sem centavos quando eles não importam (painéis). */
export const realCurto = (centavos) => fmtRealInteiro.format(Math.round(centavos / 100));
/** Os centavos só aparecem quando existem: "R$ 3.375" e "R$ 323,84". */
export const realEnxuto = (centavos) => (centavos % 100 ? real(centavos) : realCurto(centavos));
export const porcento = (fracao) => {
  const p = fracao * 100;
  if (p > 0 && p < 1) return 'menos de 1%';
  return `${p.toFixed(p < 10 && p % 1 >= 0.05 ? 1 : 0).replace('.', ',')}%`;
};

const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export const mesCurto = (c) => MESES[Number(c.slice(5, 7)) - 1].slice(0, 3);
export const mesNome = (c) => MESES[Number(c.slice(5, 7)) - 1];
export const mesLongo = (c) => `${MESES[Number(c.slice(5, 7)) - 1]} de ${c.slice(0, 4)}`;
export const dataCurta = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
export const dataLonga = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const DIAS = ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
export const diaDaSemana = (iso) => new Date(utc(iso)).getUTCDay();
/** "quinta-feira, 24 de dezembro". O ano só aparece quando é outro. */
export const diaPorExtenso = (iso, hoje = iso) => `${DIAS[diaDaSemana(iso)]}, ${iso.endsWith('-01') ? '1º' : Number(iso.slice(8))} de ${MESES[Number(iso.slice(5, 7)) - 1]}${iso.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`}`;
/** Devolve a data quando ela existe no calendário; senão, null. */
export const diaValido = (t) => (/^20\d\d-\d\d-\d\d$/.test(t ?? '') && !Number.isNaN(utc(t)) && somarDias(t, 0) === t ? t : null);
export const contar = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
/** "Unimed", "Unimed e Amil", "Unimed, Amil e Geap". */
export const juntar = (nomes) => (nomes.length < 2 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`);

/** "1.234,56", "1234,5", "R$ 90", "+R$ 90" (como o banco mostra) ou "90.50" viram centavos. Texto inválido vira null. */
export function lerDinheiro(texto) {
  let t = String(texto ?? '').replace(/[R$\s]/g, '').replace(/^\+/, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const dinheiroParaCampo = (centavos) =>
  centavos == null ? '' : (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Número para o link do WhatsApp: só dígitos e com o 55 na frente. "(019) 99999-0000" e "+55 19 99999-0000" dão no mesmo. */
export function numeroWhatsapp(texto) {
  const n = String(texto ?? '').replace(/\D/g, '').replace(/^0+/, '').replace(/^550+/, '55');
  return n && n.length <= 11 ? `55${n}` : n;
}

export const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O nome do lugar dentro da frase: "do Hospital Aroeira", "da Clínica Vértice". */
export function doLugar(nome) {
  const [p, segunda] = semAcento(nome).split(/\s+/);
  const ela = /^(clinica|policlinica|maternidade|beneficencia|irmandade|upa|ubs|ama|uti|unidade|casa|fundacao|associacao|sociedade|organizacao|prefeitura|secretaria|cooperativa|rede|sala|escola|faculdade|universidade|empresa)$/.test(p) || (p === 'santa' && segunda === 'casa');
  return `${ela ? 'da' : 'do'} ${nome}`;
}

/* ---------- valores combinados ---------- */

/** Valor combinado: o do local ganha do da unidade, que ganha do que o convênio paga em todos os lugares (sem unidade). */
export function valorCombinado(valores, { unidadeId, localId, convenioId, procedimentoId }) {
  let valor = null, melhor = 0;
  for (const v of valores) {
    if (v.convenioId !== convenioId || v.procedimentoId !== procedimentoId) continue;
    const peso = v.unidadeId == null ? 1 : v.unidadeId !== unidadeId ? 0 : v.localId == null ? 2 : v.localId === localId ? 3 : 0;
    if (peso > melhor) { melhor = peso; valor = v.valor; }
  }
  return valor;
}

/** Contagem que muda de lugar: as quantidades continuam. O valor digitado só vai junto dentro do mesmo hospital, e se o combinado é igual nos dois endereços. */
export const mudarDeLugar = (linhas, valores, de, para) => Object.fromEntries(Object.entries(linhas).map(([k, linha]) => {
  const [convenioId, procedimentoId] = k.split('|'), combinado = (onde) => valorCombinado(valores, { ...onde, convenioId, procedimentoId });
  if (de.unidadeId === para.unidadeId && combinado(de) === combinado(para)) return [k, linha];
  const { valor, definir, ...contagem } = linha;
  return [k, contagem];
}));

/* ---------- repasses ---------- */

export const chaveRepasse = (x) => [x.unidadeId, x.localId, x.convenioId, x.competencia].join('_');
/** O que o servidor precisa para saber de qual repasse se fala. */
export const chaveDe = (r) => ({ unidadeId: r.unidadeId, localId: r.localId, convenioId: r.convenioId, competencia: r.competencia });
/** O que ainda deve cair: o que está no prazo mais o que atrasou. */
export const aCair = (partes) => partes.aReceber + partes.atrasado;
/** O que deve cair junto na conta: mesmo mês, mesmo lugar e mesmo dia combinado. */
export const chaveDoDeposito = (r) => `${r.competencia}|${r.localId}|${r.vencimento}`;
/** Caiu em um depósito só, com outros convênios, e ninguém informou o valor de cada um. */
export const caiuJunto = (r) => Boolean(r.registro?.recebidoEm && r.registro.totalPago != null && r.registro.motivo?.startsWith('junto'));
/** De qual depósito junto se trata: o motivo leva um código, "junto 1a2b3c4d". Os antigos, sem código, se acham pelo dia combinado. */
const codigoDoJunto = (r) => (r.registro.motivo === 'junto' ? chaveDoDeposito(r) : `${r.competencia}|${r.localId}|${r.registro.motivo}`);
/** Os convênios de cada pagamento que caiu. Quem caiu sozinho fica sozinho. */
const separarPagamentos = (repasses) => [...separar(repasses, (r) => (caiuJunto(r) ? codigoDoJunto(r) : r.chave)).values()];
/** Estes e os outros que caíram junto com eles: a conta de um depósito só fecha com todos os convênios dele. */
export function inteiros(repasses, todos) {
  const chaves = new Set(repasses.map((r) => r.chave)), juntos = new Set(repasses.filter(caiuJunto).map(codigoDoJunto));
  return todos.filter((r) => chaves.has(r.chave) || (caiuJunto(r) && juntos.has(codigoDoJunto(r))));
}
function separar(lista, chaveDe) {
  const grupos = new Map();
  for (const x of lista) {
    const k = chaveDe(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  }
  return grupos;
}
const soma = (lista, valor = (x) => x) => lista.reduce((s, x, i) => s + valor(x, i), 0);
const maisRecente = (datas) => datas.reduce((a, b) => (b > a ? b : a));

/** Convênio ligado vale em toda unidade, a não ser onde o médico desligou. */
export const aceita = (unidade, convenioId) => unidade.convenios.find((c) => c.convenioId === convenioId)?.ativo ?? true;

/** Prazo próprio do convênio naquela unidade, senão o prazo geral da unidade. */
export function prazoDias(unidade, convenioId) {
  const proprio = unidade?.convenios?.find((c) => c.convenioId === convenioId)?.prazoDias;
  return proprio ?? unidade?.prazoDias ?? 30;
}

/**
 * Junta a produção lançada em repasses: um por unidade, local, convênio e mês.
 * O esperado sai sempre dos lançamentos; o pago sai da conferência do médico.
 * O que foi atendido depois do último depósito, no mesmo mês, ainda pode chegar até o vencimento.
 */
export function montarRepasses(dados, hoje = hojeISO()) {
  const unidades = new Map(dados.unidades.map((u) => [u.id, u]));
  const mapa = new Map();
  const abrir = (x) => {
    const chave = chaveRepasse(x);
    if (!mapa.has(chave)) mapa.set(chave, { chave, ...chaveDe(x), itens: new Map(), registro: null, dias: [], ultimo: null, vencimento: somarDias(ultimoDia(x.competencia), prazoDias(unidades.get(x.unidadeId), x.convenioId)) });
    return mapa.get(chave);
  };

  for (const reg of dados.repasses) Object.assign(abrir(reg), { registro: reg, ultimo: reg.recebidoEm });
  const depositosJuntos = separarPagamentos([...mapa.values()]).filter((juntos) => juntos.length > 1);
  for (const juntos of depositosJuntos) { // quem cai junto espera o mesmo dia, e o último depósito é o mesmo para todos
    const datas = { ultimo: maisRecente(juntos.map((r) => r.ultimo)), vencimento: maisRecente(juntos.map((r) => r.vencimento)) };
    for (const r of juntos) Object.assign(r, datas);
  }
  for (const l of dados.lancamentos) {
    const r = abrir({ ...l, competencia: competenciaDe(l.data) }), valor = l.qtd * l.valorUnit;
    const item = r.itens.get(l.procedimentoId) ?? { ...itemVazio, procedimentoId: l.procedimentoId };
    if (l.qtd) { item.valorAte = Math.max(item.valorAte, l.valorUnit); item.valorUnit = item.qtd ? Math.min(item.valorUnit, l.valorUnit) : l.valorUnit; }
    item.qtd += l.qtd;
    item.previsto += valor;
    if (r.ultimo) r.dias.push([l.data, valor]);
    if (r.ultimo && l.data > r.ultimo) { item.qtdDepois += l.qtd; item.previstoDepois += valor; }
    r.itens.set(l.procedimentoId, item);
  }

  const divididos = new Map(depositosJuntos.flatMap((juntos) => fecharJuntos(juntos, unidades.get(juntos[0].unidadeId), hoje)).map((r) => [r.chave, r]));
  return [...mapa.values()].map((r) => divididos.get(r.chave) ?? fecharRepasse(r, [r], unidades.get(r.unidadeId), hoje));
}
const itemVazio = { qtd: 0, previsto: 0, valorUnit: 0, valorAte: 0, qtdDepois: 0, previstoDepois: 0 }; // o preço pode mudar no meio do mês: valorUnit é o menor, e valorAte, o maior
/** "Você fez 6, a R$ 100,00", ou os dois preços, quando o combinado mudou no meio do mês. */
export const quantoFez = (i) => (i.qtd ? `Você fez ${i.qtd}, ${i.valorAte > i.valorUnit ? `de ${real(i.valorUnit)} a ${real(i.valorAte)} cada` : `a ${real(i.valorUnit)}`}` : 'Você não anotou nenhum');

/* ----- a história de um pagamento ----- */

/** Cada registro com o que ele foi: o dinheiro que "caiu" (a primeira conferência e cada parte que veio depois), ou uma conferência que "corrigiu" o total. */
function lerPassos({ registro }) {
  let caiu = false;
  return (registro?.eventos ?? []).map((e) => {
    const passo = e.tipo === 'somar' || (e.tipo === 'conferido' && !caiu) ? 'caiu' : e.tipo === 'conferido' ? 'corrigiu' : e.tipo;
    caiu ||= passo === 'caiu';
    return { ...e, passo };
  });
}
/**
 * O que foi feito com um pagamento, na ordem. De um depósito junto, cada convênio guardou a sua parte do mesmo passo, e aqui eles
 * voltam a ser um só. Em cada passo: "valores" é o de cada convênio, "dentro" diz quais já estavam juntos naquele momento, e "valor" é
 * a soma. A junção vai do último para o primeiro, porque o que cada um viveu sozinho fica no começo.
 */
function juntarPassos(juntos) {
  const listas = juntos.map((r) => lerPassos(r).map((e) => ({ ...e, igual: `${e.passo}|${e.quando}` }))), passos = [];
  while (listas.some((l) => l.length)) {
    const pontas = listas.map((l) => l.at(-1)), restam = pontas.filter(Boolean);
    // Só sai quem não está mais atrás em outra lista, esperando a vez. Se todos esperam, algum convênio tem um passo a mais no mesmo dia: é o da lista maior.
    const livres = restam.filter((e) => listas.every((l, i) => pontas[i]?.igual === e.igual || !l.some((x) => x.igual === e.igual)));
    const vez = livres.length ? livres.reduce((a, b) => (b.quando > a.quando ? b : a)) : listas.reduce((a, b) => (b.length > a.length ? b : a)).at(-1);
    passos.unshift({ ...vez, valores: listas.map((l, i) => (pontas[i]?.igual === vez.igual ? l.pop().valor : undefined)) });
  }
  const entrou = juntos.map((_, i) => quandoJuntou(passos, i)), caiu = juntos.map(() => 0);
  let primeiro = true;
  return passos.map((e, n) => {
    const { passo } = e, valores = e.valores.map((v) => (v === undefined ? v : v ?? 0)), dentro = entrou.map((x) => n >= x), aqui = dentro.some((sim, i) => sim && valores[i] !== undefined);
    if (passo === 'caiu') valores.forEach((v, i) => { caiu[i] += v ?? 0; });
    if (passo === 'corrigiu') valores.forEach((v, i) => { caiu[i] = v ?? caiu[i]; });
    const valor = aqui && passo === 'corrigiu' ? soma(caiu, (v, i) => (dentro[i] ? v : 0)) : soma(valores, (v, i) => (dentro[i] === aqui ? v ?? 0 : 0));
    const tipo = passo === 'caiu' ? (primeiro ? 'conferido' : 'somar') : passo === 'corrigiu' ? 'conferido' : e.tipo;
    if (passo === 'caiu') primeiro = false;
    return { ...e, tipo, dentro, valor: e.valores.every((v) => v == null) ? null : valor };
  });
}
/**
 * Em que passo o convênio entrou no depósito: o primeiro dinheiro dele que caiu com o de outro, depois da última vez em que
 * alguém cobrou, desistiu ou corrigiu sem ele, ou só com ele. Em um depósito junto, isso vale sempre para todos.
 */
function quandoJuntou(passos, i) {
  const deTodos = ['cobrar', 'encerrar', 'corrigiu'], quantos = (p) => p.valores.filter((v) => v !== undefined).length;
  const separado = passos.findLastIndex((p) => deTodos.includes(p.passo) && (p.valores[i] === undefined || quantos(p) === 1));
  return passos.findIndex((p, n) => n > separado && ['caiu', 'corrigiu'].includes(p.passo) && p.valores[i] !== undefined && quantos(p) > 1);
}

/**
 * Os dias em que o dinheiro caiu, do primeiro ao último. Corrigir muda o total: se a data continua a do último depósito, os dias ficam.
 */
function lerDias(passos) {
  const cair = (dias, quando, valor) => (dias.some((x) => x.quando === quando) ? dias.map((x) => (x.quando === quando ? { quando, valor: x.valor + valor } : x))
    : [...dias, { quando, valor }].sort((a, b) => a.quando.localeCompare(b.quando)));
  const corrigir = (dias, quando, total) => {
    const ultimo = dias.at(-1), valor = total - soma(dias.slice(0, -1), (x) => x.valor);
    return dias.length > 1 && ultimo.quando === quando && valor >= 0 ? [...dias.slice(0, -1), { quando, valor }] : [{ quando, valor: total }];
  };
  const seguir = (dias, { passo, quando }, valor) => (passo === 'caiu' ? cair(dias, quando, valor) : passo === 'corrigiu' ? corrigir(dias, quando, valor) : dias);
  const sozinhos = [];
  let dias = [];
  for (const p of passos) {
    p.valores.forEach((v, i) => {
      if (v === undefined) return;
      if (!p.dentro[i]) { sozinhos[i] = seguir(sozinhos[i] ?? [], p, v); return; }
      for (const x of sozinhos[i] ?? []) dias = cair(dias, x.quando, x.valor); // entrou agora, com o que já tinha caído para ele
      sozinhos[i] = [];
    });
    if (p.valores.some((v, i) => v !== undefined && p.dentro[i])) dias = seguir(dias, p, p.valor);
  }
  return dias;
}
/** Sem histórico, ou com um que não fecha com o total, vale um depósito só. */
function lerDepositos(passos, recebidoEm, pago) {
  const lista = lerDias(passos);
  return lista.length && soma(lista, (x) => x.valor) === pago && lista.at(-1).quando === recebidoEm ? lista : [{ quando: recebidoEm, valor: pago }];
}
/** O que se atendeu em cada dia. Em um depósito junto, quem entrou depois não devia nada antes: conta a partir do primeiro depósito em que ele estava. */
function atendidoPorDia(juntos, depositos) {
  if (juntos.length === 1) return juntos[0].dias;
  return juntos.flatMap((r) => {
    const datas = new Set(lerPassos(r).filter((e) => ['caiu', 'corrigiu'].includes(e.passo)).map((e) => e.quando)), entrou = depositos.find((x) => datas.has(x.quando))?.quando ?? '';
    return r.dias.map(([dia, valor]) => [dia < entrou ? entrou : dia, valor]);
  });
}
/** As diferenças que ele recebeu depois. Se o pagamento foi corrigido, só conta o que ainda vale como recuperado. O que ficou sem data conta no dia do depósito. */
function lerRecuperacoes(passos, recuperado, depositos) {
  let resta = recuperado;
  const lista = passos.filter((p) => p.passo === 'recuperar').map(({ quando, valores }) => ({ quando, valor: soma(valores, (v) => v ?? 0) }))
    .sort((a, b) => a.quando.localeCompare(b.quando)).map((x) => { const valor = Math.min(x.valor, resta); resta -= valor; return { ...x, valor }; });
  return resta > 0 && depositos.length ? [{ quando: depositos.at(-1).quando, valor: resta }, ...lista] : lista;
}
/** O último dia em que caiu uma parte deste convênio. Corrigir um depósito junto deixa todos com a data do último, até quem só estava no primeiro. */
function ultimaParte(r) {
  const dias = lerPassos(r).filter((e) => e.passo === 'caiu' && r.depositos.some((x) => x.quando === e.quando)).map((e) => e.quando);
  return dias.length ? maisRecente(dias) : r.registro.recebidoEm;
}

/**
 * De que dia é cada parte do que falta. Recebe quanto faltava, ao todo, em cada dia que conta.
 * O que já foi acertado, ou deixado para lá, sai das partes mais antigas: `resta` é o que continua em aberto.
 */
function deQuandoFalta(marcos, acertado) {
  const partes = [];
  const tirar = (x) => { for (const p of partes) { const sai = Math.min(p.resta, x); p.resta -= sai; x -= sai; } };
  let total = 0;
  for (const [dia, falta] of marcos) {
    if (falta > total) partes.push({ dia, resta: falta - total });
    else tirar(total - falta);
    total = falta;
  }
  tirar(acertado);
  return partes;
}

/**
 * Cobrar e desistir valem para o que faltava naquele dia. Dali em diante o valor só diminui: com o que uma correção
 * mostrou que já tinha caído e, na cobrança, com o que ele recuperou. Quem não tem o valor guardado vale por tudo.
 * O que ele cobrou e depois deixou para lá não conta mais como cobrado: a falta que aparecer depois é nova.
 * Em um depósito junto, o que cada convênio trouxe conta só para ele, e o que veio depois conta para o depósito inteiro,
 * porque a divisão entre eles muda a cada vez.
 */
function aindaVale(passos, tipo, valendo, desistiu = []) {
  const zero = { vale: 0, mudou: 0, recuperou: 0 }, cada = valendo.map((sim) => ({ ...zero, vale: sim ? Infinity : 0, caiu: 0 })), todos = { ...zero };
  for (const { passo, valores, dentro } of passos) {
    valores.forEach((v, i) => {
      if (v === undefined) return;
      const x = cada[i], conta = dentro[i] ? todos : x, acabou = passo === 'encerrar' && desistiu[i];
      if (passo === 'caiu') x.caiu += v;
      if (passo === 'corrigiu') { conta.mudou += v - x.caiu; x.caiu = v; }
      if (passo === 'recuperar' && tipo === 'cobrar') conta.recuperou += v;
      if (passo !== tipo && !acabou) return;
      Object.assign(x, zero, { vale: passo === tipo && valendo[i] ? v ?? Infinity : 0 });
      if (dentro[i]) Object.assign(todos, zero);
    });
  }
  let volta = Math.max(0, -todos.mudou), folga = 0, ficou = 0; // corrigir para menos desfaz primeiro o que outra correção tinha tirado
  for (const x of cada.filter((c) => c.vale)) {
    const desfaz = Math.min(volta, Math.max(0, x.mudou));
    volta -= desfaz;
    folga += Math.max(0, -x.mudou);
    ficou += Math.max(0, x.vale - x.recuperou - Math.max(0, x.mudou - desfaz));
  }
  return Math.max(0, ficou - Math.max(0, todos.mudou - folga) - todos.recuperou);
}

/* ----- a conta de cada pagamento ----- */

/** "juntos" são os convênios deste pagamento: quase sempre, só ele mesmo. */
function fecharRepasse({ dias: _, ultimo, ...r }, juntos, unidade, hoje) {
  const reg = r.registro, passos = juntarPassos(juntos);
  const recebeu = Boolean(reg?.recebidoEm);
  const porTotal = recebeu && reg.totalPago != null;
  const pagos = new Map((reg?.itens ?? []).map((i) => [i.procedimentoId, i]));
  for (const id of pagos.keys()) if (!r.itens.has(id)) r.itens.set(id, { ...itemVazio, procedimentoId: id });
  const { vencimento } = r, noPrazo = hoje <= vencimento;
  /** Divide o que não veio: o que foi atendido depois do pagamento ainda está no prazo; o resto falta de verdade. */
  const dividir = (previsto, pago, depois) => {
    const naoVeio = Math.max(0, previsto - pago), aindaVem = noPrazo ? Math.min(naoVeio, depois) : 0;
    return { faltou: naoVeio - aindaVem, aindaVem };
  };

  const itens = [...r.itens.values()].map((i) => {
    const p = pagos.get(i.procedimentoId);
    const qtdPaga = recebeu && !porTotal ? p?.qtdPaga ?? 0 : null;
    const pago = recebeu && !porTotal ? p?.valorPago ?? 0 : null;
    return {
      ...i, ...(noPrazo ? {} : { qtdDepois: 0, previstoDepois: 0 }), qtdPaga, pago,
      ...(pago == null ? { faltou: 0, aindaVem: 0 } : dividir(i.previsto, pago, i.previstoDepois)),
    };
  });

  const somar = (campo) => soma(itens, (i) => i[campo]);
  const qtd = somar('qtd'), previsto = somar('previsto');
  const atendidoDepois = soma([...r.itens.values()], (i) => i.previstoDepois);
  const pago = !recebeu ? 0 : porTotal ? reg.totalPago : somar('pago');
  const { faltou: faltouNoInicio, aindaVem } = !recebeu ? { faltou: 0, aindaVem: 0 } : porTotal ? dividir(previsto, pago, atendidoDepois) : { faltou: somar('faltou'), aindaVem: somar('aindaVem') };
  const recuperado = Math.min(reg?.recuperado ?? 0, faltouNoInicio);
  const emAberto = faltouNoInicio - recuperado;
  const desistiu = juntos.map((x) => x.registro?.situacao === 'encerrado');
  const perdido = recebeu ? Math.min(emAberto, aindaVale(passos, 'encerrar', desistiu)) : 0;
  const nadaAReceber = !recebeu && previsto === 0; // só retornos gratuitos, por exemplo
  const venceu = !recebeu && previsto > 0 && !noPrazo;

  const partes = {
    recebido: pago + recuperado,
    aReceber: recebeu ? aindaVem : venceu ? 0 : previsto,
    atrasado: venceu ? previsto : 0,
    faltando: recebeu ? emAberto - perdido : 0,
    perdido,
  };
  const situacao = nadaAReceber ? 'recebido' : !recebeu ? (venceu ? 'atrasado' : 'aReceber') : comoFicou(partes);

  // O prazo para cobrar conta do dia em que a falta apareceu: o do depósito que veio menor ou,
  // para o que foi atendido depois do último depósito, o do vencimento. Vale o primeiro prazo que ainda não passou.
  const depositos = recebeu ? lerDepositos(passos, reg.recebidoEm, pago) : [], dias = recebeu ? atendidoPorDia(juntos, depositos) : [];
  let caiu = 0;
  const marcos = depositos.map((x) => { caiu += x.valor; return [x.quando, Math.max(0, soma(dias, ([dia, v]) => (dia <= x.quando ? v : 0)) - caiu)]; });
  if (recebeu && !noPrazo && atendidoDepois > 0 && vencimento > reg.recebidoEm) marcos.push([vencimento, faltouNoInicio]);
  else if (recebeu) marcos.at(-1)[1] = faltouNoInicio;
  const faltas = deQuandoFalta(marcos, recuperado + perdido);
  const prazo = recebeu && unidade?.prazoContestacaoDias, limites = prazo ? faltas.filter((x) => x.resta > 0).map((x) => somarDias(x.dia, prazo)) : [];
  const limiteContestacao = prazo ? limites.find((x) => x >= hoje) ?? limites.at(-1) ?? somarDias(reg.recebidoEm, prazo) : null;

  // Cobrou o atraso e depois o dinheiro veio menor: a falta é nova e ainda precisa ser cobrada.
  const aCobrar = partes.faltando + partes.atrasado;
  const cobrei = aindaVale(passos, 'cobrar', juntos.map(({ registro: x }) => Boolean(x?.contestadoEm) && !(recebeu && x.contestadoEm < depositos[0].quando)), desistiu);

  return {
    ...r, itens, qtd, previsto, pago, porTotal, recuperado, faltouNoInicio, partes, situacao, limiteContestacao, depositos, faltas, recuperacoes: lerRecuperacoes(passos, recuperado, depositos),
    veioAMais: recebeu ? Math.max(0, pago + faltouNoInicio + aindaVem - previsto) : 0,
    cobrado: cobrei > 0 && aCobrar <= cobrei,
    jaCobrei: Math.max(0, Math.min(cobrei, aCobrar)), // do que está em aberto, quanto já foi cobrado
    diasAtraso: venceu ? diasEntre(vencimento, hoje) : 0,
  };
}

const comoFicou = (p) => (p.faltando > 0 ? 'faltando' : p.perdido > 0 ? 'perdido' : p.aReceber > 0 ? 'aReceber' : 'recebido');

/**
 * Um depósito de vários convênios é um pagamento só: a conta é feita com tudo somado e, no fim, dividida entre eles.
 * A parte de cada um é uma estimativa, refeita a cada conta com o que está anotado agora. Se ficasse parada, anotar um exame
 * esquecido criaria uma falta em um convênio e uma sobra no outro.
 */
function fecharJuntos(juntos, unidade, hoje) {
  const [primeiro] = juntos, guardado = (campo) => soma(juntos, (r) => r.registro[campo] ?? 0);
  const todo = fecharRepasse({
    ...primeiro, itens: new Map(juntos.flatMap((r) => [...r.itens].map(([id, i]) => [`${r.chave}|${id}`, i]))),
    registro: { ...primeiro.registro, recebidoEm: primeiro.ultimo, totalPago: guardado('totalPago'), recuperado: guardado('recuperado'), itens: [] },
  }, juntos, unidade, hoje);

  // O dinheiro cobre primeiro o que foi atendido até o depósito; depois, o resto do mês; o que passar disso veio a mais.
  const deles = juntos.map((r) => fecharRepasse(r, [r], unidade, hoje)), previsto = deles.map((r) => r.previsto);
  const depois = juntos.map((r) => soma([...r.itens.values()], (i) => i.previstoDepois)), ate = previsto.map((v, i) => v - depois[i]);
  const cobre = Math.min(todo.pago, soma(ate)), resto = Math.min(todo.pago - cobre, soma(depois));
  const fatias = [repartir(cobre, ate), repartir(resto, depois), repartir(todo.pago - cobre - resto, previsto)], pago = previsto.map((_, i) => soma(fatias, (f) => f[i]));
  const menos = (a, b) => a.map((v, i) => v - b[i]);
  const faltou = pago.map((v, i) => Math.max(0, ate[i] + (hoje <= primeiro.vencimento ? 0 : depois[i]) - v));
  const recuperado = repartir(todo.recuperado, faltou), emAberto = menos(faltou, recuperado), perdido = repartir(todo.partes.perdido, emAberto), faltando = menos(emAberto, perdido), jaCobrei = repartir(todo.jaCobrei, faltando);
  const porDia = (dias, campo, total) => { let resta = total; return dias.map((x) => { const partes = repartir(x[campo], resta); resta = menos(resta, partes); return partes; }); };
  const depositos = porDia(todo.depositos, 'valor', pago), faltas = porDia(todo.faltas, 'resta', faltando), recuperacoes = porDia(todo.recuperacoes, 'valor', recuperado);

  return deles.map((r, i) => {
    const partes = { recebido: pago[i] + recuperado[i], aReceber: Math.max(0, previsto[i] - pago[i] - faltou[i]), atrasado: 0, faltando: faltando[i], perdido: perdido[i] };
    return {
      ...r, partes, situacao: comoFicou(partes), pago: pago[i], recuperado: recuperado[i], faltouNoInicio: faltou[i], veioAMais: Math.max(0, pago[i] - previsto[i]),
      cobrado: todo.cobrado, jaCobrei: jaCobrei[i], limiteContestacao: todo.limiteContestacao,
      depositos: todo.depositos.map((x, dia) => ({ ...x, valor: depositos[dia][i] })), faltas: todo.faltas.map((x, dia) => ({ ...x, resta: faltas[dia][i] })),
      recuperacoes: todo.recuperacoes.map((x, dia) => ({ ...x, valor: recuperacoes[dia][i] })),
    };
  });
}

/**
 * Uma linha para cada pagamento, como no extrato. Os convênios que caíram em um depósito só viram uma linha, com tudo somado.
 * Em "juntos" ficam os de cada convênio, que são os que o servidor conhece.
 */
export const porDeposito = (repasses) => separarPagamentos(repasses).map((juntos) => (juntos.length > 1 ? somarJuntos(juntos) : { ...juntos[0], juntos }));
function somarJuntos(juntos) {
  const s = somarPartes(juntos), partes = Object.fromEntries(ORDEM_PARTES.map((p) => [p, s[p]]));
  const r = juntos.find((x) => x.partes.faltando > 0) ?? juntos[0];
  const total = (campo) => soma(juntos, (x) => x[campo]), ultima = (campo) => maisRecente(juntos.map((x) => x.registro[campo] ?? '')) || null;
  const porDia = (lista, dia, valor) => [...separar(juntos.flatMap((x) => x[lista]), (x) => x[dia])].sort(([a], [b]) => a.localeCompare(b)).map(([k, l]) => ({ [dia]: k, [valor]: soma(l, (x) => x[valor]) }));
  return {
    ...r, chave: juntos[0].chave, juntos, partes, itens: [], porTotal: true, situacao: comoFicou(partes),
    ...Object.fromEntries(['qtd', 'previsto', 'pago', 'recuperado', 'faltouNoInicio', 'veioAMais', 'jaCobrei'].map((c) => [c, total(c)])),
    depositos: porDia('depositos', 'quando', 'valor'), faltas: porDia('faltas', 'dia', 'resta'), recuperacoes: porDia('recuperacoes', 'quando', 'valor'),
    registro: { ...r.registro, recebidoEm: ultima('recebidoEm'), contestadoEm: ultima('contestadoEm'), totalPago: total('pago'), recuperado: total('recuperado'), eventos: juntarPassos(juntos) },
  };
}

/** O histórico para ler. O que foi refeito com a data do mesmo dia (uma correção, uma cobrança) aparece uma vez só, como ficou. */
export const historico = ({ registro }) => (registro?.eventos ?? []).filter((e, i, todos) => ['somar', 'recuperar', 'reabrir'].includes(e.tipo)
  || (!todos.slice(i + 1).some((f) => f.tipo === e.tipo && f.quando === e.quando) && !(e.valor === 0 && e.tipo !== 'conferido')));

/* ---------- registrar o que caiu ---------- */

/** Caiu tudo o que era esperado. Para quem já tinha recebido uma parte do mês, é só o que ainda estava para chegar. */
export function tudoCerto(r, recebidoEm, pedido) {
  const parte = { ...chaveDe(r), recebidoEm, totalPago: null, itens: [] };
  if (!r.registro?.recebidoEm) return { ...parte, itens: r.itens.map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: i.qtd, valorPago: i.previsto })) };
  if (r.porTotal) return { ...parte, totalPago: r.partes.aReceber, somar: true, pedido };
  return { ...parte, itens: r.itens.filter((i) => i.aindaVem > 0).map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: Math.min(i.qtdDepois, Math.max(0, i.qtd - i.qtdPaga)), valorPago: i.aindaVem })), somar: true, pedido };
}
/**
 * Um valor só, de um ou de vários convênios. Se bate com o esperado, cada um recebe o seu. Se não bate, a divisão é uma
 * estimativa, marcada com o motivo "junto" e o código do depósito, até a pessoa saber quanto foi de cada um.
 * "corrigir" troca o que já estava gravado; aí vêm todos os convênios do depósito.
 */
export function dividirTotal(repasses, total, recebidoEm, { pedido, corrigir = false } = {}) {
  const devia = repasses.map((r) => (corrigir ? r.previsto - r.partes.aReceber : aCair(r.partes))), exato = total === soma(devia);
  const junto = repasses.length > 1 && !exato && (repasses.find(caiuJunto)?.registro.motivo ?? ['junto', pedido?.slice(0, 8)].filter(Boolean).join(' '));
  // Corrigiu para o valor certo sem mudar o dia: o depósito se separa, e cada convênio fica com o dia em que o dele caiu.
  const mesmoDia = corrigir && exato && recebidoEm === maisRecente(repasses.map((r) => r.registro.recebidoEm));
  const lista = exato && !corrigir ? repasses.map((r) => tudoCerto(r, recebidoEm, pedido))
    : repartir(total, devia).map((totalPago, i) => { const r = repasses[i]; return { ...chaveDe(r), recebidoEm: mesmoDia ? ultimaParte(r) : recebidoEm, totalPago, itens: [], motivo: junto || '', ...(!corrigir && r.registro?.recebidoEm && { somar: true, pedido }) }; });
  return lista.filter((x) => !x.somar || somaPaga(x));
}
/**
 * O que gravar em cada convênio ao cobrar, desistir, voltar a cobrar ou recuperar. Em um depósito junto o zero também vai:
 * é o que diz que aquele convênio estava na conta. Sem "valor", vale tudo o que está em aberto.
 */
export function chavesPara(acao, repasses, valor) {
  if (acao === 'reabrir') return repasses.filter((r) => r.registro?.situacao === 'encerrado').map(chaveDe);
  const aberto = repasses.map(({ partes: p }) => (acao === 'recuperar' ? p.faltando : p.faltando + (acao === 'cobrar' ? p.atrasado : p.perdido)));
  const valores = valor == null ? aberto : repartir(Math.min(valor, soma(aberto)), aberto);
  return repasses.map((r, i) => ({ ...chaveDe(r), valor: valores[i] })).filter((x, i) => x.valor || (acao !== 'recuperar' && caiuJunto(repasses[i])));
}
/**
 * O demonstrativo chegou: cada convênio de um depósito junto passa a ter o seu valor. O que ele já tinha cobrado, ou deixado
 * para lá, continua valendo, agora para a falta de cada um.
 */
export function separarDeposito(dados, r, valores, hoje) {
  const lista = r.juntos.map((x, i) => ({ ...chaveDe(x), recebidoEm: ultimaParte(x), totalPago: valores[i], itens: [], motivo: '' }));
  const aberto = prever(dados, r.juntos, lista, hoje).map(({ partes: p }) => p.faltando + p.perdido), { faltando, perdido } = r.partes;
  const dividir = (valor, pesos) => repartir(Math.min(valor, soma(pesos)), pesos);
  const deixou = faltando ? dividir(perdido, aberto) : perdido ? aberto : aberto.map(() => 0), resta = aberto.map((v, i) => v - deixou[i]);
  const acao = (tipo, valores) => ({ acao: tipo, quando: r.registro.eventos.findLast((e) => e.tipo === tipo)?.quando ?? hoje, chaves: r.juntos.map((x, i) => ({ ...chaveDe(x), valor: valores[i] })) });
  const cobrou = r.jaCobrei || (!perdido && r.juntos.some(({ registro: x }) => x.contestadoEm >= r.depositos[0].quando)); // se não faltava mais nada, a cobrança antiga zera: a falta que aparecer agora é nova
  return { lista, acoes: [
    ...(r.juntos.some((x) => x.registro.situacao === 'encerrado') ? [acao('encerrar', deixou)] : []),
    ...(cobrou ? [acao('cobrar', r.cobrado && r.jaCobrei ? resta : dividir(r.jaCobrei, resta))] : []),
  ] };
}
/** Como estes repasses ficam depois de gravar a lista: a conta de sempre, feita antes, com o que o servidor faz. De um depósito junto, mande todos. */
export function prever({ unidades, lancamentos }, repasses, lista, hoje) {
  const meus = new Set(repasses.map((r) => r.chave));
  return montarRepasses({ unidades, lancamentos: lancamentos.filter((l) => meus.has(chaveRepasse({ ...l, competencia: competenciaDe(l.data) }))), repasses: repasses.map((r) => {
    const { somar, pedido, ...parte } = lista.find((x) => chaveRepasse(x) === r.chave) ?? {}, antes = r.registro, recebia = Boolean(antes?.recebidoEm), soma = somar && recebia;
    if (!parte.recebidoEm) return antes;
    return {
      recuperado: 0, ...antes, ...(!recebia && { situacao: 'aberto', contestadoEm: null }), ...(soma ? juntarPartes(antes, parte) : { motivo: '', ...parte }),
      eventos: [...(antes?.eventos ?? []), { quando: parte.recebidoEm, tipo: soma ? 'somar' : 'conferido', valor: somaPaga(parte) }],
    };
  }).filter(Boolean) }, hoje);
}

/** O que provavelmente aconteceu, a partir dos números da conferência. */
export function motivoProvavel(repasse) {
  if (repasse.porTotal) return 'sem_detalhe';
  const comFalta = repasse.itens.filter((i) => i.faltou > 0);
  return comFalta.some((i) => i.qtdPaga < i.qtd - i.qtdDepois) ? 'quantidade' : 'valor';
}

/* ---------- calendário ---------- */

/** O que aconteceu com o dinheiro naquele dia: caiu, atrasou, foi cobrado, era o combinado ou é o último dia para cobrar. */
/** Quanto dinheiro entrou em um dia ("2026-12-10") ou em um mês ("2026-12"): o que caiu e as diferenças pagas depois. */
export const quantoEntrou = (repasses, periodo) => soma(repasses.flatMap((r) => [...r.depositos, ...r.recuperacoes]).filter((x) => x.quando.startsWith(periodo)), (x) => x.valor);

export function pagamentosDoDia(repasses, dia) {
  const saida = [];
  for (const repasse of repasses) {
    const { registro: reg, partes, depositos, faltas, vencimento } = repasse, eventos = reg?.eventos ?? [];
    if (repasse.situacao === 'faltando' && !repasse.cobrado && repasse.limiteContestacao === dia) saida.push({ tipo: 'prazo', repasse, valor: partes.faltando });
    const caiu = depositos.find((x) => x.quando === dia), falta = faltas.find((x) => x.dia === dia)?.resta ?? 0;
    if (caiu) saida.push({ tipo: 'caiu', repasse, valor: caiu.valor, faltou: falta });
    if (vencimento === dia && partes.aReceber > 0) saida.push({ tipo: 'esperado', repasse, valor: partes.aReceber });
    // Não caiu nada até o dia combinado, ou não caiu o que foi atendido depois do último depósito.
    const atrasou = vencimento !== dia ? 0 : partes.atrasado || (caiu ? 0 : falta);
    if (atrasou > 0) saida.push({ tipo: 'atrasou', repasse, valor: atrasou });
    const cobrancas = eventos.filter((e) => e.tipo === 'cobrar'), cobrou = cobrancas.findLast((e) => e.quando === dia);
    const cobrado = cobrou || (!cobrancas.length && reg?.contestadoEm === dia) ? cobrou?.valor ?? (repasse.faltouNoInicio || repasse.previsto) : 0;
    if (cobrado) saida.push({ tipo: 'cobrou', repasse, valor: cobrado });
    const valor = soma(repasse.recuperacoes.filter((e) => e.quando === dia), (e) => e.valor);
    if (valor) saida.push({ tipo: 'recuperou', repasse, valor });
  }
  return saida;
}
/** Para pintar o calendário: quantos atendimentos, se há pagamento e se algo atrasou ou veio menor em cada dia. */
export function marcasDosDias(lancamentos, repasses) {
  const dias = new Map();
  const em = (dia) => { if (!dias.has(dia)) dias.set(dia, { qtd: 0, dinheiro: false }); return dias.get(dia); };
  for (const l of lancamentos) em(l.data).qtd += l.qtd;
  for (const r of repasses) {
    const reg = r.registro;
    const datas = [...r.depositos.map((x) => x.quando), reg?.contestadoEm, r.vencimento, r.limiteContestacao, ...(reg?.eventos ?? []).map((e) => e.quando)];
    for (const dia of new Set(datas)) {
      const houve = dia ? pagamentosDoDia([r], dia) : [];
      if (!houve.length) continue;
      const marca = em(dia);
      marca.dinheiro = true;
      if (houve.some((x) => x.faltou > 0 || (x.tipo === 'atrasou' && r.situacao !== 'atrasado'))) marca.problema = 'faltando';
      else if (houve.some((x) => x.tipo === 'atrasou')) marca.problema ??= 'atrasado';
    }
  }
  return dias;
}

/* ---------- somas para os gráficos ---------- */

export const partesVazias = () => ({ recebido: 0, aReceber: 0, atrasado: 0, faltando: 0, perdido: 0 });

export function somarPartes(repasses) {
  const s = { ...partesVazias(), previsto: 0, qtd: 0, conferido: 0, faltouNoInicio: 0, recuperado: 0, veioAMais: 0 };
  for (const r of repasses) {
    for (const p of ORDEM_PARTES) s[p] += r.partes[p];
    s.previsto += r.previsto;
    s.qtd += r.qtd;
    s.faltouNoInicio += r.faltouNoInicio;
    s.recuperado += r.recuperado;
    s.veioAMais += r.veioAMais;
    if (r.registro?.recebidoEm) s.conferido += r.previsto - r.partes.aReceber;
  }
  return s;
}

/** O que ainda não chegou: o que vai chegar, o que atrasou e o que veio faltando. */
export const faltaChegar = (s) => s.aReceber + s.atrasado + s.faltando;

/** Início: o que já entrou é do período escolhido; o que está em aberto vale sempre, por mais antigo que seja. */
export function somarComAbertos(repasses, periodo) {
  const { aReceber, atrasado, faltando } = somarPartes(repasses);
  return { ...somarPartes(filtrar(repasses, periodo)), aReceber, atrasado, faltando };
}

export function agrupar(repasses, chaveDe) {
  return [...separar(repasses, chaveDe)].map(([chave, lista]) => ({ chave, lista, ...somarPartes(lista) })).sort((a, b) => b.previsto - a.previsto);
}

export function filtrar(repasses, f, ufDoLocal) {
  return repasses.filter((r) =>
    (!f.de || r.competencia >= f.de) && (!f.ate || r.competencia <= f.ate) &&
    (!f.unidadeId || r.unidadeId === f.unidadeId) && (!f.convenioId || r.convenioId === f.convenioId) &&
    (!f.situacao || r.situacao === f.situacao) && (!f.uf || ufDoLocal(r.localId) === f.uf));
}

/** Escala de eixo com números redondos, em centavos. */
export function escala(maximo, passos = 4) {
  if (maximo <= 0) return { topo: 100, marcas: [0] };
  const bruto = maximo / passos;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto);
  const n = Math.ceil(maximo / passo);
  return { topo: n * passo, marcas: Array.from({ length: n + 1 }, (_, i) => i * passo) };
}

/* ---------- cobrança ---------- */

/** Mensagem pronta para o faturamento da unidade. Não inclui dado de paciente. De um depósito junto, mande todos os convênios. */
export function textoCobranca({ repasses, nomes, medico }) {
  if (!repasses.length) return '';
  const unidade = nomes.unidade(repasses[0].unidadeId);
  const pagamentos = porDeposito(repasses), faltas = pagamentos.filter((r) => r.situacao === 'faltando'), atrasos = pagamentos.filter((r) => r.situacao === 'atrasado');
  const abertura = faltas.length ? 'encontrei diferenças. Pode verificar, por favor?'
    : atrasos.length === 1 ? 'não localizei este pagamento, que já passou do prazo:' : 'não localizei estes pagamentos, que já passaram do prazo:';
  const linhas = ['Olá, tudo bem?', '', `Conferi meus repasses (${unidade}) e ${abertura}`];

  for (const r of faltas) {
    const junto = r.juntos.length > 1, vezes = r.depositos.length;
    linhas.push('', `${juntar(r.juntos.map((x) => nomes.convenio(x.convenioId)))}, ${mesLongo(r.competencia)} (${nomes.local(r.localId)})`);
    linhas.push(`Esperado: ${real(r.previsto - r.partes.aReceber)}. Recebido: ${real(r.pago + r.recuperado)}${!junto ? '' : vezes > 1 ? `, em ${vezes} depósitos` : ', em um depósito só'}. Falta: ${real(r.partes.faltando)}.`);
    // Sem o demonstrativo, a parte de cada convênio é só uma estimativa do app: não vai na mensagem.
    if (junto) linhas.push('Pode me dizer quanto foi de cada convênio?');
    else for (const i of r.itens) {
      const nome = nomes.procedimento(i.procedimentoId), fiz = i.qtd - i.qtdDepois, aMais = Math.max(0, (i.pago ?? 0) - i.previsto);
      if (!i.faltou && !aMais) continue;
      // Quando o preço mudou no meio do mês não existe um "combinado" só: valem os totais.
      linhas.push((i.faltou ? i.qtdPaga < fiz : i.qtdPaga > fiz)
        ? `- ${nome}: fiz ${fiz}, pagaram ${i.qtdPaga} (${real(i.faltou || aMais)} a ${i.faltou ? 'menos' : 'mais'})`
        : `- ${nome}: ${contar(fiz, 'feito', 'feitos')}, esperado ${real(i.previsto - i.previstoDepois)}, veio ${real(i.pago)}`);
    }
    if (r.recuperado > 0) linhas.push(`Vocês já acertaram ${real(r.recuperado)} dessa diferença.`);
    if (r.partes.perdido > 0) linhas.push(`Os outros ${real(r.partes.perdido)} eu não estou mais cobrando.`);
    if (r.registro.motivo === 'glosa') linhas.push('O demonstrativo indica glosa. Pode me enviar a justificativa?');
  }
  if (atrasos.length) {
    if (faltas.length) linhas.push('', `Também não localizei ${atrasos.length === 1 ? 'este pagamento, que já passou' : 'estes pagamentos, que já passaram'} do prazo:`);
    for (const r of atrasos) linhas.push(`- ${nomes.convenio(r.convenioId)}, ${mesLongo(r.competencia)} (${nomes.local(r.localId)}): ${real(r.previsto)}, previsto para ${dataLonga(r.vencimento)}`);
  }
  const total = repasses.reduce((s, r) => s + r.partes.faltando + r.partes.atrasado, 0);
  linhas.push('', `Total em aberto: ${real(total)}.`, '', 'Pode me enviar o demonstrativo desses valores e a previsão de acerto?', '', 'Obrigado(a),', medico);
  return linhas.join('\n');
}

export const TURNOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
/** Planilha do que foi anotado, com nomes e valores que se leem. */
export const COLUNAS_ANOTACOES = ['Data', 'Unidade', 'Local', 'Convênio', 'Procedimento', 'Tipo', 'Quantidade', 'Valor unitário (R$)', 'Total (R$)', 'Turno', 'Guias', 'Observação'];
export const linhaDaAnotacao = (l, nomes, procedimentos) => [
  dataLonga(l.data), nomes.unidade(l.unidadeId), nomes.local(l.localId), nomes.convenio(l.convenioId), nomes.procedimento(l.procedimentoId), TIPOS[procedimentos.get(l.procedimentoId)?.tipo]?.nome,
  l.qtd, dinheiroParaCampo(l.valorUnit), dinheiroParaCampo(l.qtd * l.valorUnit), TURNOS[l.turno] ?? '', l.referencia, l.observacao,
];

/** Planilha dos pagamentos. Em cada linha, recebido + vai chegar + falta + desisti dá o esperado, mais o que veio a mais. */
export const COLUNAS_PAGAMENTOS = ['Mês', 'Unidade', 'Local', 'Convênio', 'Atendimentos', 'Esperado (R$)', 'Recebido (R$)', 'Vai chegar (R$)', 'Falta (R$)', 'Desisti (R$)', 'Situação', 'Previsão'];
export const linhaDoPagamento = (r, nomes) => [
  mesLongo(r.competencia), nomes.unidade(r.unidadeId), nomes.local(r.localId), nomes.convenio(r.convenioId), r.qtd,
  ...[r.previsto, r.partes.recebido, r.partes.aReceber, r.partes.faltando + r.partes.atrasado, r.partes.perdido].map(dinheiroParaCampo),
  `${PARTES[r.situacao].nome}${caiuJunto(r) ? ', com o depósito dividido por estimativa' : ''}`, dataLonga(r.vencimento),
];

/** CSV que o Excel em português abre direto (ponto e vírgula, vírgula decimal, BOM). */
export function gerarCSV(cabecalho, linhas) {
  const celula = (v) => {
    let t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; // evita que o Excel execute texto como fórmula
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
}
