// Regras da assinatura: teste, mês pago, troca de plano, cancelamento, devolução e indicação.
// O app, os dois servidores e os testes usam estas mesmas contas. Quem fala com a empresa de pagamento é servidor/cobranca.js.
import { dataLonga, diasEntre, real, somarDias, somarMeses, ultimoDia } from './dominio.js';
import { DIAS_DE_AVISO, DIAS_DE_TESTE, DIAS_PARA_ACERTAR, DIAS_PARA_DESISTIR, MEIOS, MESES_ENTRE_DEVOLUCOES, MESES_POR_INDICACAO, plano, PLANOS } from './planos.js';
import { recusar } from './regras.js';

const maior = (a, b) => (!b || (a && a > b) ? a : b);
/** O mesmo dia do mês, n meses depois. Dia 31 vira o último dia nos meses curtos e volta a ser 31 nos outros. */
export function mesmoDia(iso, n, dia = Number(iso.slice(8))) {
  const fim = ultimoDia(somarMeses(iso.slice(0, 7), n));
  return Number(fim.slice(8)) <= dia ? fim : `${fim.slice(0, 8)}${String(dia).padStart(2, '0')}`;
}

/** O que fica guardado de cada conta. O resto se calcula em verAssinatura. */
export const novaAssinatura = (hoje) => ({
  testeAte: somarDias(hoje, DIAS_DE_TESTE - 1), // último dia grátis
  plano: null, valor: null, meio: null,
  proximo: null, // outro plano, que entra mais adiante
  trocaEm: null, // o "proximo" já está pago: dia em que ele entra
  subiuSemPagar: null, // plano maior que a pessoa usou e deixou antes de pagar por ele
  desde: null, // dia em que a pessoa confirmou; sem isto, o plano é só uma preferência
  comeca: null, // primeiro dia do primeiro mês desta assinatura: o seguinte ao teste, ou o dia em que confirmou
  contaDe: null, // voltou logo depois de usar a folga: o primeiro mês conta deste dia, para incluir os dias que usou sem pagar
  dia: null, // dia do mês em que a cobrança cai
  pagoAte: null,
  cancelada: null,
  devolucao: null, // { em, valor, feita }
  desistiu: null, // último dia em que pediu o dinheiro de volta pelo app
  meses: 0, // meses grátis de indicação que ainda não foram usados
  convidado: false, // entrou pelo link de um colega
  pagamentos: [], // { id, desde, plano, valor, vence, situacao, pagoEm, meio, pagar, recibo, contrato, de }
});

const preco = (id) => plano(id).centavos;
const porVencimento = (x, y) => (x.vence < y.vence ? -1 : x.vence > y.vence ? 1 : 0);
const pagosDoContrato = (a) => a.pagamentos.filter((p) => p.desde === a.desde && p.situacao === 'pago');
const primeiroPago = (a) => pagosDoContrato(a).map((p) => p.pagoEm).sort()[0];
const porPagar = (p) => p.situacao === 'aberto' || p.situacao === 'recusado';
const abertasDoContrato = (a) => a.pagamentos.filter((p) => p.desde === a.desde && porPagar(p)).sort(porVencimento);
/** Tira as cobranças que ninguém mais precisa pagar: todas, ou só as que vencem até um dia. */
const semAbertas = (a, ate = '9999') => { a.pagamentos = a.pagamentos.filter((p) => !porPagar(p) || p.vence > ate); };
/** Cobrança aberta que cai no meio de um mês já pago: sobrou, e ninguém precisa pagar. A que vence só uns dias antes do fim dele é a próxima. */
export const sobrou = (a, p) => porPagar(p) && a.pagoAte !== null && diasEntre(p.vence, a.pagoAte) >= DIAS_PARA_ACERTAR;
/**
 * Os meses desta assinatura que já estão garantidos, pagos ou grátis, em ordem. O primeiro começa com a assinatura, e cada um
 * dos outros quando o anterior acaba. O vencimento da cobrança não conta: quem paga duas vezes o mesmo mês ganha o seguinte, e
 * quem paga primeiro a do mês que vem não ganha o do meio. Quem só paga depois de tudo já ter parado começa no dia em que pagou.
 * Para saber se já tinha parado, vale a ordem em que o dinheiro entrou. Depois, o primeiro mês fica com a cobrança que vence primeiro.
 * "de" só vem guardado na cobrança de quem voltou logo depois da folga.
 */
