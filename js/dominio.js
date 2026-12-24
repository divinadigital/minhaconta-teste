// Regras de cálculo do MinhaConta.
// Funções puras: não acessam rede, banco nem tela. Rodam no navegador e nos testes.
// Todo dinheiro é inteiro em centavos. Datas são texto AAAA-MM-DD; competência é AAAA-MM.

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

/** Porcentagens inteiras que somam exatamente 100 (maior resto). */
export function fatiasInteiras(valores) {
  const total = valores.reduce((s, v) => s + v, 0);
  if (!total) return valores.map(() => 0);
  const exatas = valores.map((v) => (v / total) * 100);
  const inteiras = exatas.map(Math.floor);
  const ordem = exatas.map((e, i) => [e - inteiras[i], i]).sort((a, b) => b[0] - a[0]);
  const sobra = 100 - inteiras.reduce((s, v) => s + v, 0);
  for (const [, i] of ordem.slice(0, sobra)) inteiras[i] += 1;
  return inteiras;
}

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

/** "1.234,56", "1234,5", "R$ 90" ou "90.50" viram centavos. Texto inválido vira null. */
export function lerDinheiro(texto) {
  let t = String(texto ?? '').replace(/[R$\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
export const dinheiroParaCampo = (centavos) =>
  centavos == null ? '' : (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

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

/* ---------- repasses ---------- */

export const chaveRepasse = (x) => [x.unidadeId, x.localId, x.convenioId, x.competencia].join('_');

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
 */
export function montarRepasses(dados, hoje = hojeISO()) {
  const unidades = new Map(dados.unidades.map((u) => [u.id, u]));
  const mapa = new Map();
  const abrir = (x) => {
    const chave = chaveRepasse(x);
    if (!mapa.has(chave)) {
      mapa.set(chave, { chave, unidadeId: x.unidadeId, localId: x.localId, convenioId: x.convenioId, competencia: x.competencia, itens: new Map(), registro: null });
    }
    return mapa.get(chave);
  };

  for (const l of dados.lancamentos) {
    const r = abrir({ ...l, competencia: competenciaDe(l.data) });
    const item = r.itens.get(l.procedimentoId) ?? { procedimentoId: l.procedimentoId, qtd: 0, previsto: 0 };
    item.qtd += l.qtd;
    item.previsto += l.qtd * l.valorUnit;
    r.itens.set(l.procedimentoId, item);
  }
  for (const reg of dados.repasses) abrir(reg).registro = reg;

  return [...mapa.values()].map((r) => fecharRepasse(r, unidades.get(r.unidadeId), hoje));
}

function fecharRepasse(r, unidade, hoje) {
  const reg = r.registro;
  const recebeu = Boolean(reg?.recebidoEm);
  const porTotal = recebeu && reg.totalPago != null;
  const pagos = new Map((reg?.itens ?? []).map((i) => [i.procedimentoId, i]));
  for (const id of pagos.keys()) if (!r.itens.has(id)) r.itens.set(id, { procedimentoId: id, qtd: 0, previsto: 0 });

  const itens = [...r.itens.values()].map((i) => {
    const p = pagos.get(i.procedimentoId);
    const qtdPaga = recebeu && !porTotal ? p?.qtdPaga ?? 0 : null;
    const pago = recebeu && !porTotal ? p?.valorPago ?? 0 : null;
    return { ...i, valorUnit: i.qtd ? Math.round(i.previsto / i.qtd) : 0, qtdPaga, pago, faltou: pago == null ? 0 : Math.max(0, i.previsto - pago) };
  });

  const qtd = itens.reduce((s, i) => s + i.qtd, 0);
  const previsto = itens.reduce((s, i) => s + i.previsto, 0);
  const pago = !recebeu ? 0 : porTotal ? reg.totalPago : itens.reduce((s, i) => s + i.pago, 0);
  const faltouNoInicio = !recebeu ? 0 : porTotal ? Math.max(0, previsto - pago) : itens.reduce((s, i) => s + i.faltou, 0);
  const recuperado = Math.min(reg?.recuperado ?? 0, faltouNoInicio);
  const emAberto = faltouNoInicio - recuperado;
  const encerrado = reg?.situacao === 'encerrado';
  const vencimento = somarDias(ultimoDia(r.competencia), prazoDias(unidade, r.convenioId));
  const nadaAReceber = !recebeu && previsto === 0; // só retornos gratuitos, por exemplo
  const venceu = !recebeu && previsto > 0 && hoje > vencimento;

  const partes = {
    recebido: pago + recuperado,
    aReceber: !recebeu && !venceu ? previsto : 0,
    atrasado: venceu ? previsto : 0,
    faltando: recebeu && !encerrado ? emAberto : 0,
    perdido: recebeu && encerrado ? emAberto : 0,
  };
  const situacao = nadaAReceber ? 'recebido' : !recebeu ? (venceu ? 'atrasado' : 'aReceber') : partes.faltando > 0 ? 'faltando' : partes.perdido > 0 ? 'perdido' : 'recebido';
  const limiteContestacao = recebeu && unidade?.prazoContestacaoDias ? somarDias(reg.recebidoEm, unidade.prazoContestacaoDias) : null;

  return {
    ...r, itens, qtd, previsto, pago, porTotal, recuperado, faltouNoInicio, vencimento, partes, situacao, limiteContestacao,
    veioAMais: recebeu ? Math.max(0, pago + faltouNoInicio - previsto) : 0,
    cobrado: Boolean(reg?.contestadoEm),
    diasAtraso: venceu ? diasEntre(vencimento, hoje) : 0,
  };
}

/** O que provavelmente aconteceu, a partir dos números da conferência. */
export function motivoProvavel(repasse) {
  if (repasse.porTotal) return 'sem_detalhe';
  const comFalta = repasse.itens.filter((i) => i.faltou > 0);
  return comFalta.some((i) => i.qtdPaga < i.qtd) ? 'quantidade' : 'valor';
}

/* ---------- calendário ---------- */

/** O que aconteceu com o dinheiro naquele dia: caiu, foi cobrado, era o combinado ou é o último dia para cobrar. */
export function pagamentosDoDia(repasses, dia) {
  const saida = [];
  for (const repasse of repasses) {
    const reg = repasse.registro;
    if (repasse.situacao === 'faltando' && !repasse.cobrado && repasse.limiteContestacao === dia) saida.push({ tipo: 'prazo', repasse });
    if (reg?.recebidoEm === dia) saida.push({ tipo: 'caiu', repasse });
    if (!reg?.recebidoEm && repasse.previsto > 0 && repasse.vencimento === dia) saida.push({ tipo: 'esperado', repasse });
    if (reg?.contestadoEm === dia) saida.push({ tipo: 'cobrou', repasse });
    const valor = (reg?.eventos ?? []).filter((e) => e.tipo === 'recuperar' && e.quando === dia).reduce((s, e) => s + e.valor, 0);
    if (valor) saida.push({ tipo: 'recuperou', repasse, valor });
  }
  return saida;
}
/** Para pintar o calendário: quantos atendimentos e se há pagamento em cada dia. */
export function marcasDosDias(lancamentos, repasses) {
  const dias = new Map();
  const em = (dia) => { if (!dias.has(dia)) dias.set(dia, { qtd: 0, dinheiro: false }); return dias.get(dia); };
  for (const l of lancamentos) em(l.data).qtd += l.qtd;
  for (const r of repasses) {
    const reg = r.registro;
    const datas = [reg?.recebidoEm, reg?.contestadoEm, r.vencimento, r.limiteContestacao, ...(reg?.eventos ?? []).map((e) => e.quando)];
    for (const dia of new Set(datas)) if (dia && pagamentosDoDia([r], dia).length) em(dia).dinheiro = true;
  }
  return dias;
}

/* ---------- somas para os gráficos ---------- */

export const partesVazias = () => ({ recebido: 0, aReceber: 0, atrasado: 0, faltando: 0, perdido: 0 });

export function somarPartes(repasses) {
  const s = { ...partesVazias(), previsto: 0, qtd: 0, conferido: 0, faltouNoInicio: 0, recuperado: 0 };
  for (const r of repasses) {
    for (const p of ORDEM_PARTES) s[p] += r.partes[p];
    s.previsto += r.previsto;
    s.qtd += r.qtd;
    s.faltouNoInicio += r.faltouNoInicio;
    s.recuperado += r.recuperado;
    if (r.registro?.recebidoEm) s.conferido += r.previsto;
  }
  return s;
}

export function agrupar(repasses, chaveDe) {
  const grupos = new Map();
  for (const r of repasses) {
    const k = chaveDe(r);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(r);
  }
  return [...grupos].map(([chave, lista]) => ({ chave, lista, ...somarPartes(lista) })).sort((a, b) => b.previsto - a.previsto);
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

/** Mensagem pronta para o faturamento da unidade. Não inclui dado de paciente. */
export function textoCobranca({ repasses, nomes, medico }) {
  if (!repasses.length) return '';
  const unidade = nomes.unidade(repasses[0].unidadeId);
  const faltas = repasses.filter((r) => r.situacao === 'faltando');
  const atrasos = repasses.filter((r) => r.situacao === 'atrasado');
  const linhas = ['Olá, tudo bem?', '', `Conferi meus repasses (${unidade}) e encontrei diferenças. Pode verificar, por favor?`];

  for (const r of faltas) {
    linhas.push('', `${nomes.convenio(r.convenioId)}, ${mesLongo(r.competencia)} (${nomes.local(r.localId)})`);
    linhas.push(`Esperado: ${real(r.previsto)}. Recebido: ${real(r.pago + r.recuperado)}. Falta: ${real(r.partes.faltando)}.`);
    for (const i of r.itens.filter((x) => x.faltou > 0)) {
      const nome = nomes.procedimento(i.procedimentoId);
      linhas.push(i.qtdPaga < i.qtd
        ? `- ${nome}: fiz ${i.qtd}, pagaram ${i.qtdPaga} (${real(i.faltou)} a menos)`
        : `- ${nome}: combinado ${real(i.valorUnit)} cada, veio ${real(Math.round(i.pago / (i.qtdPaga || 1)))}`);
    }
  }
  if (atrasos.length) {
    linhas.push('', 'Também não localizei estes pagamentos, que já passaram do prazo:');
    for (const r of atrasos) linhas.push(`- ${nomes.convenio(r.convenioId)}, ${mesLongo(r.competencia)} (${nomes.local(r.localId)}): ${real(r.previsto)}, previsto para ${dataLonga(r.vencimento)}`);
  }
  const total = repasses.reduce((s, r) => s + r.partes.faltando + r.partes.atrasado, 0);
  linhas.push('', `Total em aberto: ${real(total)}.`, '', 'Pode me enviar o demonstrativo desses valores e a previsão de acerto?', '', 'Obrigado(a),', medico);
  return linhas.join('\n');
}

/** CSV que o Excel em português abre direto (ponto e vírgula, vírgula decimal, BOM). */
export function gerarCSV(cabecalho, linhas) {
  const celula = (v) => {
    let t = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; // evita que o Excel execute texto como fórmula
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
}
