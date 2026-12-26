// O assistente: entende o que o médico escreve ou fala e transforma em anotação.
// É o mesmo cérebro no WhatsApp, no app e na versão de teste. Função pura: recebe os dados e a mensagem,
// devolve as respostas e o que deve ser gravado. Nada é gravado sem o médico confirmar. A leitura da frase fica em leitura.js.
import {
  aceita, aCair, agrupar, chaveDoDeposito, chavesPara, contar, dataCurta, dataLonga, diaPorExtenso, dividirTotal, doLugar, faltaChegar, hojeISO, inteiros, juntar, lerDinheiro, mesLongo, montarRepasses, porDeposito, prever, quantoEntrou, real, realCurto, realEnxuto, semAcento, somarDias, somarMeses, somarPartes, textoCobranca, valorCombinado,
} from './dominio.js';
import { DA_UNIDADE, DE_TUDO, diaQueVem as lerDiaQueVem, DO_TOTAL, esconderNomes, interpretar, MESES, mesesPorExtenso, PAGOU, porAlgarismos, porExtenso, semDetalhe, tirarData, tirarEstado, TROCOU_O_DIA } from './leitura.js';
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
/** "A Vértice está em dia?", "tudo certo com a Amil?" */
const EM_DIA = '^(?!.*(?:\\d|assinatura|plano|mensalidade|\\beu\\b|estou|\\bto\\b)).*(?:\\b(?:ta|tao|esta|estao|tudo|quem) (?:tudo )?em dia\\b|\\btudo (?:certo|ok) com (?:o|a|os|as) )';
const COMANDOS = [
  ['desfazer', /^(desfaz|desfazer|apaga|apagar|errei)( isso| o ultimo| a ultima| tudo)?$/],
  ['ajuda', new RegExp([
    '^(?:(?:oi+|ola|opa|e ai|bom dia|boa tarde|boa noite)\\b\\W*)+(?:(?:tudo (?:bem|bom|certo|joia|tranquilo)|como (?:vai|(?:voce |vc )?esta)|doutora?|dra?|amig[oa]|pessoal)\\b\\W*)*$',
    '^(?:(?:eu )?(?:preciso de|quero) |me d[ae] )?(?:uma )?ajuda\\W*$', '^me ajud[ae]\\W*$', '^(?:menu|comecar|\\?+)$',
    '^(?:como (?:isso |voce |vc )?funciona|o que (?:voce|vc) (?:sabe |pode )?faz(?:er)?|o que (?:eu )?posso (?:perguntar|escrever|falar|dizer))(?: isso| aqui)?\\W*$',
    '^(?:tudo (?:bem|bom|certo|joia)|como vai(?: voce| vc)?|como (?:voce|vc) (?:esta|vai))\\?+$', '^(?:e )?(?:quem (?:e|eh) (?:voce|vc)|(?:voce|vc) (?:e|eh) (?:um |uma )?(?:robo|pessoa|humano|maquina|ia))\\W*$',
  ].join('|'))],
  ['lembrete', /^(?:(?:por favor|pode|voce|vc|quero que),? )*(?:me |voce me )?(?:lembr(?:a|e|ar)|avis(?:a|e|ar))\b|^(?:(?:por favor|pode|quero),? )*(?:cri|coloc|bot|p[oõ]e|faz|marc)\w* (?:um |uma )?(?:lembrete|alarme|aviso)\b/],
  ['tchau', /^(?:(?:ok|certo|entao|obrigad[oa]|valeu|beleza|bom dia|boa (?:tarde|noite)),? )*(?:tchau(?: tchau)?|ate (?:mais|logo|amanha|breve|a proxima)|abracos?|bom descanso)\W*$/],
  ['obrigado', /^(?:(?:muito|ok|certo|show|ta bom),? )*(?:obrigad[oa]|brigad[oa]|obg|valeu|vlw)(?:,? (?:mesmo|voce|doutora?|dra?|amig[oa]|viu|demais|pela ajuda|por tudo))*\W*$/],
  ['faltou', new RegExp([
    '^(faltou|faltando|atrasad[oa]s?)$', '^(?!.*\\d).*\\b(?:tem|teve|deu|houve|qual|quais|alguma)\\b(?!.*\\bentre\\b).*\\b(?:diferencas?|divergencias?)\\b', '\\btem (?:algo|alguma coisa|coisa) (?:de )?errad[oa]\\b', '\\b(?:onde|aonde|quanto|quem|o que)\\b.*\\b(?:perd(?:endo|i|emos)|perco)\\b',
    '\\b(?:ta|tao|esta|estao|anda|andam)\\b.*\\bdevendo\\b', '\\b(?:me )?dev(?:e|em) (?:me )?quanto\\b', '^(?:cade|kd|onde (?:esta|ta|foi parar|foi))\\b.*\\b(?:dinheiro|pagamentos?|repasses?|depositos?)\\b', '\\bdinheiro\\b.*\\b(?:parado|preso|perdido|pendente|em aberto)\\b', EM_DIA,
    '^(?:(?:quero|preciso|vou|vamos|pode) |(?:me )?ajud[ae] a )?(?:cobr(?:ar|a|e)|(?:(?:escrev|faz|faca|mand|prepar)\\w* (?:a |o |uma? )?(?:(?:mensagem|carta|texto|e-?mail|recado) (?:de |da |pra |para ))?)?cobranca)\\b(?!.*\\d.*\\b(?:por|cada|consultas?|exames?)\\b)',
    '\\b(?:o que|quem|algo|alguma coisa|alguem|algum)\\b.*\\bcobrar\\b', '\\b(?:o que|quem|quanto|qual|quais|algum|alguma|teve|houve|tem)\\b.*\\bglos\\w+',
    '\\b(o que|quem|quanto|qual|quais|algum|alguma|alguem)\\b.*\\b(faltou|faltando|dev(e|em)(?! (me )?(pagar|depositar|cair|entrar|chegar|receber|vir)\\b)|devendo|a menos|menor)\\b', '\\bquem\\b.*\\b(paga|pagam|pagou|pagaram)\\b.*\\b(menos|pouco|errado)\\b', '\\bquem nao (me )?pag\\w+\\b',
    '^(?:eu )?(?:ja )?cobrei\\b(?!.*\\d)', '^(?:eu )?(?:ja )?(?:mandei|enviei|escrevi)\\b.*\\bcobr(?:ando|anca)\\b', '\\bfaltam? (eu )?cobrar\\b', '\\b(tem|o que|quem|quanto|quantos|qual|quais)\\b.*\\batras(ad[oa]s?|ou|aram|o|am?)\\b', '\\b(pagamento|repasse|deposito|dinheiro)s?\\b.*\\batras(ad[oa]s?|ou|aram)\\b',
  ].join('|'))],
  ['proximos', /^(os )?proximos( (pagamentos|repasses|depositos|recebimentos))?\b|\b(?:quando|que dia)\b(?!.*\bultim[oa]\b).*\b(cai|caem|cair|recebo|receber|paga|pagam|pagar|deposita|depositam|depositar|entra|entram|entrar|chega|chegam|chegar|pagamentos?|repasses?|depositos?)\b|\bo que (?:(vai|vao|deve) (cair|chegar|entrar)|cai|entra|chega)\b/],
  ['resumo', new RegExp([
    '^(resumo|saldo)\\b', '\\b(quanto|quantos)\\b(?!.*\\b(deveria|era (para|pra)) ).*\\b(receber|faltam?|chegar|entrar|cair|cai|caem|entra|entram|chega|chegam|previst[oa]s?|recebi|recebemos|recebido|ganhei|ganhamos|caiu|cairam|entrou|entraram|veio|vieram|pagou|pagaram|depositou|depositaram|(va[io]|deve|devem) pagar)\\b',
    '\\b(o que|quais)\\b.*\\b(faltam?|vou receber)\\b', '^(?:e )?o que (?:(?:ja|que|eu) )*(?:caiu|entrou|recebi|recebemos|pagaram|depositaram)\\b', '\\bfaltam? (receber |chegar |cair |entrar )?quanto\\b', '\\b(recebi|recebemos|caiu|cairam|entrou|entraram|veio|vieram|pagou|pagaram|depositou|depositaram) quanto\\b', '\\btem\\b.*\\b(para|pra|a) (receber|cair|chegar|entrar)\\b',
  ].join('|'))],
  ['dia', new RegExp([
    '\\b(o que|quanto|quantos|quantas)\\b.*\\b(anotei|anotou|fiz|fizemos|atendi|atendemos|lancei|faturei|produzi|trabalhei|operei|realizei|dei|deu|rendeu)\\b', '\\b(anotei|fiz|atendi|lancei|faturei|produzi|deu|rendeu) (o que|quant[oa]s?)\\b',
    '^(?:o |a )?(?:total|fechamento|balanco|producao|faturamento|movimento|relatorio) (?:d[eoa]s?|deste|desse|em) ', '^(?:qual|quanto) (?:(?:e|eh|foi|esta|a|o|minha|meu) )*(?:producao|faturamento|movimento)\\b',
  ].join('|'))],
];
/** "Me manda o resumo do mês" pede o mesmo que "resumo do mês". */
const SEM_PEDIR = /^(?:(?:por favor|me|eu|quero|queria|gostaria|preciso|pode|voce|vc|mand\w+|pass[ae]r?|mostr\w+|envi\w+|faz|gera|da|de|ver|um|uma|o|a),? )+(?=(?:resumo|saldo|fechamento|relatorio|balanco|producao|faturamento|movimento|total)\b)/;

/** "Veio a menos", sem dizer quanto caiu: ele conta ou pergunta. Paciente que não veio é outra coisa. */
const DE_ESCOLHA = new Set('quero vou vamos pode ser cobrar cobra cobre da de do das dos a o as os e na no esse essa este esta primeiro primeira so por favor pfv sim ok hospital clinica para pra'.split(' '));
const VEIO_MENOS = /^(?!.*\b(?:pacientes?|gente|pessoas?|agenda)\b).*\b(?:(?:veio|vieram|vem|vindo)\b.*\b(?:menos|menor|faltando|incomplet[oa]s?|errad[oa]s?)|falt(?:ou|aram|ando) pagar)\b/;
const PERGUNTA = /^(quanto|quantos|quantas|qual|quais|quando|quem)\b/;
/** "Por convênio", "em cada lugar", "qual hospital me deve mais?": a mesma conta, separada. */
const CADA = /\b(?:em |no |na |d[eoa] )?(?:por|cada|quais|qual) (?:um d[oae]s? )?(?:(convenios?|planos?|operadoras?)|(lugar(?:es)?|hospita(?:l|is)|clinicas?|unidades?)|(cidades?|enderecos?|loca(?:l|is))|(mes(?:es)?)|(procedimentos?))\b|\bmes a mes\b/;
const GRUPOS = ['convenio', 'lugar', 'cidade', 'mes', 'procedimento'];
/** Em que a pergunta pede para separar, e a pergunta sem esse pedaço: "por hospital" não é um hospital. */
function lerCada(t) {
  const m = CADA.exec(t);
  return m ? { grupo: GRUPOS[m.slice(1).findIndex(Boolean)] ?? 'mes', resto: t.replace(m[0], ' ').replace(/\s+/g, ' ').trim() } : { grupo: null, resto: t };
}
/** "Quanto a Unimed paga por consulta?" pergunta do valor combinado. */
const DO_COMBINADO = /\b(?:pag(?:a|am)|valem?|valor(?:es)?|precos?|custam?|recebo|ganho|cobro)\b/;
/** "do Rio de Janeiro", "do PR" e "da BA", mas "de Campinas" e "de SP". */
const artigoDe = (cidade) => (/^(Rio de Janeiro|RJ|PR|CE|ES|AC|AP|AM|MA|PA|PI|RN|RS|TO|DF)$/.test(cidade) ? 'o' : /^(BA|PB)$/.test(cidade) ? 'a' : '');
/** De um valor combinado, sem dizer de qual procedimento. */
const VALORES = /\b(?:pag(?:a|am)|valem?|valor(?:es)?|precos?|custam?)\b/;
/** Dúvida de uso, ou a lista do que está cadastrado: a resposta é em que tela do app isso fica. */
const DE_USO = new RegExp([
  '^(?:como|onde)(?: que)?(?: eu| a gente| se)? (?:faco|faz|posso|consigo|vejo|ver|encontro|acho|fic|mud|troc|alter|cadastr|coloc|adicion|inclu|apag|exclu|corri[gj]|edit|baix|export|sai|cobr|anot|registr|lanc|us[ao]|configur|deslig|lig)', '^onde (?:esta|estao)\\b(?!.*\\b(?:dinheiro|pagamento|repasse|deposito)s?\\b)',
  '^(?:quais|que) (?:sao )?(?:os |as )?(?:meus |minhas )?(?:convenios|planos|lugares|hospitais|clinicas|unidades|procedimentos|exames|valores|precos)(?: (?:que )?(?:eu )?(?:tenho|atendo|faco|aceito|cadastrei)|(?: estao)? (?:cadastrad|ligad)[oa]s)?\\W*$',
  '^quant[oa]s (?:convenios|planos|lugares|hospitais|clinicas|unidades|enderecos) (?:eu )?(?:tenho|atendo|aceito|cadastrei)\\W*$',
].join('|'));
const ONDE_FICA = [
  [/\b(?:valor(?:es)?|precos?|tabela)\b/, 'em Mais, Convênios', 'convenios'], [/\b(?:anotac(?:ao|oes)|anotei|atendimentos?)\b/, 'em Mais, Tudo que anotei', 'lancamentos'], [/\b(?:convenios?|planos?)\b/, 'em Mais, Convênios', 'convenios'],
  [/\b(?:lugar(?:es)?|hospita(?:l|is)|clinicas?|consultorios?|unidades?|enderecos?|prazos?)\b/, 'em Mais, Onde eu atendo', 'unidades'], [/\b(?:procedimentos?|exames?|cirurgias?|consultas?|plant(?:ao|oes))\b/, 'em Mais, O que eu faço', 'procedimentos'],
  [/\b(?:senha|e-?mail|foto|nome|letra|tema|escuro|planilhas?|excel|baix\w+|lembretes?|sair)\b/, 'em Mais', 'cadastros'],
];
/** "Hoje não atendi", "folga", "nada não": não há o que anotar. */
const NADA_FEITO = /^(?:(?:hoje|hj|ontem|eu|foi|era|estava|tava|estou|to|dia de|de|nao),? )*(?:nada|folga|folguei|ferias|feriado|descansei|nao (?:atendi|trabalhei|fui|fiz|operei|tive|teve|houve)\b(?!.*\b(?:pag|receb|cobr|dinheiro|deposit|repasse)).*)(?: (?:hoje|ontem|nao|mesmo))*$/;
const TUDO_CERTO = /^(?:entendi|combinado|show|top|legal|otimo|joia|maravilha|ta (?:bom|certo)|tudo (?:bem|certo)|kk+|rs+|(?:ha)+|🙏|❤)\W*$/u;
/** "Glosa" é a palavra do médico para o que veio a menos. O valor glosado não é o valor que caiu. */
const GLOSA = /\bglos(?:as?|ou|aram|ad[oa]s?)\b/;
const VALOR_GLOSADO = /(\bglos[a-z]+)(?: de| no valor de)?:? (?:r\$ ?)?\d[\d.,]*(?: (?:mil|reais)\b)*|(?:r\$ ?)?\b\d[\d.,]*(?: (?:mil|reais))* de (glosas?\b)/gi;
/** "O paciente pagou 350 pela consulta": é o valor de um atendimento, e não um pagamento do lugar. */
const DO_PACIENTE = /\b(?:[oa]s? )?(?:pacientes?|clientes?)(?: j[áa])?(?: me| nos)? pag(?:ou|aram)(?: (?:r\$ ?)?(\d[\d.,]*)(?: reais)?)?/gi;
/** Já disse de quem é o valor: "a 150", "150 cada", "600 ao todo". */
const JA_DISSE = (t) => /\bcada\b|\ba (?:r\$ ?)?\d|\d(?: reais)? por [a-z]/.test(t) || DO_TOTAL.test(t); // "2 plantões por 3.300" não diz
/** É da parte que tinha vindo a menos, e não de um pagamento novo. */
const DA_DIFERENCA = /\b(?:recuper(?:ei|amos|ou)|diferenca|que falta(?:va|vam|ram|ou)|restante|o resto)\b/;
/** As palavras da pergunta. Sem elas, o que sobra é de quem ele pergunta. */
const DA_PERGUNTA = /\b(quant[oa]s?|quando|como|onde|quais|qual|quem|que(?! vem)|glos\w+|falt\w+|receb\w+|cheg\w+|entr(?:a|ar|ou|aram)|ca(?:i|ir|iu|iram|em)|pag(?:a|am|ar|ou|aram|amentos?)|pag[oa]s? pel[oa]s?(?! unidade)|deposit\w+|dev(?:e|em|er|endo|eria|eriam)|atras\w+|ganh\w+|cobr\w+|escrev\w+|mand(?:a|ar|e)|ajud\w+|menor|menos|mais|vou|vai|vao|vamos|ainda|tenho|tem|previst[oa]s?|pendentes?|abert[oa]s?|proxim[oa]s?|saldo|resumo|geral|brut[oa]|liquid[oa]|quer\w*|gostaria|precis\w+|saber|mostr\w+|diz\w*|ver|pode\w*|ate (?:hoje|agora|o momento))\b/g;
/** "Qual hospital me deve mais?" pergunta de todos, e não do lugar que tem "Hospital" no nome. */
const QUAL_DELES = /\b(?:quais|qual|que|algu(?:m|ma|ns|mas)|nenhuma?|cada) (?:hospita(?:l|is)|clinicas?|laboratorios?|consultorios?|lugar(?:es)?|unidades?|convenios?|planos?)\b/g;
/** Palavras de conversa. Nenhuma é nome de lugar ou de convênio, então nenhuma é avisada como nome que não conheço. */
const DE_CONVERSA = new Set(('nada ninguem alguem qualquer outro outra outros outras nunca algo algum alguma alguns algumas coisa coisas dinheiro grana valor valores conta contas banco voce voces eu nos gente senhor senhora dr dra amigo amiga pro pros faco fazer posso consigo queria gostaria me mim comigo ai la ali aqui ali entao tipo assim ne '
  + 'esta estao estou estamos estava estavam este deste neste esta desta nesta esse desse nesse essa dessa nessa isso isto disso nisso aquele aquela daquele daquela lugar lugares hospitais clinicas unidade unidades convenio convenios plano planos local locais consultorios '
  + 'fala fale falar falou sabe sabem consegue consegui conta conte contar informa informe passa passe olha olhe ve veja verifica verificar calcula calcular soma some mensagem carta texto email mail recado faz faca fazer fazendo seria sera sao ser e eh ha existe existem direito certo errado pouco muito quase mesmo realmente exatamente aproximadamente '
  + 'data datas prazo prazos ordem lista detalhe detalhes total totais soma medio media geral real reais mes meses ano anos dia dias semana semanas passado passada seguinte ultimo ultima ultimos ultimas primeiro primeira por favor porfavor pfv pf obrigado obrigada '
  + 'faturei faturamos faturou faturado faturamento produzi produzimos produziu produzido producao produtividade rendi rendeu rende rendimento trabalhei trabalhamos fechamento fechou fechei anotei anotado anotados anotada anotadas anotacao anotacoes lancado lancados registrado registrados registrei movimento balanco relatorio historico '
  + 'maior melhor pior mandei enviei escrevi cobrando caixa casa especie cheque bolso mao maos cofre poupanca extrato demonstrativo planilha app aplicativo sistema atraso espera andamento pendencia pendencias aberto haver breve vista metade numero numeros momento comparacao relacao conjunto perdendo perdi perco perdemos perdido perda cade kd parado preso divergencia divergencias incompleto faltando errada').split(' '));
