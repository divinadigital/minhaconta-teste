// Lembretes: decide o que vale avisar hoje e escreve o texto. No máximo uma mensagem por dia.
// O servidor usa para enviar pelo WhatsApp; o app usa para mostrar como o aviso chega.
import { agrupar, competenciaDe, contar, dataCurta, diasEntre, doLugar, filtrar, mesLongo, montarRepasses, real, somarDias, somarMeses, somarPartes } from './dominio.js';

export const TIPOS_LEMBRETE = [
  ['prazo', 'Prazo para cobrar', 'Quando faltam 5 dias e quando falta 1 dia.'],
  ['pagamento', 'Pagamento que não caiu', 'No dia seguinte ao combinado e dez dias depois.'],
  ['anotar', 'Anotar o dia', 'Só nos dias em que você costuma atender e ainda não anotou.'],
  ['resumo', 'Resumo do mês', 'No começo de cada mês.'],
];

/** Dia da semana em que o médico costuma atender: 3 ou mais das últimas 6 semanas. */
function costumaAtender(lancamentos, hoje) {
  const dias = new Set(lancamentos.map((l) => l.data));
  return [1, 2, 3, 4, 5, 6].filter((s) => dias.has(somarDias(hoje, -7 * s))).length >= 3;
}

/**
 * Tudo o que cabe avisar hoje, do mais urgente para o menos. Cada aviso tem uma chave, para nunca ser repetido.
 * `modelo` é o texto aprovado pela Meta que vale quando o médico não escreve há mais de 24 horas.
 */
export function avisosDoDia({ dados, hoje, enviados = new Set() }) {
  const quero = dados.usuario.lembretes;
  const nome = (id) => dados.unidades.find((u) => u.id === id)?.nome ?? 'Unidade removida';
  const repasses = montarRepasses(dados, hoje).filter((r) => !r.cobrado);
  const avisos = [];

  if (quero.prazo) {
    const comPrazo = repasses.filter((r) => r.situacao === 'faltando' && r.limiteContestacao && r.limiteContestacao >= hoje && diasEntre(hoje, r.limiteContestacao) <= 5);
    for (const g of agrupar(comPrazo, (r) => `${r.unidadeId}|${r.limiteContestacao}`)) {
      const [unidadeId, limite] = g.chave.split('|');
      const dias = diasEntre(hoje, limite), falta = real(g.faltando);
      const quando = dias === 0 ? 'até hoje' : dias === 1 ? 'até amanhã' : `até ${dataCurta(limite)}`;
      avisos.push({ tipo: 'prazo', chave: `prazo|${g.chave}|${dias <= 1 ? 1 : 5}`, ordem: dias, unidadeId, texto: `${nome(unidadeId)} pagou ${falta} a menos. Você pode cobrar ${quando}.`, modelo: ['mc_prazo', [nome(unidadeId), falta, quando]] });
    }
  }
  if (quero.pagamento) {
    for (const g of agrupar(repasses.filter((r) => r.situacao === 'atrasado'), (r) => r.unidadeId)) {
      const ultimo = g.lista.map((r) => r.vencimento).sort().at(-1);
      const passou = diasEntre(ultimo, hoje), valor = real(g.atrasado);
      avisos.push({ tipo: 'pagamento', chave: `pagamento|${g.chave}|${ultimo}|${passou >= 10 ? 10 : 1}`, ordem: 10 + passou / 1000, unidadeId: g.chave, texto: `${valor} ${doLugar(nome(g.chave))} deveriam ter caído até ${dataCurta(ultimo)}. Caiu na sua conta?`, modelo: ['mc_pagamento', [valor, nome(g.chave), dataCurta(ultimo)]] });
    }
  }
  if (quero.resumo && Number(hoje.slice(8)) <= 5) { // no dia 1º pode não caber, se houver muitos atrasos
    const mes = somarMeses(competenciaDe(hoje), -1);
    const s = somarPartes(filtrar(montarRepasses(dados, hoje), { de: mes, ate: mes }));
    if (s.qtd) avisos.push({ tipo: 'resumo', chave: `resumo|${mes}`, ordem: 20, texto: `Em ${mesLongo(mes)} você fez ${contar(s.qtd, 'atendimento', 'atendimentos')}, que somam ${real(s.previsto)}.`, modelo: ['mc_resumo', [mesLongo(mes), String(s.qtd), real(s.previsto)]] });
  }
  const dia = quero.hora < 14 ? somarDias(hoje, -1) : hoje; // de manhã, pergunta do dia que já terminou
  if (quero.anotar && !dados.lancamentos.some((l) => l.data === dia) && costumaAtender(dados.lancamentos, dia)) {
    const [texto, modelo] = dia < hoje ? ['Ontem costuma ser dia de atendimento e você não anotou nada. O que você fez?', 'mc_anotar_ontem'] : ['Hoje costuma ser dia de atendimento e você ainda não anotou nada. O que você fez?', 'mc_anotar'];
    avisos.push({ tipo: 'anotar', chave: `anotar|${dia}`, ordem: 30, texto, modelo: [modelo, []] });
  }
  return avisos.filter((a) => !enviados.has(a.chave)).sort((a, b) => a.ordem - b.ordem);
}

/** Junta os avisos em uma mensagem só, já com os botões que o assistente entende. Devolve null se não há o que avisar. */
export function mensagemDoDia({ dados, hoje, enviados, estado }) {
  const avisos = avisosDoDia({ dados, hoje, enviados }).slice(0, 4);
  if (!avisos.length) return null;
  const n = (estado?.n ?? 0) + 1;
  const opcoes = [];
  for (const a of avisos) {
    if (a.unidadeId && opcoes.length < 2 && !opcoes.some((o) => o.id.endsWith(a.unidadeId))) opcoes.push({ id: `${n}|unid:${a.unidadeId}`, nome: 'Escrever a cobrança', detalhe: dados.unidades.find((u) => u.id === a.unidadeId)?.nome });
  }
  if (opcoes.length > 1) for (const o of opcoes) o.nome = `Cobrar ${o.detalhe}`;
  const texto = avisos.length === 1 ? avisos[0].texto : ['Seus avisos de hoje:', '', ...avisos.map((a) => `• ${a.texto}`)].join('\n');
  const convite = avisos.some((a) => a.tipo === 'pagamento') ? '\n\nSe caiu, me conte. Por exemplo: "caiu 4.500 do Hospital Central".' : '';
  // O que um "sim", um "não" ou um "5 consultas" depois do aviso quer dizer. No meio de uma anotação, a pergunta dela continua valendo.
  const [{ tipo, chave, modelo: [modelo] }] = avisos;
  const anotando = ['atendi', 'pagar'].includes(estado?.rascunho?.tipo); // "já enviou a cobrança?" não segura o "sim" do aviso
  const espera = anotando ? estado.espera : tipo === 'pagamento' ? 'caiu' : modelo === 'mc_anotar_ontem' ? 'ontem' : null;
  return {
    chaves: avisos.map((a) => a.chave), modelo: avisos[0].modelo, texto: texto + convite, opcoes,
    estado: { rascunho: null, ultimos: null, ...estado, n, espera, opcoes: estado?.rascunho ? [...(estado.opcoes ?? []), ...opcoes] : opcoes, lembrados: avisos.filter((a) => a.tipo === 'pagamento').map((a) => a.unidadeId), ontem: modelo === 'mc_anotar_ontem' ? chave.slice(7) : null },
  };
}