export function mesesDe(a) {
  const lista = a.pagamentos.filter((p) => p.desde === a.desde && (p.situacao === 'pago' || p.situacao === 'gratis')).sort(porVencimento);
  let livre = lista.find((p) => p.de)?.de ?? a.comeca, { dia } = a;
  const meses = lista.map((p) => p.pagoEm).sort().map((pagoEm) => {
    const de = diasEntre(livre, pagoEm) <= 2 * DIAS_PARA_ACERTAR ? livre : pagoEm;
    if (mesmoDia(de, 0, dia) !== de) dia = Number(de.slice(8)); // começou em outro dia do mês: a cobrança acompanha
    livre = mesmoDia(de, 1, dia);
    return { de, ate: somarDias(livre, -1), dia };
  });
  return lista.map((p, i) => ({ ...p, ...meses[i] }));
}
/** Os meses pagos de hoje em diante, em ordem. O primeiro é o que cobre hoje. */
function pagosDaqui(a, hoje) {
  const todos = mesesDe(a).filter((m) => m.situacao === 'pago');
  return todos.slice(Math.max(todos.findLastIndex((m) => m.de <= hoje), 0));
}
/** Dia em que começa o primeiro mês já pago pelo plano menor, depois do último pago pelo maior. Sem nenhum, a troca espera a próxima cobrança. */
function quandoDesce(a, menor, hoje) {
  const pagos = pagosDaqui(a, hoje);
  return pagos[pagos.findLastIndex((m) => preco(m.plano) > preco(menor)) + 1]?.de ?? null;
}
/** Entrou ou saiu um mês: refaz até quando está pago, o dia da cobrança e quando o plano menor começa. */
function recontar(a, hoje) {
  const ultimo = mesesDe(a).at(-1);
  if (ultimo) Object.assign(a, { pagoAte: ultimo.ate, dia: ultimo.dia });
  if (a.proximo && preco(a.proximo) < preco(a.plano)) a.trocaEm = quandoDesce(a, a.proximo, hoje);
}

/** O plano de hoje e o que vem depois. Quem pagou adiantado o mês do plano menor só passa para ele quando esse mês começa. */
function planosDe(a, hoje) {
  const agora = a.trocaEm && hoje >= a.trocaEm ? { plano: a.proximo, valor: preco(a.proximo), proximo: null, trocaEm: null }
    : { plano: a.plano, valor: a.valor, proximo: a.proximo, trocaEm: a.trocaEm };
  // O boleto antigo do plano maior caiu depois de a pessoa escolher o menor: o mês que ele pagou é do maior.
  const mes = mesesDe(a).findLast((m) => m.de <= hoje);
  if (!(mes?.ate >= hoje) || preco(mes.plano) <= preco(agora.plano)) return agora;
  const depois = agora.proximo ?? agora.plano;
  return { plano: mes.plano, valor: preco(mes.plano), proximo: depois, trocaEm: quandoDesce(a, depois, hoje) };
}
/** Deixa guardada a troca de plano que já chegou. */
const virar = (a, hoje) => Object.assign(a, planosDe(a, hoje));

/**
 * Como a assinatura está hoje. fase:
 * livre (cobrança desligada), teste (sem plano), marcada (escolheu e o teste ainda corre), ativa (mês pago),
 * atrasada (não pagou, mas ainda usa), terminando (cancelou e ainda usa) ou parada (só vê e baixa).
 */