/** Um período que eu não sei somar, para não responder com o total de tudo. */
const OUTRO_PERIODO = /\b(semanas?|quinzena|trimestre|semestre|anos|meses|dias|por ano|por mes|media)\b/;
const FEZ = /\b(fiz|fizemos|atendi|atendemos|realizei|anota|anote|anotar)\b/;
/** "Atendi mais 5" conta outro atendimento. "5", sozinho, corrige o de agora. */
const contaOutra = (l, t) => Boolean(l.data || l.erroData || l.unidades.length || l.locais.length || l.lugarEstranho) || FEZ.test(t) || /\b(mais|tambem)\b/.test(t);
/** Quem paga é o próprio lugar: "o hospital que paga", "é a unidade". */
const O_LUGAR_PAGA = /^(?:(?:e|eh|foi|e o|acho que|quem (?:me )?paga (?:e|eh)|pag[oa] pel[oa]|pel[oa]) )*(?:(?:o|a|propri[oa]|mesm[oa]) )*(?:unidade|hospital|clinica|upa|ubs|maternidade|santa casa|pronto socorro|consultorio|prefeitura|lugar)(?: mesm[oa])?(?: (?:que |quem )?(?:me )?paga)?$/;
const SEM_CONVENIO = /^(?:(?:e|eh|foi|por|pel[oa]) )*(?:nenhum|sem|nao (?:tem|teve|foi|e|eh|era|tinha))(?: por| pel[oa])?(?: nenhum)?(?: (?:convenio|plano)s?)?$/;
const MEIO_PLANTAO = /\b(?:meio(?: (?:periodo|turno)(?: d[eo])?)?|metade d[eo](?: um)?) plant(?:ao|oes)\b|(?:^|[^\d])(?:1 ?\/ ?2|\d+[.,]5|½) (?:de )?plant(?:ao|oes)\b|\bplant(?:ao|oes)\b(?: de \d+ ?h\w*)? e meio\b/;
const NAO_PAGOU = /\b(nao|nunca|nem)\b( me| nos)?( \w+)? (pagou|pagaram|caiu|cairam|recebi|entrou|entraram|depositou|depositaram|pingou)\b(?! (tudo|todos?|todas?|certo|direito|completo|inteiro))|\b(caiu|recebi|entrou) nada\b/;
const NEGOU = /\b(nao|nenhuma?|ninguem|zero|0|apagar?|apague|exclui|excluir|tirar?|tire|remover?|cancelar?|cancelou|cancelaram|cancelad[oa]s?|faltou|faltaram|desmarcou|desmarcaram)\b(?! (?:anotar|colocar|lancar|dizer|falar|contar))|\bsem\b(?! convenio)/;
const TIRAR = /^(por favor )?(apagar?|apague|exclui|excluir|tirar?|tire|remover?|sem|nao teve|nao fiz|nao tem|nenhuma?|cancelar?)\b/;
// O que pode acompanhar um valor em uma resposta curta: "é 150 cada", "eles pagam 150".
const JUNTO_DO_VALOR = new Set('na verdade no ao total todo tudo ta esta errado certo e eh sao foi foram era eram o a por de cada um uma so apenas acho que mais ou menos uns umas ele ela eles elas me paga pagam pagou valor preco vale custa reais real r caiu recebi entrou pingou deu sim ja'.split(' '));

const MUDAR = /\b(?:apag|delet|exclu|remov|mud|alter|corrig|troc|edit)\w+/;
const MEXER = /^(por favor,? )?(apag(a|ue|ar)|delet(a|e|ar)|exclu(i|a|ir)|remov(e|a|er)|mud(a|e|ar)|alter(a|e|ar)|corri(ge|ja|gir)|edit(a|e|ar)|tro(ca|que|car)(?! de\b))\b/;
const MUDAR_VALOR = /^(?:(?:por favor|eu|quero|queria|preciso|posso|como|onde|da|para|pra),? )*(?:mud|alter|corrig|troc|atualiz|reajust)\w*\b.*\b(?:valor(?:es)?|precos?|tabela)\b/;
const DE_GRACA = /^(nada|zero|(e |de )?(gratis|graca|cortesia)|nao (me )?(paga|pagam|recebo|cobro)( nada)?)$/;
/** Diz que o número que eu não entendi não quer dizer nada. */
const IGNORAR = /^(n|nao|nada|(pode )?ignorar?|nao (e|eh|era) nada|nao faz(em)? parte)$/;
const NAO_SEI = /^(ainda )?nao (sei|lembro)\b|^(sei la|nao faco ideia)$/;
/** O que pode acompanhar um número em "foram só 2" ou "nas 3 também". */
const JUNTO_DAS_VEZES = new Set('foram foi eram era sao teve fiz deu so apenas somente vez vezes tambem mesmo ao todo em na nas no nos as os a o de delas deles'.split(' '));
/** Quantas vezes, ou null se a frase diz mais do que isso. `todas` é o número do atendimento que veio junto. */
function vezesDitas(t, todas) {
  const [p, ...resto] = porAlgarismos(t).split(/[^a-z0-9]+/).filter((x) => x && !JUNTO_DAS_VEZES.has(x));
  if (!p || resto.length) return null;
  if (/^(tod|amb)[ao]s$/.test(p)) return todas;
  if (/^(nenhuma?|nada|nao|n|zero)$/.test(p)) return 0;
  return /^uma?$/.test(p) ? 1 : /^\d{1,3}$/.test(p) ? Number(p) : null;
}
/** Sobre o app que ele assina, e não sobre os atendimentos. "Plano" também é convênio, "teste" também é exame, e quem assina também assina guia. */
const DO_APP = '(?:app|aplicativo|sistema|minhaconta)';
const DA_ASSINATURA = new RegExp([
  '\\bfidelidade\\b', '^como (?:eu |se )?(?:fa(?:co|z) (?:para|pra) )?cancel\\w+\\W*$', '^quanto custa(?: isso| por mes)?\\W*$', '^(?:qual (?:e )?o )?preco\\W*$', '\\bassinaturas?\\b', '\\bmensalidades?\\b', '\\bassin(?:ar|o)\\b', '\\bboletos?\\b', '\\b(?:trocar|mudar|colocar|cadastrar|atualizar)\\b.*\\bcartao\\b',
  `\\b(?:custam?|cancel\\w+|desist\\w+|pagar|pago|sair) (?:de usar )?(?:pel|d)?(?:o|esse|este|meu)? ?${DO_APP}\\b`, `\\b(?:preco|valor) d(?:o|esse|este) ${DO_APP}\\b`, `\\b${DO_APP} (?:custa|e gratis|e gratuito|e pago)\\b`,
  '\\bteste (?:gratis|gratuito)\\b', '\\bmeu (?:periodo de )?teste\\b', '\\bdias de teste\\b', '\\b(?:acab\\w+|termin\\w+|venc\\w+) o (?:periodo de )?teste\\b',
  `\\b(?:custam? (?:o|os|cada|esse|este)|(?:preco|valor) d(?:o|os|esse|este)|(?:mud|troc|cancel)\\w* (?:de|(?:o )?meu)|cancelar o|(?:e|o) meu|(?:quais|conhecer|ver)(?: sao)? os|melhor) planos?(?: (?:${PLANOS.map((p) => semAcento(p.nome)).join('|')}))? ?\\??$`,
].join('|'));
const ASSINA_PAPEL = /\b(guias?|pacientes?|laudos?|receitas?|atestados?|prontuarios?|contratos?)\b/;
/** O que ainda vai acontecer não é anotado. */
const FUTURO = /\b(agendei|marquei|remarquei|vou (fazer|atender|operar|ter|dar)|tenho (\w+ )?(marcad|agendad)[oa]s?)\b/;
/** "Pix de 800 da SulAmérica" conta um pagamento sem dizer que caiu. */
/** "Pagamento da Vértice 4500 ontem" e "pix do Aroeira, 3 mil": o nome do pagamento com um valor do lado. Prazo, porcentagem, atraso e pergunta não contam que caiu. */
const NOME_DO_PAGAMENTO = /\b(?:pagamentos?|repasses?|depositos?|pix|transferencias?|ted|creditos?)\b/, COMECA_PELO_NOME = new RegExp(`^(?:\\S+ ){0,2}?${NOME_DO_PAGAMENTO.source}`);
const FALTOU_CONTAR = /^(?:(?:ah|opa|e|tambem|ainda),? )*falt(?:ou|aram) /;
const NAO_CAIU = /\b(?:prazo|dias|meses|vezes|parcelas?|por cento|atras\w*|venc\w*|previst\w*|previsao|falt\w*|menor|menos|esper\w*|combinad\w*|vai|vao|deve\w*)\b|%|\?$/;
/** "Faltaram 200 reais da Vértice": é o que faltou, e não o que caiu. */
const VALOR_QUE_FALTOU = /\bfalt(?:ou|aram|ando) (?:so |só |apenas |uns )?(?:r\$ ?\d[\d.,]*|\d[\d.,]* ?(?:reais|real|mil)\b|(?:\d{1,3}(?:\.\d{3})+|\d{3,})(?:,\d{2})?)/gi;
const DEPOSITO = /\bfalt(?:ou|aram|ando) (?:so |apenas |uns )?(?:r\$ ?\d|\d[\d.,]* ?(?:reais|real|mil)\b|\d{1,3}\.\d{3}|\d{3,})|\b(pix|deposito|transferencia|ted)( no valor)? de (r\$ ?)?\d|\b(veio|vieram|chegou|chegaram|mandou|mandaram|transferiu|transferiram|creditou|creditaram) (?:(?:so|apenas|somente|tudo|junto|juntos) )*(r\$ ?)?\d/;

export const CONVERSA_NOVA = { n: 0, rascunho: null, espera: null, opcoes: [], ultimos: null };

/**
 * Um passo da conversa. `entrada` é { texto }, { opcao } (botão tocado) ou { lido } (foto já lida).
 * Devolve { respostas: [{ texto, opcoes }], acoes: [{ metodo, caminho, corpo }], estado, naoEntendi }.
 */
export function conversar({ dados, hoje = hojeISO(), estado, entrada, novoId = () => crypto.randomUUID(), leFoto = false }) {
  const e = { ...CONVERSA_NOVA, ...structuredClone(estado ?? {}) };
  const c = criarContexto(dados, hoje, e, novoId, leFoto);
  const saida = c.receber(entrada);
  return { respostas: c.respostas, acoes: c.acoes, estado: semNomes(e), naoEntendi: saida === false };
}
/** O andamento da conversa pode ir para o banco. Só ficam códigos e contas: um nome que eu não reconheci, ou um número comprido, pode ser de um paciente. */
function semNomes(e) {
  const r = e.rascunho;
  if (r?.lugarEstranho) r.lugarEstranho = true;
  if (r?.numerosSoltos) r.numerosSoltos = r.numerosSoltos.map((n) => (n < 100 ? n : 0));
  return e;
}

