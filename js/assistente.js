// O assistente: entende o que o médico escreve ou fala e transforma em anotação.
// É o mesmo cérebro no WhatsApp, no app e na versão de teste. Função pura: recebe os dados e a mensagem,
// devolve as respostas e o que deve ser gravado. Nada é gravado sem o médico confirmar. A leitura da frase fica em leitura.js.
import {
  aceita, agrupar, contar, dataCurta, dataLonga, faltaChegar, hojeISO, lerDinheiro, mesLongo, montarRepasses, real, realCurto, semAcento, somarDias, somarMeses, somarPartes, textoCobranca, valorCombinado,
} from './dominio.js';
import { DO_TOTAL, interpretar, MESES, PAGOU, porAlgarismos, tirarData } from './leitura.js';
import { PLANOS } from './planos.js';

export { interpretar };

const MUITAS = 9; // cabe em uma lista do WhatsApp e ainda se lê de uma vez
const TEXTO_MAX = 2000; // letras em uma mensagem
const QTD_ALTA = 60; // mais do que isso em um dia só costuma ser outro número lido por engano

/** "consulta" vira "consultas"; nomes compostos ficam como estão. */
export const plural = (n) => (/^[a-zç]*[aeo]$/.test(n) ? `${n}s` : n);

/* ---------- conversa ---------- */

const CONFIRMA = new Set('sim s pode isso ok okay confirma confirmo confirmar certo certinho correto exato beleza blz perfeito anota anotar anote registra registrar registre 👍 ✅'.split(' '));
const ACOMPANHA = new Set('ser mesmo ai ta esta tudo por favor obrigado obrigada valeu e entao ja pra mim agora'.split(' '));
/** "sim, pode anotar, obrigado" é um sim. "Obrigado" sozinho não é. */
const disseSim = (t) => { const p = t.split(/[\s,.!]+/).filter(Boolean); return p.some((x) => CONFIRMA.has(x)) && p.every((x) => CONFIRMA.has(x) || ACOMPANHA.has(x)); };
const NAO = /^(nao|n|errado|ta errado|esta errado|nao esta certo|mudar|muda|corrigir|corrige)$/;
const CANCELAR = /^(cancela|cancelar|esquece|deixa|deixa pra la|agora nao|depois|parar|sair)$/;
const COMANDOS = [
  ['desfazer', /^(desfaz|desfazer|apaga|apagar|errei)( isso| o ultimo| a ultima| tudo)?$/],
  ['ajuda', /^(oi+|ola|opa|bom dia|boa tarde|boa noite|ajuda|menu|comecar|como funciona|o que voce faz|\?)$/],
  ['obrigado', /^(muito )?(obrigad[oa]|valeu|brigad[oa]|vlw)( voce)?$/],
  ['faltou', /^(faltou|faltando)$|^((quero|preciso|vou|vamos) |(me )?(ajuda|ajude) a )?(cobrar|(escreve|escrever|faz|fazer|manda|mandar) (a |uma )?cobranca|cobranca)\b(?!.*\d.*\b(por|cada|consultas?|exames?)\b)|\b(o que|quem|quanto|qual)\b.*\b(faltou|faltando|deve|devem|devendo|a menos|menor)\b/],
  ['proximos', /^proximos( pagamentos)?$|\bquando\b.*\b(cai|recebo|pagam|entra)\b|\bo que vai (cair|chegar|entrar)\b/],
  ['resumo', /^(resumo|saldo)$|\bquanto\b.*\b(receber|falta|chegar|entrar|recebi)\b/],
  ['dia', /\b(o que|quanto|quantos|quantas)\b.*\b(anotei|anotou|fiz|atendi|lancei)\b|\b(anotei|fiz|atendi|lancei) (o que|quant[oa]s?)\b/],
];

const PERGUNTA = /^(quanto|quantos|quantas|qual|quais|quando|quem)\b/;
const FEZ = /\b(fiz|fizemos|atendi|atendemos|realizei|anota|anote|anotar)\b/;
const NAO_PAGOU = /\b(nao|nunca|nem)\b( me| nos)?( \w+)? (pagou|pagaram|caiu|cairam|recebi|entrou|entraram|depositou|depositaram|pingou)\b(?! (tudo|todos?|todas?|certo|direito|completo|inteiro))|\b(caiu|recebi|entrou) nada\b/;
const NEGOU = /\b(nao|nenhuma?|ninguem|zero|0|apagar?|apague|exclui|excluir|tirar?|tire|remover?|cancelar?|cancelou|cancelaram|cancelad[oa]s?|faltou|faltaram|desmarcou|desmarcaram)\b(?! (?:anotar|colocar|lancar|dizer|falar|contar))|\bsem\b(?! convenio)/;
const TIRAR = /^(por favor )?(apagar?|apague|exclui|excluir|tirar?|tire|remover?|sem|nao teve|nao fiz|nao tem|nenhuma?|cancelar?)\b/;
// O que pode acompanhar um valor em uma resposta curta: "é 150 cada", "eles pagam 150".
const JUNTO_DO_VALOR = new Set('na verdade no ao total todo tudo ta esta errado certo e eh sao foi foram era eram o a por de cada um uma so apenas acho que mais ou menos uns umas ele ela eles elas me paga pagam pagou valor preco vale custa reais real r caiu recebi entrou pingou deu sim ja'.split(' '));

const MEXER = /^(por favor )?(apaga|apague|apagar|deleta|deletar|exclui|excluir|remove|remover|muda|mudar|altera|alterar|corrige|corrigir)\b/;
const DE_GRACA = /^(nada|zero|(e |de )?(gratis|graca|cortesia)|nao (me )?(paga|pagam|recebo|cobro)( nada)?)$/;
/** Diz que o número que eu não entendi não quer dizer nada. */
const IGNORAR = /^(n|nao|nada|(pode )?ignorar?|nao (e|eh|era) nada|nao faz(em)? parte)$/;
const NAO_SEI = /^(ainda )?nao (sei|lembro)\b|^(sei la|nao faco ideia)$/;
/** Sobre o app que ele assina, e não sobre os atendimentos. "Plano" também é convênio, "teste" também é exame, e quem assina também assina guia. */
const DO_APP = '(?:app|aplicativo|sistema|minhaconta)';
const DA_ASSINATURA = new RegExp([
  '\\bassinaturas?\\b', '\\bmensalidades?\\b', '\\bassin(?:ar|o)\\b', '\\bboletos?\\b', '\\b(?:trocar|mudar|colocar|cadastrar|atualizar)\\b.*\\bcartao\\b',
  `\\b(?:custam?|cancel\\w+|desist\\w+|pagar|pago|sair) (?:de usar )?(?:pel|d)?(?:o|esse|este|meu)? ?${DO_APP}\\b`, `\\b(?:preco|valor) d(?:o|esse|este) ${DO_APP}\\b`, `\\b${DO_APP} (?:custa|e gratis|e gratuito|e pago)\\b`,
  '\\bteste (?:gratis|gratuito)\\b', '\\bmeu (?:periodo de )?teste\\b', '\\bdias de teste\\b', '\\b(?:acab\\w+|termin\\w+|venc\\w+) o (?:periodo de )?teste\\b',
  `\\b(?:custam? (?:o|os|cada|esse|este)|(?:preco|valor) d(?:o|os|esse|este)|(?:mudar|trocar) de|cancelar (?:o|meu)|(?:e|o) meu|(?:quais|conhecer|ver)(?: sao)? os|melhor) planos?(?: (?:${PLANOS.map((p) => semAcento(p.nome)).join('|')}))? ?\\??$`,
].join('|'));
const ASSINA_PAPEL = /\b(guias?|pacientes?|laudos?|receitas?|atestados?|prontuarios?|contratos?)\b/;
/** O que ainda vai acontecer não é anotado. */
const FUTURO = /\b(agendei|marquei|remarquei|vou (fazer|atender|operar|ter|dar)|tenho (\w+ )?(marcad|agendad)[oa]s?)\b/;
/** "Pix de 800 da SulAmérica" conta um pagamento sem dizer que caiu. */
const DEPOSITO = /\b(pix|deposito|transferencia|ted)( no valor)? de (r\$ ?)?\d|\b(veio|vieram|chegou|chegaram|mandou|mandaram|transferiu|transferiram|creditou|creditaram) (so |apenas |somente )?(r\$ ?)?\d/;

export const CONVERSA_NOVA = { n: 0, rascunho: null, espera: null, opcoes: [], ultimos: null };

/**
 * Um passo da conversa. `entrada` é { texto }, { opcao } (botão tocado) ou { lido } (foto já lida).
 * Devolve { respostas: [{ texto, opcoes }], acoes: [{ metodo, caminho, corpo }], estado, naoEntendi }.
 */
export function conversar({ dados, hoje = hojeISO(), estado, entrada, novoId = () => crypto.randomUUID() }) {
  const e = { ...CONVERSA_NOVA, ...structuredClone(estado ?? {}) };
  const c = criarContexto(dados, hoje, e, novoId);
  const saida = c.receber(entrada);
  return { respostas: c.respostas, acoes: c.acoes, estado: e, naoEntendi: saida === false };
}