export function verAssinatura(a, hoje) {
  const fim = maior(a.testeAte, a.pagoAte); // último dia já garantido
  const vale = Boolean(a.desde && !a.cancelada);
  const livre = a.cobranca === 'desligada';
  const usaAte = livre ? null : vale ? somarDias(fim, DIAS_PARA_ACERTAR) : fim;
  const fase = livre ? 'livre' : hoje > usaAte ? 'parada' : a.cancelada ? 'terminando' : !a.desde ? 'teste'
    : hoje > fim ? 'atrasada' : a.pagoAte ? 'ativa' : 'marcada';
  const agora = planosDe(a, hoje), proximo = vale || agora.trocaEm ? agora.proximo : null;
  const aberto = (vale && abertasDoContrato(a).find((p) => !sobrou(a, p))) || null, pagos = pagosDoContrato(a);
  const proxima = vale ? { quando: fim >= hoje ? somarDias(fim, 1) : maior(a.desde, somarDias(fim, 1)), plano: proximo ?? agora.plano, valor: proximo ? preco(proximo) : agora.valor } : null;
  // O cartão só fica guardado depois de um pagamento com ele, e só na assinatura em que foi usado.
  const faltaCartao = Boolean(aberto) && a.meio === 'cartao' && !pagos.some((p) => p.meio === 'cartao' && p.contrato === aberto.contrato);
  const pagarAMao = Boolean(aberto) && (a.meio !== 'cartao' || faltaCartao || aberto.situacao === 'recusado');
  // Desistir com o dinheiro de volta: pelo app, uma vez a cada 12 meses. Depois disso, o mesmo prazo vale pelo atendimento.
  const primeiro = primeiroPago(a), prazo = primeiro && !a.devolucao && somarDias(primeiro, DIAS_PARA_DESISTIR);
  const devolver = prazo && hoje <= prazo ? prazo : null, porEscrito = Boolean(a.desistiu && hoje < mesmoDia(a.desistiu, MESES_ENTRE_DEVOLUCOES));
  return {
    fase, fim, usaAte, podeAnotar: usaAte === null || hoje <= usaAte,
    plano: agora.plano, proximo, trocaEm: agora.trocaEm, subiuSemPagar: a.subiuSemPagar,
    aberto, proxima,
    vence: aberto?.vence ?? proxima?.quando ?? null, // o dia da próxima cobrança, para mostrar: se ela já existe, vale a data dela
    faltaCartao, pagarAMao,
    lembrar: fase === 'ativa' && pagarAMao && diasEntre(hoje, aberto.vence) <= DIAS_DE_AVISO,
    devolverAte: porEscrito ? null : devolver, devolverPorEscrito: porEscrito ? devolver : null,
    devolver: pagos.reduce((s, p) => s + p.valor, 0),
    combinado: { dia: a.dia, contaDe: a.contaDe, troca: pagos.length > 0, porEscrito, desistirAte: devolver }, // o que "condicoes" precisa saber
  };
}

/** O que o plano deixa fazer. Nos dias de teste e com a cobrança desligada, tudo. "limita" é o plano que segura os lugares. */
export function limites(a, hoje) {
  const v = verAssinatura(a, hoje), tudo = v.fase === 'livre' || !a.desde;
  // Quem cancelou antes de pagar volta a ser só alguém no teste. Com troca marcada, vale o limite menor.
  const semLimite = tudo || (a.cancelada && !a.pagoAte && hoje <= a.testeAte);
  const [limita] = semLimite ? [] : [v.plano, v.proximo].map(plano).filter((p) => p?.unidades != null).sort((x, y) => x.unidades - y.unidades);
  return { unidades: limita?.unidades ?? null, limita: limita?.id ?? null, recursos: !tudo && hoje > a.testeAte ? plano(v.plano).recursos : PLANOS.at(-1).recursos };
}
export const tem = (a, recurso, hoje) => limites(a, hoje).recursos.includes(recurso);

/** Os dias que a cartela da tela mostra: o teste, o mês pago de agora ou a semana para acertar. */
export function diasDaCartela(a, hoje) {
  const { fase, fim, usaAte } = verAssinatura(a, hoje);
  if (fase === 'livre') return [];
  let de = somarDias(a.testeAte, 1 - DIAS_DE_TESTE), ate = a.testeAte;
  if (fase === 'atrasada') [de, ate] = [somarDias(fim, 1), usaAte];
  else if (a.pagoAte && hoje > a.testeAte) {
    [de, ate] = [mesmoDia(somarDias(a.pagoAte, 1), -1, a.dia), a.pagoAte];
    while (de > hoje) [de, ate] = [mesmoDia(de, -1, a.dia), somarDias(de, -1)]; // há outro mês pago depois deste
  }
  return Array.from({ length: diasEntre(de, ate) + 1 }, (_, i) => somarDias(de, i));
}

