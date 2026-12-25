// A leitura de uma frase do médico: dia, lugar, atendimentos, convênio e dinheiro.
// Só devolve o que foi dito. O que falta ou ficou em dúvida é perguntado depois, em assistente.js.
import { diasEntre, lerDinheiro, semAcento, somarDias } from './dominio.js';

export const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const NUMEROS = {
  __proto__: null, // "constructor" não é número
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400,
  quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};
// Jeitos curtos que os médicos usam. Vale para o que ele escreve e para o nome cadastrado.
const APELIDOS = { __proto__: null, eda: 'endoscopia', usg: 'ultrassom', us: 'ultrassom', ultra: 'ultrassom', ultrassonografia: 'ultrassom', ultrasom: 'ultrassom', eco: 'ecocardiograma', ecg: 'eletrocardiograma', eletro: 'eletrocardiograma', rm: 'ressonancia', rnm: 'ressonancia', tc: 'tomografia', rx: 'raio', ps: 'pronto', part: 'particular', cons: 'consulta', hosp: 'hospital', lab: 'laboratorio', vh: 'visita', sta: 'santa', sto: 'santo' };

const conjunto = (t) => new Set(t.split(' '));
const LIGA = conjunto('a ao as com da das de do dos e em na nas no nos o os ou para pela pelas pelo pelos por pra');
const FRACAS = conjunto('hospital hospitalar clinica laboratorio consultorio instituto unidade convenio saude plano planos seguro seguros assistencia medica medico operadora cooperativa hora dia');
// Palavras de conversa. Não são nome de procedimento, de convênio nem de lugar.
const NEUTRAS = conjunto('paciente atendimento vez fiz fez fizemos realizei operei foi foram era eram ser teve tive tivemos houve atendi atendemos atendendo trabalhei hoje ontem manha tarde noite madrugada noturno diurno cedo agora total tudo todo toda cada mais menos so apenas somente ainda tambem depois antes '
  + 'anota anote anotar anotei registra registrar registre lanca lancar coloca colocar valor preco paga pago pagar pagou pagam pagaram pagando pagamento recebi recebido caiu cairam entrou entraram depositou depositaram pingou repasse vale valem valendo custa custou cobrei real reais centavo dinheiro conta banco pix deposito '
  + 'ano mes minuto semana normal novo nova sendo sem nao ele ela isso isto esse essa este esta que muito bem bom boa obrigado obrigada favor guia leito quarto sala idade telefone nota senha turno numero meu minha meus minhas seu sua feito feita realizado realizada atendido atendida agendado marcado '
  + 'totalizando totaliza totalizou somando veio vieram chegou chegaram mandou mandaram transferiu transferiram creditou creditaram andar comecei terminei entrei cheguei sai acabei iniciei pt pts pc pcs pct pcte pctes pac hj vc tb tbm eh hr hrs ok ai la fora aqui entao oi ola doutor doutora colega gente pessoal final inicio comeco parte periodo tranquilo tranquila corrido corrida correria graca deus certo certinho errado quase uns umas outro outra mesmo mesma primeiro primeira segundo segunda ultimo ultima ate desde entre durante porque pois mas ja logo acho ordem ruim otimo otima referente competencia diferenca faltava restante atrasado deu sim');
const LUGARES = conjunto('hospital clinica laboratorio consultorio instituto upa ubs maternidade santa santo policlinica ambulatorio');
const NO_LUGAR = conjunto('no na nos nas em');
const DE = conjunto('de da do das dos');
// O número que vem depois destas não conta atendimentos, nem o que vem antes daquelas.
const ANTES_DE_CODIGO = conjunto('guia leito quarto sala idade tel telefone celular ramal nota senha protocolo registro matricula carteirinha crm cid');
const MEDIDAS = conjunto('ano anos dia dias mes meses minuto minutos min semana semanas andar centavo centavos kg cm mg ml');
const PRECO = conjunto('valor preco paga pagam pagando vale valem valendo custa custou cobrei');
const SOMA = conjunto('total todo deu');
const TOTAL = conjunto('total todo');
const TURNO = conjunto('manha tarde noite');
const TURNOS = [4, 5, 6, 8, 10, 12, 18, 24, 36, 48]; // 7, 13 e 19 costumam ser a hora em que o plantão começa

/** O valor dito é de tudo junto. */
export const DO_TOTAL = /\b(total|totaliz\w+|ao todo|por tudo|deu)\b/;
export const PAGOU = /\b(recebi|caiu|cairam|pagou|pagaram|depositou|depositaram|entrou|entraram|pingou)\b/;

/* ---------- palavras ---------- */

const singular = (t) => (t.length < 4 ? t : t.replace(/(oes|aes)$/, 'ao').replace(/ais$/, 'al').replace(/([rz])es$/, '$1').replace(/ns$/, 'm').replace(/s$/, ''));
const limpar = (t) => { const x = APELIDOS[t] ?? t; return APELIDOS[singular(x)] ?? singular(x); };
const palavrasDe = (nome) => porAlgarismos(semAcento(nome)).split(/[^a-z0-9]+/).filter((p) => p && !LIGA.has(p)).map(limpar);
/** Palavra que pode ser o nome de algo que o médico não cadastrou. */
const estranha = (t) => /^[a-z]{3,}$/.test(t ?? '') && ![LIGA, NEUTRAS, FRACAS].some((c) => c.has(t) || c.has(singular(t))) && !MESES.includes(t) && !(t in NUMEROS);

function distancia(a, b) {
  let linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nova = [i];
    for (let j = 1; j <= b.length; j++) nova[j] = Math.min(linha[j] + 1, nova[j - 1] + 1, linha[j - 1] + (a[i - 1] !== b[j - 1]));
    linha = nova;
  }
  return linha[b.length];
}
/** De 0 a 1: quanto a palavra dita parece a cadastrada. Aceita abreviação e erro de digitação. */
function parecida(dita, certa, lugar) {
  if (dita === certa) return 1;
  if (/^\d/.test(dita) || /^\d/.test(certa) || NEUTRAS.has(dita) || FRACAS.has(dita) || (!lugar && LUGARES.has(dita))) return 0; // "hospital" não é visita hospitalar
  if (dita.length >= 4 && certa.startsWith(dita)) return 0.8;
  const menor = Math.min(dita.length, certa.length);
  // Marta e Maria, noite e Norte: com cinco letras, uma trocada já é outro nome.
  const curta = menor === 5 && !lugar && dita.length !== certa.length;
  return ((menor >= 6 || curta) && distancia(dita, certa) <= 1) || (menor >= 8 && distancia(dita, certa) <= 2) ? 0.7 : 0;
}