function criarContexto(dados, hoje, e, novoId) {
  const respostas = [], acoes = [];
  const achar = (lista, id) => lista.find((x) => x.id === id);
  const locais = new Map(dados.unidades.flatMap((u) => u.locais.map((l) => [l.id, { ...l, unidade: u }])));
  const nomes = {
    unidade: (id) => achar(dados.unidades, id)?.nome ?? 'Unidade removida', convenio: (id) => achar(dados.convenios, id)?.nome ?? 'Convênio removido',
    procedimento: (id) => achar(dados.procedimentos, id)?.nome ?? 'Procedimento removido',
    local: (id) => { const l = locais.get(id); return l ? `${l.nome ? `${l.nome}, ` : ''}${l.cidade}/${l.uf}` : 'Local removido'; },
  };
  const usos = (campo, filtro = () => true) => { const m = new Map(); for (const l of dados.lancamentos) if (filtro(l)) m.set(l[campo], (m.get(l[campo]) ?? 0) + 1); return (a, b) => (m.get(b.id) ?? 0) - (m.get(a.id) ?? 0); };
  const repasses = () => montarRepasses(dados, hoje);
  const quando = (data) => (data === hoje ? `hoje, ${dataCurta(data)}` : data === somarDias(hoje, -1) ? `ontem, ${dataCurta(data)}` : `dia ${(data.slice(0, 4) === hoje.slice(0, 4) ? dataCurta : dataLonga)(data)}`);
  const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);

  /** Cada pergunta tem um número. Um botão antigo, tocado depois, não responde a pergunta nova. */
  function falar(texto, opcoes = [], espera = null) {
    e.n += 1;
    e.espera = espera;
    e.opcoes = opcoes.map((o) => ({ ...o, id: `${e.n}|${o.id}` }));
    respostas.push({ texto, opcoes: e.opcoes });
    return true;
  }
  const dizer = (texto) => { respostas.push({ texto, opcoes: [] }); };
  const ATALHOS = [{ id: 'cmd:resumo', nome: 'Quanto falta chegar' }, { id: 'cmd:faltou', nome: 'O que veio faltando' }, { id: 'cmd:proximos', nome: 'Próximos pagamentos' }];
  const limparRascunho = () => { e.rascunho = null; };
  const outroNome = (lista) => (lista.length > MUITAS ? ' Se não estiver na lista, escreva o nome.' : '');
  const novoRascunho = (l) => { e.rascunho = { tipo: 'atendi', data: l.data, itens: [], candidatos: null, localId: null }; };
  const numeroEscolhe = !['valor', 'valorPago', 'confirmar', 'corrigir', 'anotado', 'qtd', 'dia', 'solto'].includes(e.espera); // nas outras perguntas, "1" escolhe a primeira opção

  /** O valor de uma resposta curta. Se há algo além do valor, devolve null: a frase é lida inteira. */
  function valorDito(t) {
    const { texto, data, erro } = tirarData(porAlgarismos(t), hoje);
    const numeros = texto.match(/\d[\d.]*(?:,\d{1,2})?/g) ?? [];
    if (data || erro || numeros.length !== 1) return null;
    return texto.replace(numeros[0], ' ').split(/[^a-z0-9]+/).every((p) => !p || JUNTO_DO_VALOR.has(p)) ? lerDinheiro(numeros[0].replace(/\.$/, '')) : null;
  }
  /** "não era consulta, era endoscopia", "consulta não, endoscopia" ou "troca consulta por endoscopia": separa o que sai do que entra. */
  function troca(t) {
    const m = /\bnao (?:e|era|eram|foi|foram|sao) (.+?),? (?:e sim|mas sim|mas|e|era|eram|foi|foram|sao) (.+)$/.exec(t) ?? /^(.+?),? nao, (?:(?:e|era|eram|foi|foram|sao) )?(.+)$/.exec(t) ?? /^(?:troca|trocar|troque|muda|mudar|mude) (.+?) (?:por|para|pra) (.+)$/.exec(t);
    if (m) return { sai: interpretar(m[1], dados, hoje), entra: m[2] };
    const [, entra, sai] = /^(.+?),? (?:em vez de|ao inves de|no lugar de) (.+)$/.exec(t) ?? /^(?:e |era |eram |foi |foram )?(.+?),? (?:e )?nao (.+)$/.exec(t) ?? [];
    return entra && { sai: interpretar(sai, dados, hoje), entra };
  }

  function receber({ texto = '', opcao, lido }) {
    if (lido) return lerFoto(lido);
    if (opcao) {
      if (!e.opcoes.some((o) => o.id === opcao)) return e.rascunho ? (dizer('Esse botão é de uma pergunta que já passou. Vamos continuar daqui.'), seguir()) : falar('Esse botão é de uma conversa que já passou. O que você quer fazer agora?', ATALHOS);
      return escolher(opcao.slice(opcao.indexOf('|') + 1));
    }
    const t = semAcento(texto).replace(/[\u{1f3fb}-\u{1f3ff}\ufe0f]/gu, '').trim().replace(/[.!,;]+$/, '').replace(/\s+/g, ' ');
    if (!t) return false;
    if (t.length > TEXTO_MAX) { dizer('Essa mensagem é grande demais para mim. Me conte em partes, por favor.'); return e.rascunho ? seguir() : true; }
    const tipo = e.rascunho?.tipo, tocar = (o) => escolher(o.id.split('|').slice(1).join('|'));
    if (/^\d{1,2}$/.test(t) && numeroEscolhe && e.opcoes[Number(t) - 1]) return tocar(e.opcoes[Number(t) - 1]);
    const pelaEtiqueta = e.opcoes.find((o) => semAcento(o.nome) === t);
    if (pelaEtiqueta) return tocar(pelaEtiqueta);
    if (e.espera === 'caiu') {
      if (disseSim(t) || /^(ja )?caiu( sim)?$/.test(t)) return comecarPagamento({ unidades: [e.lembrados ?? []], locais: [] });
      if (NAO.test(t) || /^(ainda nao|nao caiu|ainda nao caiu|nao recebi|ainda nao recebi)$/.test(t)) return e.lembrados?.length === 1 ? escolher(`unid:${e.lembrados[0]}`) : comandos.faltou();
      const v = valorDito(t);
      if (v) return comecarPagamento({ unidades: [e.lembrados ?? []], locais: [], dinheiro: v });
    }
    if (e.espera === 'cobrar') {
      const l = interpretar(t, dados, hoje), donos = [...new Set(l.unidades.flat())];
      if (donos.length === 1 && !l.itens.length && !PERGUNTA.test(t)) return escolher(`unid:${donos[0]}`);
    }
    if (e.espera === 'anotado') {
      if (disseSim(t)) return falar('Já está anotado.', [{ id: 'cmd:desfazer', nome: 'Desfazer' }], 'anotado');
      const l = interpretar(t, dados, hoje), corrige = /^(errei|opa|ops|na verdade|era|eram|foi|foram)\b/.test(t) && !l.itens.some((x) => x.procs && x.convs);
      if (CANCELAR.test(t) || NAO.test(t) || /^nao,? /.test(t) || l.soNumero || corrige) return falar('Já anotei. Quer que eu desfaça? Depois é só me contar de novo.', [{ id: 'cmd:desfazer', nome: 'Desfazer' }, { id: 'cancelar', nome: 'Deixar assim' }], 'anotado');
    }
    if (CANCELAR.test(t)) { limparRascunho(); return falar(['atendi', 'pagar'].includes(tipo) ? 'Tudo bem, não anotei nada.' : 'Tudo bem. Quando quiser, é só me contar.'); }
    if (tipo === 'cobranca' && /^(ja )?(enviei|mandei)$/.test(t)) return escolher('enviei');
    if (e.espera === 'enviei') {
      if (disseSim(t)) return escolher('enviei');
      if (NAO.test(t) || t === 'ainda nao') return escolher('cancelar');
    }
    if (e.espera === 'qtd' && disseSim(t)) return escolher('qtd');
    if (e.espera === 'solto') {
      if (IGNORAR.test(t)) return escolher('solto');
      if (disseSim(t)) return seguir(); // faz parte, mas ainda não sei de quê
    }
    if (['confirmar', 'qtd'].includes(e.espera)) {
      if (disseSim(t)) return escolher('sim');
      if (NAO.test(t)) return escolher('mudar');
    }
    if (e.espera === 'total' && /\b(cada|total|tudo|todos|todas)\b/.test(t)) return escolher(/\bcada\b/.test(t) ? 'cada' : 'total');

    if (DA_ASSINATURA.test(t) && !ASSINA_PAPEL.test(t)) {
      const l = interpretar(t, dados, hoje);
      if (l.dinheiro == null && !l.itens.some((x) => x.qtd != null && (x.procs || x.convs))) return aoLado(comandos.assinatura);
    }
    if (!e.rascunho && MEXER.test(t) && !COMANDOS[0][1].test(t) && t.includes(' ')) return falar('Fiquei em dúvida. Para mudar ou apagar algo que já anotou, abra no app Tudo que anotei.', [], e.espera);

    const comando = COMANDOS.find(([, padrao]) => padrao.test(t))?.[0];
    // "anota o que fiz hoje: 5 consultas" é para anotar, não uma pergunta.
    if (comando && !(comando === 'dia' && !PERGUNTA.test(t) && interpretar(texto, dados, hoje).itens.some((x) => x.qtd != null))) return aoLado(() => comandos[comando](t), comando);
    if (e.espera === 'valor' || e.espera === 'valorPago') {
      if (tipo === 'atendi' && DE_GRACA.test(t)) return escolher('valor:0');
      if (NAO_SEI.test(t)) return falar(tipo === 'atendi' ? 'Tudo bem. Esse valor costuma estar no contrato ou no último pagamento. Quando souber, escreva só o número, como 120. Para deixar para depois, escreva "cancelar".' : 'Tudo bem. Olhe no banco e escreva só o valor. Para deixar para depois, escreva "cancelar".', [], e.espera);
      const v = valorDito(t), quantos = tipo === 'atendi' && v < 2000 && /^(foram|eram)\b/.test(t); // "foram 6" é quantidade
      if (v != null && !quantos && !(tipo === 'atendi' && DO_TOTAL.test(t))) return escolher(`valor:${v}`);
    }
    if (NAO_PAGOU.test(t)) { if (tipo === 'pagar') limparRascunho(); return aoLado(() => comandos.faltou(t)); }
    if (PERGUNTA.test(t)) return aoLado(() => falar('Isso eu ainda não respondo aqui. Veja no app, em Meus números.', ATALHOS));
    if (tipo === 'cobranca') limparRascunho(); // mudou de assunto

    return entender(e.espera === 'dia' && /^\d{1,2}$/.test(t) ? `dia ${t}` : texto, t);
  }

  /** Responde a uma pergunta feita no meio da anotação e volta para ela. */
  function aoLado(responder, comando) {
    const guardado = ['atendi', 'pagar'].includes(e.rascunho?.tipo) && comando !== 'desfazer' ? e.rascunho : null;
    if (!['desfazer', 'obrigado'].includes(comando)) limparRascunho();
    responder();
    if (!guardado) return true;
    for (const r of respostas) r.opcoes = []; // só valem os botões da pergunta que volta
    e.rascunho = guardado;
    dizer(guardado.tipo === 'pagar' ? 'Voltando ao seu pagamento.' : 'Voltando à sua anotação.');
    return seguir();
  }

  /** Uma frase inteira: o que ele fez, o que caiu, ou uma correção. */
  function entender(texto, t) {
    const pagando = e.rascunho?.tipo === 'pagar', anotando = e.rascunho?.tipo === 'atendi';
    const mudanca = e.rascunho && troca(t);
    const l = interpretar(mudanca ? mudanca.entra : texto, dados, hoje, { pagamento: pagando || DEPOSITO.test(t) });
    // "cada uma 130", "o valor é 130", "600 no total": o número é dinheiro, e não quantidade.
    const soValor = anotando && l.dinheiro == null && /\b(valor|preco|cada|vale|paga|pagam|custa|total|totaliz\w+)\b/.test(t) ? valorDito(t) : null;
    if (soValor != null) Object.assign(l, { dinheiro: soValor, itens: [], numerosSoltos: [], soNumero: false });
    if (l.temPaciente) dizer('Não precisa me mandar CPF nem nome de paciente. Eu não guardo isso.');

    const temProc = l.itens.some((x) => x.procs), fez = FEZ.test(t);
    // "5 consultas particular, recebi 800" é atendimento. "Recebi 1500 pelas 15 consultas" é pagamento.
    const contou = temProc && !l.mes && l.itens[0].qtd != null && /^\d/.test(porAlgarismos(t)) && !/\b(pagou|pagaram|depositou|depositaram)\b/.test(t);
    const pagou = (PAGOU.test(t) || (DEPOSITO.test(t) && !temProc)) && !anotando && !contou && (!temProc || l.mes || (l.mesPassado && !l.data) || (!fez && (l.dinheiro != null || /\b(pagou|pagaram|depositou|depositaram)\b/.test(t))));
    if (pagou || pagando) {
      if (l.variosConvenios || l.variosValores || new Set(l.unidades.flat()).size > l.unidades[0]?.length) { limparRascunho(); return falar(l.variosConvenios ? 'Me conte um convênio de cada vez, por favor. Comece pelo primeiro.' : 'Me conte um pagamento de cada vez, por favor. Comece pelo primeiro.'); }
      if (pagou && !pagando) return comecarPagamento(l);
      if (!mudanca && /^nao (e|era|eram|foi|foram)\b/.test(t)) return escolher('mudar');
      if (temProc && l.itens.some((x) => x.qtd != null) && l.dinheiro == null && !l.mes && !PAGOU.test(t)) { dizer('Vamos terminar este pagamento primeiro. Depois me conte os atendimentos.'); return seguir(); }
      return juntarPagamento(l) ? seguir() : false;
    }

    if (entreDois(tirarData(porAlgarismos(t), hoje).texto)) return falar('Quantos foram? Me conte de novo com um número só.', [], e.espera);
    if (FUTURO.test(t) && l.itens.length) return falar('Eu anoto só o que já foi feito. Depois de atender, me conte.', [], e.espera);
    if (l.variosDias) return falar('Me conte um dia de cada vez, por favor. Comece pelo primeiro.', [], e.espera);
    if (anotando && TIRAR.test(t) && (l.itens.length || l.convenios)) return tirar(l);
    if (NEGOU.test(mudanca ? mudanca.entra : anotando ? t.replace(/^(nao|errado), ?/, '') : t)) { // "não, foram 5" é só uma correção
      if (anotando) return falar('Fiquei em dúvida. Escreva só o certo. Por exemplo: "foram 3" ou "foi ontem".', [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
      if (l.itens.length) return falar('Fiquei em dúvida. Me conte só o que foi feito, por exemplo: "5 consultas Unimed". Para apagar algo que já anotou, abra no app Tudo que anotei.');
    }
    if (l.convenioSolto || (!l.itens.length && l.variosConvenios)) return falar('Quantos foram de cada convênio? Me conte de novo, com o número antes de cada um.', [], e.espera);
    if (l.valoresSemDono.length && l.itens.length && !DO_TOTAL.test(t) && !(l.itens.length === 1 && l.itens[0].valor === l.valoresSemDono[0] && !l.variosValores)) return falar(`De qual atendimento é o valor ${real(l.valoresSemDono[0])}? Me conte de novo com o valor ao lado de cada um, como "1 consulta a 400".`, [], e.espera);
    if (anotando && PAGOU.test(t) && l.dinheiro != null && !temProc && (l.convenios || l.mes || l.unidades.length)) { dizer('Vamos terminar esta anotação primeiro. Depois me conte o pagamento.'); return seguir(); }
    if (e.espera === 'confirmar' && !mudanca && outraAnotacao(l)) { dizer('Vamos terminar esta anotação primeiro. Depois me conte a outra.'); return seguir(); }
    if (e.espera === 'solto') contouDeNovo(l);
    if (e.rascunho) return corrigir(l, t, mudanca) ? seguir() : false;

    if (!l.itens.length) return false;
    const [um] = l.itens, sozinho = l.itens.length === 1, semLugar = !l.unidades.length && !l.locais.length;
    if (l.soNumero && !l.data && !l.erroData && semLugar && !/\b(fiz|atendi|anota|anote|foram)\b/.test(t)) return false;
    const combinado = um.qtd == null ? um.valor != null && /\b(vale|valem|paga(?! (?:em|no|na|com)\b)|pagam|custa)\b/.test(t) : um.qtd >= 50 && /\b(e|eh|para|pra) \d+$/.test(t); // "consulta da Unimed é 110"
    if (sozinho && combinado && !fez && !l.data && semLugar) return falar('Isso parece o valor combinado, e não um atendimento. Para guardar valores, abra no app Mais, Convênios.');
    if (sozinho && um.qtd == null && !um.convs && !fez && semLugar && /\b(foi|esta|estava|minha|meu)\b/.test(t)) return false; // "minha consulta foi cansativa"
    if (sozinho && !um.procs && !um.convs && um.qtd === 1 && /\buma?\b/.test(t) && !fez && !l.data && semLugar) return false; // "me ajuda com uma receita"
    // Quem responde ao aviso "Ontem você não anotou nada" fala daquele dia, mesmo que só responda depois.
    novoRascunho({ data: l.data ?? (e.espera === 'ontem' ? e.ontem ?? somarDias(hoje, -1) : hoje) });
    corrigir(l, t);
    return seguir();
  }

  /** "10 ou 12", "10-12 consultas", "10 a 12 consultas" e "entre 10 e 12". Já "10 a 120 cada" é preço. */
  function entreDois(t) {
    const [, a, b] = /\b(\d{1,3}) (?:a|ate) (\d{1,3}) (?!cada|reais|h\b|horas|min)[a-z]/.exec(t) ?? [];
    return /\d[^,;\n]*\bou (?:mais |talvez )?\d/.test(t) || /(^|[^\d/-])\d{1,2} ?- ?\d{1,2} [a-z]/.test(t) || /\bentre \d{1,3} e \d{1,3} (?!h\b|horas)[a-z]/.test(t) || (Number(b) > Number(a) && b <= 2 * a + 5);
  }
  /** Uma frase completa, de outro dia ou de outro lugar, não corrige a que espera o "sim". */
  function outraAnotacao(l) {
    const r = e.rascunho, daqui = locais.get(r.localId)?.unidade.id, unidades = l.unidades.flat();
    return l.itens.some((x) => x.procs && x.convs && x.qtd != null) && Boolean((l.data && l.data !== r.data) || (unidades.length && !unidades.includes(daqui)));
  }

  /** Depois de "não entendi o número 3": contou tudo de novo, e vale a frase nova, ou disse só de quem ele era, e então soma. */
  function contouDeNovo(l) {
    const r = e.rascunho, [um] = l.itens;
    const jaTem = (x) => r.itens.some((y) => (!x.procs || x.procs.includes(y.procedimentoId)) && (!x.convs || x.convs.includes(y.convenioId)));
    if (l.itens.length > 1) r.itens = [];
    else if (um && r.numerosSoltos.includes(um.qtd) && !jaTem(um)) um.mais = true;
  }

  /* ----- montar a anotação ----- */

  const unico = (ids) => (ids?.length === 1 ? ids[0] : null);
  const porConvenio = (x, ids) => Object.assign(x, { convenioId: unico(ids), convs: ids?.length > 1 ? ids : null, valor: null, definir: false });

  /** Soma ao rascunho o que foi dito agora. Serve para completar e para corrigir. Devolve false se nada serviu. */
  function corrigir(l, t, mudanca) {
    const r = e.rascunho, antes = [...r.itens], pediu = e.espera === 'corrigir';
    let mudou = false;
    if (l.data) { r.data = l.data; mudou = true; }
    else if (l.erroData || (l.mes && !antes.length)) { Object.assign(r, { data: null, erroData: l.erroData ?? 'vaga' }); mudou = true; }

    const estranho = l.lugarEstranho;
    if (l.unidades.length || l.locais.length) {
      const unidades = l.unidades.flat(), cidades = l.locais.flat();
      const todos = [...locais.values()].filter((x) => x.ativo && x.unidade.ativo);
      const dentro = todos.filter((x) => (!unidades.length || unidades.includes(x.unidade.id)) && (!cidades.length || cidades.includes(x.id)));
      const achados = dentro.length ? dentro : todos.filter((x) => unidades.includes(x.unidade.id));
      const semComum = (ditos) => ditos.length > 1 && !ditos.reduce((a, b) => a.filter((x) => b.includes(x))).length;
      r.variosLugares = Boolean(l.unidades.length && estranho?.certo) || semComum(l.unidades) || semComum(l.locais);
      trocarLugar(achados.length === 1 ? achados[0].id : null, achados.map((x) => x.id));
      mudou = true;
    }
    if (estranho && (estranho.certo || !r.localId)) { trocarLugar(null, null); r.lugarEstranho = estranho.nome; mudou = true; }
    if (l.totalDito) r.totalDito = l.totalDito;
    r.numerosSoltos = l.numerosSoltos;
    if (l.estranhas.length) dizer(`Não reconheci "${[...new Set(l.estranhas)].join('", "')}". Se for novo, cadastre no app, em Mais.`);

    // "não era consulta, era endoscopia"
    const sai = mudanca?.sai, [novo] = l.itens;
    if (sai?.itens[0]?.procs && novo?.procs) {
      const alvos = antes.filter((y) => sai.itens[0].procs.includes(y.procedimentoId));
      if (alvos.length) { for (const y of alvos) trocarProcedimento(y, novo); return true; }
    }
    if (sai?.convenios && l.convenios && !l.itens.length) {
      const alvos = antes.filter((y) => sai.convenios.includes(y.convenioId));
      if (alvos.length) { for (const y of alvos) porConvenio(y, l.convenios); return true; }
    }
    if (antes.length === 1 && l.itens.length === 1 && novo.procs && !novo.mais && !novo.procs.includes(antes[0].procedimentoId) && antes[0].procedimentoId && (pediu || /\b(era|eram)\b/.test(t))) { trocarProcedimento(antes[0], novo); return true; }

    if (!l.itens.length && l.convenios) {
      const sem = antes.filter((x) => !x.convenioId);
      for (const x of sem.length ? sem : antes) porConvenio(x, l.convenios);
      mudou = true;
    }
    if (!l.itens.length && l.dinheiro != null && antes.length) {
      if (antes.length > 1) { dizer('Esse valor é de qual atendimento? Escreva o nome junto, como "consulta a 200".'); return true; }
      const [x] = antes, junto = x.qtd > 1 && !/\bcada\b/.test(t) && (DO_TOTAL.test(t) || PAGOU.test(t) || e.espera === 'solto'), exato = DO_TOTAL.test(t) && l.dinheiro % x.qtd === 0;
      if (junto && !exato) Object.assign(x, { valor: null, definir: false, valorTotal: l.dinheiro });
      else Object.assign(x, { valor: junto ? l.dinheiro / x.qtd : l.dinheiro, definir: true, respondido: false, valorTotal: null });
      return true;
    }
    if (l.soNumero && antes.length > 1 && e.espera !== 'proc') { dizer('Qual deles? Escreva o nome junto, como "4 consultas".'); return true; }

    // Acabou de responder o valor e escreveu outro número alto: é o valor de novo.
    if (l.soNumero && antes.length === 1 && antes[0].respondido && l.itens[0].qtd > QTD_ALTA) { Object.assign(antes[0], { valor: l.itens[0].qtd * 100 }); return true; }

    // "3 consultas", por qual convênio? "Unimed 2, Amil 1": é a mesma linha, dividida.
    if (antes.length === 1 && !antes[0].convenioId && antes[0].procedimentoId && l.itens.length > 1 && l.itens.every((x) => x.convs && x.qtd != null && !x.procs && !x.nomeEstranho)) {
      r.itens = l.itens.map((x) => ({ ...antes[0], qtd: x.qtd, convenioId: unico(x.convs), convs: x.convs.length > 1 ? x.convs : null }));
      return true;
    }
    if (/^(e|mais|e mais|tambem|e tambem) \d/.test(porAlgarismos(t))) for (const x of l.itens) x.mais = true; // "e 3 Bradesco" soma, não troca
    // "5 consultas Unimed" e depois "3 Bradesco": pode ser outra linha ou a correção desta.
    const [y] = antes;
    if (antes.length === 1 && l.itens.length === 1 && e.espera === 'confirmar' && !mudanca && !novo.mais && novo.qtd != null && novo.qtd !== y.qtd && novo.convs && !novo.convs.includes(y.convenioId) && (!novo.procs || novo.procs.includes(y.procedimentoId)) && !novo.nomeEstranho && !/\b(era|eram|foi|foram|errado|errada|nao|corrige|corrigir|verdade|so)\b/.test(t)) {
      r.duvida = { mais: novo.qtd, convenio: nomes.convenio(novo.convs[0]) };
      return true;
    }
    const conv = antes.length && new Set(antes.map((x) => x.convenioId)).size === 1 ? antes[0].convenioId : null;
    const tocados = new Set();
    for (const x of l.itens) {
      mudou = true;
      if (x.mais && x.convs && !x.procs && !x.nomeEstranho && antes.length === 1 && antes[0].procedimentoId) x.procs = [antes[0].procedimentoId]; // "mais 3 Amil"
      const semNome = antes.find((y) => !y.procedimentoId);
      if (semNome && x.procs && (e.espera === 'proc' || x.qtd == null) && !tocados.has(semNome)) {
        Object.assign(semNome, { procedimentoId: unico(x.procs), procs: x.procs.length > 1 ? x.procs : null, qtd: x.qtd ?? semNome.qtd });
        if (x.convs) porConvenio(semNome, x.convs);
        tocados.add(semNome);
        continue;
      }
      const doConvenio = x.procs || x.nomeEstranho ? [] : antes.filter((y) => x.convs?.includes(y.convenioId)); // "Unimed foram 4"
      const iguais = antes.filter((y) => (x.procs ? x.procs.includes(y.procedimentoId) : !x.nomeEstranho && (antes.length === 1 || (doConvenio.length === 1 && y === doConvenio[0]))));
      const alvo = iguais.find((y) => x.convs?.includes(y.convenioId)) ?? (iguais.length === 1 && !x.convEstranho && (!x.convs || x.qtd == null || (l.itens.length === 1 && !x.mais)) ? iguais[0] : null);
      if (alvo) {
        if (x.qtd != null) alvo.qtd = x.mais || tocados.has(alvo) ? alvo.qtd + x.qtd : x.qtd;
        if (x.convs && unico(x.convs) !== alvo.convenioId) porConvenio(alvo, x.convs);
        if (x.valor != null || x.valorTotal) Object.assign(alvo, { valor: x.valor, definir: x.valor != null, respondido: false, valorTotal: x.valorTotal ?? null });
        tocados.add(alvo);
        continue;
      }
      const n = { qtd: x.qtd ?? 1, procedimentoId: unico(x.procs), procs: x.procs?.length > 1 ? x.procs : null, convenioId: unico(x.convs) ?? (x.convs || x.convEstranho || x.nomeEstranho ? null : conv), convs: x.convs?.length > 1 ? x.convs : null, valor: x.valor ?? null, definir: x.valor != null, valorTotal: x.valorTotal ?? null };
      // "de manhã 5 consultas e à tarde 3": é a mesma linha, com 8.
      const irmao = !x.convEstranho && n.procedimentoId && r.itens.find((y) => !antes.includes(y) && !y.estranho && !y.convs && !n.convs && y.procedimentoId === n.procedimentoId && y.convenioId === n.convenioId && y.valor === n.valor && !y.valorTotal && !n.valorTotal);
      if (irmao) irmao.qtd += n.qtd;
      else r.itens.push(x.convEstranho || x.nomeEstranho ? { ...n, estranho: true } : n);
    }
    return mudou;
  }
  function trocarProcedimento(y, x) {
    Object.assign(y, { procedimentoId: unico(x.procs), procs: x.procs.length > 1 ? x.procs : null, qtd: x.qtd ?? y.qtd, valor: x.valor ?? null, definir: x.valor != null, valorTotal: x.valorTotal ?? null });
    if (x.convs && unico(x.convs) !== y.convenioId) Object.assign(y, { convenioId: unico(x.convs), convs: x.convs.length > 1 ? x.convs : null });
  }
  /** O valor combinado muda de um lugar para outro. Só fica o valor que ele disse na própria frase. */
  function trocarLugar(localId, candidatos) {
    const r = e.rascunho;
    Object.assign(r, { localId, candidatos, lugarEstranho: null });
    for (const x of r.itens) if (!x.definir || x.respondido) Object.assign(x, { valor: null, definir: false });
  }
  /** "tira a endoscopia", "sem endoscopia", "tira 1 consulta". */
  function tirar(l) {
    const r = e.rascunho;
    const quer = l.itens.length ? l.itens : [{ convs: l.convenios }];
    let achou = false;
    for (const x of quer) {
      for (const y of r.itens.filter((z) => (!x.procs || x.procs.includes(z.procedimentoId)) && (!x.convs || x.convs.includes(z.convenioId)) && (x.procs || x.convs))) {
        achou = true;
        y.qtd = x.qtd != null && x.qtd < y.qtd ? y.qtd - x.qtd : 0;
      }
    }
    r.itens = r.itens.filter((x) => x.qtd > 0);
    if (!achou) dizer('Isso não estava na anotação.');
    if (r.itens.length) return seguir();
    limparRascunho();
    return falar('Tudo bem, não anotei nada.');
  }

  /** Pergunta o que falta, uma coisa por vez, e no fim mostra tudo para confirmar. */
  function seguir() {
    const r = e.rascunho;
    if (r.tipo === 'pagar') return seguirPagamento();
    if (r.tipo === 'cobranca') return perguntarEnvio();
    if (r.duvida) {
      const { mais, convenio } = r.duvida;
      delete r.duvida;
      return falar(`É para somar ou para corrigir? Escreva "mais ${mais} ${convenio}" ou "eram ${mais} ${convenio}".`, [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
    }
    if (!r.data) return perguntarDia('Que dia foi?');
    if (r.variosLugares) { limparRascunho(); return falar('Me conte um lugar de cada vez, por favor. Comece pelo primeiro.'); }
    const ativos = [...locais.values()].filter((x) => x.ativo && x.unidade.ativo);
    if (!ativos.length) { limparRascunho(); return falar('Antes de anotar, cadastre no app o lugar onde você atende. Fica em Mais, Onde eu atendo.'); }
    if (r.numerosSoltos?.length) { // com pressa, ninguém lê um aviso embaixo da conta: pergunta antes
      const n = r.numerosSoltos, varios = n.length > 1;
      return falar(`Não entendi ${varios ? 'os números' : 'o número'} ${n.join(', ').replace(/, (?=[^,]*$)/, ' e ')}. ${Math.max(...n) < 50 ? 'Me conte de novo, com o número antes de cada nome.' : 'Se for dinheiro, escreva R$ antes dele.'} Se não faz parte, toque em Pode ignorar.`,
        [{ id: 'solto', nome: 'Pode ignorar' }, { id: 'cancelar', nome: 'Cancelar' }], 'solto');
    }
    if (r.localId && !locais.has(r.localId)) { trocarLugar(null, null); dizer('Esse lugar não está mais no seu cadastro.'); }
    for (const x of r.itens) { // apagados no app enquanto a pergunta esperava
      if (x.convenioId && !achar(dados.convenios, x.convenioId)) porConvenio(x, null);
      if (x.procedimentoId && !achar(dados.procedimentos, x.procedimentoId)) Object.assign(x, { procedimentoId: null, valor: null, definir: false });
    }
    if (!r.localId) {
      const ditos = ativos.filter((x) => r.candidatos?.includes(x.id)), lista = (ditos.length ? ditos : ativos).sort(usos('localId'));
      if (r.lugarEstranho) return falar(`Não conheço "${r.lugarEstranho}". Foi em um destes? Se for um lugar novo, cadastre no app, em Mais, Onde eu atendo.`, lista.slice(0, MUITAS).map((x) => ({ id: `local:${x.id}`, nome: x.unidade.nome, detalhe: nomes.local(x.id) })), 'local');
      if (lista.length === 1) r.localId = lista[0].id;
      else {
        const mesma = new Set(lista.map((x) => x.unidade.id)).size === 1;
        return falar((mesma ? `Em qual endereço de ${lista[0].unidade.nome}?` : 'Onde foi?') + outroNome(lista), lista.slice(0, MUITAS).map((x) => ({ id: `local:${x.id}`, nome: mesma ? x.cidade : x.unidade.nome, detalhe: nomes.local(x.id) })), 'local');
      }
    }
    const { unidade } = locais.get(r.localId);
    const semNome = r.itens.find((x) => !x.procedimentoId);
    if (semNome) {
      const lista = dados.procedimentos.filter((p) => p.ativo && (!semNome.procs || semNome.procs.includes(p.id))).sort(usos('procedimentoId', (l) => l.unidadeId === unidade.id));
      return falar(`Você fez ${semNome.qtd} de quê?${outroNome(lista)}`, lista.slice(0, MUITAS).map((p) => ({ id: `proc:${p.id}`, nome: p.nome })), 'proc');
    }
    const muitos = r.itens.find((x) => x.qtd > QTD_ALTA && !x.qtdCerta);
    if (muitos) return falar(`Foram mesmo ${contar(muitos.qtd, 'atendimento', 'atendimentos')} de ${nomes.procedimento(muitos.procedimentoId)}?`, [{ id: 'qtd', nome: 'Sim' }, { id: 'mudar', nome: 'Não' }], 'qtd');
    const semConvenio = r.itens.find((x) => !x.convenioId);
    if (semConvenio) {
      const daqui = dados.convenios.filter((x) => x.ativo && aceita(unidade, x.id));
      const lista = (semConvenio.convs ? dados.convenios.filter((x) => semConvenio.convs.includes(x.id)) : daqui).sort(usos('convenioId', (l) => l.unidadeId === unidade.id));
      if (!lista.length) { limparRascunho(); return falar(`Nenhum convênio está ligado em ${unidade.nome}. Ligue no app, em Mais, Onde eu atendo.`); }
      if (lista.length > 1) return falar((r.itens.length > 1 && tudoJunto(r) ? 'Foi tudo por qual convênio?' : `${nomes.procedimento(semConvenio.procedimentoId)} (${semConvenio.qtd}): por qual convênio?`) + outroNome(lista), lista.slice(0, MUITAS).map((x) => ({ id: `conv:${x.id}`, nome: x.nome })), 'conv');
      semConvenio.convenioId = lista[0].id;
      return seguir();
    }
    const doTotal = r.itens.find((x) => x.valorTotal);
    if (doTotal) return falar(`${real(doTotal.valorTotal)} é o valor de cada um ou do total?`, [{ id: 'cada', nome: 'De cada um' }, { id: 'total', nome: 'Do total' }], 'total');
    for (const x of r.itens) x.valor ??= valorCombinado(dados.valores, { unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId });
    const semValor = r.itens.find((x) => x.valor == null);
    if (semValor) return falar(`Quanto ${unidade.nome} te paga por ${nomes.procedimento(semValor.procedimentoId)} pelo convênio ${nomes.convenio(semValor.convenioId).replace(/^conv[eê]nio /i, '')}? Escreva só o valor, como 120. Eu guardo para as próximas.`, [], 'valor');

    const total = r.itens.reduce((s, x) => s + x.qtd * x.valor, 0);
    const repetidos = r.itens.filter((x) => dados.lancamentos.some((l) => l.data === r.data && l.localId === r.localId && l.convenioId === x.convenioId && l.procedimentoId === x.procedimentoId));
    const linhas = r.itens.map((x) => `• ${nomes.procedimento(x.procedimentoId)}: ${x.qtd}, ${nomes.convenio(x.convenioId)}, ${real(x.valor)} cada`);
    const avisos = [
      repetidos.length && `você já tinha anotado ${nomes.procedimento(repetidos[0].procedimentoId)} neste dia e lugar. Isto vai somar.`,
      r.itens.some((x) => !aceita(unidade, x.convenioId)) && `${[...new Set(r.itens.filter((x) => !aceita(unidade, x.convenioId)).map((x) => nomes.convenio(x.convenioId)))].join(' e ')} está desligado neste lugar. Confira se é isso mesmo.`,
      r.totalDito && r.totalDito !== total && `você falou em ${real(r.totalDito)} no total, e a conta deu ${real(total)}.`,
    ].filter(Boolean);
    return falar([`${r.origem === 'foto' ? 'Li isto na foto' : 'Entendi assim'}:`, '', `${maiuscula(quando(r.data))}`, `${unidade.nome}, ${nomes.local(r.localId)}`, ...linhas, '', `Total: ${real(total)}`,
      ...avisos.flatMap((x) => ['', `Atenção: ${x}`]), '', 'Posso anotar?'].join('\n'),
    [{ id: 'sim', nome: 'Pode anotar' }, { id: 'mudar', nome: 'Está errado' }, { id: 'cancelar', nome: 'Cancelar' }], 'confirmar');
  }

  /** "Foi tudo por qual convênio?" só serve quando nenhum nome ficou sem ser reconhecido. */
  const tudoJunto = (r) => r.itens.every((x) => !x.convenioId && !x.estranho && !x.convs);
  function perguntarDia(pergunta) {
    const { erroData } = e.rascunho;
    return falar(`${erroData === 'futuro' ? 'Esse dia ainda não chegou. ' : erroData === 'invalida' ? 'Não reconheci esse dia. ' : ''}${pergunta} Escreva como 12/11, por favor.`, [], 'dia');
  }

  function anotar() {
    const r = e.rascunho;
    if (!locais.has(r.localId) || r.itens.some((x) => !achar(dados.convenios, x.convenioId) || !achar(dados.procedimentos, x.procedimentoId))) return seguir(); // apagado no app enquanto a pergunta esperava
    const { unidade } = locais.get(r.localId);
    const lista = r.itens.map((x) => ({ id: novoId(), data: r.data, unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId, qtd: x.qtd, valorUnit: x.valor, turno: '', referencia: '', observacao: '' }));
    const novos = r.itens.filter((x) => x.definir && valorCombinado(dados.valores, { unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId }) == null)
      .map((x) => ({ unidadeId: unidade.id, localId: null, convenioId: x.convenioId, procedimentoId: x.procedimentoId, valor: x.valor }));
    acoes.push({ metodo: 'POST', caminho: 'lancamentos', corpo: { lista } });
    if (novos.length) acoes.push({ metodo: 'PUT', caminho: 'valores', corpo: { lista: novos } });
    const doDia = [...dados.lancamentos, ...lista].filter((l) => l.data === r.data);
    e.ultimos = lista.map((l) => l.id);
    limparRascunho();
    return falar(`Anotado! ${maiuscula(quando(r.data).split(',')[0])} você soma ${contar(doDia.reduce((s, l) => s + l.qtd, 0), 'atendimento', 'atendimentos')}, ${real(doDia.reduce((s, l) => s + l.qtd * l.valorUnit, 0))}.`, [{ id: 'cmd:desfazer', nome: 'Desfazer' }], 'anotado');
  }

  function lerFoto(l) {
    if (!l.itens?.length) return falar('Não achei atendimentos nessa foto. Tente uma foto mais de perto, com boa luz, ou me conte por texto.');
    if (l.maisDias) dizer('Essa foto tem mais de um dia. Vou anotar um de cada vez: mande os outros separados.');
    e.rascunho = { tipo: 'atendi', origem: l.origem ?? 'foto', data: l.data && l.data <= hoje ? l.data : hoje, localId: locais.has(l.localId) ? l.localId : null, candidatos: l.candidatos ?? null,
      itens: l.itens.map((x) => ({ qtd: Math.min(999, Math.max(1, Math.round(x.qtd) || 1)), procedimentoId: achar(dados.procedimentos, x.procedimentoId)?.id ?? null, procs: null, convenioId: achar(dados.convenios, x.convenioId)?.id ?? null, convs: null, valor: null, definir: false })) };
    return seguir();
  }

  /* ----- pagamento que caiu ----- */

  const emAberto = () => repasses().filter((r) => !r.registro?.recebidoEm && r.previsto > 0).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  function comecarPagamento(l) {
    e.rascunho = { tipo: 'pagar', data: hoje, valor: null, unidades: null, locais: null, convenios: null, mes: null, chaves: null, recuperar: null };
    juntarPagamento(l);
    // "a Geap pagou 2000", sem Geap no cadastro: não dá para escolher o pagamento por ele.
    const estranhos = [...(l.estranhas ?? []), ...(l.soltas ?? []), l.lugarEstranho?.nome].filter(Boolean);
    if (estranhos.length && !l.convenios && !l.unidades.length && !l.locais.length) { dizer(`Não reconheci "${[...new Set(estranhos)].join('", "')}".`); e.rascunho.duvida = true; }
    return seguir();
  }
  /** Devolve false se a frase não trouxe nada de novo. */
  function juntarPagamento(l) {
    const r = e.rascunho, novo = {};
    if (l.variosDias) Object.assign(novo, { data: null, erroData: 'vaga' });
    else if (l.data) novo.data = l.data;
    else if (l.erroData === 'vaga' && l.mesPassado) novo.mes = Number(somarMeses(hoje.slice(0, 7), -1).slice(5)); // "o pagamento do mês passado"
    else if (l.erroData) Object.assign(novo, { data: null, erroData: l.erroData });
    if (l.dinheiro != null) novo.valor = l.dinheiro;
    if (l.unidades.length) novo.unidades = l.unidades.flat();
    if (l.locais.length) novo.locais = l.locais.flat();
    if (l.convenios) novo.convenios = l.convenios;
    if (l.mes) novo.mes = l.mes;
    if (!Object.keys(novo).length) return false;
    Object.assign(r, novo);
    // Mudar só o valor ou o dia não muda de qual pagamento se fala, a não ser que o valor tenha sido o que apontou para ele.
    if (Object.keys(novo).some((k) => !['data', 'erroData', 'valor'].includes(k)) || (novo.valor != null && !r.escolhido)) Object.assign(r, { chaves: null, recuperar: null, escolhido: false, duvida: false });
    return true;
  }
  const BOTOES_PAGAMENTO = [{ id: 'sim', nome: 'Pode registrar' }, { id: 'mudar', nome: 'Está errado' }, { id: 'cancelar', nome: 'Cancelar' }];
  function seguirPagamento() {
    const r = e.rascunho;
    if (!r.data) return perguntarDia('Que dia caiu?');
    if (r.valor == null) return falar('Quanto caiu na sua conta? Escreva só o valor, como 4500.', [], 'valorPago');
    const serve = (x) => (!r.unidades || r.unidades.includes(x.unidadeId)) && (!r.locais || r.locais.includes(x.localId)) && (!r.convenios || r.convenios.includes(x.convenioId)) && (!r.mes || Number(x.competencia.slice(5)) === r.mes);
    const todos = emAberto();
    // O dinheiro também pode ser da diferença de um pagamento que veio faltando.
    const faltas = repasses().filter((x) => x.partes.faltando >= r.valor && serve(x));
    if (!r.chaves && !r.recuperar) {
      const abertos = todos.filter(serve);
      // O valor pode bater com um pagamento só, com uma diferença, ou com tudo o que o lugar devia naquele mês.
      const iguais = abertos.filter((x) => x.previsto === r.valor), certas = faltas.filter((x) => x.partes.faltando === r.valor);
      const juntos = agrupar(abertos, (x) => `${x.localId}|${x.competencia}`).filter((g) => g.previsto === r.valor);
      const quantos = abertos.length + faltas.length;
      if (!quantos) { limparRascunho(); return falar('Não achei nenhum pagamento em aberto assim. Me diga o lugar, o convênio e o mês, ou confira no app, em Recebi.'); }
      if (!r.duvida && iguais.length + certas.length === 1) Object.assign(r, iguais.length ? { chaves: [iguais[0].chave] } : { recuperar: certas[0].chave });
      else if (!r.duvida && !iguais.length && !certas.length && juntos.length === 1) r.chaves = juntos[0].lista.map((x) => x.chave);
      else if (!r.duvida && quantos === 1) Object.assign(r, abertos.length ? { chaves: [abertos[0].chave] } : { recuperar: faltas[0].chave });
      else {
        const linha = (x, resto) => `${mesLongo(x.competencia).split(' ')[0]}, ${nomes.unidade(x.unidadeId)}, ${resto}`;
        // As diferenças entram na lista mesmo quando há muitos pagamentos em aberto.
        const lista = [...abertos.map((x) => ({ id: `pag:${x.chave}`, nome: nomes.convenio(x.convenioId), detalhe: linha(x, realCurto(x.previsto)) })).slice(0, MUITAS - Math.min(faltas.length, 3)),
          ...faltas.map((x) => ({ id: `dif:${x.chave}`, nome: nomes.convenio(x.convenioId), detalhe: linha(x, `faltaram ${realCurto(x.partes.faltando)}`) }))].slice(0, MUITAS);
        return falar(`Caiu ${real(r.valor)}. É de qual destes?${quantos > lista.length ? ' Se não estiver na lista, escreva o convênio, o lugar ou o mês.' : ''}`, lista, 'pagamento');
      }
    }
    if (r.recuperar) {
      const x = repasses().find((y) => y.chave === r.recuperar);
      if (!x || x.partes.faltando < r.valor) { r.recuperar = null; r.escolhido = false; return seguirPagamento(); }
      const resta = x.partes.faltando - r.valor;
      return falar([`Caiu ${real(r.valor)}, ${quando(r.data)}.`, '', `É da diferença de ${nomes.convenio(x.convenioId)}, atendimentos de ${mesLongo(x.competencia)}`, `${nomes.unidade(x.unidadeId)}, ${nomes.local(x.localId)}`, `Faltavam: ${real(x.partes.faltando)}`, resta ? `Ainda faltam ${real(resta)}.` : 'Com isso, fica certo.', '', 'Posso registrar?'].join('\n'), BOTOES_PAGAMENTO, 'confirmar');
    }
    const lista = todos.filter((x) => r.chaves.includes(x.chave)), esperado = lista.reduce((s, x) => s + x.previsto, 0), [p] = lista;
    if (!lista.length) return jaRegistrado();
    if (lista.length > 1 && esperado !== r.valor) { r.chaves = null; r.duvida = true; return seguirPagamento(); } // de vários juntos, só dá para saber quando a conta fecha
    const resultado = r.valor < esperado ? `Faltaram ${real(esperado - r.valor)}.` : r.valor > esperado ? `Veio ${real(r.valor - esperado)} a mais do que você anotou.` : 'Veio certinho.';
    return falar([`Caiu ${real(r.valor)}, ${quando(r.data)}.`, '', `${nomes.unidade(p.unidadeId)}, ${nomes.local(p.localId)}`, `${lista.map((x) => nomes.convenio(x.convenioId)).join(', ')}, atendimentos de ${mesLongo(p.competencia)}`, `Deveria cair: ${real(esperado)}`, resultado, '', 'Posso registrar?'].join('\n'), BOTOES_PAGAMENTO, 'confirmar');
  }
  function jaRegistrado() { limparRascunho(); return falar('Esse pagamento já está registrado. Para mudar algo, abra Recebi no app.', ATALHOS.slice(0, 1)); }
  const chaveDe = (x) => ({ unidadeId: x.unidadeId, localId: x.localId, convenioId: x.convenioId, competencia: x.competencia });
  function registrarPagamento() {
    const r = e.rascunho;
    if (r.recuperar) {
      const x = repasses().find((y) => y.chave === r.recuperar);
      if (!x || x.partes.faltando < r.valor) return jaRegistrado();
      acoes.push({ metodo: 'POST', caminho: 'repasses/acao', corpo: { acao: 'recuperar', quando: r.data, valor: r.valor, chaves: [chaveDe(x)] } });
      limparRascunho(); e.ultimos = null;
      return falar(x.partes.faltando > r.valor ? `Registrei. Ainda faltam ${real(x.partes.faltando - r.valor)}.` : 'Registrei. A diferença foi paga.', ATALHOS.slice(0, 1));
    }
    const lista = emAberto().filter((x) => r.chaves.includes(x.chave));
    if (!lista.length) return jaRegistrado();
    if (lista.length < r.chaves.length) { // uma parte foi registrada no app depois da pergunta
      Object.assign(r, { valor: null, chaves: lista.map((x) => x.chave), escolhido: true });
      return falar(`Uma parte desse dinheiro já está registrada no app. Quanto caiu só de ${lista.map((x) => nomes.convenio(x.convenioId)).join(' e ')}?`, [], 'valorPago');
    }
    acoes.push({ metodo: 'PUT', caminho: 'repasses', corpo: { lista: lista.map((x) => (lista.length > 1
      ? { ...chaveDe(x), recebidoEm: r.data, totalPago: null, itens: x.itens.map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: i.qtd, valorPago: i.previsto })) }
      : { ...chaveDe(x), recebidoEm: r.data, totalPago: r.valor, itens: [] })) } });
    const falta = lista.length > 1 ? 0 : Math.max(0, lista[0].previsto - r.valor);
    limparRascunho(); e.ultimos = null; // "desfazer" não pode apagar os atendimentos de antes
    if (!falta) return falar('Registrei. Que bom que veio certo!', ATALHOS.slice(0, 1));
    return falar(`Registrei. Faltaram ${real(falta)}. Quer que eu escreva a cobrança?`, [{ id: `cob:${lista[0].chave}`, nome: 'Escrever a cobrança' }, { id: 'cancelar', nome: 'Agora não' }]);
  }

  /* ----- perguntas e atalhos ----- */

  const comandos = {
    ajuda: () => falar(['Oi! Me conte o que você atendeu, do seu jeito. Por exemplo:', '', ...frasesDeExemplo(dados).map((f) => `"${f}"`), '', 'Se mandar foto da agenda, cubra o nome dos pacientes.'].join('\n'), ATALHOS),
    obrigado: () => falar('Por nada. Estou aqui.'),
    assinatura() {
      falar('Plano, preço, pagamento e cancelamento ficam em Assinatura. No app, abra Mais e toque em Assinatura.');
      respostas.at(-1).rota = 'assinatura'; // no app, vira um atalho
      return true;
    },
    resumo() {
      const s = somarPartes(repasses());
      const falta = faltaChegar(s);
      if (!s.previsto) return falar('Você ainda não anotou nenhum atendimento. Me conte o primeiro!');
      return falar([`Ainda falta chegar ${real(falta)}.`, '', `• Vai chegar: ${real(s.aReceber)}`, ...(s.atrasado ? [`• Atrasou: ${real(s.atrasado)}`] : []), ...(s.faltando ? [`• Veio faltando: ${real(s.faltando)}`] : []), '', `Já recebido até hoje: ${real(s.recebido)}`].join('\n'), ATALHOS.slice(1));
    },
    faltou(t = '') {
      const { convenios, unidades } = interpretar(t, dados, hoje), donos = unidades.flat();
      const pendentes = repasses().filter((r) => ['faltando', 'atrasado'].includes(r.situacao) && !r.cobrado && (!convenios || convenios.includes(r.convenioId)) && (!donos.length || donos.includes(r.unidadeId)));
      const grupos = agrupar(pendentes, (r) => r.unidadeId);
      if (!grupos.length) return falar(NAO_PAGOU.test(t) ? 'Nenhum pagamento assim passou do prazo ainda. Veja quando cada um deve cair.' : 'Nada para cobrar. Está tudo em dia.', ATALHOS.slice(2));
      return falar(['De quem você quer cobrar?', '', ...grupos.map((g) => `• ${nomes.unidade(g.chave)}: ${[g.faltando && `${real(g.faltando)} a menos`, g.atrasado && `${real(g.atrasado)} atrasados`].filter(Boolean).join(' e ')}`)].join('\n'),
        grupos.slice(0, MUITAS).map((g) => ({ id: `unid:${g.chave}`, nome: nomes.unidade(g.chave), detalhe: real(g.faltando + g.atrasado) })), 'cobrar');
    },
    proximos() {
      const lista = agrupar(repasses().filter((r) => r.partes.aReceber > 0), (r) => `${r.vencimento}|${r.unidadeId}`).sort((a, b) => a.chave.localeCompare(b.chave)).slice(0, 5);
      if (!lista.length) return falar('Nenhum pagamento a caminho agora.', ATALHOS.slice(0, 2));
      return falar(['O que vai cair:', '', ...lista.map((g) => { const [dia, u] = g.chave.split('|'); return `• ${dataCurta(dia)}: ${nomes.unidade(u)}, ${real(g.aReceber)}`; })].join('\n'), ATALHOS.slice(0, 2));
    },
    /** O que foi anotado em um dia ou em um mês, com o convênio, o lugar ou o procedimento que ele citar. */
    dia(t = '') {
      const l = interpretar(t, dados, hoje), agora = hoje.slice(0, 7), mesDito = l.mes ?? MESES.findIndex((m) => t.split(/\W+/).includes(m)) + 1;
      if (l.variosDias) return falar('Pergunte de um dia só, por favor.');
      const mes = l.data ? null : mesDito ? `${hoje.slice(0, 4) - (mesDito > Number(agora.slice(5)) ? 1 : 0)}-${String(mesDito).padStart(2, '0')}` : l.mesPassado ? somarMeses(agora, -1) : /\bmes\b/.test(t) ? agora : null;
      if (!l.data && !mes && (l.erroData || /\b(semana|semanas|ano|anos|meses)\b/.test(t))) return falar(l.erroData === 'futuro' ? 'Esse dia ainda não chegou.' : l.erroData === 'invalida' ? 'Não reconheci esse dia. Escreva como 12/11, por favor.' : 'Isso eu ainda não respondo aqui. Veja no app, em Meus números.');
      const dia = l.data ?? hoje, procs = l.itens.flatMap((x) => x.procs ?? []), unidades = l.unidades.flat();
      if (l.estranhas.length) dizer(`Não reconheci "${l.estranhas.join('", "')}". Vou mostrar o resto.`);
      const lista = dados.lancamentos.filter((x) => (mes ? x.data.startsWith(mes) : x.data === dia) && (!procs.length || procs.includes(x.procedimentoId)) && (!l.convenios || l.convenios.includes(x.convenioId)) && (!unidades.length || unidades.includes(x.unidadeId)));
      const de = [...new Set([...procs.map(nomes.procedimento), ...(l.convenios ?? []).map(nomes.convenio), ...unidades.map(nomes.unidade)])].join(', ');
      const soma = real(lista.reduce((s, x) => s + x.qtd * x.valorUnit, 0)), em = mes ? `em ${mesLongo(mes)}` : quando(dia);
      if (!lista.length) return falar(!mes && dia === hoje && !de ? 'Hoje você ainda não anotou nada. Me conte o que fez.' : `${maiuscula(em)}${mes ? '' : ','} você não anotou nada${de ? ` de ${de}` : ''}.`);
      if (mes) return falar(`${maiuscula(em)} você anotou ${contar(lista.reduce((s, x) => s + x.qtd, 0), 'atendimento', 'atendimentos')}${de ? ` de ${de}` : ''}, ${soma}.`);
      const grupos = new Map();
      for (const x of lista) { const k = `${x.unidadeId}|${x.convenioId}|${x.procedimentoId}`; grupos.set(k, { ...x, qtd: x.qtd + (grupos.get(k)?.qtd ?? 0) }); }
      return falar([`${maiuscula(em)}, você anotou:`, '', ...[...grupos.values()].map((x) => `• ${nomes.procedimento(x.procedimentoId)}: ${x.qtd}, ${nomes.convenio(x.convenioId)}, ${nomes.unidade(x.unidadeId)}`), '', `Total: ${soma}`].join('\n'));
    },
    desfazer() {
      if (e.rascunho) { limparRascunho(); return falar('Tudo bem, não anotei nada.'); }
      const ainda = dados.lancamentos.filter((l) => e.ultimos?.includes(l.id));
      e.ultimos = null;
      if (!ainda.length) return falar('Não tenho nada recente para desfazer. Atendimento antigo se corrige no app, em Tudo que anotei. Pagamento, em Recebi.');
      for (const l of ainda) acoes.push({ metodo: 'DELETE', caminho: `lancamentos/${l.id}`, corpo: {} });
      return falar(`Pronto, desfiz: ${ainda.map((l) => `${nomes.procedimento(l.procedimentoId)}: ${l.qtd}, ${nomes.convenio(l.convenioId)}`).join('; ')}.`);
    },
  };

  function cobrar(lista) {
    if (!lista.length) return falar('Isso já foi resolvido.', ATALHOS.slice(0, 1));
    if (['atendi', 'pagar'].includes(e.rascunho?.tipo)) dizer('O que você estava anotando ficou de lado. Depois me conte de novo.');
    dizer('Encaminhe esta mensagem para o faturamento:');
    dizer(textoCobranca({ repasses: lista, nomes, medico: dados.usuario.nome }));
    e.rascunho = { tipo: 'cobranca', chaves: lista.map((r) => r.chave) };
    return perguntarEnvio();
  }
  const perguntarEnvio = () => falar('Já enviou? Se sim, eu marco e acompanho a resposta com você.', [{ id: 'enviei', nome: 'Já enviei' }, { id: 'cancelar', nome: 'Agora não' }], 'enviei');

  function escolher(id) {
    const i = id.indexOf(':'), tipo = i < 0 ? id : id.slice(0, i), valor = i < 0 ? '' : id.slice(i + 1);
    const r = e.rascunho;
    if (tipo === 'cmd') return aoLado(() => comandos[valor](), valor);
    if (tipo === 'unid') return cobrar(repasses().filter((x) => x.unidadeId === valor && ['faltando', 'atrasado'].includes(x.situacao) && !x.cobrado));
    if (tipo === 'cob') return cobrar(repasses().filter((x) => x.chave === valor && x.partes.faltando > 0));
    if (tipo === 'cancelar') { limparRascunho(); return falar('Tudo bem.', ATALHOS.slice(0, 1)); }
    if (!r) return falar('Essa conversa já terminou. O que você quer fazer agora?', ATALHOS);
    if (tipo === 'enviei') {
      acoes.push({ metodo: 'POST', caminho: 'repasses/acao', corpo: { acao: 'cobrar', quando: hoje, chaves: repasses().filter((x) => r.chaves.includes(x.chave)).map(chaveDe) } });
      limparRascunho(); e.ultimos = null;
      return falar('Marquei como cobrado. Quando cair, me conte o valor.');
    }
    if (tipo === 'sim') return r.tipo === 'pagar' ? registrarPagamento() : anotar();
    if (tipo === 'mudar') return falar(r.tipo === 'pagar' ? 'O que está errado? Escreva só o certo. Por exemplo: "R$ 4.200", "foi ontem" ou o nome do convênio.' : 'O que está errado? Escreva só o certo. Por exemplo: "foi ontem", "eram 4 consultas" ou o nome do lugar.', [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
    if (tipo === 'solto') r.numerosSoltos = [];
    if (tipo === 'local') trocarLugar(valor, null);
    if (tipo === 'proc') Object.assign(r.itens.find((x) => !x.procedimentoId), { procedimentoId: valor, procs: null });
    if (tipo === 'qtd') for (const x of r.itens) if (x.qtd > QTD_ALTA) x.qtdCerta = true;
    if (tipo === 'cada' || tipo === 'total') usarValorTotal(tipo === 'total');
    if (tipo === 'conv') { const todos = tudoJunto(r); for (const x of r.itens.filter((y) => !y.convenioId).slice(0, todos ? undefined : 1)) Object.assign(x, { convenioId: valor, convs: null }); }
    if (tipo === 'pag') Object.assign(r, { chaves: [valor], recuperar: null, escolhido: true });
    if (tipo === 'dif') Object.assign(r, { chaves: null, recuperar: valor, escolhido: true });
    if (tipo === 'valor') { if (r.tipo === 'pagar') r.valor = Number(valor); else { const x = r.itens.find((y) => y.valor == null); for (const y of r.itens) if (y.procedimentoId === x.procedimentoId && y.convenioId === x.convenioId) Object.assign(y, { valor: Number(valor), definir: true, respondido: true }); } }
    return seguir();
  }

  /** O valor dito era de cada um ou de todos juntos. Se a divisão não é exata, os centavos que sobram vão em parte deles. */
  function usarValorTotal(total) {
    const r = e.rascunho, x = r.itens.find((y) => y.valorTotal), v = x.valorTotal;
    x.valorTotal = null;
    const resto = total ? v % x.qtd : 0;
    Object.assign(x, { valor: total ? Math.floor(v / x.qtd) : v, definir: !resto });
    if (!resto) return;
    r.itens.splice(r.itens.indexOf(x) + 1, 0, { ...x, qtd: resto, valor: x.valor + 1 });
    x.qtd -= resto;
  }

  return { respostas, acoes, receber };
}

/** Frases prontas com os cadastros do próprio médico, para ele ver como é simples. */
export function frasesDeExemplo(dados) {
  // De preferência um lugar com um endereço só: o exemplo sai sem perguntas.
  const enderecos = (x) => x.locais.filter((l) => l.ativo).length || 99;
  const [u] = dados.unidades.filter((x) => x.ativo).sort((a, b) => enderecos(a) - enderecos(b));
  const [p] = dados.procedimentos.filter((x) => x.ativo);
  const conv = u && (dados.convenios.find((x) => x.ativo && x.id !== 'cat-particular' && aceita(u, x.id)) ?? dados.convenios.find((x) => x.ativo));
  if (!u || !p || !conv) return ['Hoje fiz 5 consultas Unimed no Hospital Central', 'Caiu 4.500 da Unimed'];
  return [`${u.nome}, hoje: 5 ${plural(p.nome.toLowerCase())} ${conv.nome}`, `Caiu 4.500, ${conv.nome}`, 'Quanto falta receber?'];
}

/** Resposta quando a mensagem não foi entendida. No meio de uma pergunta, repete as opções dela. */
export const semEntender = (estado) => (estado?.rascunho
  ? { texto: 'Não entendi. Toque em uma das opções ou escreva de outro jeito.', opcoes: estado.opcoes ?? [] }
  : { texto: 'Não entendi essa. Me diga quantos, o quê, o convênio e o lugar. Por exemplo: "5 consultas Unimed no Hospital Central".', opcoes: [] });