/** Recusa anotação de um dia que a assinatura não cobre. O que foi anotado sem internet em um dia coberto sempre entra. */
export function conferirAnotacao(a, datas, hoje) {
  const { usaAte } = verAssinatura(a, hoje);
  if (usaAte === null || datas.every((x) => typeof x !== 'string' || x <= usaAte)) return;
  recusar(a.desde ? 'Sua assinatura não está em dia. Abra Assinatura para voltar a anotar.' : 'Seu teste acabou. Escolha um plano em Assinatura para voltar a anotar.', 402);
}
/** ligados: quantos lugares já estão ligados. Confira antes de ligar mais um. */
export function conferirLugar(a, ligados, hoje) {
  const { unidades, limita } = limites(a, hoje);
  if (unidades != null && ligados >= unidades) recusar(`O plano ${plano(limita).nome} vai até ${unidades} lugares ligados. Para ter mais, mude de plano em Assinatura.`, 402);
}

/* ---------- o que muda a assinatura ---------- */

/** Confirma um plano, ou troca o que já vale. */
export function escolher(a, { plano: id, meio }, hoje, ligados = 0) {
  const novo = plano(id) ?? recusar('Escolha um plano da lista.');
  if (novo.fechado) recusar(`O plano ${novo.nome} ainda não abriu.`, 409);
  if (a.cobranca === 'desligada') return Object.assign(a, { plano: id, valor: novo.centavos }); // é só uma preferência
  if (novo.unidades != null && ligados > novo.unidades) recusar(`O ${novo.nome} vai até ${novo.unidades} lugares, e você tem ${ligados} ligados. Desligue os outros em Onde eu atendo, ou fique com o Completo.`, 409);
  if (typeof meio !== 'string' || !Object.hasOwn(MEIOS, meio)) recusar('Escolha como quer pagar.');
  if (a.devolucao && !a.devolucao.feita) recusar('Sua devolução ainda está em andamento. Quando ela terminar, você pode assinar de novo.', 409);
  const v = verAssinatura(a, hoje);
  if (v.proxima && id === v.proxima.plano && meio === a.meio) recusar(`${v.proximo ? `O ${novo.nome} já está marcado para a próxima cobrança` : `Você já está no ${novo.nome}`}.`, 409);
  // Já pagou o mês do plano menor e quer desfazer a troca. Vale uma vez: na outra, o maior espera ser pago.
  const desfaz = v.trocaEm && novo.centavos > preco(v.proximo);
  if (desfaz && a.subiuSemPagar) recusar(`Você já pagou o ${plano(v.proximo).nome} a partir de ${dataLonga(v.trocaEm)}. Nesse dia, dá para pedir o ${novo.nome} de novo, e ele começa quando a cobrança dele for paga.`, 409);

  // Daqui para baixo nada mais é recusado.
  virar(a, hoje);
  if (!v.proxima) {
    semAbertas(a);
    if (!(a.pagoAte >= hoje)) recomecar(a, hoje, v.fim);
    a.cancelada = null; // com mês pago pela frente, volta a mesma assinatura
  }
  a.meio = meio;
  trocarPlano(a, novo, hoje);
  if (desfaz) a.subiuSemPagar = novo.id;
  const { proxima } = verAssinatura(a, hoje);
  for (const p of abertasDoContrato(a)) Object.assign(p, { plano: proxima.plano, valor: proxima.valor, ...(p.meio !== meio && { meio, situacao: 'aberto' }) });
  return a;
}
/**
 * Assinatura nova: o mês conta de hoje. Quem acabou de usar a folga e voltou paga também pelos dias dela que usou, e só por eles,
 * para a folga não virar semana grátis. Voltar no mesmo dia ou no seguinte é como ter pago atrasado: segue do vencimento que ficou sem pagar.
 * Os dias em que o app já estava parado não contam: quem nunca pagou nem estava no teste não usou nenhum.
 */