/** Tudo o que o médico cadastrou e pode citar em uma frase. */
function citaveis(dados) {
  const lista = [];
  const por = (tipo, id, nome) => { const palavras = palavrasDe(nome); if (palavras.length) lista.push({ tipo, id, palavras }); };
  for (const p of dados.procedimentos) if (p.ativo) por('proc', p.id, p.nome);
  for (const c of dados.convenios) if (c.ativo) por('conv', c.id, c.nome);
  for (const u of dados.unidades) {
    if (!u.ativo) continue;
    por('unid', u.id, u.nome);
    for (const l of u.locais) if (l.ativo) { por('local', l.id, l.nome); por('local', l.id, l.cidade); }
  }
  // Uma palavra comum, como "hospital", só vale sozinha se apontar para um cadastro só.
  for (const x of lista) {
    x.fortes = x.palavras.filter((p) => !FRACAS.has(p) && !/^\d+$/.test(p)); // o 12 de "plantão 12 horas" não identifica nada
    x.obrigatorias = x.fortes.filter((p) => !NEUTRAS.has(p));
    if (!x.fortes.length || x.tipo === 'unid') x.fortes.push(...x.palavras.filter((p) => FRACAS.has(p) && lista.filter((y) => y.tipo === x.tipo && y.palavras.includes(p)).length === 1));
  }
  return lista;
}

/** O melhor cadastro que começa na posição i, com quantas palavras ele ocupa. */
function melhorEm(fichas, i, lista) {
  let melhor = null;
  for (const x of lista) {
    const usadas = new Set(), lugar = ['unid', 'local'].includes(x.tipo);
    // "12 plantões" são doze, e o "plantão" de "plantão pago pela unidade" é o que ele fez, não o convênio.
    if (!lugar && !x.palavras[0].startsWith(limpar(fichas[i])) && (/^\d/.test(fichas[i]) || (x.tipo === 'conv' && lista.some((y) => y.tipo === 'proc' && y.palavras.includes(limpar(fichas[i])))))) continue;
    let nota = 0, fim = i, forte = false;
    for (let j = i; j < fichas.length; j++) {
      if (j > i && LIGA.has(fichas[j])) continue;
      // Em "plantão e 12 retornos", o 12 não é do Plantão 12 horas.
      if (j > i && /^\d/.test(fichas[j]) && (fichas[j - 1] === 'e' || lista.some((y) => y.tipo === 'proc' && y.palavras[0] === limpar(fichas[j + 1] ?? '')))) break;
      let k = -1, n = 0, passo = 1;
      const tentar = (dita, pulo) => x.palavras.forEach((p, q) => { const v = usadas.has(q) ? 0 : parecida(dita, p, lugar); if (v > n) { n = v; k = q; passo = pulo; } });
      tentar(limpar(fichas[j]), 1);
      if (n < 1 && /^[a-z0-9]/.test(fichas[j]) && /^[a-z0-9]/.test(fichas[j + 1] ?? '')) tentar(limpar(fichas[j] + fichas[j + 1]), 2); // "sul america"
      if (k < 0) break;
      usadas.add(k); nota += n; forte ||= x.fortes.includes(x.palavras[k]);
      j += passo - 1; fim = j + 1;
    }
    if (!forte || (usadas.size === 1 && x.palavras.length > 1 && NEUTRAS.has(x.palavras[[...usadas][0]]))) continue; // "total" não é a Total MedCare
    const placar = nota + (usadas.size === x.palavras.length ? 0.5 : 0);
    const ditas = [...usadas].map((q) => x.palavras[q]);
    const soComum = !ditas.some((p) => x.obrigatorias.includes(p)), incerto = soComum || x.obrigatorias.some((p) => !ditas.includes(p));
    if (!melhor || placar > melhor.placar + 1e-9) melhor = { placar, fim, tipo: x.tipo, ids: [x.id], soComum, incerto };
    else if (Math.abs(placar - melhor.placar) < 1e-9 && x.tipo === melhor.tipo && !melhor.ids.includes(x.id)) { melhor.ids.push(x.id); melhor.fim = Math.max(melhor.fim, fim); }
  }
  return melhor;
}

/* ---------- números por extenso ---------- */

const EXTENSO = Object.keys(NUMEROS).join('|');
/** "cento e vinte" vira 120, "meia dúzia de" vira 6. "Um" e "uma" sozinhos ficam: quase sempre são artigo. */
export function porAlgarismos(t) {
  return t
    .replace(/\bmeia duzia(?: de)?\b/g, '6')
    .replace(new RegExp(`\\b(?:(${EXTENSO}|\\d+) )?duzias?( e meia)?(?: de)?\\b`, 'g'), (_, n, meia) => String(12 * (n ? NUMEROS[n] ?? Number(n) : 1) + (meia ? 6 : 0)))
    .replace(new RegExp(`\\b(?:${EXTENSO})(?: e (?:${EXTENSO}))*\\b`, 'g'), (tudo) => {
      const v = tudo.split(' e ').map((p) => NUMEROS[p]);
      if (v.length === 1) return v[0] === 1 ? tudo : String(v[0]);
      const encaixa = v.every((n, i) => !i || (v[i - 1] >= 100 ? n < 100 : v[i - 1] >= 20 && n < 10)); // "dois e três" são dois números
      return encaixa ? String(v.reduce((s, n) => s + n, 0)) : v.join(' e ');
    });
}

/* ---------- datas e dinheiro dentro da frase ---------- */