function criarContexto(dados, hoje, e, novoId, leFoto) {
  const respostas = [], acoes = [];
  const achar = (lista, id) => lista.find((x) => x.id === id);
  const locais = new Map(dados.unidades.flatMap((u) => u.locais.map((l) => [l.id, { ...l, unidade: u }])));
  const nomes = {
    unidade: (id) => achar(dados.unidades, id)?.nome ?? 'Unidade removida', convenio: (id) => achar(dados.convenios, id)?.nome ?? 'Convênio removido',
    procedimento: (id) => achar(dados.procedimentos, id)?.nome ?? 'Procedimento removido',
    local: (id) => { const l = locais.get(id); return l ? `${l.nome ? `${l.nome}, ` : ''}${l.cidade}/${l.uf}` : 'Local removido'; },
  };
  const usos = (campo, filtro = () => true) => { const m = new Map(); for (const l of dados.lancamentos) if (filtro(l)) m.set(l[campo], (m.get(l[campo]) ?? 0) + 1); return (a, b) => (m.get(b.id) ?? 0) - (m.get(a.id) ?? 0); };
  const repasses = () => montarRepasses(dados, hoje), linhas = () => porDeposito(repasses()); // uma linha por pagamento, como no extrato
  const nomesDe = (lista) => juntar(lista.map((x) => nomes.convenio(x.convenioId))), delesTodos = (lista) => juntar(lista.map((x) => deQuem(nomes.convenio(x.convenioId), 'convenio')));
  const quando = (data) => (data === hoje ? `hoje, ${dataCurta(data)}` : data === somarDias(hoje, -1) ? `ontem, ${dataCurta(data)}` : `dia ${(data.slice(0, 4) === hoje.slice(0, 4) ? dataCurta : dataLonga)(data)}`);
  const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
  /** Serve para um item da anotação e para um da frase, que pode ter mais de um nome possível. */
  const ehPlantao = (x) => { const ids = x.procedimentoId ? [x.procedimentoId] : x.procs ?? []; return ids.length > 0 && ids.every((id) => achar(dados.procedimentos, id)?.tipo === 'plantao'); };
  const daUnidade = (convenioId) => DA_UNIDADE.test(nomes.convenio(convenioId));
  /** Plantão, quase sempre, quem paga é a própria unidade. Se isso já está combinado aqui, não pergunto: o resumo mostra o convênio, e ele corrige se não for. */
  const quemPagaPlantao = (unidade, localId, procedimentoId) => {
    const pagam = dados.convenios.filter((c) => c.ativo && aceita(unidade, c.id) && valorCombinado(dados.valores, { unidadeId: unidade.id, localId, convenioId: c.id, procedimentoId }) != null);
    return (pagam.find((c) => daUnidade(c.id)) ?? (pagam.length === 1 ? pagam[0] : null))?.id ?? null;
  };

  /** Cada pergunta tem um número. Um botão antigo, tocado depois, não responde a pergunta nova. */
  function falar(texto, opcoes = [], espera = null) {
    e.n += 1;
    e.espera = espera;
    e.opcoes = opcoes.map((o) => ({ ...o, id: `${e.n}|${o.id}` }));
    respostas.push({ texto, opcoes: e.opcoes });
    return true;
  }
  /** A resposta fica em outra tela: no app, ela vem com um botão que abre a tela. */
  const veja = (rota, texto, opcoes) => { falar(texto, opcoes); respostas.at(-1).rota = rota; return true; };
  const foraDaqui = () => { veja('numeros', 'Isso eu ainda não respondo aqui. Veja no app, em Meus números.', ATALHOS); respostas.at(-1).semResposta = true; return true; };
  const dizer = (texto) => { respostas.push({ texto, opcoes: [] }); };
  const ATALHOS = [{ id: 'cmd:resumo', nome: 'Quanto falta chegar' }, { id: 'cmd:faltou', nome: 'O que veio faltando' }, { id: 'cmd:proximos', nome: 'Próximos pagamentos' }];
  const limparRascunho = () => { e.rascunho = null; }, aberto = () => ['atendi', 'pagar'].includes(e.rascunho?.tipo); // a mensagem de cobrança já está pronta: não é nada pela metade
  const outroNome = (lista) => (lista.length > MUITAS ? ' Se não estiver na lista, escreva o nome.' : '');
  const novoRascunho = (l) => { e.rascunho = { tipo: 'atendi', data: l.data, itens: [], candidatos: null, localId: null }; };
  const numeroEscolhe = !['valor', 'valorPago', 'confirmar', 'corrigir', 'anotado', 'qtd', 'dia', 'solto', 'vezes'].includes(e.espera); // nas outras perguntas, "1" escolhe a primeira opção

  /** O valor de uma resposta curta. Se há algo além do valor, devolve null: a frase é lida inteira. */
  function valorDito(t) {
    const { texto, data, erro } = tirarData(porAlgarismos(mesesPorExtenso(t)), hoje);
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
    texto = texto.replace(VALOR_GLOSADO, '$1$2').replace(DO_PACIENTE, (x, valor) => (valor ? `R$ ${valor}` : ''));
    const cru = semAcento(texto).replace(/[\u{1f3fb}-\u{1f3ff}\ufe0f]/gu, '').trim().replace(/[.!,;]+$/, '').replace(/\s+/g, ' '), t = porExtenso(semDetalhe(cru, aberto()), dados);
    if (!t) return false;
    if (t.length > TEXTO_MAX) { dizer('Essa mensagem é grande demais para mim. Me conte em partes, por favor.'); return e.rascunho ? seguir() : true; }
    const tipo = e.rascunho?.tipo, tocar = (o) => escolher(o.id.split('|').slice(1).join('|'));
    if (/^\d{1,2}$/.test(t) && numeroEscolhe && e.opcoes[Number(t) - 1]) return tocar(e.opcoes[Number(t) - 1]);
    const pelaEtiqueta = e.opcoes.find((o) => [cru, t].includes(semAcento(o.nome)));
    if (pelaEtiqueta) return tocar(pelaEtiqueta);
    if (e.espera === 'conv' && (O_LUGAR_PAGA.test(t) || SEM_CONVENIO.test(t))) return semOperadora(O_LUGAR_PAGA.test(t));
    if (e.espera === 'caiu') {
      if (disseSim(t) || /^(ja )?caiu( sim)?$/.test(t)) return comecarPagamento({ unidades: [e.lembrados ?? []], locais: [] });
      if (NAO.test(t) || /^(ainda nao|nada|nada ainda|nao caiu|ainda nao caiu|nao recebi|ainda nao recebi)$/.test(t)) return e.lembrados?.length === 1 ? escolher(`unid:${e.lembrados[0]}`) : comandos.faltou();
      const v = valorDito(t);
      if (v) return comecarPagamento({ unidades: [e.lembrados ?? []], locais: [], dinheiro: v });
    }
    if (e.espera === 'cobrar') {
      const l = interpretar(t, dados, hoje), donos = [...new Set(l.unidades.flat())];
      // Só o nome dele, e mais nada: "a Vértice está em dia?" e "pagamento da Vértice 4500" são outro assunto. Uma letra errada no nome não atrapalha.
      const nomesDaqui = new Set(semAcento([...dados.unidades.flatMap((u) => [u.nome, ...u.locais.flatMap((x) => [x.nome, x.cidade, x.uf])]), ...dados.convenios.map((c) => c.nome)].join(' ')).split(/[^a-z0-9]+/));
      const sobra = t.split(/[^a-z0-9]+/).filter((p) => p && !nomesDaqui.has(p) && !DE_ESCOLHA.has(p));
      if (donos.length === 1 && !t.includes('?') && sobra.every((p) => !interpretar(t.replace(p, ' '), dados, hoje).unidades.length)) return escolher(`unid:${donos[0]}`);
    }
    if (e.espera === 'anotado') {
      if (disseSim(t)) return falar('Já está anotado.', [{ id: 'cmd:desfazer', nome: 'Desfazer' }], 'anotado');
      const l = interpretar(t, dados, hoje), corrige = /^(errei|opa|ops|na verdade|era|eram|foi|foram)\b/.test(t) && !l.itens.some((x) => x.procs && x.convs);
      const deDinheiro = NAO_PAGOU.test(t) || (!/^nao,/.test(t) && (PAGOU.test(t) || DEPOSITO.test(t)));
      if (!deDinheiro && (CANCELAR.test(t) || NAO.test(t) || /^nao,? /.test(t) || (l.soNumero && !contaOutra(l, t)) || corrige)) return falar('Já anotei. Quer que eu desfaça? Depois é só me contar de novo.', [{ id: 'cmd:desfazer', nome: 'Desfazer' }, { id: 'cancelar', nome: 'Deixar assim' }], 'anotado');
    }
    if (CANCELAR.test(t)) { limparRascunho(); return falar(['atendi', 'pagar'].includes(tipo) ? 'Tudo bem, não anotei nada.' : 'Tudo bem. Quando quiser, é só me contar.'); }
    if (tipo === 'cobranca' && /^(ja )?(enviei|mandei)$/.test(t)) return escolher('enviei');
    if (e.espera === 'enviei') {
      if (disseSim(t)) return escolher('enviei');
      if (NAO.test(t) || t === 'ainda nao') return escolher('cancelar');
    }
    if (e.espera === 'qtd' && disseSim(t)) return escolher('qtd');
    if (e.espera === 'qtd' && e.opcoes.some((o) => o.id.endsWith('|ehvalor')) && (/^(?:nao,? )?(?:e |eh |era |esse e |isso e )?(?:o )?(?:valor|preco)\b(?!.*\d)/.test(t) || valorDito(t) === noLugarDoValor().qtd * 100)) return escolher('ehvalor');
    if (e.espera === 'vezes') {
      const n = vezesDitas(t, vezesDoPar(e.rascunho.itens.find((x) => x.semConta))?.qtd);
      if (n != null) return escolher(`vezes:${n}`);
      if (disseSim(t)) return seguir(); // "sim" não diz quantas
    }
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
    if (!aberto() && MUDAR_VALOR.test(t) && !/\b(?:pagamento|repasse|deposito|cobranca|recebi|caiu|plano)\b/.test(t)) return veja('convenios', 'O valor combinado você muda no app, em Mais, Convênios.');
    if (!aberto() && (MEXER.test(t) || TROCOU_O_DIA.test(t)) && !COMANDOS[0][1].test(t) && t.includes(' ')) return falar('Fiquei em dúvida. Para mudar ou apagar algo que já anotou, abra no app Tudo que anotei.', [], e.espera);

    if (DE_USO.test(t)) return aoLado(() => comandos.uso(t));
    const pedido = t.replace(SEM_PEDIR, ''), comando = COMANDOS.find(([, padrao]) => padrao.test(pedido))?.[0];
    // "anota o que fiz hoje: 5 consultas" e "resumo de hoje: 5 consultas" são para anotar, não uma pergunta.
    if (comando && !(['dia', 'resumo'].includes(comando) && !PERGUNTA.test(t) && interpretar(pedido, dados, hoje).itens.some((x) => x.qtd != null))) return aoLado(() => comandos[comando](pedido), comando);
    if (e.espera === 'valor' || e.espera === 'valorPago') {
      if (tipo === 'atendi' && DE_GRACA.test(t)) return escolher('valor:0');
      if (NAO_SEI.test(t)) return falar(tipo === 'atendi' ? 'Tudo bem. Esse valor costuma estar no contrato ou no último pagamento. Quando souber, escreva só o número, como 120. Para deixar para depois, escreva "cancelar".' : 'Tudo bem. Olhe no banco e escreva só o valor. Para deixar para depois, escreva "cancelar".', [], e.espera);
      const v = valorDito(t), quantos = tipo === 'atendi' && v < 2000 && /^(foram|eram)\b/.test(t); // "foram 6" é quantidade
      if (v != null && !quantos && !(tipo === 'atendi' && DO_TOTAL.test(t))) return escolher(`valor:${v}`);
    }
    if (NAO_PAGOU.test(t)) { if (tipo === 'pagar') limparRascunho(); return aoLado(() => comandos.faltou(t)); }
    if ((GLOSA.test(t) || VEIO_MENOS.test(t)) && !PAGOU.test(t) && !DEPOSITO.test(t)) return aoLado(() => comandos.glosa(t));
    if (/^como (foi|foram)\b/.test(t)) return aoLado(() => comandos.dia(t));
    if (/^como (esta|estao|anda|vai|vao|ficou|estou)\b/.test(t)) return aoLado(() => comandos.resumo(t));
    const l = interpretar(texto, dados, hoje);
    if (/\?$/.test(t) && PAGOU.test(t) && l.dinheiro == null && tipo !== 'pagar') return aoLado(() => comandos.resumo(t, true)); // "a Vértice já pagou outubro?"
    if (l.dinheiro == null && l.itens.some((x) => x.procs) && !l.itens.some((x) => x.qtd != null) && DO_COMBINADO.test(t) && (PERGUNTA.test(t) || /^(o )?(valor|preco)s? d/.test(t))) return aoLado(() => comandos.combinado(t));
    if (PERGUNTA.test(t)) return aoLado(() => (VALORES.test(t) ? veja('convenios', 'Os valores de cada convênio ficam no app, em Mais, Convênios.') : foraDaqui()));
    if (!aberto() && !l.itens.length && NADA_FEITO.test(t)) return falar('Tudo bem, não anotei nada.');
    if (!aberto() && (disseSim(t) || TUDO_CERTO.test(t))) return falar('Certo. Não há nada esperando resposta. Quando quiser anotar, é só me contar.');
    if (tipo === 'cobranca') limparRascunho(); // mudou de assunto

    return entender(e.espera === 'dia' && /^\d{1,2}$/.test(t) ? `dia ${t}` : texto, t);
  }

  /** Não é de operadora nenhuma: ou o lugar paga, ou foi particular. */
  function semOperadora(oLugar) {
    const [x] = semConvenioAgora(e.rascunho), { unidade } = locais.get(e.rascunho.localId), ligados = dados.convenios.filter((c) => c.ativo && aceita(unidade, c.id));
    const casa = ligados.find((c) => daUnidade(c.id)), particular = ligados.find((c) => /^particular$/i.test(c.nome));
    if (casa && particular && !oLugar && !ehPlantao(x)) return falar('Foi particular ou quem paga é a própria unidade?', [particular, casa].map((c) => ({ id: `conv:${c.id}`, nome: c.nome })), 'conv');
    const certo = oLugar || ehPlantao(x) ? casa : casa ?? particular;
    const desligada = (oLugar || ehPlantao(x)) && dados.convenios.find((c) => c.ativo && daUnidade(c.id)); // só está desligada neste lugar, e o resumo avisa
    if (certo || desligada) return escolher(`conv:${(certo || desligada).id}`);
    dizer('Para isso, ligue "Pago pela unidade" no app, em Mais, Convênios.');
    return seguir();
  }

  /** Responde a uma pergunta feita no meio da anotação e volta para ela. */
  function aoLado(responder, comando) {
    const guardado = aberto() && comando !== 'desfazer' ? e.rascunho : null;
    if (!['desfazer', 'obrigado', 'tchau'].includes(comando)) limparRascunho();
    responder();
    if (!guardado) return true;
    for (const r of respostas) r.opcoes = []; // só valem os botões da pergunta que volta
    e.rascunho = guardado;
    dizer(guardado.tipo === 'pagar' ? 'Voltando ao seu pagamento.' : 'Voltando à sua anotação.');
    respostas.at(-1).volta = true; // no site, a anotação que a página escreveu sozinha não precisa voltar
    return seguir();
  }

  /** Uma frase inteira: o que ele fez, o que caiu, ou uma correção. */
  function entender(texto, t) {
    const pagando = e.rascunho?.tipo === 'pagar', anotando = e.rascunho?.tipo === 'atendi';
    if (anotando && FALTOU_CONTAR.test(t)) { // "faltou 4 ultrassons Serra", e não estava lá: ele esqueceu de dizer
      const { itens } = interpretar(texto, dados, hoje), jaTem = (x) => e.rascunho.itens.some((y) => x.procs.includes(y.procedimentoId) && x.convs.includes(y.convenioId));
      if (itens.length && itens.every((x) => x.qtd != null && x.procs && x.convs && !jaTem(x))) return entender(texto.replace(/\bfalt(?:ou|aram)\b/i, 'mais'), t.replace(/\bfalt(?:ou|aram)\b/, 'mais'));
    }
    const mudanca = e.rascunho && troca(t);
    const peloNome = !anotando && NOME_DO_PAGAMENTO.test(t) && !NAO_CAIU.test(t) && !PERGUNTA.test(t) && interpretar(texto, dados, hoje, { pagamento: true }).dinheiro != null;
    const l = interpretar(mudanca ? mudanca.entra : anotando ? texto : texto.replace(VALOR_QUE_FALTOU, ' '), dados, hoje, { pagamento: pagando || peloNome || DEPOSITO.test(t) });
    // "cada uma 130", "o valor é 130", "600 no total": o número é dinheiro, e não quantidade.
    const soValor = anotando && l.dinheiro == null && /\b(valor|preco|cada|vale|paga|pagam|custa|total|totaliz\w+)\b/.test(t) ? valorDito(t) : null;
    if (soValor != null) Object.assign(l, { dinheiro: soValor, itens: [], numerosSoltos: [], soNumero: false });
    if (l.temPaciente) dizer('Não precisa me mandar CPF nem nome de paciente. Eu não guardo isso.');

    const temProc = l.itens.some((x) => x.procs), fez = FEZ.test(t);
    // "5 consultas particular, recebi 800" é atendimento. "Recebi 1500 pelas 15 consultas" é pagamento.
    const naHora = /(?:[,;] ?|\be )(?:(?:ele|ela)s? )?(?:ja )?(?:me )?pag(?:ou|aram)\b/.test(t) && l.citados.length === 1 && /^particular$/i.test(nomes.convenio(l.citados[0])); // "1 consulta particular, pagou 350"
    const contou = temProc && !l.mes && l.itens[0].qtd != null && (naHora || (/^\d/.test(porAlgarismos(t)) && !/\b(pagou|pagaram|depositou|depositaram)\b/.test(t)));
    const pagou = (PAGOU.test(t) || (peloNome && COMECA_PELO_NOME.test(t)) || ((peloNome || DEPOSITO.test(t)) && !temProc)) && !anotando && !contou && (!temProc || l.mes || (l.mesPassado && !l.data) || (!fez && (l.dinheiro != null || /\b(pagou|pagaram|depositou|depositaram)\b/.test(t))));
    if (pagou || pagando) {
      // "Unimed e Bradesco pagaram 3500": um valor só para os dois é um depósito só.
      l.juntos ||= l.variosConvenios && !l.variosValores && (l.dinheiro ?? e.rascunho?.valor) != null;
      if ((l.variosConvenios && !l.juntos) || l.variosValores || new Set(l.unidades.flat()).size > l.unidades[0]?.length) { limparRascunho(); return falar(l.variosConvenios ? 'Me conte um convênio de cada vez, por favor. Comece pelo primeiro.' : 'Me conte um pagamento de cada vez, por favor. Comece pelo primeiro.'); }
      if (pagou && !pagando) return comecarPagamento({ ...l, diferenca: DA_DIFERENCA.test(t) });
      if (!mudanca && /^nao (e|era|eram|foi|foram)\b/.test(t)) return escolher('mudar');
      if (temProc && l.itens.some((x) => x.qtd != null) && l.dinheiro == null && !l.mes && !PAGOU.test(t)) { dizer('Vamos terminar este pagamento primeiro. Depois me conte os atendimentos.'); return seguir(); }
      return juntarPagamento(l) || (l.dinheiro == null && DEPOSITO.test(t)) ? seguir() : false;
    }

    if (MEIO_PLANTAO.test(t) && !dados.procedimentos.some((p) => p.ativo && /\b(meio|meia|metade)\b/.test(semAcento(p.nome)))) {
      const aviso = 'Eu só conto plantões inteiros. Para o meio plantão, cadastre no app, em Mais, O que eu faço, com o valor dele. Depois me conte de novo.';
      if (!e.rascunho) return falar(aviso, [], e.espera);
      dizer(aviso);
      return seguir();
    }
    if (entreDois(tirarData(porAlgarismos(t), hoje).texto)) return falar('Quantos foram? Me conte de novo com um número só.', [], e.espera);
    if (FUTURO.test(t) && l.itens.length) return falar('Eu anoto só o que já foi feito. Depois de atender, me conte.', [], e.espera);
    if (l.variosDias) return falar('Me conte um dia de cada vez, por favor. Comece pelo primeiro.', [], e.espera);
    if (anotando && TIRAR.test(t) && (l.itens.length || l.convenios)) return tirar(l);
    if (NEGOU.test(mudanca ? mudanca.entra : anotando ? t.replace(/^(nao|errado), ?/, '') : t)) { // "não, foram 5" é só uma correção
      if (anotando) return falar('Fiquei em dúvida. Escreva só o certo. Por exemplo: "foram 3" ou "foi ontem".', [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
      if (l.itens.length) return falar('Fiquei em dúvida. Me conte só o que foi feito, por exemplo: "5 consultas Unimed". Para apagar algo que já anotou, abra no app Tudo que anotei.');
    }
    if (l.contaErrada) return falar(`Você disse ${l.contaErrada.disse}, mas a soma dá ${l.contaErrada.deu}. Me conte de novo, com quantos foram de cada um.`, [], e.espera);
    if (l.convenioSolto || (!l.itens.length && l.variosConvenios)) return falar('Quantos foram de cada convênio? Me conte de novo, com o número antes de cada um.', [], e.espera);
    if (l.valoresSemDono.length && l.itens.length && !DO_TOTAL.test(t) && !(l.itens.length === 1 && l.itens[0].valor === l.valoresSemDono[0] && !l.variosValores)) return falar(`De qual atendimento é o valor ${real(l.valoresSemDono[0])}? Me conte de novo com o valor ao lado de cada um, como "1 consulta a 400".`, [], e.espera);
    if (anotando && PAGOU.test(t) && l.dinheiro != null && !temProc && (l.convenios || l.mes || l.unidades.length)) { dizer('Vamos terminar esta anotação primeiro. Depois me conte o pagamento.'); return seguir(); }
    if (e.espera === 'confirmar' && !mudanca && outraAnotacao(l)) { dizer('Vamos terminar esta anotação primeiro. Depois me conte a outra.'); return seguir(); }
    if (e.espera === 'solto') contouDeNovo(l);
    if (e.rascunho) return corrigir(l, t, mudanca) ? seguir() : false;

    if (!l.itens.length && l.convenios && fez && !pediuParaAnotar(t)) l.itens.push({ qtd: null, procs: null, convs: l.convenios, valor: l.dinheiro ?? null, falta: true }); // "atendi Unimed no Santa Maria"
    if (!l.itens.length) return false;
    const [um] = l.itens, sozinho = l.itens.length === 1, semLugar = !l.unidades.length && !l.locais.length;
    if (l.soNumero && !l.data && !l.erroData && semLugar && !FEZ.test(t) && !/\b(foram|mais|tambem)\b/.test(t)) return false;
    const combinado = um.qtd == null ? um.valor != null && /\b(vale|valem|paga(?! (?:em|no|na|com)\b)|pagam|custa)\b/.test(t) : um.qtd >= 50 && /\b(e|eh|para|pra) \d+$/.test(t); // "consulta da Unimed é 110"
    if (sozinho && combinado && !fez && !l.data && semLugar) return falar('Isso parece o valor combinado, e não um atendimento. Para guardar valores, abra no app Mais, Convênios.');
    if (sozinho && um.qtd == null && !um.convs && !fez && semLugar && /\b(foi|esta|estava|minha|meu)\b/.test(t)) return false; // "minha consulta foi cansativa"
    if (sozinho && !um.procs && !um.convs && um.qtd === 1 && /\buma?\b/.test(t) && !fez && !l.data && semLugar) return false; // "me ajuda com uma receita"
    // Quem responde ao aviso "Ontem você não anotou nada" fala daquele dia, mesmo que só responda depois.
    novoRascunho({ data: l.data ?? (e.espera === 'ontem' ? e.ontem ?? somarDias(hoje, -1) : hoje) });
    corrigir(l, t);
    return seguir();
  }

  /** "Anota aí a Unimed": ainda não contou nada. */
  const pediuParaAnotar = (t) => /\banot(?:a|e|ar)\b/.test(t) && !/\b(?:fiz|fizemos|atendi|atendemos|realizei)\b/.test(t);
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
    if (l.itens.some((x) => x.grupo)) for (const y of antes) y.grupo = y.eram = null; // só uma conta de "sendo" por vez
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
    const fora = [...new Set([...l.estranhas, ...l.juntas])];
    if (fora.length) dizer(`Não reconheci "${fora.join('", "')}". Se for novo, cadastre no app, em Mais.`);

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
    if (antes.length === 1 && l.itens.length === 1 && novo.procs && !novo.mais && !novo.procs.includes(antes[0].procedimentoId) && antes[0].procedimentoId && (pediu || /\b(era|eram)\b/.test(t) || (novo.qtd == null && /^(?:(?:nao|na verdade|errei|opa),? )*(?:foi|foram) (?!.*\b(?:tambem|mais)\b)/.test(t)))) { trocarProcedimento(antes[0], novo); return true; }

    if (!l.itens.length && l.convenios) {
      const sem = antes.filter((x) => !x.convenioId), casa = l.convenios.every(daUnidade);
      const deles = (lista) => { const so = lista.filter((x) => ehPlantao(x) === casa); return so.length ? so : lista; }; // "foi pela Amil" fala das consultas, e não do plantão
      for (const x of e.espera === 'conv' ? semConvenioAgora(r) : DE_TUDO.test(t) ? antes : deles(sem.length ? sem : antes)) porConvenio(x, l.convenios);
      mudou = true;
    }
    if (!l.itens.length && l.dinheiro != null && antes.length) {
      if (antes.length > 1) { dizer('Esse valor é de qual atendimento? Escreva o nome junto, como "consulta a 200".'); return true; }
      const [x] = antes, junto = x.qtd > 1 && !/\bcada\b/.test(t) && (DO_TOTAL.test(t) || PAGOU.test(t) || e.espera === 'solto'), exato = DO_TOTAL.test(t) && l.dinheiro % x.qtd === 0;
      if (junto && !exato) Object.assign(x, { valor: null, definir: false, valorTotal: l.dinheiro });
      else Object.assign(x, { valor: junto ? l.dinheiro / x.qtd : l.dinheiro, definir: true, respondido: false, valorTotal: null, cada: true });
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
    const tocados = new Set();
    // "Mais 3 visitas" soma. Já "12 consultas mais 3 visitas" é a frase inteira de novo, e os números trocam.
    if (antes.length && l.itens.some((x) => !x.mais && x.qtd != null)) for (const x of l.itens) x.mais = false;
    for (const x of l.itens) {
      mudou = true;
      const iguaisAele = antes.filter((y) => ehPlantao(y) === ehPlantao(x)), conv = new Set(iguaisAele.map((y) => y.convenioId)).size === 1 ? iguaisAele[0].convenioId : null;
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
        if (x.qtd != null) {
          const qtd = x.mais || tocados.has(alvo) ? alvo.qtd + x.qtd : x.qtd, dono = !x.mais && alvo.grupo && !alvo.eram ? antes.find((y) => y.eram && y.grupo === alvo.grupo) : null;
          if (dono) Object.assign(dono, dono.qtd + alvo.qtd > qtd ? { qtd: dono.qtd + alvo.qtd - qtd } : { eram: null }); // "eram 4 retornos": continuam 15 ao todo
          Object.assign(alvo, { qtd, semConta: false, eram: x.eram ?? null, grupo: x.grupo ?? (dono ? alvo.grupo : null) });
        }
        if (x.convs && unico(x.convs) !== alvo.convenioId) porConvenio(alvo, x.convs);
        if (x.valor != null || x.valorTotal) Object.assign(alvo, { valor: x.valor, definir: x.valor != null, respondido: false, valorTotal: x.valorTotal ?? null, cada: JA_DISSE(t) });
        tocados.add(alvo);
        continue;
      }
      const n = { qtd: x.qtd ?? 1, procedimentoId: unico(x.procs), procs: x.procs?.length > 1 ? x.procs : null, convenioId: unico(x.convs) ?? (x.convs || x.convEstranho || x.nomeEstranho ? null : conv), convs: x.convs?.length > 1 ? x.convs : null, valor: x.valor ?? null, definir: x.valor != null, valorTotal: x.valorTotal ?? null, cada: JA_DISSE(t), ...(x.falta && { falta: true }), ...(x.grupo && { grupo: x.grupo, eram: x.eram }) };
      n.semConta = Boolean(x.semConta || (x.qtd == null && !ehPlantao(n) && l.itens.length === 1 && antes.length === 1 && antes[0].qtd > 1 && n.convenioId === antes[0].convenioId)); // "3 colonoscopias" e, depois, "com polipectomia"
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
    for (const x of r.itens) x.eram = null;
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
      const n = r.numerosSoltos, varios = n.length > 1, esqueci = n.includes(0); // zero: um número grande, que eu não guardo de uma mensagem para outra
      return falar(`Não entendi ${esqueci ? `${varios ? 'alguns números' : 'um número'} que você escreveu` : `${varios ? 'os números' : 'o número'} ${n.join(', ').replace(/, (?=[^,]*$)/, ' e ')}`}. ${!esqueci && Math.max(...n) < 50 ? 'Me conte de novo, com o número antes de cada nome.' : 'Se for dinheiro, escreva R$ antes dele.'} Se não faz parte, toque em Pode ignorar.`,
        [{ id: 'solto', nome: 'Pode ignorar' }, { id: 'cancelar', nome: 'Cancelar' }], 'solto');
    }
    if (r.localId && !locais.has(r.localId)) { trocarLugar(null, null); dizer('Esse lugar não está mais no seu cadastro.'); }
    for (const x of r.itens) { // apagados no app enquanto a pergunta esperava
      if (x.convenioId && !achar(dados.convenios, x.convenioId)) porConvenio(x, null);
      if (x.procedimentoId && !achar(dados.procedimentos, x.procedimentoId)) Object.assign(x, { procedimentoId: null, valor: null, definir: false });
    }
    if (!r.localId) {
      const ditos = ativos.filter((x) => r.candidatos?.includes(x.id)), lista = (ditos.length ? ditos : ativos).sort(usos('localId'));
      if (r.lugarEstranho) return falar(`Não conheço ${r.lugarEstranho === true ? 'esse lugar' : `"${r.lugarEstranho}"`}. Foi em um destes? Se for um lugar novo, cadastre no app, em Mais, Onde eu atendo.`, lista.slice(0, MUITAS).map((x) => ({ id: `local:${x.id}`, nome: x.unidade.nome, detalhe: nomes.local(x.id) })), 'local');
      if (lista.length === 1) r.localId = lista[0].id;
      else {
        const mesma = new Set(lista.map((x) => x.unidade.id)).size === 1;
        return falar((mesma ? `Em qual endereço ${deQuem(lista[0].unidade.nome, 'lugar')}?` : 'Onde foi?') + outroNome(lista), lista.slice(0, MUITAS).map((x) => ({ id: `local:${x.id}`, nome: mesma ? x.cidade : x.unidade.nome, detalhe: nomes.local(x.id) })), 'local');
      }
    }
    const { unidade } = locais.get(r.localId);
    const semNome = r.itens.find((x) => !x.procedimentoId);
    if (semNome) {
      const lista = dados.procedimentos.filter((p) => p.ativo && (!semNome.procs || semNome.procs.includes(p.id))).sort(usos('procedimentoId', (l) => l.unidadeId === unidade.id));
      return falar(`${semNome.falta ? 'O que você fez? Se foi mais de um, escreva o número também.' : `Você fez ${semNome.qtd} de quê?`}${outroNome(lista)}`, lista.slice(0, MUITAS).map((p) => ({ id: `proc:${p.id}`, nome: p.nome })), 'proc');
    }
    const semConta = r.itens.find((x) => x.semConta);
    if (semConta) {
      const par = vezesDoPar(semConta);
      if (!(par?.qtd > 1)) { semConta.semConta = false; return seguir(); }
      return falar(`Foram ${par.qtd} de ${nomes.procedimento(par.procedimentoId)}. E ${nomes.procedimento(semConta.procedimentoId)}, quantas vezes? Toque ou escreva o número.`, [{ id: `vezes:${par.qtd}`, nome: `${par.qtd} também` }, { id: 'vezes:1', nome: 'Só 1' }], 'vezes');
    }
    const muitos = noLugarDoValor(); // "consulta Unimed 150": pode ser o valor
    if (muitos) {
      const semPreco = muitos.valor == null;
      return falar(`Foram mesmo ${contar(muitos.qtd, 'atendimento', 'atendimentos')} de ${nomes.procedimento(muitos.procedimentoId)}?${semPreco ? ` Se ${real(muitos.qtd * 100)} for o valor, toque em "É o valor".` : ''}`,
        [{ id: 'qtd', nome: 'Sim' }, ...(semPreco ? [{ id: 'ehvalor', nome: 'É o valor' }] : []), { id: 'mudar', nome: 'Não' }], 'qtd');
    }
    for (const x of r.itens) if (!x.convenioId && !x.convs && ehPlantao(x)) x.convenioId = quemPagaPlantao(unidade, r.localId, x.procedimentoId);
    const juntos = semConvenioAgora(r), [sem] = juntos;
    if (sem) {
      const plantao = ehPlantao(sem), daqui = dados.convenios.filter((x) => (sem.convs ? sem.convs.includes(x.id) : x.ativo && aceita(unidade, x.id))).sort(usos('convenioId', (l) => l.unidadeId === unidade.id));
      if (!daqui.length) { limparRascunho(); return falar(`Nenhum convênio está ligado em ${unidade.nome}. Ligue no app, em Mais, Onde eu atendo.`); }
      const casa = daqui.find((x) => daUnidade(x.id)), outros = daqui.filter((x) => x !== casa), lista = plantao && casa ? [casa, ...outros] : daqui;
      // Quem só tem Particular ligado não precisa dizer que a consulta foi particular, a não ser que o lugar já pague por ela.
      const usaCasa = casa && dados.lancamentos.some((l) => l.unidadeId === unidade.id && l.convenioId === casa.id && !ehPlantao(l));
      const certo = lista.length === 1 ? lista[0] : !plantao && !sem.convs && casa && !usaCasa && outros.length === 1 ? outros[0] : null;
      if (certo) { for (const x of juntos) Object.assign(x, { convenioId: certo.id, convs: null }); return seguir(); }
      const pergunta = juntos.length > 1 ? `${!plantao && r.itens.some(ehPlantao) ? 'Fora o plantão, foi' : 'Foi'} tudo por qual convênio?` : `${nomes.procedimento(sem.procedimentoId)} (${sem.qtd}): por qual convênio?`;
      return falar(`${pergunta}${plantao && casa ? ' Se quem paga é a própria unidade, toque em Pago pela unidade.' : ''}${outroNome(lista)}`, lista.slice(0, MUITAS).map((x) => ({ id: `conv:${x.id}`, nome: x.nome })), 'conv');
    }
    const combinado = (x) => valorCombinado(dados.valores, { unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId });
    // "4 consultas Unimed, R$ 400": quando passa muito do combinado, pode ser o total, e não o de cada uma.
    for (const x of r.itens) {
      const um = x.valor != null && x.qtd > 1 && !x.cada && !x.respondido ? combinado(x) : null;
      if (um > 0 && x.valor >= um * 1.5) Object.assign(x, { valor: null, definir: false, valorTotal: x.valor });
    }
    const doTotal = r.itens.find((x) => x.valorTotal);
    if (doTotal) return falar(`${real(doTotal.valorTotal)} é o valor de cada um ou do total?`, [{ id: 'cada', nome: 'De cada um' }, { id: 'total', nome: 'Do total' }], 'total');
    for (const x of r.itens) x.valor ??= combinado(x);
    const semValor = r.itens.find((x) => x.valor == null);
    if (semValor) {
      const convenio = nomes.convenio(semValor.convenioId), oQue = nomes.procedimento(semValor.procedimentoId), lugar = deQuem(unidade.nome, 'lugar').slice(1); // "o Hospital", "a Clínica"
      const quanto = /^particular$/i.test(convenio) ? `você recebe por ${oQue} particular n${lugar}` : `${lugar} te paga por ${oQue}${daUnidade(semValor.convenioId) ? '' : ` pelo convênio ${convenio.replace(/^conv[eê]nio /i, '')}`}`;
      return falar(`Quanto ${quanto}? Escreva só o valor, como ${ehPlantao(semValor) ? '1500' : '120'}. Eu guardo para as próximas.`, [], 'valor');
    }

    const total = r.itens.reduce((s, x) => s + x.qtd * x.valor, 0);
    const repetidos = r.itens.filter((x) => dados.lancamentos.some((l) => l.data === r.data && l.localId === r.localId && l.convenioId === x.convenioId && l.procedimentoId === x.procedimentoId));
    const linhas = r.itens.map((x) => `• ${nomes.procedimento(x.procedimentoId)}: ${x.qtd}, ${nomes.convenio(x.convenioId)}, ${real(x.valor)} cada`);
    const avisos = [
      repetidos.length && `você já tinha anotado ${nomes.procedimento(repetidos[0].procedimentoId)} neste dia e lugar. Isto vai somar.`,
      r.itens.some((x) => !aceita(unidade, x.convenioId)) && `${[...new Set(r.itens.filter((x) => !aceita(unidade, x.convenioId)).map((x) => nomes.convenio(x.convenioId)))].join(' e ')} está desligado neste lugar. Confira se é isso mesmo.`,
      r.totalDito && r.totalDito !== total && `você falou em ${real(r.totalDito)} no total, e a conta deu ${real(total)}.`,
    ].filter(Boolean);
    // "15 consultas, sendo 3 retornos": diz como dividiu, para quem quis dizer 15 e mais 3.
    const divididos = r.itens.filter((x) => x.eram).flatMap((x) => {
      const partes = r.itens.filter((y) => y !== x && y.grupo === x.grupo), porNome = partes.some((y) => y.procedimentoId !== x.procedimentoId);
      return partes.length ? [`De ${x.eram}, contei ${juntar([...partes, x].map((y) => `${y.qtd} ${porNome ? `como ${nomes.procedimento(y.procedimentoId)}` : `de ${nomes.convenio(y.convenioId)}`}`))}.`] : [];
    });
    return falar([`${r.origem === 'foto' ? 'Li isto na foto' : 'Entendi assim'}:`, '', `${maiuscula(quando(r.data))}`, `${unidade.nome}, ${nomes.local(r.localId)}`, ...linhas, '', `Total: ${real(total)}`,
      ...[...divididos, ...avisos.map((x) => `Atenção: ${x}`)].flatMap((x) => ['', x]), '', 'Posso anotar?'].join('\n'),
    [{ id: 'sim', nome: 'Pode anotar' }, { id: 'mudar', nome: 'Está errado' }, { id: 'cancelar', nome: 'Cancelar' }], 'confirmar');
  }

  /** O atendimento que foi dito com número, junto daquele que veio sem: "3 colonoscopias com polipectomia". */
  function vezesDoPar(x) {
    const { itens } = e.rascunho;
    return itens.slice(0, itens.indexOf(x)).findLast((y) => !y.semConta) ?? itens.find((y) => y !== x && !y.semConta);
  }

  /**
   * De quais atendimentos falta saber o convênio agora. O plantão é perguntado à parte, depois dos outros.
   * Os outros vão juntos, em "Foi tudo por qual convênio?", só quando nenhum nome ficou sem ser reconhecido.
   */
  function semConvenioAgora(r) {
    const sem = r.itens.filter((x) => !x.convenioId), outros = sem.filter((x) => !ehPlantao(x)), grupo = outros.length ? outros : sem;
    const juntos = grupo.every((x) => !x.estranho && !x.convs) && !r.itens.some((x) => x.convenioId && ehPlantao(x) === !outros.length);
    return juntos ? grupo : grupo.slice(0, 1);
  }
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

  const emAberto = () => repasses().filter((r) => aCair(r.partes) > 0).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const devia = (lista) => lista.reduce((s, x) => s + aCair(x.partes), 0);
  function comecarPagamento(l) {
    // Com o mesmo pedido, uma resposta que se perdeu e foi mandada de novo não soma duas vezes.
    e.rascunho = { tipo: 'pagar', pedido: novoId(), data: hoje, valor: null, unidades: null, locais: null, convenios: null, juntos: false, mes: null, chaves: null, recuperar: null, diferenca: Boolean(l.diferenca) };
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
    else if (l.erroData === 'vaga' && l.mesPassado) [novo.ano, novo.mes] = somarMeses(hoje.slice(0, 7), -1).split('-').map(Number); // "o pagamento do mês passado"
    else if (l.erroData) Object.assign(novo, { data: null, erroData: l.erroData });
    if (l.dinheiro != null) novo.valor = l.dinheiro;
    if (l.unidades.length) novo.unidades = l.unidades.flat();
    if (l.locais.length) novo.locais = l.locais.flat();
    if (l.convenios) Object.assign(novo, { convenios: l.juntos ? l.citados : l.convenios, juntos: false });
    if (l.juntos) novo.juntos = true;
    const dela = l.convenios || l.juntos ? [] : pagosPelaUnidade(l);
    if (repasses().some((x) => dela.includes(x.convenioId) && faltaChegar(x.partes) > 0)) novo.convenios = dela; // "caiu o plantão da UPA"
    if (l.mes || l.ano) Object.assign(novo, { mes: l.mes ?? r.mes, ano: l.ano });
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
    if (r.valor == null) return falar(`Quanto caiu na sua conta${r.juntos ? ', somando os convênios' : ''}? Escreva só o valor, como 4500.`, [], 'valorPago');
    const todos = emAberto();
    // O dinheiro também pode ser da diferença de um pagamento que veio faltando.
    const faltas = linhas().filter((x) => x.partes.faltando >= r.valor && x.juntos.some(serve) && (!r.juntos || x.juntos.length > 1));
    if (!r.chaves && !r.recuperar) {
      const abertos = r.diferenca && faltas.length ? [] : todos.filter(serve), grupos = agrupar(abertos, chaveDoDeposito).map((g) => g.lista).filter((l) => l.length > 1);
      const quantos = (r.juntos ? grupos : abertos).length + faltas.length;
      if (!quantos) { limparRascunho(); return falar(r.juntos && abertos.length ? 'Não achei esses convênios esperando um depósito só. Me conte um de cada vez, por favor.' : 'Não achei nenhum pagamento em aberto assim. Me diga o lugar, o convênio e o mês, ou confira no app, em Recebi.'); }
      const achado = r.duvida ? null : acharPagamento(r, abertos, faltas, grupos);
      if (Array.isArray(achado)) r.chaves = achado.map((x) => x.chave);
      else if (achado) r.recuperar = achado.chave;
      else {
        const linha = (x, resto) => `${mesLongo(x.competencia).split(' ')[0]}, ${nomes.unidade(x.unidadeId)}${qualEndereco(x.localId)}, ${resto}`, rotulo = (l) => (l.length > 1 ? `Os ${l.length} convênios juntos` : nomes.convenio(l[0].convenioId));
        // Os depósitos de vários e as diferenças entram na lista mesmo quando há muitos pagamentos em aberto.
        // Dos depósitos de vários, primeiro o que já deveria ter caído, e o de valor mais perto do que ele disse.
        const cabem = grupos.filter((l) => r.juntos || l.some((x) => aCair(x.partes) < r.valor)), longe = (l) => Math.abs(devia(l) - r.valor);
        cabem.sort((a, b) => (a[0].vencimento > r.data) - (b[0].vencimento > r.data) || longe(a) - longe(b));
        const depois = [...cabem.slice(0, r.juntos ? MUITAS : 2).map((l) => ({ id: `dep:${chaveDoDeposito(l[0])}`, nome: rotulo(l), detalhe: linha(l[0], realCurto(devia(l))) })),
          ...faltas.map((x) => ({ id: `dif:${x.chave}`, nome: rotulo(x.juntos), detalhe: linha(x, `faltaram ${realCurto(x.partes.faltando)}`) }))];
        const lista = [...(r.juntos ? [] : abertos).map((x) => ({ id: `pag:${x.chave}`, nome: nomes.convenio(x.convenioId), detalhe: linha(x, realCurto(aCair(x.partes))) })).slice(0, MUITAS - Math.min(depois.length, 3)), ...depois].slice(0, MUITAS);
        return falar(`Caiu ${real(r.valor)}. É de qual destes?${(r.juntos ? 0 : abertos.length) + cabem.length + faltas.length > lista.length ? ' Se não estiver na lista, escreva o convênio, o lugar, a cidade ou o mês.' : ''}`, lista, 'pagamento');
      }
    }
    if (r.recuperar) {
      const x = linhas().find((y) => y.chave === r.recuperar);
      if (!x || x.partes.faltando < r.valor) { r.recuperar = null; r.escolhido = false; return seguirPagamento(); }
      const resta = x.partes.faltando - r.valor;
      return falar([`Caiu ${real(r.valor)}, ${quando(r.data)}.`, '', `É da diferença ${delesTodos(x.juntos)}, atendimentos de ${mesLongo(x.competencia)}`, `${nomes.unidade(x.unidadeId)}, ${nomes.local(x.localId)}`, `Faltavam: ${real(x.partes.faltando)}`, resta ? `Ainda faltam ${real(resta)}.` : 'Com isso, fica certo.', '', 'Posso registrar?'].join('\n'), BOTOES_PAGAMENTO, 'confirmar');
    }
    const lista = todos.filter((x) => r.chaves.includes(x.chave)), [p] = lista;
    if (!lista.length) return jaRegistrado();
    if (lista.length > 1 && devia(lista) !== r.valor && new Set(lista.map(chaveDoDeposito)).size > 1) { r.chaves = null; r.duvida = true; return seguirPagamento(); } // com dias combinados diferentes, só dá para saber quando a conta fecha
    const { falta, sobra, jaCaiu, aindaVem } = comoFica(r, lista);
    const resultado = falta > 0 ? `Faltaram ${real(falta)}.` : sobra > 0 ? `Veio ${real(sobra)} a mais do que você anotou.` : 'Veio certinho.';
    return falar([`Caiu ${real(r.valor)}, ${quando(r.data)}.`, '', `${nomes.unidade(p.unidadeId)}, ${nomes.local(p.localId)}`, `${nomesDe(lista)}, atendimentos de ${mesLongo(p.competencia)}`,
      `Deveria cair: ${real(devia(lista))}${jaCaiu ? `, fora os ${real(jaCaiu)} que já caíram` : ''}`, resultado, ...(aindaVem ? [`Ainda vão chegar ${real(aindaVem)}.`] : []), '', 'Posso registrar?'].join('\n'), BOTOES_PAGAMENTO, 'confirmar');
  }
  /** " (Campinas)", quando o lugar tem mais de um endereço. Se a cidade se repete, vai o nome do endereço. */
  function qualEndereco(localId) {
    const { unidade, cidade, nome } = locais.get(localId);
    return unidade.locais.length < 2 ? '' : ` (${unidade.locais.filter((l) => l.cidade === cidade).length > 1 && nome ? nome : cidade})`;
  }
  /** O pagamento serve para o que a pessoa disse: lugar, convênio e mês. Ninguém paga um mês que ainda não começou. */
  function serve(x) {
    const r = e.rascunho;
    return (!r.unidades || r.unidades.includes(x.unidadeId)) && (!r.locais || r.locais.includes(x.localId)) && (!r.convenios || r.convenios.includes(x.convenioId)) && (!r.mes || Number(x.competencia.slice(5)) === r.mes) && (!r.ano || Number(x.competencia.slice(0, 4)) === r.ano) && x.competencia <= r.data.slice(0, 7);
  }
  /** De qual pagamento é o dinheiro, quando só um serve. Devolve a lista de convênios que caíram, a linha que tinha faltado ou null. */
  function acharPagamento(r, abertos, faltas, grupos) {
    const iguais = abertos.filter((x) => aCair(x.partes) === r.valor), certas = faltas.filter((x) => x.partes.faltando === r.valor);
    // Tudo o que o lugar devia naquele mês, mesmo com dias combinados diferentes.
    const exatos = agrupar(abertos, (x) => `${x.localId}|${x.competencia}`).map((g) => g.lista).filter((l) => l.length > 1 && devia(l) === r.valor);
    if (r.juntos) return exatos.length === 1 ? exatos[0] : grupos.length + faltas.length === 1 ? grupos[0] ?? faltas[0] : null;
    if (iguais.length + certas.length) return iguais.length + certas.length === 1 ? certas[0] ?? iguais : null;
    if (exatos.length === 1) return exatos[0];
    if (abertos.length + faltas.length === 1) return faltas[0] ?? abertos;
    // Grande demais para um convênio só, mas cabe no depósito de vários.
    const cabem = faltas.length || abertos.some((x) => aCair(x.partes) >= r.valor) ? [] : grupos.filter((l) => devia(l) >= r.valor);
    return cabem.length === 1 ? cabem[0] : null;
  }
  /** O que gravar e como a conta fica depois. A falta é só a deste depósito: a que já existia não conta de novo. */
  function comoFica(r, lista) {
    const corpo = dividirTotal(lista, r.valor, r.data, { pedido: r.pedido ??= novoId() }), todos = inteiros(lista, repasses()), antes = somarPartes(todos), depois = somarPartes(prever(dados, todos, corpo, hoje));
    return { corpo, jaCaiu: antes.recebido, falta: depois.faltando - antes.faltando, sobra: depois.veioAMais - antes.veioAMais, aindaVem: depois.aReceber };
  }
  function jaRegistrado() { limparRascunho(); return falar('Esse pagamento já está registrado. Para mudar algo, abra Recebi no app.', ATALHOS.slice(0, 1)); }
  function registrarPagamento() {
    const r = e.rascunho;
    if (r.recuperar) {
      const x = linhas().find((y) => y.chave === r.recuperar);
      if (!x || x.partes.faltando < r.valor) return jaRegistrado();
      acoes.push({ metodo: 'POST', caminho: 'repasses/acao', corpo: { acao: 'recuperar', quando: r.data, chaves: chavesPara('recuperar', x.juntos, r.valor), pedido: r.pedido ?? novoId() } });
      limparRascunho(); e.ultimos = null;
      return falar(x.partes.faltando > r.valor ? `Registrei. Ainda faltam ${real(x.partes.faltando - r.valor)}.` : 'Registrei. A diferença foi paga.', ATALHOS.slice(0, 1));
    }
    const lista = emAberto().filter((x) => r.chaves.includes(x.chave));
    if (!lista.length) return jaRegistrado();
    if (lista.length < r.chaves.length) { // uma parte foi registrada no app depois da pergunta
      Object.assign(r, { valor: null, chaves: lista.map((x) => x.chave), escolhido: true });
      return falar(`Uma parte desse dinheiro já está registrada no app. Quanto caiu só ${delesTodos(lista)}?`, [], 'valorPago');
    }
    const { corpo, falta, sobra, aindaVem } = comoFica(r, lista);
    acoes.push({ metodo: 'PUT', caminho: 'repasses', corpo: { lista: corpo } });
    limparRascunho(); e.ultimos = null; // "desfazer" não pode apagar os atendimentos de antes
    if (falta <= 0) return falar(aindaVem ? `Registrei. Ainda vão chegar ${real(aindaVem)}.` : sobra > 0 ? `Registrei. Veio ${real(sobra)} a mais do que você anotou.` : 'Registrei. Que bom que veio certo!', ATALHOS.slice(0, 1));
    return falar(`Registrei. Faltaram ${real(falta)}. Quer que eu escreva a cobrança?`, [{ id: `cob:${lista[0].chave}`, nome: 'Escrever a cobrança' }, { id: 'cancelar', nome: 'Agora não' }]);
  }

  /* ----- perguntas e atalhos ----- */

  /** A pergunta sem as palavras de perguntar, e os nomes dela que não estão no cadastro. */
  function lerPergunta(t) {
    const { texto, estados, estranhas } = tirarEstado(t, dados), l = interpretar(texto.replace(QUAL_DELES, ' ').replace(DA_PERGUNTA, ' '), dados, hoje), semConversa = (n) => n.split(/\s+/).filter((p) => !DE_CONVERSA.has(semAcento(p))).join(' ').replace(/^(?:(?:de|do|da|dos|das|no|na|ao|com|em|e)(?: |$))+/, '');
    return { l, estados, cidades: [...l.locais.flat(), ...estados.flatMap((x) => x.ids)], estranhos: [...new Set([...estranhas, ...[...l.soltas, ...l.estranhas, l.lugarEstranho?.nome, l.lugarDeixado].filter(Boolean).map(semConversa).filter(Boolean)])] };
  }
  const semData = (t) => esconderNomes(porAlgarismos(mesesPorExtenso(t)), dados), diaQueVem = (t) => lerDiaQueVem(semData(t), hoje);
  /** Quem paga o plantão quase sempre é a própria unidade: "dos plantões", sem dizer o convênio, é o que ela paga. */
  function pagosPelaUnidade(l) {
    const procs = (l.itens ?? []).flatMap((x) => x.procs ?? []);
    if (!procs.length || l.citados?.length || procs.some((id) => achar(dados.procedimentos, id)?.tipo !== 'plantao')) return [];
    return dados.convenios.filter((c) => c.ativo && daUnidade(c.id)).map((c) => c.id);
  }
  /** De quem é a pergunta: o lugar, a cidade e o convênio que ele citou. Um nome que não está no cadastro é avisado. "separa" é para quem também separa por procedimento. */
  function filtrar(t, avisar = true, separa = false) {
    const { l, estados, cidades, estranhos } = lerPergunta(t), unidades = l.unidades.flat(), todos = [...locais.values()];
    const dentro = todos.filter((x) => (!unidades.length || unidades.includes(x.unidade.id)) && (!cidades.length || cidades.includes(x.id)));
    const aqui = unidades.length || cidades.length ? (dentro.length ? dentro : todos.filter((x) => unidades.includes(x.unidade.id))).map((x) => x.id) : null;
    const ditas = [...new Set(l.locais.flat().map((id) => locais.get(id)).map((x) => (x.nome && !t.includes(semAcento(x.cidade)) && t.includes(semAcento(x.nome)) ? x.nome : x.cidade))), ...estados.map((x) => x.uf)], cidade = juntar(ditas), artigo = artigoDe(ditas[0]), daqui = [...new Set(unidades.map(nomes.unidade))];
    const procs = l.itens.flatMap((x) => x.procs ?? []), dela = separa ? [] : pagosPelaUnidade(l), plantoes = dela.length > 0, citados = plantoes ? dela : l.citados; // os outros procedimentos, eu ainda não separo
    const nome = juntar([...daqui.map((n, i) => `${deQuem(n, 'lugar')}${cidade && i === daqui.length - 1 ? ` (${cidade})` : ''}`), ...(cidade && !daqui.length ? [`d${artigo || 'e'} ${cidade}`] : []), ...citados.map((id) => deQuem(nomes.convenio(id), 'convenio'))]);
    if (estranhos.length) dizer(`Não reconheci "${estranhos.join('", "')}".${nome ? '' : ' A resposta é de todos os lugares.'}`);
    if (avisar && !separa && procs.length && !plantoes) dizer('Por procedimento eu ainda não separo. A resposta vale para todos.');
    const onde = juntar([...daqui.map((n, i) => `n${doLugar(n).slice(1)}${cidade && i === daqui.length - 1 ? ` (${cidade})` : ''}`), ...(cidade && !daqui.length ? [`${artigo ? `n${artigo}` : 'em'} ${cidade}`] : [])]);
    const so = { locais: aqui, convenios: [...new Set(citados)] };
    return { l, nome, onde, procs, so, citados: so.convenios, de: nome && ` ${nome}`, serve: soDestes(so) };
  }
  /** Só os lugares e os convênios de que ele falou. Sem filtro, vale tudo. */
  function soDestes(so) { return (x) => (!so?.locais || so.locais.includes(x.localId)) && (!so?.convenios.length || so.convenios.includes(x.convenioId)); }
  /** O mês ("2026-11") ou o ano ("2026") de que ele fala, ou null. O nome de um mês é o mais próximo: em dezembro, "janeiro" ainda vem e "novembro" já foi. */
  function periodoDe(frase, l, jaFoi) {
    const t = semData(frase), agora = hoje.slice(0, 7), ditos = [...new Set(t.split(/[^a-z_]+/).filter((p) => MESES.includes(p)))], n = l.mes ?? MESES.indexOf(ditos[0]) + 1;
    if (ditos.length > 1) return 'varios';
    const ano = Number(/\b20\d\d\b/.exec(t)?.[0]) || (/\bano passado\b/.test(t) ? agora.slice(0, 4) - 1 : /\b(ano que vem|proximo ano)\b/.test(t) ? Number(agora.slice(0, 4)) + 1 : /\b(este|esse|neste|nesse|deste|desse|no|do) ano\b/.test(t) ? Number(agora.slice(0, 4)) : 0);
    if (n && ano) return `${ano}-${String(n).padStart(2, '0')}`;
    if (!n && ano) return String(ano);
    if (/\b(mes que vem|proximo mes)\b/.test(t)) return somarMeses(agora, 1);
    if (/\bmes passado\b/.test(t)) return somarMeses(agora, -1);
    if (!n) return /\bmes\b/.test(t) ? agora : null;
    const faz = (Number(agora.slice(5)) - n + 12) % 12;
    return somarMeses(agora, jaFoi || faz <= 6 ? -faz : 12 - faz);
  }
  const nomeDoPeriodo = (p) => (p.length === 4 ? p : mesLongo(p));
  /** Um depósito de vários convênios, dos quais ele só pergunta de alguns. */
  const partido = (serve) => (l) => l.juntos.length > 1 && l.juntos.some(serve) && !l.juntos.every(serve);
  /**
   * Uma linha por convênio, lugar, cidade ou procedimento, do maior para o menor. "soma" recebe o que é de cada um.
   * De um depósito de vários convênios não se sabe quanto foi de cada um: a resposta diz que é uma estimativa.
   */
  function separar(grupo, lista, soma, titulo, dizerValor = real) {
    const [chave, chamar] = { convenio: ['convenioId', nomes.convenio], lugar: ['unidadeId', nomes.unidade], procedimento: ['procedimentoId', nomes.procedimento], cidade: ['localId', (id) => `${nomes.unidade(locais.get(id)?.unidade.id)}, ${nomes.local(id)}`] }[grupo];
    const de = new Map();
    for (const x of lista) de.set(x[chave], [...(de.get(x[chave]) ?? []), x]);
    const cada = [...de].map(([id, l]) => ({ nome: chamar(id), valor: soma(l), l })).filter((x) => x.valor > 0 || dizerValor !== real).sort((a, b) => b.valor - a.valor), meus = new Set(lista.map((r) => r.chave));
    const estimativa = grupo === 'convenio' && linhas().some((l) => l.juntos.length > 1 && l.depositos.length && l.juntos.some((r) => meus.has(r.chave)));
    return veja('numeros', [`${titulo}:`, '', ...cada.slice(0, MUITAS).map((x) => `• ${x.nome}: ${dizerValor(x.valor, x.l)}`), ...(cada.length > MUITAS ? [`E mais ${cada.length - MUITAS}.`] : []), ...(estimativa ? ['', 'Parte caiu com vários convênios juntos. Por isso, quanto é de cada um é uma estimativa.'] : [])].join('\n'));
  }
  /** Os últimos doze meses que têm alguma coisa, do mais novo para o mais antigo. */
  function mesAMes(titulo, doMes) {
    const cada = Array.from({ length: 12 }, (_, i) => somarMeses(hoje.slice(0, 7), -i)).map((m) => [m, doMes(m)]).filter(([, v]) => v);
    return cada.length ? veja('numeros', [`${titulo}:`, '', ...cada.map(([m, v]) => `• ${mesLongo(m)}: ${v}`)].join('\n')) : null;
  }
  /** O que deve cair em um dia que ainda vem. Se não houver nada, diz qual é o próximo. */
  function falarDoDia(dia, t, { de, serve }) {
    const vem = porDia(repasses().filter((r) => serve(r) && r.partes.aReceber > 0 && r.vencimento >= dia)), daquele = vem.filter((g) => g.chave.startsWith(dia)).sort((a, b) => b.aReceber - a.aReceber), soma = (l) => l.reduce((s, g) => s + g.aReceber, 0);
    const semana = diaPorExtenso(dia).split(/[-,]/)[0], nome = dia === hoje ? `Hoje, ${dataCurta(dia)},` : dia === somarDias(hoje, 1) ? `Amanhã, ${dataCurta(dia)},` : t.includes(semAcento(semana)) ? `${maiuscula(semana)}, ${dataCurta(dia)},` : `Dia ${dataCurta(dia)}`;
    if (!daquele.length) {
      const proximo = vem[0]?.chave.split('|')[0];
      return falar(`${nome} não há nenhum pagamento previsto${de}.${proximo ? ` O próximo deve cair dia ${dataCurta(proximo)}: ${real(soma(vem.filter((g) => g.chave.startsWith(proximo))))}.` : ''}`, ATALHOS);
    }
    return falar([`${nome} devem cair ${real(soma(daquele))}${de}.`, ...(daquele.length > 1 ? ['', ...daquele.map((g) => `• ${nomes.unidade(g.chave.split('|')[1])}: ${real(g.aReceber)}`)] : [])].join('\n'), ATALHOS);
  }
  /** Uma linha por dia e por lugar. */
  const porDia = (lista) => agrupar(lista, (r) => `${r.vencimento}|${r.unidadeId}`).sort((a, b) => a.chave.localeCompare(b.chave));
  const linhaDoDia = ({ chave }, valor) => { const [dia, u] = chave.split('|'); return `• ${dataCurta(dia)}: ${nomes.unidade(u)}, ${real(valor)}${dia < hoje ? ', já passou do dia' : ''}`; };

  const comandos = {
    ajuda: () => falar(['Oi! Me conte o que você atendeu, do seu jeito. Por exemplo:', '', ...frasesDeExemplo(dados, hoje).map((f) => `"${f}"`), ...(leFoto ? ['', 'Se mandar foto da agenda, cubra o nome dos pacientes.'] : [])].join('\n'), ATALHOS),
    obrigado: () => falar('Por nada. Estou aqui.'),
    tchau: () => falar('Até mais!'),
    assinatura() {
      return veja('assinatura', 'Plano, preço, pagamento e cancelamento ficam em Assinatura. No app, abra Mais e toque em Assinatura.');
    },
    /** Quanto falta ou quanto já veio: de tudo, ou só do lugar, do convênio e do mês que ele citou. Em "já pagou outubro?", outubro é o mês em que ele atendeu. */
    resumo(frase = '', doAtendido = false) {
      const { grupo, resto: t } = lerCada(frase);
      const recebi = !(doAtendido && grupo == null) && /\b(recebi|recebemos|recebido|ganhei|ganhamos|caiu|cairam|entrou|entraram|veio|vieram|pagou|pagaram|depositou|depositaram)\b/.test(t) && !/\b(falta|faltam|vou|vai|nao)\b/.test(t);
      const { l, nome, de, serve } = filtrar(t), mes = periodoDe(t, l, recebi || doAtendido), dia = recebi ? l.data : null, queVem = recebi || doAtendido ? null : diaQueVem(t);
      if (queVem) return falarDoDia(queVem, t, { de, serve });
      if (mes === 'varios') return falar('Pergunte de um mês de cada vez, por favor.', ATALHOS);
      if (!mes && !dia && !/\bsemana que vem\b/.test(t) && OUTRO_PERIODO.test(t)) return foraDaqui();
      const periodo = dia ?? mes, estimativa = linhas().some((x) => partido(serve)(x) && (!periodo || x.competencia.startsWith(periodo) || x.depositos.some((y) => y.quando.startsWith(periodo))));
      const comNota = (texto, opcoes) => falar(`${texto}${estimativa ? '\n\nParte caiu junto com outros convênios. Por isso, quanto é de cada um é uma estimativa.' : ''}`, opcoes);
      const lista = repasses().filter(serve), s = somarPartes(lista), maiusculo = (texto) => (nome ? `${maiuscula(nome)}, ${texto}` : maiuscula(texto));
      if (!s.previsto && !s.recebido) return falar(nome ? `Você ainda não anotou nenhum atendimento${de}.` : 'Você ainda não anotou nenhum atendimento. Me conte o primeiro!');
      if (grupo === 'procedimento') return foraDaqui();
      if (recebi) {
        if (grupo === 'mes') return mesAMes(`O que você recebeu${de}, mês a mês`, (m) => { const v = quantoEntrou(lista, m); return v && real(v); }) ?? falar(`Você ainda não registrou nenhum pagamento${de}.`, ATALHOS);
        if (grupo && (dia || mes ? quantoEntrou(lista, dia ?? mes) : s.recebido)) return separar(grupo, lista, (l) => (dia || mes ? quantoEntrou(l, dia ?? mes) : somarPartes(l).recebido), `O que você recebeu${de}${dia ? ` ${quando(dia)}` : mes ? ` em ${nomeDoPeriodo(mes)}` : ''}`);
        if (!mes && !dia) return comNota(`${maiusculo(s.recebido ? `você já recebeu ${real(s.recebido)}.` : 'você ainda não recebeu nada.')} ${faltaChegar(s) ? `Ainda falta chegar ${real(faltaChegar(s))}.` : 'Não falta chegar nada.'}`, ATALHOS);
        const caiu = quantoEntrou(lista, dia ?? mes), em = dia ? `${maiuscula(quando(dia))}${dia < somarDias(hoje, -1) ? '' : ','}` : `Em ${nomeDoPeriodo(mes)}`;
        return caiu ? comNota(`${em} caíram ${real(caiu)}${de}.`, ATALHOS) : falar(`${em} você não registrou nenhum pagamento${de}.`, ATALHOS);
      }
      if (!mes && l.erroData === 'futuro') return comandos.proximos(t);
      if (!doAtendido && mes && mes >= hoje.slice(0, mes.length)) { // este mês, este ano e os que vêm: pelo dia em que deve cair
        const dias = porDia(lista.filter((r) => aCair(r.partes) > 0 && r.vencimento.startsWith(mes)));
        if (!dias.length) return falar(`Em ${nomeDoPeriodo(mes)} não há nenhum pagamento previsto${de}. Eu conto só o que você já anotou.`, ATALHOS);
        if (grupo && grupo !== 'mes') return separar(grupo, lista.filter((r) => r.vencimento.startsWith(mes)), (l) => l.reduce((x, r) => x + aCair(r.partes), 0), `O que deve cair${de} em ${nomeDoPeriodo(mes)}`);
        return falar([`Em ${nomeDoPeriodo(mes)} devem cair ${real(dias.reduce((x, g) => x + aCair(g), 0))}${de}.`, '', ...dias.slice(0, MUITAS).map((g) => linhaDoDia(g, aCair(g))), ...(dias.length > MUITAS ? [`E mais ${dias.length - MUITAS} depois.`] : [])].join('\n'), ATALHOS);
      }
      const p = mes ? somarPartes(lista.filter((r) => r.competencia.startsWith(mes))) : s; // mês que já passou: pelo que foi atendido nele
      if (mes && !p.previsto) return falar(`Em ${nomeDoPeriodo(mes)} você não anotou nenhum atendimento${de}.`, ATALHOS);
      if (!faltaChegar(p)) return comNota(`${mes ? `Dos atendimentos de ${nomeDoPeriodo(mes)}${de}, não` : maiusculo('não')} falta chegar nada. Já caíram ${real(p.recebido)}.`, ATALHOS);
      if (grupo === 'mes') return mesAMes(`O que falta chegar${de}, pelo mês em que você atendeu`, (m) => { const v = faltaChegar(somarPartes(lista.filter((r) => r.competencia === m))); return v && real(v); });
      if (grupo) return separar(grupo, mes ? lista.filter((r) => r.competencia.startsWith(mes)) : lista, (l) => faltaChegar(somarPartes(l)), `O que falta chegar${de}${mes ? `, dos atendimentos de ${nomeDoPeriodo(mes)}` : ''}`);
      return comNota([`${mes ? `Dos atendimentos de ${nomeDoPeriodo(mes)}${de}, ainda` : maiusculo('ainda')} falta chegar ${real(faltaChegar(p))}.`, '', `• Vai chegar: ${real(p.aReceber)}`, ...(p.atrasado ? [`• Atrasou: ${real(p.atrasado)}`] : []), ...(p.faltando ? [`• Veio faltando: ${real(p.faltando)}`] : []), '', `Já recebido até hoje: ${real(p.recebido)}`].join('\n'), ATALHOS.slice(1));
    },
    faltou(frase = '', avisar = true) {
      const { grupo, resto } = lerCada(frase), t = grupo ? resto : frase, { l, nome, de, serve, so } = filtrar(t, avisar);
      e.so = so; // o botão que ele tocar cobra só isso
      if (avisar && periodoDe(t, l)) dizer('A lista junta todos os meses.');
      const abertos = linhas().filter((r) => ['faltando', 'atrasado'].includes(r.situacao) && r.juntos.some(serve));
      if (abertos.length && ['convenio', 'cidade'].includes(grupo)) return separar(grupo, abertos.flatMap((r) => r.juntos).filter(serve), (x) => x.reduce((s, r) => s + emFalta(r), 0), `O que veio a menos ou atrasou${de}`);
      const grupos = agrupar(abertos.filter((r) => !r.cobrado), (r) => r.unidadeId), cobrados = agrupar(abertos.filter((r) => r.cobrado), (r) => r.unidadeId);
      const cobrei = (g) => g.lista.reduce((s, r) => s + r.jaCobrei, 0), total = cobrados.reduce((s, g) => s + cobrei(g), 0);
      if (!grupos.length && total) return falar([`Nada novo para cobrar${de}. Isto você já cobrou, e ainda não caiu:`, '', ...cobrados.map((g) => `• ${nomes.unidade(g.chave)}: ${real(cobrei(g))}`), '', 'Quando cair, me conte o valor. Para cobrar de novo, abra Faltou no app, em Já cobrei.'].join('\n'), ATALHOS.slice(2));
      if (!grupos.length) return falar(NAO_PAGOU.test(t) ? 'Nenhum pagamento assim passou do prazo ainda. Veja quando cada um deve cair.' : `Nada para cobrar${de}.${nome ? '' : ' Está tudo em dia.'}`, ATALHOS.slice(2));
      if (/\bcobrei\b|\bcobrando\b|^(?:eu )?(?:ja )?(?:mandei|enviei|escrevi)\b/.test(t)) dizer('Para eu marcar que você já cobrou, escolha o lugar e depois toque em "Já enviei".');
      // Ele perguntou só do atraso, ou só do que veio a menos: a resposta vem antes da lista, que mostra os dois.
      const quis = /\batras/.test(t) ? 'atrasado' : /\b(?:a|de) (?:menos|menor)\b/.test(t) ? 'faltando' : '', soma = quis && abertos.flatMap((r) => r.juntos).filter(serve).reduce((s, r) => s + r.partes[quis], 0), nomeDele = quis === 'atrasado' ? ['Nada atrasado', 'atrasados'] : ['Nada veio a menos', 'a menos'];
      const resposta = new RegExp(EM_DIA).test(t) && !/\bquem\b/.test(t) ? ['Nem tudo.', ''] : quis && !soma ? [`${nomeDele[0]}${de}.`, ''] : quis && grupos.length > 1 && /\bquanto\b/.test(t) ? [`Ao todo, ${real(soma)} ${nomeDele[1]}${total && quis === 'faltando' ? ', contando o que você já cobrou' : ''}.`, ''] : [];
      return falar([...resposta, 'De quem você quer cobrar?', '', ...grupos.map((g) => `• ${nomes.unidade(g.chave)}: ${[g.faltando && `${real(g.faltando)} a menos`, g.atrasado && `${real(g.atrasado)} atrasados`].filter(Boolean).join(' e ')}`), ...(total ? ['', `Você também já cobrou ${real(total)}, e ainda não caiu.`] : []), ...(abertos.some(partido(serve)) ? ['', 'O que caiu junto com outros convênios entra inteiro, porque não dá para saber quanto falta de cada um.'] : [])].join('\n'),
        grupos.slice(0, MUITAS).map((g) => ({ id: `unid:${g.chave}`, nome: nomes.unidade(g.chave), detalhe: real(g.faltando + g.atrasado) })), 'cobrar');
    },
    lembrete: () => veja('lembretes', 'Lembrete com dia marcado eu ainda não faço. O app já avisa do que atrasou e do dia em que nada foi anotado: escolha os avisos em Mais, Lembretes.'),
    proximos(t = '') {
      const periodo = periodoDe(t, interpretar(t, dados, hoje));
      if (diaQueVem(t) || (periodo && (periodo === 'varios' || periodo >= hoje.slice(0, periodo.length)))) return comandos.resumo(t); // "o que cai segunda?", "quando vou receber em janeiro?"
      const { de, serve } = filtrar(t), abertos = repasses().filter(serve), dias = porDia(abertos.filter((r) => r.partes.aReceber > 0)), { atrasado } = somarPartes(abertos);
      if (!dias.length) return falar(`Nenhum pagamento${de} a caminho agora.${atrasado ? ` Já deveriam ter caído ${real(atrasado)}.` : ''}`, ATALHOS.slice(0, 2));
      return falar([`O que vai cair${de}:`, '', ...dias.slice(0, 5).map((g) => linhaDoDia(g, g.aReceber)), ...(dias.length > 5 ? [`E mais ${dias.length - 5} depois.`] : [])].join('\n'), ATALHOS.slice(0, 2));
    },
    /** Glosa é o que veio a menos: para o app contar, falta saber quanto caiu. O que já está em aberto ele pode cobrar agora. */
    glosa(t) {
      const l = interpretar(t, dados, hoje), daqui = l.unidades.flat(), exemplo = dados.unidades.find((u) => (daqui.length ? daqui.includes(u.id) : u.ativo))?.nome ?? 'Hospital Central';
      const texto = `${GLOSA.test(t) ? 'Quando glosam, o pagamento cai menor. ' : ''}Me conte quanto caiu, como "caiu 4.500 ${doLugar(exemplo)}", e eu mostro o que faltou.`;
      const dele = (r) => (!daqui.length || daqui.includes(r.unidadeId)) && (!l.citados.length || r.juntos.some((x) => l.citados.includes(x.convenioId)));
      if (!linhas().some((r) => r.partes.faltando > 0 && !r.cobrado && dele(r))) return falar(texto);
      dizer(texto);
      return comandos.faltou(t, false);
    },
    /** Quanto cada convênio paga pelo que ele citou: o valor que ele mesmo guardou. */
    combinado(t) {
      const { l, cidades, estranhos } = lerPergunta(t), unidades = l.unidades.flat(), procs = [...new Set(l.itens.flatMap((x) => x.procs ?? []))];
      if (estranhos.length) return falar(`Não reconheci "${estranhos.join('", "')}". Se for novo, cadastre no app, em Mais.`);
      const onde = [...locais.values()].filter((x) => x.ativo && x.unidade.ativo && (!unidades.length || unidades.includes(x.unidade.id)) && (!cidades.length || cidades.includes(x.id)));
      const quais = l.citados.length ? l.citados : dados.convenios.filter((c) => c.ativo).map((c) => c.id), valor = (x, convenioId, procedimentoId) => valorCombinado(dados.valores, { unidadeId: x.unidade.id, localId: x.id, convenioId, procedimentoId });
      const lugares = [...new Set(onde.map((x) => x.unidade))], noLugar = (u) => `n${doLugar(u.nome).slice(1)}`, soAqui = unidades.length > 0 && lugares.length === 1;
      const achados = procs.flatMap((p) => quais.flatMap((c) => {
        // Um lugar com o mesmo valor em todos os endereços aparece uma vez só.
        const todos = lugares.flatMap((u) => {
          const daqui = onde.filter((x) => x.unidade === u).map((x) => ({ x, v: valor(x, c, p) })), um = new Set(daqui.map(({ v }) => v)).size === 1;
          return (um ? daqui.slice(0, 1) : daqui).map(({ x, v }) => ({ v, onde: um ? (soAqui ? '' : ` ${noLugar(u)}`) : soAqui ? ` em ${x.cidade}` : ` ${noLugar(u)} (${x.cidade})` }));
        }), com = todos.filter(({ v }) => v != null), nome = `• ${procs.length > 1 ? `${nomes.procedimento(p)}, ` : ''}${nomes.convenio(c)}`;
        if (!com.length) return [];
        const vezes = (v) => com.filter((x) => x.v === v).length, comum = com.reduce((a, x) => (vezes(x.v) > vezes(a.v) ? x : a)).v;
        if (com.length === todos.length && vezes(comum) > 1) { // o valor de quase todos primeiro, e depois só onde ele muda
          const outros = [...new Set(com.map((x) => x.v).filter((v) => v !== comum))];
          return [`${nome}: ${real(comum)}${outros.map((v) => `, e ${real(v)}${juntar(com.filter((x) => x.v === v).map((x) => x.onde))}`).join('') || ', em todos os lugares'}`];
        }
        return [`${nome}: ${com.map((x) => `${real(x.v)}${x.onde}`).join(', ')}`];
      }));
      if (!achados.length) return veja('convenios', 'Esse valor ainda não está guardado. Para pôr, abra no app Mais, Convênios.');
      return falar([`Valor combinado para ${juntar(procs.map(nomes.procedimento))}${soAqui ? `, ${noLugar(lugares[0])}` : ''}:`, '', ...achados.slice(0, MUITAS), ...(achados.length > MUITAS ? [`E mais ${achados.length - MUITAS}. Veja todos no app, em Mais, Convênios.`] : [])].join('\n'));
    },
    /** "Como mudo o valor?", "onde vejo os convênios?": diz em que tela fica. Anotar e cobrar é aqui mesmo. */
    uso(t) {
      if (/\bcobr\w+/.test(t)) return comandos.faltou(t);
      const anotando = /\b(?:anot[aeo]r?|registr\w+|lanc[oa]r?|conto|contar|us[ao]r?)\b/.test(t) && !MUDAR.test(t), fica = !anotando && ONDE_FICA.find(([palavras]) => palavras.test(t));
      return fica ? veja(fica[2], `Isso fica no app, ${fica[1]}.`) : comandos.ajuda();
    },
    /** O que foi anotado em um dia, em um mês ou em um ano, com o convênio, o lugar ou o procedimento que ele citar. */
    dia(frase = '') {
      const { grupo, resto: t } = lerCada(frase);
      const l = interpretar(t, dados, hoje), outro = OUTRO_PERIODO.test(t.replace(/\bquantos dias\b/, ' ')) || /\bano\b/.test(t);
      const doMes = !l.erroData && !outro && (grupo || /\b(?:(?:fatur|produ[zc]|rend)\w*|quantos dias)\b/.test(t)); // "quanto faturei?" é deste mês
      const mes = l.data || ['invalida', 'futuro'].includes(l.erroData) ? null : periodoDe(t, l, true) ?? (doMes ? hoje.slice(0, 7) : null);
      if (l.variosDias) return falar('Pergunte de um dia só, por favor.');
      if (mes === 'varios') return falar('Pergunte de um mês de cada vez, por favor.');
      if (!l.data && !mes && (l.erroData || outro)) return l.erroData === 'futuro' ? falar('Esse dia ainda não chegou.') : l.erroData === 'invalida' ? falar('Não reconheci esse dia. Escreva como 12/11, por favor.') : foraDaqui();
      const { procs, citados, onde, serve } = filtrar(t, true, true), dia = l.data ?? hoje, doPedido = (x) => (!procs.length || procs.includes(x.procedimentoId)) && serve(x);
      const lista = dados.lancamentos.filter((x) => (mes ? x.data.startsWith(mes) : x.data === dia) && doPedido(x)), somaDe = (x) => x.reduce((s, y) => s + y.qtd * y.valorUnit, 0), quantosDe = (x) => contar(x.reduce((s, y) => s + y.qtd, 0), 'atendimento', 'atendimentos');
      const partes = [procs.length > 0 && `de ${juntar([...new Set(procs.map(nomes.procedimento))])}`, juntar(citados.map((id) => deQuem(nomes.convenio(id), 'convenio'))), onde].filter(Boolean);
      const de = partes.length ? ` ${partes.join(', ')}` : ''; // " de Consulta, da Unimed, no Hospital Aroeira"
      if (grupo === 'mes') return mesAMes(`O que você anotou${de}, mês a mês`, (m) => { const x = dados.lancamentos.filter((y) => y.data.startsWith(m) && doPedido(y)); return x.length && `${quantosDe(x)}, ${real(somaDe(x))}`; }) ?? falar(`Você ainda não anotou nada${de}.`);
      const soma = real(somaDe(lista)), em = mes ? `em ${nomeDoPeriodo(mes)}` : quando(dia);
      if (!lista.length) return falar(!mes && dia === hoje && !de ? 'Hoje você ainda não anotou nada. Me conte o que fez.' : `${maiuscula(em)}${mes ? '' : ','} você não anotou nada${de}.`);
      if (mes && /\bquantos dias\b/.test(t)) return falar(`${maiuscula(em)} você anotou atendimentos em ${contar(new Set(lista.map((x) => x.data)).size, 'dia', 'dias')}${de && `:${de}`}.`);
      if (grupo) return separar(grupo, lista, somaDe, `${maiuscula(em)}${mes ? '' : ','} você anotou ${quantosDe(lista)}${de}`, (v, x) => `${quantosDe(x)}, ${real(v)}`);
      if (mes) return falar(`${maiuscula(em)} você anotou ${quantosDe(lista)}${de}, ${soma}.`);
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

  const emFalta = (x) => x.partes.faltando + x.partes.atrasado;
  /** Recebe um repasse por convênio. De um depósito junto, vêm todos: a mensagem fala do depósito inteiro. */
  function cobrar(lista) {
    if (!lista.length) return falar('Isso já foi resolvido.', ATALHOS.slice(0, 1));
    if (aberto()) dizer('O que você estava anotando ficou de lado. Depois me conte de novo.');
    dizer('Encaminhe esta mensagem para o faturamento:');
    dizer(textoCobranca({ repasses: lista, nomes, medico: dados.usuario.nome }));
    e.rascunho = { tipo: 'cobranca', pedido: novoId(), chaves: lista.map((r) => r.chave), valores: lista.map(emFalta) };
    return perguntarEnvio();
  }
  const perguntarEnvio = () => falar('Já enviou? Se sim, eu marco e acompanho a resposta com você.', [{ id: 'enviei', nome: 'Já enviei' }, { id: 'cancelar', nome: 'Agora não' }], 'enviei');

  /** O primeiro item com uma quantidade alta demais, que ele ainda não confirmou. */
  const noLugarDoValor = () => e.rascunho?.itens?.find((x) => x.qtd > QTD_ALTA && !x.qtdCerta);
  function escolher(id) {
    const i = id.indexOf(':'), tipo = i < 0 ? id : id.slice(0, i), valor = i < 0 ? '' : id.slice(i + 1);
    const r = e.rascunho;
    if (tipo === 'cmd') return aoLado(() => comandos[valor](), valor);
    if (tipo === 'unid') return cobrar(linhas().filter((x) => x.unidadeId === valor && ['faltando', 'atrasado'].includes(x.situacao) && !x.cobrado && x.juntos.some(soDestes(e.so))).flatMap((x) => x.juntos));
    if (tipo === 'cob') return cobrar(linhas().filter((x) => x.juntos.some((y) => y.chave === valor) && x.partes.faltando > 0).flatMap((x) => x.juntos));
    if (tipo === 'cancelar') { limparRascunho(); return falar('Tudo bem.', ATALHOS.slice(0, 1)); }
    if (!r) return falar('Essa conversa já terminou. O que você quer fazer agora?', ATALHOS);
    if (tipo === 'enviei') {
      // Só o que a mensagem cobrava. O que faltar depois dela é novo e ainda precisa ser cobrado.
      const cobrei = (x) => (r.valores ? x.juntos.reduce((s, y) => s + (r.valores[r.chaves.indexOf(y.chave)] ?? 0), 0) : emFalta(x));
      const chaves = linhas().filter((x) => emFalta(x) && x.juntos.some((y) => r.chaves.includes(y.chave))).flatMap((x) => chavesPara('cobrar', x.juntos, cobrei(x)));
      if (chaves.length) acoes.push({ metodo: 'POST', caminho: 'repasses/acao', corpo: { acao: 'cobrar', quando: hoje, chaves, pedido: r.pedido ?? novoId() } });
      limparRascunho(); e.ultimos = null;
      if (!chaves.length) return falar('Isso já foi resolvido.', ATALHOS.slice(0, 1));
      return falar('Marquei como cobrado. Quando cair, me conte o valor.');
    }
    if (tipo === 'sim') return r.tipo === 'pagar' ? registrarPagamento() : anotar();
    if (tipo === 'mudar') return falar(r.tipo === 'pagar' ? 'O que está errado? Escreva só o certo. Por exemplo: "R$ 4.200", "foi ontem" ou o nome do convênio.' : 'O que está errado? Escreva só o certo. Por exemplo: "foi ontem", "eram 4 consultas" ou o nome do lugar.', [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
    if (tipo === 'solto') r.numerosSoltos = [];
    if (tipo === 'local') trocarLugar(valor, null);
    if (tipo === 'proc') Object.assign(r.itens.find((x) => !x.procedimentoId), { procedimentoId: valor, procs: null });
    if (tipo === 'vezes') { const x = r.itens.find((y) => y.semConta); Object.assign(x, { qtd: Number(valor), semConta: false }); if (!x.qtd) r.itens.splice(r.itens.indexOf(x), 1); }
    if (tipo === 'qtd') for (const x of r.itens) if (x.qtd > QTD_ALTA) x.qtdCerta = true;
    if (tipo === 'ehvalor') { const x = noLugarDoValor(); if (x) Object.assign(x, { valor: x.qtd * 100, qtd: 1, definir: true, respondido: false }); }
    if (tipo === 'cada' || tipo === 'total') usarValorTotal(tipo === 'total');
    if (tipo === 'conv') for (const x of semConvenioAgora(r)) Object.assign(x, { convenioId: valor, convs: null });
    if (tipo === 'pag') Object.assign(r, { chaves: [valor], recuperar: null, escolhido: true });
    if (tipo === 'dep') Object.assign(r, { chaves: emAberto().filter((x) => chaveDoDeposito(x) === valor && serve(x)).map((x) => x.chave), recuperar: null, escolhido: true });
    if (tipo === 'dif') Object.assign(r, { chaves: null, recuperar: valor, escolhido: true });
    if (tipo === 'valor') { if (r.tipo === 'pagar') r.valor = Number(valor); else { const x = r.itens.find((y) => y.valor == null); for (const y of r.itens) if (y.procedimentoId === x.procedimentoId && y.convenioId === x.convenioId) Object.assign(y, { valor: Number(valor), definir: true, respondido: true }); } }
    return seguir();
  }

  /** O valor dito era de cada um ou de todos juntos. Se a divisão não é exata, os centavos que sobram vão em parte deles. */
  function usarValorTotal(total) {
    const r = e.rascunho, x = r.itens.find((y) => y.valorTotal), v = x.valorTotal;
    x.valorTotal = null;
    const resto = total ? v % x.qtd : 0;
    Object.assign(x, { valor: total ? Math.floor(v / x.qtd) : v, definir: !resto, cada: true });
    if (!resto) return;
    x.eram = null;
    r.itens.splice(r.itens.indexOf(x) + 1, 0, { ...x, qtd: resto, valor: x.valor + 1 });
    x.qtd -= resto;
  }

  return { respostas, acoes, receber };
}

/** "do Hospital Santa Maria", "da Clínica Vértice", "da Unimed", "do Convênio Azul". */
function deQuem(nome, tipo) {
  if (tipo !== 'convenio') return doLugar(nome);
  if (DA_UNIDADE.test(nome)) return 'do que o próprio lugar paga';
  const [p, segunda = ''] = semAcento(nome).split(/\s+/);
  const ela = !/^(convenio|plano|particular|bradesco|itau|banco|sistema|instituto|fundo|grupo|programa|sus|planserv|fusex|ipsemg|ipasgo|iamspe|issec|ipe|ipes|ipsm|ipm|ipam|imas|saude)$/.test(p) || (p === 'saude' && /^(petrobras|sim)$/.test(segunda));
  return `${ela ? 'da' : 'do'} ${nome}`;
}

/** Um valor que está mesmo para cair e que aponta para um pagamento só: a resposta sai certinha. */
function pagamentoDeExemplo(dados, hoje) {
  const rs = montarRepasses(dados, hoje), abertos = rs.filter((r) => aCair(r.partes) > 0 && r.competencia <= hoje.slice(0, 7)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const nome = (r) => dados.convenios.find((c) => c.id === r.convenioId && c.ativo)?.nome, iguais = (r) => abertos.filter((x) => x.convenioId === r.convenioId && aCair(x.partes) === aCair(r.partes)).length;
  const faltou = (r) => porDeposito(rs).some((x) => x.partes.faltando === aCair(r.partes) && x.juntos.some((y) => y.convenioId === r.convenioId));
  const r = abertos.find((x) => nome(x) && !SEM_OPERADORA.test(nome(x)) && iguais(x) === 1 && !faltou(x));
  return r && `Caiu ${realEnxuto(aCair(r.partes)).replace(/\s/g, ' ')}, ${nome(r)}`;
}
const SEM_OPERADORA = /^(particular$|pago pela unidade)/i;
/** Frases prontas com os cadastros do próprio médico, para ele ver como é simples. */
export function frasesDeExemplo(dados, hoje = hojeISO()) {
  // De preferência um lugar com um endereço só: o exemplo sai sem perguntas.
  const enderecos = (x) => x.locais.filter((l) => l.ativo).length || 99;
  const [u] = dados.unidades.filter((x) => x.ativo).sort((a, b) => enderecos(a) - enderecos(b));
  const procedimentos = dados.procedimentos.filter((x) => x.ativo), p = procedimentos.find((x) => x.tipo !== 'plantao') ?? procedimentos[0];
  const ligados = dados.convenios.filter((x) => x.ativo && u && aceita(u, x.id)), conv = ligados.find((x) => !SEM_OPERADORA.test(x.nome)) ?? ligados.find((x) => !DA_UNIDADE.test(x.nome)) ?? ligados[0];
  if (!u || !p || !conv) return ['Hoje fiz 5 consultas Unimed no Hospital Central', 'Caiu R$ 4.500 da Unimed'];
  return [`${u.nome}, hoje: 5 ${plural(p.nome.toLowerCase())} ${conv.nome}`, pagamentoDeExemplo(dados, hoje) ?? 'O que anotei hoje?', 'Quanto falta receber?'];
}

/**
 * Até onde rolar a conversa quando chega uma resposta. As medidas são a distância do alto da conversa até cada coisa, e "livre" é a altura que dá para ver.
 * Se couber, mostra a resposta inteira. Se não, ela aparece desde o começo, com o primeiro botão à vista sempre que der.
 */
export function ondeParar({ pergunta, resposta, botao = 0, fim, livre }) {
  if (fim - livre <= resposta) return fim - livre;
  const ate = botao - livre, comeco = resposta - pergunta <= livre / 3 ? pergunta : resposta; // de "ate" para baixo, o primeiro botão aparece
  if (ate <= comeco) return comeco;
  return ate <= resposta || ate - resposta > livre / 4 ? resposta : ate;
}
/** Resposta quando a mensagem não foi entendida. No meio de uma pergunta, repete as opções dela. */
export const semEntender = (estado, dados) => (estado?.rascunho
  ? { texto: 'Não entendi. Toque em uma das opções ou escreva de outro jeito.', opcoes: estado.opcoes ?? [] }
  : { texto: `Não entendi essa. Me diga quantos, o quê, o convênio e o lugar. Por exemplo: "${dados ? frasesDeExemplo(dados)[0] : '5 consultas Unimed no Hospital Central'}".`, opcoes: [] });