function recomecar(a, hoje, fim) {
  const abriu = maior(a.desde, somarDias(fim, 1)), devia = a.desde && !a.devolucao ? a.contaDe ?? abriu : null;
  const logo = devia && a.cancelada >= devia && diasEntre(devia, hoje) <= 2 * DIAS_PARA_ACERTAR;
  const [ultimo] = [a.cancelada, somarDias(hoje, -1), somarDias(fim, DIAS_PARA_ACERTAR)].sort(); // o último dia em que usou sem pagar
  const usados = logo ? diasEntre(a.contaDe ?? a.desde, a.desde) + Math.max(diasEntre(abriu, ultimo) + 1, 0) : 0; // os que já devia e os de agora
  const conta = usados > 0 ? somarDias(hoje, -usados) : null, segue = logo && (conta ?? hoje) === devia;
  const comeca = fim >= hoje ? somarDias(fim, 1) : hoje;
  Object.assign(a, {
    desde: hoje, comeca, contaDe: conta, dia: segue ? a.dia : Number((conta ?? comeca).slice(8)),
    plano: null, valor: null, proximo: null, trocaEm: null, devolucao: null,
  });
}
const maiorPago = (a, hoje) => pagosDaqui(a, hoje).reduce((m, p) => (m && preco(m) >= preco(p.plano) ? m : p.plano), null);
/** Está em um plano maior do que pagou e vai sair dele. Fica anotado, para a próxima subida só entrar paga. Devolve o plano que foi pago. */
function deixarSubida(a, hoje) {
  const pago = maiorPago(a, hoje);
  if (!pago || preco(pago) >= preco(a.plano)) return a.plano;
  a.subiuSemPagar = a.plano;
  return pago;
}
/** Subir vale na hora. Descer espera acabar o que já foi pago pelo plano maior; quem subiu e não chegou a pagar volta na hora. */
function trocarPlano(a, novo, hoje) {
  if (a.plano && novo.centavos < preco(a.plano)) {
    const pago = deixarSubida(a, hoje);
    if (pago !== a.plano) Object.assign(a, { plano: pago, valor: preco(pago) });
  }
  const desce = a.plano && novo.centavos < preco(a.plano), sobe = a.plano && novo.centavos > preco(a.plano);
  if (desce && a.pagoAte >= hoje) Object.assign(a, { proximo: novo.id, trocaEm: quandoDesce(a, novo.id, hoje) });
  else if (sobe && a.subiuSemPagar) Object.assign(a, { proximo: novo.id, trocaEm: null });
  else Object.assign(a, { ...(novo.id !== a.plano && { plano: novo.id, valor: novo.centavos }), proximo: null, trocaEm: null });
}
/** Como ficaria se a pessoa confirmasse, com as mesmas regras e sem mudar nada. */
export const prever = (a, pedido, hoje, ligados) => verAssinatura(escolher(structuredClone(a), pedido, hoje, ligados), hoje);

/** Guarda uma cobrança, ou atualiza a que já existe com o mesmo código. */
export function anotarCobranca(a, c) {
  const p = a.pagamentos.find((x) => x.id === c.id);
  if (p) return Object.assign(p, c);
  const nova = { desde: a.desde, plano: a.proximo ?? a.plano, valor: a.valor, vence: null, situacao: 'aberto', pagoEm: null, meio: a.meio, pagar: '', recibo: '', ...c };
  a.pagamentos.push(nova);
  return nova;
}