function dataValida(a, m, d) {
  const iso = `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return new Date(`${iso}T00:00:00Z`).toJSON()?.slice(0, 10) === iso ? iso : null;
}
/** Sem ano, vale o dia mais recente que já passou. */
function diaDoAno(d, m, hoje) {
  const ano = Number(hoje.slice(0, 4));
  const este = dataValida(ano, m, d);
  if (este && este <= hoje) return { data: este };
  const antes = dataValida(ano - 1, m, d);
  return antes && diasEntre(antes, hoje) <= 120 ? { data: antes } : { erro: este ? 'futuro' : 'invalida' };
}
const DIA = '(segunda|terca|quarta|quinta|sexta|sabado|domingo)';
const CURTOS = { seg: 'segunda', ter: 'terca', qua: 'quarta', qui: 'quinta', sex: 'sexta', sab: 'sabado', dom: 'domingo' };
const diaSemana = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** Tira da frase o que é data. `erro` diz por que um dia citado não serve: futuro, invalida ou vaga. */
export function tirarData(t, hoje) {
  let achado = {}, varios = false;
  const dias = new Set();
  const guardar = (x) => { achado = { ...achado, ...x }; if (x.data) dias.add(x.data); return ' '; };
  const exata = (data) => guardar(!data ? { erro: 'invalida' } : data > hoje ? { erro: 'futuro' } : { data });
  const muitos = () => { varios = true; return ' '; };
  const [ano, mes] = hoje.split('-').map(Number), anterior = mes === 1 ? [ano - 1, 12] : [ano, mes - 1];
  const mesPassado = /\bmes passado\b/.test(t), semanaPassada = /\bsemana passada\b/.test(t);
  const doMes = (d) => (mesPassado ? exata(dataValida(...anterior, d)) : exata([dataValida(ano, mes, d), dataValida(...anterior, d)].find((x) => x && x <= hoje)));
  const daSemana = (_, p) => {
    const alvo = SEMANA.indexOf(p), agora = diaSemana(hoje);
    if (semanaPassada) return guardar({ data: somarDias(hoje, ((alvo + 6) % 7) - ((agora + 6) % 7) - 7) });
    if ([...dias].some((d) => diaSemana(d) === alvo)) return ' '; // "hoje, quarta": o mesmo dia dito de dois jeitos
    return guardar({ data: somarDias(hoje, -((agora - alvo + 7) % 7 || 7)) });
  };
  const texto = t
    .replace(/\b(?:antes de|ante) ontem\b/g, 'anteontem')
    .replace(/\b([2-6])(?:a|ª)?[ -]?feira\b/g, (_, n) => SEMANA[n - 1])
    .replace(/\bhj\b/g, 'hoje')
    .replace(/\bdia (\d{1,2}) do (\d{1,2})\b/g, '$1/$2')
    .replace(/ (seg|qua|qui|sex|sab)(?= ?(?:[:,;\n]|$))/g, (_, x) => ` ${CURTOS[x]}`)
    .replace(/(^|[,;\n] ?|\be )(seg|ter|qua|qui|sex|sab|dom)(?= ?:| \d)/g, (_, antes, x) => antes + CURTOS[x])
    .replace(/(^|[^\d$.,/-])(\d{1,2})[.-](\d{1,2})(?![\d.,/-]| ?(?:h|x|mil|reais|cada)\b)/g, (tudo, antes, d, m, i, frase) => (tudo.includes('-') && /^ ?[a-z]/.test(frase.slice(i + tudo.length)) ? tudo : dataValida(ano, m, d) ? antes + guardar(diaDoAno(d, m, hoje)) : tudo)) // "15.12"; já "10-12 consultas" são dez ou doze
    .replace(/\bdia (?:primeiro|um)\b/g, 'dia 1')
    .replace(/\bn([ao]) (seg|ter|qua|qui|sex|sab|dom)\b(?! [a-z])|\bn([ao]) (seg|ter|qua|qui|sex|sab)\b/g, (_, a, x, b, y) => `n${a ?? b} ${CURTOS[x ?? y]}`)
    .replace(new RegExp(`\\bamanha\\b|\\bproxim[oa] (?:${DIA}(?:[ -]feira)?|semana|mes)\\b|\\b(?:${DIA}(?:[ -]feira)?|semana|mes) que vem\\b`, 'g'), () => guardar({ erro: 'futuro' }))
    .replace(new RegExp(`\\b${DIA}(?:[ -]feira)? (?:a|ate) ${DIA}(?:[ -]feira)?\\b`, 'g'), muitos)
    .replace(/\bdias \d{1,2}(?:(?:,| e| a| ate) ?\d{1,2})+\b/g, muitos)
    .replace(/\bdia \d{1,2}(?:, ?\d{1,2})* (?:e|a|ate) \d{1,2}\b(?= (?:fiz|atendi|teve|de|no|na|em|plantao|plantoes|\d)|[,:]|\s*$)/g, muitos)
    .replace(new RegExp(`\\b\\d{1,2} (?:e|a|ate) (?=\\d{1,2}(?:\\/\\d{1,2}| de (?:${MESES.join('|')}))\\b)`, 'g'), muitos)
    .replace(/\b(?:ha|faz) (\d{1,2}|um|uma) dias?\b|\b(\d{1,2}|um|uma) dias? atras\b/g, (_, a, b) => guardar({ data: somarDias(hoje, -(NUMEROS[a ?? b] ?? Number(a ?? b))) }))
    .replace(/\b(?:ha|faz) (?:\w+ )?(?:dias|semanas?|mes|meses)\b|\b\w+ (?:dias|semanas?|mes|meses) atras\b|\b(?:outro dia|(?:um|uns|esses|estes) dias|fi(?:m|nal) de semana|(?:essa|esta|nessa|nesta) semana|semana retrasada)\b/g, () => guardar({ erro: 'vaga' }))
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, a, m, d) => exata(dataValida(a, m, d)))
    .replace(/\b(\d{1,2})[-.](\d{1,2})[-.](\d{4})\b/g, (_, d, m, a) => exata(dataValida(a, m, d)))
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g, (_, d, m, a) => (a ? exata(dataValida(a.length === 2 ? `20${a}` : a, m, d)) : guardar(diaDoAno(d, m, hoje))))
    .replace(new RegExp(`\\b(?:dia )?(\\d{1,2})(?: (?:de )?(${MESES.join('|')})|(?: de |\\/)(${MESES.map((m) => m.slice(0, 3)).join('|')}))\\b`, 'g'), (_, d, m, curto) => guardar(diaDoAno(d, MESES.findIndex((x) => x.startsWith(m ?? curto)) + 1, hoje)))
    .replace(/\bdia (\d{1,2})\b/g, (_, d) => doMes(d))
    .replace(/\b(anteontem|ontem|hoje)\b/g, (_, p) => guardar({ data: somarDias(hoje, { hoje: 0, ontem: -1, anteontem: -2 }[p]) }))
    .replace(new RegExp(`\\b${DIA}(?:[ -]feira(?: passad[ao])?| passad[ao])\\b`, 'g'), daSemana)
    .replace(new RegExp(`(\\b(?:a|as|minha|uma|pela) )?\\b${DIA}\\b(?! (?:consulta|vez))|\\bna ${DIA}(?= consulta)`, 'g'), (tudo, ordem, p, na) => (ordem ? tudo : daSemana(tudo, p ?? na))) // "fiz a segunda endoscopia" não é data
    .replace(/(\ba )?\bterca(?= consulta)/g, (tudo, artigo) => (artigo ? tudo : daSemana(tudo, 'terca')))
    .replace(new RegExp(`^ *${DIA}(?= consulta)`), (tudo) => (dias.size ? tudo : guardar({ erro: 'vaga' }))) // "segunda consulta Unimed": o dia ou a ordem?
    .replace(/\b(?:d[oa] )?(?:semana passada|mes passado)\b/g, () => guardar({ erro: 'vaga' }));
  return { ...achado, variosDias: varios || dias.size > 1, mesPassado, texto };
}

const VALOR = '\\d[\\d.]*(?:,\\d{1,2})?';
/** Troca "R$ 1.500", "4,5 mil reais" e "a 120 cada" por uma ficha de dinheiro em centavos. */
function marcarDinheiro(t, pagamento) {
  const ficha = (v, vezes = 1) => { const c = lerDinheiro(v); return c == null ? ' ' : ` $${c * vezes} `; };
  return t
    .replace(/(?:r\$ ?)?\b(\d+[.,]\d{1,2}) ?mil\b(?: reais)?/g, (_, v) => ficha(v.replace('.', ','), 1000))
    .replace(/(?:r\$ ?)?(?:\b(\d{1,3}) ?)?\bmil\b(?: e (\d{2,3})| (\d{3}))?\b(?: reais)?|(?:r\$ ?)?\b(\d{1,3})mil\b(?: e (\d{2,3})| (\d{3}))?\b(?: reais)?/g, (_, a, b, c, d, e, f) => ficha(String(Number(a ?? d ?? 1) * 1000 + Number(b ?? c ?? e ?? f ?? 0))))
    .replace(new RegExp(`(?:r\\$ ?)?\\b(\\d[\\d.]*) reais e (\\d{1,2}) centavos\\b`, 'g'), (_, v, c) => ficha(`${v},${c.padStart(2, '0')}`))
    .replace(new RegExp(`r\\$ ?(${VALOR})`, 'g'), (_, v) => ficha(v.replace(/\.$/, '')))
    .replace(new RegExp(`(^|[^\\d$.,])(${VALOR}) ?(?:reais|real)\\b`, 'g'), (_, antes, v) => antes + ficha(v))
    .replace(new RegExp(`\\ba (${VALOR}) cada\\b`, 'g'), (_, v) => ficha(v))
    .replace(pagamento ? /(^|[^\d$.,])(\d[\d.]*,\d{2})\b/g : /(^|[^\d$.,])(\d[\d.]*,\d{2}|\d{1,3}(?:\.\d{3})+|\d{1,5}\.\d{2})\b/g, (_, antes, v) => antes + ficha(v));
}

/** Quem conta um pagamento escreve "recebi 4500", sem dizer que são reais. */
function valorSolto(t) {
  const texto = t
    .replace(/(?:\$|\b)\d[\d.]*(?:,\d{1,2})? +a (?:menos|mais)\b/g, ' ') // a diferença não é o que caiu
    .replace(/\b(?:falt\w+|era|eram|esperav\w+|dev\w+|combinad\w+|em vez de|no lugar de|ao inves de)(?: ser| cair| vir| receber| de)? +\$?\d[\d.]*(?:,\d{1,2})?/g, (x, i, frase) => (/\d{2}/.test(frase.replace(x, '')) ? ' ' : x))
    .replace(/\b(?:nota|guia|protocolo)(?: fiscal)?(?: n| numero)? +\d+/g, ' ')
    .replace(/\b\d+ (?=(?:consultas?|exames?|plantao|plantoes|atendimentos?|pacientes?)\b)[a-z]+ de \d+\b/g, ' ');
  if (texto.includes('$')) return texto;
  const numeros = [...texto.matchAll(/\b(?:\d{1,3}(?:\.\d{3})+|\d+)(?:[.,]\d{1,2})?\b(?! ?(?:h|x|horas?|consultas?|exames?|plantao|plantoes|atendimentos?|pacientes?)\b)/g)].filter(([v]) => lerDinheiro(v) >= 5000);
  const depois = (padrao) => numeros.find((m) => padrao.test(texto.slice(0, m.index)));
  const certo = depois(/\bvalor(?: de| e| foi)? $/) ?? depois(/\b(?:recebi|caiu|cairam|pagou|pagaram|depositou|depositaram|entrou|entraram|pingou|foram|eram|era|foi)(?: so| apenas| somente| r)? $/) ?? numeros[0];
  if (!certo) return texto;
  const junto = numeros.find((m) => m.index > certo.index && /(?:\be|,|;|\n|\+) *$/.test(texto.slice(0, m.index))); // "1.500 do Bradesco e 300 da Amil"
  return [certo, junto].filter(Boolean).sort((a, b) => b.index - a.index).reduce((s, m) => `${s.slice(0, m.index)} $${lerDinheiro(m[0])} ${s.slice(m.index + m[0].length)}`, texto);
}

/* ---------- marcas: o que cada pedaço da frase é ---------- */

/** Transforma a frase em marcas na ordem em que foram ditas: num, proc, conv, unid, local, din e estranha. */
function marcar(fichas, dados, lista) {
  const marcas = [], soltos = [], vistos = new Map();
  let mes = null, sep = true, preso = false; // preso: a palavra anterior foi "no", "na" ou "em"
  const olhar = (i) => { if (!vistos.has(i)) vistos.set(i, !fichas[i] || LIGA.has(fichas[i]) ? null : melhorEm(fichas, i, lista)); return vistos.get(i); };
  /** O cadastro que começa em i. "Santa Marta" não vira Santa Maria só porque a primeira palavra bate. */
  const conhecido = (i) => {
    const m = olhar(i);
    if (!m?.incerto || !['unid', 'local'].includes(m.tipo)) return m;
    let j = m.fim;
    if (fichas[m.fim - 1] === 'casa' && DE.has(fichas[j]) && fichas[j + 1] === 'saude') return null; // "casa de saúde" não é a Santa Casa
    if (m.soComum) while (DE.has(fichas[j])) j++;
    return (estranha(fichas[j]) || (m.soComum && LUGARES.has(singular(fichas[j] ?? '')))) && !conhecido(j) ? null : m;
  };
  /** Até onde vai um nome que ninguém cadastrou: "cirurgia de vesícula". */
  const fimDoNome = (i, noLugar) => {
    for (let fim = i; ;) {
      let j = fim;
      while (DE.has(fichas[j])) j++;
      if (!(estranha(fichas[j]) || (noLugar && LUGARES.has(singular(fichas[j] ?? '')))) || conhecido(j)) return fim;
      fim = j + 1;
    }
  };
  const por = (t, ini, fim, x) => { marcas.push({ t, ini, fim, sep, ...x }); sep = preso = false; return fim; };
  const logoApos = (i, ...tipos) => marcas.at(-1)?.fim === i && tipos.includes(marcas.at(-1).t);
  const temProc = () => marcas.some((m) => m.t === 'proc');

  for (let i = 0; i < fichas.length;) {
    const f = fichas[i], antes = fichas[i - 1], depois = fichas[i + 1];
    if (/^[,;\n+]$/.test(f) || f === 'e') { sep = true; preso = false; i++; continue; }
    if (f === ':') { if (marcas.at(-1)?.fim === i) marcas.at(-1).cabeca = true; i++; continue; }
    if (f[0] === '$') { i = por('din', i, i + 1, { v: Number(f.slice(1)) }); continue; }
    if (LIGA.has(f)) { preso = NO_LUGAR.has(f); i++; continue; }
    if (f === 'sao' && !estranha(depois)) { i++; continue; } // "são 4", e não São Paulo
    const achado = conhecido(i);
    if (achado) { i = por(achado.tipo, i, achado.fim, { ids: achado.ids, horas: fichas.slice(i, achado.fim).some((x) => /^\d+$/.test(x)) }); continue; }

    const n = /^\d+$/.test(f) ? Number(f) : NUMEROS[f] ?? null;
    if (n == null) {
      if (MESES.includes(f)) mes = MESES.indexOf(f) + 1;
      const lugar = LUGARES.has(singular(f)), cadastrado = lugar && lista.some((x) => x.tipo === 'unid' && x.palavras.includes(singular(f)));
      const sigla = /^[a-z]{2}$/.test(f) && !NEUTRAS.has(f) && logoApos(i, 'num'); // "2 vh": não sei o que é, mas é o que ele fez
      const fim = sigla ? i + 1 : lugar || estranha(f) ? fimDoNome(lugar ? i + 1 : i, lugar) : i;
      const parcial = ['unid', 'local'].includes(olhar(i)?.tipo); // "santa marta", com Santa Maria no cadastro
      let q = i - 1;
      while (DE.has(fichas[q])) q--;
      if (fim > i && fichas[q] === 'paciente' && !/^\d/.test(fichas[q - 1])) i = fim; // nome de paciente não interessa
      else if (fim > i && !(cadastrado && fim === i + 1)) i = por('estranha', i, fim, { certo: parcial || (lugar && fim > i + 1), lugar: parcial || lugar || preso });
      else { preso = false; i++; }
      continue;
    }
    preso = false;
    let j = i + 1;
    while (LIGA.has(fichas[j]) && fichas[j] !== 'e') j++;
    const vem = conhecido(j)?.tipo ?? (estranha(fichas[j]) ? 'estranha' : null);
    let b = i - 1;
    while (['n', 'numero', 'em', 'dinheiro', 'de', 'da', 'do', 'e', 'foi', 'era', 'so', 'o', 'r', 'eh'].includes(fichas[b])) b--;

    if (depois === 'horas') {
      // "Plantão de 24 horas" não é o de 12. A hora em que ele começa não conta.
      const p = marcas.findLast((m) => m.t !== 'conv');
      if (p?.t === 'proc' && !p.horas && TURNOS.includes(n) && !/^(d?as|pelas|ate)$/.test(antes) && !/^(as|a|ate)$/.test(fichas[i + 2])) {
        const nomes = p.ids.map((id) => dados.procedimentos.find((x) => x.id === id).nome), horas = nomes.map((x) => /\d+/.exec(x)?.[0]);
        const certos = p.ids.filter((_, k) => Number(horas[k]) === n);
        if (certos.length) p.ids = certos;
        else if (horas.every(Boolean)) Object.assign(p, { ids: null, nome: `${nomes[0].split(' ')[0].toLowerCase()} de ${n} horas` });
      }
      i += 2; continue;
    }
    if (ANTES_DE_CODIGO.has(fichas[b]) || MEDIDAS.has(depois)) { i++; continue; }
    if (/^d?as$/.test(antes) && vem !== 'proc' && (temProc() || !vem)) { i++; continue; } // "consulta às 9"
    const preco = vem !== 'proc' && vem !== 'estranha' && ((n > 999 && logoApos(i, 'proc', 'conv')) || (n >= 20 && TOTAL.has(fichas[j])) || PRECO.has(fichas[b]) || (n >= 20 && (SOMA.has(fichas[b]) || (temProc() && (/^(a|de|por)$/.test(antes) || depois === 'cada')))));
    if (preco && !/^(paciente|atendimento)s?$/.test(depois)) { i = por('din', i, i + 1, { v: n * 100, solto: true }); continue; }
    if (n < 1 || n > (vem === 'proc' ? 9999 : 999)) { if (n > 999 && n < 1e5 && !(n >= 2000 && n <= 2100)) soltos.push(n); i++; continue; } // telefone, guia, ano
    i = por('num', i, i + 1, { n, mais: antes === 'mais', total: antes === 'total' || (antes === 'de' && fichas[i - 2] === 'total'), turno: TURNO.has(antes) || TURNO.has(fichas[j]) });
  }
  return { marcas, mes, soltos };
}

/* ---------- leitura de uma mensagem ---------- */

/**
 * "5 consultas: Unimed 3, Amil 2". O número veio depois de cada convênio, e o primeiro é o total.
 * Troca os dois de lugar, e a frase fica como "5 consultas: 3 Unimed, 2 Amil", que repartir() sabe juntar.
 * Em "5 consultas Unimed, 3 Amil e 2 Bradesco" nada muda: ali cada número já vem antes do nome.
 */
function numeroAntes(marcas) {
  const ditas = marcas.filter((m) => ['num', 'proc', 'conv', 'estranha'].includes(m.t));
  const nomePrimeiro = ditas[0]?.t === 'proc' && ditas.at(-1).t === 'num'; // "consultas 5: Unimed 3, Amil 2"
  const [t1, t2] = nomePrimeiro ? ['proc', 'num'] : ['num', 'proc'];
  for (let k = 0; k + 3 < ditas.length; k++) {
    if (ditas[k].t !== t1 || ditas[k + 1].t !== t2) continue;
    const total = ditas[k + (nomePrimeiro ? 1 : 0)].n, pares = [];
    let j = k + 2;
    for (; ditas[j]?.t === 'conv' && ditas[j + 1]?.t === 'num'; j += 2) {
      const n = ditas[j + 1], vem = ditas[j + 2], doProximo = !nomePrimeiro && vem && !vem.sep && ['proc', 'estranha'].includes(vem.t);
      if (n.sep || n.mais || n.total || n.turno || doProximo) break;
      pares.push([ditas[j], n]);
    }
    const soma = pares.reduce((s, [, n]) => s + n.n, 0);
    // Sobrou um convênio sem número: cada número era do nome seguinte.
    if (!pares.length || ditas[j]?.t === 'conv') continue;
    // A conta não fecha: com um só, ou com número que pode ser dinheiro, a dúvida é perguntada de outro jeito.
    if (soma !== total && (pares.length === 1 || pares.some(([, n]) => n.n >= 50))) continue;
    for (const [c, n] of pares) {
      const i = marcas.indexOf(c), q = marcas.indexOf(n);
      [marcas[i], marcas[q]] = [n, c];
      [n.sep, c.sep, n.ini, n.fim, c.ini, c.fim] = [c.sep, false, c.ini, c.fim, n.ini, n.fim];
      c.cabeca = false;
    }
    if (ditas[j]) ditas[j].sep = true;
    k = j - 1;
  }
}

/** Junta as marcas em itens: quantos, o quê e por qual convênio. */
function montarItens(marcas, lido, nomeDito) {
  const itens = lido.itens;
  let atual = null;            // item que está sendo montado
  let corrente = null;         // convênio que vale para os próximos, em "Unimed: 3 consultas"
  let conveniosAntes = false;
  let pendente = null;         // convênio dito e ainda sem dono: vale para o próximo item
  let cabeca = null;           // nome desconhecido no lugar do convênio, em "Geap: 3 consultas"
  // "Consulta Unimed 5 consulta Amil 3": quem começa pelo nome e termina no número pôs todos os números depois.
  const contam = marcas.filter((m) => ['num', 'proc'].includes(m.t)), ultimoNum = marcas.findLastIndex((m) => m.t === 'num');
  const numerosDepois = contam[0]?.t === 'proc' && contam.at(-1).t === 'num' && !['conv', 'estranha'].includes(marcas[ultimoNum + 1]?.t);

  const abrir = (x) => {
    atual = { qtd: null, procs: null, convs: null, valor: null, ...x };
    atual.convs ??= pendente ?? (conveniosAntes ? corrente : null);
    if (!atual.convs && cabeca) Object.assign(atual, { convEstranho: cabeca.nome, daCabeca: true });
    pendente = null;
    if (!cabeca?.fixa) cabeca = null;
    itens.push(atual);
  };
  marcas.forEach((m, k) => {
    const antes = marcas[k - 1], vem = marcas[k + 1];
    const seguido = vem?.t === 'num' && !vem.sep; // um número logo depois
    const fechado = atual?.procs && atual.numeroDepois;
    if (m.t === 'din') {
      if (atual && atual.valor == null && (atual.procs || atual.nomeEstranho || atual.convs)) Object.assign(atual, { valor: m.v, solto: m.solto });
      else lido.valoresSemDono.push(m.v);
      return;
    }
    if (m.t === 'unid') return void lido.unidades.push(m.ids);
    if (m.t === 'local') return void lido.locais.push(m.ids);
    if (m.t === 'num') {
      const doProximo = vem && !vem.sep && ['proc', 'estranha'].includes(vem.t);
      if (atual?.procs && atual.qtd == null && (numerosDepois || (!m.sep && !doProximo))) return void Object.assign(atual, { qtd: m.n, numeroDepois: true });
      // "5 consultas particular 350": o último número só pode ser dinheiro. De cada uma ou do total, é perguntado.
      const doAtual = atual && antes?.fim === m.ini && [atual.procs, atual.convs].includes(antes.ids);
      if (m.n >= 50 && !['proc', 'conv', 'estranha'].includes(vem?.t) && doAtual && atual.qtd != null && atual.valor == null) return void Object.assign(atual, { [atual.qtd > 1 ? 'valorTotal' : 'valor']: m.n * 100 });
      return void abrir({ qtd: m.n, mais: m.mais, turno: m.turno, total: m.total });
    }
    if (m.t === 'proc') {
      const adjetivo = atual?.nomeEstranho && antes?.t === 'estranha' && !m.sep && antes.fim === m.ini; // "3 ótimas consultas"
      if (atual && !atual.procs && !m.sep && (!atual.nomeEstranho || adjetivo)) Object.assign(atual, { procs: m.ids, nomeEstranho: m.nome ?? null });
      else abrir({ procs: m.ids, nomeEstranho: m.nome ?? null });
      return;
    }
    if (m.t === 'conv') {
      if (lido.convenios && !m.ids.some((x) => lido.convenios.includes(x))) lido.variosConvenios = true;
      lido.convenios = corrente = m.ids;
      const abre = m.cabeca || seguido;
      cabeca = null;
      if (fechado && atual.convs && seguido && !m.ids.some((x) => atual.convs.includes(x))) return void abrir({ procs: atual.procs, convs: m.ids }); // "consultas Unimed 5, Amil 3"
      if (!itens.length) { conveniosAntes = true; pendente = m.ids; return; }
      let serviu = Boolean(atual.convs?.some((x) => m.ids.includes(x)));
      if (!atual.procs && !(atual.convs && abre)) { atual.convs = m.ids; serviu = true; }                              // "e 2 pela Amil"
      if (!conveniosAntes) for (const x of itens) if (!x.convs && (!x.convEstranho || (!abre && (x === atual || x.daCabeca)))) { x.convs = m.ids; x.herdado = x !== atual; serviu = true; } // "3 consultas e 2 exames Unimed"
      if (!serviu) pendente = m.ids;
      return;
    }
    // Sobrou uma palavra que não é cadastro nenhum. Pode ser o que foi feito, o convênio ou o lugar.
    const nome = nomeDito(m);
    if (m.lugar) { if (!lido.lugarEstranho?.certo) lido.lugarEstranho = { nome, certo: m.certo }; return; }
    if (antes?.t === 'num' && !m.sep && atual && !atual.procs) { atual.nomeEstranho = nome; return; }
    if (fechado && seguido) return void abrir({ procs: atual.procs, convEstranho: nome });
    if (antes?.t === 'proc' && !m.sep && atual?.procs && !atual.convs) { atual.convEstranho = nome; return; }
    if (m.cabeca || seguido) { cabeca = { nome, fixa: m.cabeca || conveniosAntes || !itens.length }; corrente = pendente = null; return; }
    lido.soltas.push(nome);
    if (itens.length) lido.lugarEstranho ??= { nome, certo: false };
  });
  if (pendente && itens.length) lido.convenioSolto = true;
  return corrente;
}

/** Lê a frase e devolve só o que foi dito: dia, lugar, itens, convênio, dinheiro e mês. Não completa nada. */
export function interpretar(mensagem, dados, hoje, { pagamento = false } = {}) {
  const original = String(mensagem).normalize('NFC'), limpo = semAcento(original);
  const semPaciente = limpo.replace(/\d{3}\.?\d{3}\.?\d{3}-\d{2}/g, ' ');
  let t = porAlgarismos(semPaciente.replace(/\b([a-z0-9]+)\.(?=\s|$)/g, (x, p) => (p in APELIDOS || /^[a-z]{1,3}$/.test(p) ? p : `${p};`)))
    .replace(/\b\d{1,2}(?::|h)\d{2}(?: ?h(?:oras|rs)?)?\b/g, ' ').replace(/\bd?as \d{1,2} e (?:15|30|45|meia)\b/g, ' ').replace(/\b(?:das \d{1,2} ?(?:h\w*)? (?:a|as|ate)|de \d{1,2} ?(?:h\w*)? as) \d{1,2} ?(?:h\w*)?\b(?! ?\/)|\b(?:comecei|terminei|entrei|cheguei|sai|acabei|iniciei) as \d{1,2}\b/g, ' ') // hora do dia
    .replace(/\bretorn\w+ (?:em|para|daqui a|dentro de|com) \d+ (?:dias?|semanas?|mes|meses)\b/g, ' '); // foi marcado, não feito
  t = t.replace(/\b(\d+)(?=(?:[a-z]{4,}|eda|usg|eco|ecg|us|tc|rm|rx|ps)\b)/g, '$1 ').replace(/\bx ?(?=\d{1,3}\b)/g, ' '); // "5consultas", "consulta x3"
  // Há lugares com data no nome, como o Hospital 9 de Julho.
  for (const nome of dados.unidades.flatMap((u) => [u.nome, ...u.locais.flatMap((l) => [l.nome, l.cidade])])) {
    const [tudo, d, m] = new RegExp(`(\\d{1,2}) de (${MESES.join('|')})`).exec(porAlgarismos(semAcento(nome))) ?? [];
    if (tudo) t = t.replace(new RegExp(`(\\bdia )?\\b${tudo}\\b`, 'g'), (x, data) => (data ? x : `${d}_${m}`));
  }
  const dia = tirarData(t, hoje);
  const ehPagamento = pagamento || PAGOU.test(semPaciente), comDinheiro = marcarDinheiro(dia.texto, ehPagamento);
  const texto = (ehPagamento ? valorSolto(comDinheiro) : comDinheiro).replace(/\b(\d{1,2}) ?h(oras?|rs?)?\b/g, '$1 horas').replace(/\b(\d+) ?x\b/g, '$1');
  const lido = {
    data: dia.data ?? null, erroData: dia.erro ?? null, variosDias: dia.variosDias, mesPassado: dia.mesPassado, mes: null, unidades: [], locais: [], itens: [], convenios: null, dinheiro: null,
    variosConvenios: false, variosValores: false, valoresSemDono: [], numerosSoltos: [], convenioSolto: false, estranhas: [], soltas: [], lugarEstranho: null, temPaciente: semPaciente !== limpo,
  };
  const fichas = texto.match(/\$\d+|[a-z0-9]+|[,;:\n+]/g) ?? [];
  /** Como o médico escreveu, com acento e maiúscula. */
  const nomeDito = (m) => {
    const partes = fichas.slice(m.ini, m.fim), achado = original.length === limpo.length && new RegExp(`\\b${partes.join('[^a-z0-9]+')}\\b`).exec(limpo);
    return achado ? original.slice(achado.index, achado.index + achado[0].length) : partes.join(' ');
  };
  const { marcas, mes, soltos } = marcar(fichas, dados, citaveis(dados));
  numeroAntes(marcas);
  Object.assign(lido, { mes, numerosSoltos: soltos });
  const corrente = montarItens(marcas, lido, nomeDito);
  repartir(lido);
  const dinheiros = marcas.filter((m) => m.t === 'din');
  lido.dinheiro = dinheiros[0]?.v ?? null;
  lido.variosValores = new Set(dinheiros.map((m) => m.v)).size > 1 && dinheiros.slice(1).some((m, i) => marcas.slice(marcas.indexOf(dinheiros[i]) + 1, marcas.indexOf(m) + 1).some((x) => x.sep));

  // "retirada de pólipos, 2, Azul": o número veio depois do nome.
  lido.itens = lido.itens.filter((x, i) => {
    const antes = lido.itens[i - 1];
    if (x.procs || x.nomeEstranho || !antes?.procs || antes.qtd != null || (antes.convs && x.convs && antes.convs !== x.convs)) return true;
    antes.qtd = x.qtd; antes.convs ??= x.convs; antes.valor ??= x.valor;
    return false;
  });
  // O que ficou sem convênio usa o último dito; o que ficou sem nome repete o anterior: "5 consultas Amil, 3 Bradesco".
  // Um nome que não foi reconhecido não herda nada: é perguntado.
  lido.itens = lido.itens.filter((x) => {
    if (x.procs || x.convs || x.nomeEstranho || x.convEstranho || x.turno || lido.itens.length === 1) return true;
    lido.numerosSoltos.push(x.qtd);
    return false;
  });
  lido.itens.forEach((x, i) => {
    if (!x.convs && !x.convEstranho && !x.nomeEstranho) x.convs = corrente;
    if (x.convs) x.convEstranho = null;
    if (!x.procs && !x.nomeEstranho && i > 0) x.procs = lido.itens[i - 1].procs;
  });
  if (!lido.itens.some((x) => x.procs || x.nomeEstranho || x.qtd != null)) lido.itens = [];
  lido.soNumero = lido.itens.length === 1 && !lido.itens[0].procs && !lido.itens[0].convs && !lido.itens[0].nomeEstranho && !lido.itens[0].convEstranho;
  lido.estranhas = lido.itens.flatMap((x) => [x.nomeEstranho, x.convEstranho]).filter(Boolean);
  if (!lido.lugarEstranho?.certo && (lido.unidades.length || lido.locais.length)) lido.lugarEstranho = null;
  separarTotal(lido, semPaciente, dinheiros, ehPagamento);
  return lido;
}

/** O mesmo atendimento dito duas vezes não conta em dobro: o total e as partes, ou a contagem e, no fim, o nome. */
function repartir(lido) {
  const { itens } = lido, ultimo = itens.at(-1);
  const soma = (lista) => lista.reduce((s, x) => s + x.qtd, 0), contados = (lista) => lista.every((x) => x.qtd != null);
  // "3 Unimed e 2 Amil, tudo consulta"
  if (itens.length > 1 && ultimo.procs && ultimo.qtd == null && itens.slice(0, -1).every((x) => x.qtd != null && x.convs && !x.procs && !x.nomeEstranho)) {
    itens.pop();
    for (const x of itens) Object.assign(x, { procs: ultimo.procs, valor: x.valor ?? ultimo.valor });
    return;
  }
  // "8 atendimentos: 5 consultas Unimed e 3 visitas Amil" ou, no fim, "total de 8 consultas"
  const outros = (x) => itens.filter((y) => y !== x), semNome = (x) => !x.procs && !x.nomeEstranho && !x.convEstranho;
  const contagem = (x) => (x.total && x === ultimo) || (semNome(x) && itens.length > 2 && (!x.convs || x.herdado || outros(x).every((y) => y.convs === x.convs || y.herdado)));
  const total = itens.length > 1 && contados(itens) && itens.find((x) => contagem(x) && x.qtd === soma(outros(x)));
  if (total) itens.splice(itens.indexOf(total), 1);
  else if (itens.length > 1 && ultimo.total) lido.convenioSolto = true;
  // "5 consultas: 3 Unimed e 2 Amil"
  const inteiro = (x) => x.procs && x.qtd != null && x.herdado, parte = (x) => semNome(x) && x.qtd != null && !x.mais && !x.turno;
  for (let i = 0; i < itens.length; i++) {
    if (!inteiro(itens[i]) || !itens[i + 1] || !parte(itens[i + 1])) continue;
    const cabeca = itens[i], fim = itens.findIndex((x, k) => k > i && !parte(x)), partes = itens.slice(i + 1, fim < 0 ? undefined : fim);
    // "5 consultas e 2 exames, 3 Unimed e 4 Amil": não dá para saber de quem é cada uma
    if ((i && inteiro(itens[i - 1])) || soma(partes) !== cabeca.qtd) { lido.convenioSolto = true; return; }
    itens.splice(i, 1);
    for (const x of partes) Object.assign(x, { procs: cabeca.procs, valor: x.valor ?? cabeca.valor, herdado: false });
    i += partes.length - 1;
  }
}

/** "5 consultas, total 750 reais": o valor é de todas juntas, e não de cada uma. */
function separarTotal(lido, frase, dinheiros, pagamento) {
  if (!dinheiros.length || !lido.itens.length) return;
  const [um] = lido.itens, cada = /\bcada\b/.test(frase), total = DO_TOTAL.test(frase);
  if (lido.itens.length > 1) {
    const { v, solto } = dinheiros.at(-1), qtd = lido.itens.reduce((s, x) => s + (x.qtd ?? 1), 0);
    if (!total || cada) return;
    for (const x of lido.itens) if (x.valor === v) x.valor = null;
    if (!(solto && v === qtd * 100)) lido.totalDito = v; // "total 25" pode ser a contagem
    return;
  }
  if (um.valor == null && dinheiros.length === 1) um.valor = dinheiros[0].v;
  if (total && dinheiros.length > 1) { lido.totalDito = dinheiros.at(-1).v; return; } // "120 cada, total 600"
  if (um.valor == null || (um.qtd ?? 1) < 2 || cada) return;
  if (total && dinheiros.at(-1).solto && um.valor === um.qtd * 100) um.valor = null;
  else if (total && um.valor % um.qtd === 0) um.valor /= um.qtd;
  else if (total || pagamento) { um.valorTotal = um.valor; um.valor = null; }
}