/** O dinheiro entrou: mais um mês garantido. */
export function registrarPagamento(a, { id, pagoEm, ...resto }) {
  const semConfirmar = !a.desde;
  if (semConfirmar) recomecar(a, pagoEm, a.testeAte);
  const p = anotarCobranca(a, { id, ...resto });
  if (p.situacao === 'pago' || p.situacao === 'devolvido') return; // aviso repetido ou fora de ordem
  Object.assign(p, { situacao: 'pago', pagoEm, plano: PLANOS.find((x) => x.centavos === p.valor)?.id ?? p.plano ?? PLANOS.findLast((x) => !x.fechado).id }); // o que foi pago diz qual é o plano do mês
  // Pagou pelo e-mail da empresa uma assinatura que o app não chegou a confirmar: o mês vale, e nada se renova sozinho.
  if (semConfirmar) Object.assign(a, { plano: p.plano, valor: p.valor, meio: p.meio, cancelada: pagoEm });
  if (p.desde !== a.desde) return; // pagamento de uma assinatura que já terminou: fica no histórico
  // Se demorou demais a pagar, o mês conta do vencimento novo, e não de um que já ficou longe.
  if (a.contaDe && diasEntre(a.contaDe, pagoEm) <= 2 * DIAS_PARA_ACERTAR) p.de = a.contaDe;
  a.contaDe = null;
  if (a.subiuSemPagar && preco(p.plano) >= preco(a.subiuSemPagar)) a.subiuSemPagar = null;
  // O plano maior entra assim que é pago. O menor, no dia em que o mês dele começa.
  if (a.proximo && preco(a.proximo) > preco(a.plano) && preco(p.plano) >= preco(a.proximo)) Object.assign(a, { plano: a.proximo, valor: preco(a.proximo), proximo: null });
  recontar(a, pagoEm);
  // Já usou o maior sem pagar uma vez, e quem caiu foi um boleto antigo do menor: vale o que ele pagou, e o maior espera a cobrança dele.
  const pago = maiorPago(a, pagoEm);
  if (!a.proximo && a.subiuSemPagar && preco(pago) < preco(a.plano)) Object.assign(a, { plano: pago, valor: preco(pago), proximo: a.plano });
  virar(a, pagoEm);
}

/** Usa os meses de indicação que estão guardados. Só com o mês em dia: cada um entra no lugar da próxima cobrança. Devolve quantos usou. */
export function usarMeses(a, hoje) {
  if (!a.meses || verAssinatura(a, hoje).fase !== 'ativa') return 0;
  const n = a.meses;
  for (; a.meses; a.meses--) {
    const vence = somarDias(a.pagoAte, 1);
    semAbertas(a, vence); // a cobrança do mês que ficou grátis
    anotarCobranca(a, { id: `gratis-${vence}`, plano: a.trocaEm ? a.proximo : a.plano, vence, valor: 0, situacao: 'gratis', pagoEm: hoje });
    recontar(a, hoje);
  }
  return n;
}

export function cancelar(a, { devolver = false }, hoje) {
  const { proxima, devolverAte, devolverPorEscrito, devolver: valor } = verAssinatura(a, hoje);
  // Quem já cancelou e ainda está no prazo pode mudar de ideia e pedir o dinheiro.
  if (!proxima && !(devolver && valor && !a.devolucao)) recusar('Você não tem assinatura para cancelar.', 409);
  if (devolver && devolverPorEscrito) recusar(`Pelo app, o dinheiro volta uma vez a cada ${MESES_ENTRE_DEVOLUCOES} meses, e você já usou a sua. Desta vez, peça pelo atendimento até ${dataLonga(devolverPorEscrito)}.`, 409);
  if (devolver && !devolverAte) recusar(`O prazo de ${DIAS_PARA_DESISTIR} dias para receber de volta já passou.${proxima ? ' Você pode cancelar e usar até o fim do mês pago.' : ''}`, 409);
  virar(a, hoje);
  if (proxima) deixarSubida(a, hoje);
  a.cancelada ??= hoje;
  semAbertas(a);
  if (devolver) Object.assign(a, { devolucao: { em: hoje, valor, feita: false }, desistiu: hoje });
  return a;
}

/** O dinheiro voltou para o médico: aquele mês sai da conta e, se era o único, o acesso pago termina aqui. */
export function registrarDevolucao(a, id, hoje) {
  const p = a.pagamentos.find((x) => x.id === id);
  if (!p || p.situacao === 'devolvido') return;
  p.situacao = 'devolvido';
  if (p.desde !== a.desde) return;
  if (pagosDoContrato(a).length) return recontar(a, hoje);
  // Os meses de indicação que ainda não tinham começado voltam a ficar guardados.
  const guardados = a.pagamentos.filter((x) => x.desde === a.desde && x.situacao === 'gratis' && x.vence > hoje);
  a.meses += guardados.length;
  a.pagamentos = a.pagamentos.filter((x) => !guardados.includes(x));
  semAbertas(a);
  Object.assign(a, { cancelada: a.cancelada ?? hoje, pagoAte: null, proximo: null, trocaEm: null, contaDe: null, devolucao: { em: hoje, valor: p.valor, ...a.devolucao, feita: true } });
}

/** Passou outra semana parada e ninguém pagou: a assinatura termina sozinha, para não juntar cobrança de quem não está usando. */
export function abandonada(a, hoje) {
  const { aberto, fase } = verAssinatura(a, hoje);
  return fase === 'parada' && Boolean(aberto) && hoje > somarDias(aberto.vence, 2 * DIAS_PARA_ACERTAR);
}

/** O mês de indicação entra quando o colega pagou e já não pode mais desistir. */
export function indicacaoValeu(a, hoje) {
  const primeiro = primeiroPago(a);
  return Boolean(a.desde && !a.devolucao && primeiro && hoje > somarDias(primeiro, DIAS_PARA_DESISTIR));
}

/* ---------- faz de conta: versão de teste e contas de exemplo ---------- */

/** Traz a assinatura de mentira até hoje: cada mês que venceu é dado como pago. */
export function simular(a, hoje) {
  a.cobranca = 'simulada';
  for (let v = verAssinatura(a, hoje); v.proxima; v = verAssinatura(a, hoje)) {
    const { quando, plano: id, valor } = v.proxima, primeira = !pagosDoContrato(a).length;
    const cobranca = `simulado-${1 + Math.max(0, ...a.pagamentos.map((p) => Number(p.id.replace('simulado-', '')) || 0))}`;
    if (!v.aberto && primeira) anotarCobranca(a, { id: cobranca, vence: quando, plano: id, valor });
    if (quando > hoje || (primeira && quando === a.desde)) break; // a primeira espera a pessoa pagar
    registrarPagamento(a, { id: v.aberto?.id ?? cobranca, vence: quando, plano: id, valor, pagoEm: quando });
  }
  if (a.convidado && indicacaoValeu(a, hoje)) { a.convidado = false; a.meses += MESES_POR_INDICACAO; }
  usarMeses(a, hoje);
  return a;
}

export function pagarSimulada(a, hoje) {
  const { aberto } = verAssinatura(a, hoje);
  if (a.cobranca !== 'simulada' || !aberto) recusar('Não há cobrança para pagar aqui.', 409);
  registrarPagamento(a, { id: aberto.id, pagoEm: hoje });
}
/** Aqui o dinheiro de mentira volta na hora. */
export function cancelarSimulada(a, pedido, hoje) {
  cancelar(a, pedido, hoje);
  if (pedido.devolver) for (const p of pagosDoContrato(a)) registrarDevolucao(a, p.id, hoje);
}

/* ---------- textos ---------- */

/**
 * O que a pessoa está contratando, para ler antes de confirmar e guardar depois.
 * "troca": já pagou algum mês desta assinatura, então a próxima cobrança não é a primeira. O prazo de desistir já está correndo e vai até "desistirAte".
 */
export function condicoes({ plano: id, valor, meio, quando, dia = Number(quando.slice(8)), contaDe, troca, porEscrito, desistirAte }) {
  return [
    ['Plano', `${plano(id).nome}, ${real(valor)} por mês`],
    [troca ? 'Próxima cobrança' : 'Primeira cobrança', dataLonga(quando)],
    ...(contaDe ? [['O mês conta de', `${dataLonga(contaDe)}, para incluir os dias que você usou depois do vencimento`]] : []),
    ['Depois', `Todo dia ${dia}${dia > 28 ? ', ou no último dia do mês mais curto' : ''}, até você cancelar`],
    ...(meio ? [['Forma de pagamento', MEIOS[meio].nome]] : []),
    ...(troca && !desistirAte ? [] : [['Se desistir', `Até ${desistirAte ? dataLonga(desistirAte) : `${DIAS_PARA_DESISTIR} dias depois do primeiro pagamento`}, ${porEscrito ? 'peça pelo atendimento e ' : ''}o dinheiro volta inteiro`]]),
    ['Para cancelar', 'Aqui mesmo, sem multa. O acesso vai até o fim do mês pago'],
    ['Seus dados', 'Continuam seus. Você vê e baixa tudo, mesmo sem assinar'],
  ];
}
