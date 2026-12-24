// O assistente: entende o que o médico escreve ou fala e transforma em anotação.
// É o mesmo cérebro no WhatsApp, no app e na versão de teste. Função pura: recebe os dados e a mensagem,
// devolve as respostas e o que deve ser gravado. Nada é gravado sem o médico confirmar.
import {
  aceita, agrupar, contar, dataCurta, diasEntre, hojeISO, lerDinheiro, mesLongo, montarRepasses, real, realCurto, semAcento, somarDias, somarPartes, textoCobranca, valorCombinado,
} from './dominio.js';

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60 };
// Jeitos curtos que os médicos usam. Vale para o que ele escreve e para o nome cadastrado.
const APELIDOS = { eda: 'endoscopia', usg: 'ultrassom', us: 'ultrassom', ultra: 'ultrassom', ultrassonografia: 'ultrassom', ultrasom: 'ultrassom', eco: 'ecocardiograma', ecg: 'eletrocardiograma', eletro: 'eletrocardiograma', rm: 'ressonancia', rnm: 'ressonancia', tc: 'tomografia', rx: 'raio', ps: 'pronto', part: 'particular' };
const LIGA = new Set('a ao as com da das de do dos e em na nas no nos o os para pela pelas pelo pelos por pra'.split(' '));
const FRACAS = new Set('hospital clinica laboratorio consultorio instituto unidade convenio saude plano planos seguro seguros assistencia medica medico operadora cooperativa hora dia'.split(' '));
const MUITAS = 9; // cabe em uma lista do WhatsApp e ainda se lê de uma vez

const PAGOU = /\b(recebi|caiu|cairam|pagou|pagaram|depositou|depositaram|entrou|entraram|pingou)\b/;

/* ---------- palavras ---------- */

const singular = (t) => (t.length < 4 ? t : t.replace(/(oes|aes)$/, 'ao').replace(/ais$/, 'al').replace(/([rz])es$/, '$1').replace(/ns$/, 'm').replace(/s$/, ''));
const limpar = (t) => { const x = APELIDOS[t] ?? t; return APELIDOS[singular(x)] ?? singular(x); };
const palavrasDe = (nome) => semAcento(nome).split(/[^a-z0-9]+/).filter((p) => p && !LIGA.has(p)).map(limpar);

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
function parecida(dita, certa) {
  if (dita === certa) return 1;
  if (/^\d/.test(dita) || /^\d/.test(certa)) return 0;
  if (dita.length >= 4 && certa.startsWith(dita)) return 0.8;
  const menor = Math.min(dita.length, certa.length);
  return (menor >= 5 && distancia(dita, certa) <= 1) || (menor >= 8 && distancia(dita, certa) <= 2) ? 0.7 : 0;
}

/** "consulta" vira "consultas"; nomes compostos ficam como estão. */
const plural = (n) => (/^[a-zç]*[aeo]$/.test(n) ? `${n}s` : n);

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
    if (!x.fortes.length || x.tipo === 'unid') x.fortes.push(...x.palavras.filter((p) => FRACAS.has(p) && lista.filter((y) => y.tipo === x.tipo && y.palavras.includes(p)).length === 1));
  }
  return lista;
}

/** O melhor cadastro que começa na posição i, com quantas palavras ele ocupa. */
function melhorEm(fichas, i, lista) {
  let melhor = null;
  for (const x of lista) {
    const usadas = new Set();
    let nota = 0, fim = i, forte = false;
    for (let j = i; j < fichas.length; j++) {
      if (typeof fichas[j] !== 'string') break;
      if (j > i && LIGA.has(fichas[j])) continue;
      let k = -1, n = 0, passo = 1;
      const tentar = (dita, pulo) => x.palavras.forEach((p, q) => { const v = usadas.has(q) ? 0 : parecida(dita, p); if (v > n) { n = v; k = q; passo = pulo; } });
      tentar(limpar(fichas[j]), 1);
      if (n < 1 && typeof fichas[j + 1] === 'string') tentar(limpar(fichas[j] + fichas[j + 1]), 2); // "sul america"
      if (k < 0) break;
      usadas.add(k); nota += n; forte ||= x.fortes.includes(x.palavras[k]);
      j += passo - 1; fim = j + 1;
    }
    if (!forte) continue;
    const completo = usadas.size === x.palavras.length;
    const placar = nota + (completo ? 0.5 : 0);
    if (!melhor || placar > melhor.placar + 1e-9) melhor = { placar, fim, tipo: x.tipo, ids: [x.id] };
    else if (Math.abs(placar - melhor.placar) < 1e-9 && x.tipo === melhor.tipo && !melhor.ids.includes(x.id)) { melhor.ids.push(x.id); melhor.fim = Math.max(melhor.fim, fim); }
  }
  return melhor;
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
function tirarData(t, hoje) {
  let achado = {};
  const guardar = (x) => { achado = { ...achado, ...x }; return ' '; };
  const mesAtual = Number(hoje.slice(5, 7));
  const texto = t
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/, (_, d, m, a) => {
      if (!a) return guardar(diaDoAno(d, m, hoje));
      const data = dataValida(a.length === 2 ? `20${a}` : a, m, d);
      return guardar(!data ? { erro: 'invalida' } : data > hoje ? { erro: 'futuro' } : { data });
    })
    .replace(new RegExp(`\\b(?:dia )?(\\d{1,2}) de (${MESES.join('|')})\\b`), (_, d, m) => guardar(diaDoAno(d, MESES.indexOf(m) + 1, hoje)))
    .replace(/\bdia (\d{1,2})\b/, (_, d) => {
      const [a, m] = [Number(hoje.slice(0, 4)), mesAtual];
      const data = [dataValida(a, m, d), m === 1 ? dataValida(a - 1, 12, d) : dataValida(a, m - 1, d)].find((x) => x && x <= hoje);
      return guardar(data ? { data } : { erro: 'invalida' });
    })
    .replace(/\b(anteontem|ontem|hoje)\b/, (_, p) => guardar({ data: somarDias(hoje, { hoje: 0, ontem: -1, anteontem: -2 }[p]) }))
    .replace(/\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[ -]feira)?(?: passada| passado)?\b(?! consulta)/, (_, p) => {
      const volta = (new Date(`${hoje}T00:00:00Z`).getUTCDay() - SEMANA.indexOf(p) + 7) % 7;
      return guardar({ data: somarDias(hoje, -(volta || 7)) });
    });
  return { ...achado, texto };
}

/** Troca "R$ 1.500", "4,5 mil reais" e "a 120 cada" por uma ficha de dinheiro em centavos. */
function marcarDinheiro(t) {
  const ficha = (v, mil) => { const c = lerDinheiro(v); return c == null ? ' ' : ` $${mil ? c * 1000 : c} `; };
  return t
    .replace(/(?:r\$ ?)?(\d+(?:[.,]\d{1,2})?) ?mil\b(?: reais)?/g, (_, v) => ficha(v.replace('.', ','), true))
    .replace(/r\$ ?(\d[\d.]*(?:,\d{1,2})?)/g, (_, v) => ficha(v.replace(/\.$/, '')))
    .replace(/(\d[\d.]*(?:,\d{1,2})?) ?(?:reais|real)\b/g, (_, v) => ficha(v))
    .replace(/\ba (\d[\d.]*(?:,\d{1,2})?) cada\b/g, (_, v) => ficha(v));
}

/** Quem conta um pagamento escreve "recebi 4500", sem dizer que são reais. */
function valorSolto(t, pagamento) {
  if (!pagamento || t.includes('$')) return t;
  return t.replace(/\b(\d{1,3}(?:\.\d{3})+|\d+)(,\d{1,2})?\b(?! ?h)/, (tudo) => { const c = lerDinheiro(tudo); return c >= 5000 ? ` $${c} ` : tudo; });
}

/* ---------- leitura de uma mensagem ---------- */

/** Lê a frase e devolve só o que foi dito: dia, lugar, itens, convênio, dinheiro e mês. Não completa nada. */
export function interpretar(mensagem, dados, hoje) {
  const semPaciente = semAcento(mensagem).replace(/\d{3}\.?\d{3}\.?\d{3}-\d{2}/g, ' ');
  const dia = tirarData(semPaciente, hoje);
  const texto = valorSolto(marcarDinheiro(dia.texto), PAGOU.test(semPaciente)).replace(/\b(\d{1,2}) ?h(oras?|rs?)?\b/g, '$1 horas').replace(/\b(\d+) ?x\b/g, '$1');
  const lido = { data: dia.data ?? null, erroData: dia.erro ?? null, unidades: [], locais: [], itens: [], convenios: null, dinheiro: null, mes: null, temPaciente: semPaciente !== semAcento(mensagem) };
  const lista = citaveis(dados);
  const fichas = texto.match(/\$\d+|[a-z0-9]+/g) ?? [];

  let atual = null;      // item que está sendo montado
  let corrente = null;   // convênio que vale para os próximos, em "Unimed: 3 consultas"
  let conveniosAntes = false;
  const abrirItem = (x) => { atual = { qtd: null, procs: null, convs: null, valor: null, ...x }; if (conveniosAntes) atual.convs = corrente; lido.itens.push(atual); };

  for (let i = 0; i < fichas.length;) {
    const f = fichas[i];
    if (f[0] === '$') { const v = Number(f.slice(1)); if (atual?.procs) atual.valor = v; lido.dinheiro = v; i++; continue; }
    const achado = LIGA.has(f) ? null : melhorEm(fichas, i, lista);
    if (achado) {
      i = achado.fim;
      if (achado.tipo === 'unid') lido.unidades.push(achado.ids);
      if (achado.tipo === 'local') lido.locais.push(achado.ids);
      if (achado.tipo === 'proc') { if (atual && !atual.procs) atual.procs = achado.ids; else abrirItem({ procs: achado.ids }); }
      if (achado.tipo === 'conv') {
        lido.convenios = achado.ids;
        if (!lido.itens.length) conveniosAntes = true;
        const semConvenio = lido.itens.filter((x) => !x.convs);
        if (atual && !atual.procs) atual.convs = achado.ids;                       // "e 2 pela Amil"
        if (!conveniosAntes) for (const x of semConvenio) x.convs = achado.ids;    // "3 consultas e 2 exames Unimed"
        corrente = achado.ids;
      }
      continue;
    }
    let n = /^\d+$/.test(f) ? Number(f) : NUMEROS[f] ?? null;
    i++;
    if (n == null) { if (MESES.includes(f)) lido.mes = MESES.indexOf(f) + 1; continue; }
    if (n >= 20 && n < 100 && fichas[i] === 'e' && NUMEROS[fichas[i + 1]] < 10 && !/^\d/.test(f)) { n += NUMEROS[fichas[i + 1]]; i += 2; }
    if (n < 1 || n > 999 || fichas[i] === 'horas') continue; // telefone, guia, hora do dia
    if (atual && !atual.procs && atual.qtd == null) atual.qtd = n; else abrirItem({ qtd: n });
  }
  // "retirada de pólipos: 2, Azul": o número veio depois do nome.
  lido.itens = lido.itens.filter((x, i) => {
    const antes = lido.itens[i - 1];
    if (x.procs || !antes?.procs || antes.qtd != null || (antes.convs && x.convs && antes.convs !== x.convs)) return true;
    antes.qtd = x.qtd; antes.convs ??= x.convs; antes.valor ??= x.valor;
    return false;
  });
  // O que ficou sem convênio usa o último dito; o que ficou sem nome repete o anterior: "5 consultas Amil, 3 Bradesco".
  lido.itens = lido.itens.filter((x) => x.procs || x.convs || lido.itens.length === 1);
  lido.itens.forEach((x, i) => { if (!x.convs) x.convs = corrente; if (!x.procs && i > 0) x.procs = lido.itens[i - 1].procs; });
  if (!lido.itens.some((x) => x.procs || x.qtd != null)) lido.itens = [];
  lido.soNumero = lido.itens.length === 1 && !lido.itens[0].procs && !lido.itens[0].convs;
  return lido;
}

/* ---------- conversa ---------- */

const SIM = /^(sim|s|pode|pode sim|pode anotar|pode registrar|isso|isso mesmo|isso ai|ok|okay|confirma|confirmo|confirmar|certo|correto|ta certo|esta certo|beleza|blz|perfeito|anota|pode ser|👍|✅)$/;
const NAO = /^(nao|n|errado|ta errado|esta errado|mudar|muda|corrigir|corrige)$/;
const CANCELAR = /^(cancela|cancelar|esquece|deixa|deixa pra la|agora nao|depois|parar|sair)$/;
const COMANDOS = [
  ['desfazer', /^(desfaz|desfazer|apaga|apagar|errei)( isso| o ultimo| a ultima| tudo)?$/],
  ['ajuda', /^(oi+|ola|opa|bom dia|boa tarde|boa noite|ajuda|menu|comecar|como funciona|o que voce faz|\?)$/],
  ['obrigado', /^(muito )?(obrigad[oa]|valeu|brigad[oa]|vlw)( voce)?$/],
  ['faltou', /^(cobrar|cobranca|faltou|faltando)$|\b(o que|quem|quanto|qual)\b.*\b(faltou|faltando|deve|devem|devendo|a menos|menor)\b/],
  ['proximos', /^proximos( pagamentos)?$|\bquando\b.*\b(cai|recebo|pagam|entra)\b|\bo que vai (cair|chegar|entrar)\b/],
  ['resumo', /^(resumo|saldo)$|\bquanto\b.*\b(receber|falta|chegar|entrar|recebi)\b/],
  ['dia', /\b(o que|quanto|quantos|quantas)\b.*\b(anotei|anotou|fiz|atendi|lancei)\b/],
];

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
  const quando = (data) => (data === hoje ? `hoje, ${dataCurta(data)}` : data === somarDias(hoje, -1) ? `ontem, ${dataCurta(data)}` : `dia ${dataCurta(data)}`);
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

  function receber({ texto = '', opcao, lido }) {
    if (lido) return lerFoto(lido);
    if (opcao) {
      if (!e.opcoes.some((o) => o.id === opcao)) return e.rascunho ? (dizer('Esse botão é de uma pergunta que já passou. Vamos continuar daqui.'), seguir()) : falar('Esse botão é de uma conversa que já passou. O que você quer fazer agora?', ATALHOS);
      return escolher(opcao.slice(opcao.indexOf('|') + 1));
    }
    const t = semAcento(texto).trim().replace(/[.!,;]+$/, '').replace(/\s+/g, ' ');
    if (!t) return false;
    if (/^\d{1,2}$/.test(t) && !['valor', 'valorPago'].includes(e.espera) && e.opcoes[Number(t) - 1]) return escolher(e.opcoes[Number(t) - 1].id.split('|').slice(1).join('|'));
    const pelaEtiqueta = e.opcoes.find((o) => semAcento(o.nome) === t);
    if (pelaEtiqueta) return escolher(pelaEtiqueta.id.split('|').slice(1).join('|'));
    if (CANCELAR.test(t)) { const tinha = e.rascunho; limparRascunho(); return falar(tinha ? 'Tudo bem, não anotei nada.' : 'Tudo bem. Quando quiser, é só me contar.'); }
    if (SIM.test(t) && e.espera === 'confirmar') return escolher('sim');
    if (NAO.test(t) && e.espera === 'confirmar') return escolher('mudar');
    const comando = COMANDOS.find(([, padrao]) => padrao.test(t));
    if (comando && !(e.espera === 'valor')) { if (!['desfazer', 'obrigado'].includes(comando[0])) limparRascunho(); return comandos[comando[0]](); }
    if (e.espera === 'valor' || e.espera === 'valorPago') {
      const v = lerDinheiro(t.replace(/reais|real|cada/g, ''));
      if (v != null) return escolher(`valor:${v}`);
    }

    const l = interpretar(texto, dados, hoje);
    if (l.temPaciente) dizer('Não precisa me mandar CPF nem nome de paciente. Eu não guardo isso.');
    if (l.erroData && !l.data) return falar(l.erroData === 'futuro' ? 'Esse dia ainda não chegou. Que dia foi o atendimento?' : 'Não reconheci esse dia. Escreva como 12/11, por favor.', [], e.espera);
    if (PAGOU.test(t) && !l.itens.some((x) => x.procs)) return comecarPagamento(l);
    if (e.rascunho?.tipo === 'pagar') { juntarPagamento(l); return seguir(); }
    if (e.rascunho) {
      if (!juntar(l)) return false;
      return seguir();
    }
    if (!l.itens.length || (l.soNumero && !l.data && !l.unidades.length && !l.locais.length && !/\b(fiz|atendi|anota|anote|foram)\b/.test(t))) return false;
    e.rascunho = { tipo: 'atendi', data: l.data ?? hoje, itens: [], candidatos: null, localId: null };
    juntar(l);
    return seguir();
  }

  /* ----- montar a anotação ----- */

  /** Soma ao rascunho o que foi dito agora. Serve para completar e para corrigir. */
  function juntar(l) {
    const r = e.rascunho;
    let mudou = false;
    if (l.data) { r.data = l.data; mudou = true; }
    if (l.unidades.length || l.locais.length) {
      const unidades = l.unidades.flat(), cidades = l.locais.flat();
      const todos = [...locais.values()].filter((x) => x.ativo && x.unidade.ativo);
      const dentro = todos.filter((x) => (!unidades.length || unidades.includes(x.unidade.id)) && (!cidades.length || cidades.includes(x.id)));
      const achados = dentro.length ? dentro : todos.filter((x) => unidades.includes(x.unidade.id));
      r.variosLugares = l.unidades.length > 1 && new Set(achados.map((x) => x.unidade.id)).size > 1;
      r.localId = achados.length === 1 ? achados[0].id : null;
      r.candidatos = achados.map((x) => x.id);
      mudou = true;
    }
    const unico = (ids) => (ids?.length === 1 ? ids[0] : null);
    const novoItem = (x) => ({ qtd: x.qtd ?? 1, procedimentoId: unico(x.procs), procs: x.procs?.length > 1 ? x.procs : null, convenioId: unico(x.convs), convs: x.convs?.length > 1 ? x.convs : null, valor: x.valor ?? null, definir: x.valor != null });
    if (!l.itens.length && l.convenios) {
      const sem = r.itens.filter((x) => !x.convenioId);
      for (const x of sem.length ? sem : r.itens) Object.assign(x, { convenioId: unico(l.convenios), convs: l.convenios.length > 1 ? l.convenios : null, valor: x.definir ? x.valor : null });
      mudou = true;
    }
    for (const x of l.itens) {
      const semNome = r.itens.filter((y) => !y.procedimentoId);
      if (semNome.length && x.procs && x.qtd == null) { for (const y of semNome) Object.assign(y, { procedimentoId: unico(x.procs), procs: x.procs.length > 1 ? x.procs : null }); mudou = true; continue; }
      const iguais = r.itens.filter((y) => x.procs ? x.procs.includes(y.procedimentoId) : r.itens.length === 1);
      const alvo = iguais.find((y) => x.convs?.includes(y.convenioId)) ?? (iguais.length === 1 && (!x.convs || x.qtd == null || l.itens.length === 1) ? iguais[0] : null);
      if (alvo) {
        if (x.qtd != null) alvo.qtd = x.qtd;
        if (x.convs && unico(x.convs) !== alvo.convenioId) Object.assign(alvo, { convenioId: unico(x.convs), convs: x.convs.length > 1 ? x.convs : null, valor: null, definir: false });
        if (x.valor != null) Object.assign(alvo, { valor: x.valor, definir: true });
      } else r.itens.push(novoItem(x));
      mudou = true;
    }
    return mudou;
  }

  /** Pergunta o que falta, uma coisa por vez, e no fim mostra tudo para confirmar. */
  function seguir() {
    const r = e.rascunho;
    if (r.tipo === 'pagar') return seguirPagamento();
    if (r.variosLugares) { limparRascunho(); return falar('Me conte um lugar de cada vez, por favor. Comece pelo primeiro.'); }
    const ativos = [...locais.values()].filter((x) => x.ativo && x.unidade.ativo);
    if (!ativos.length) { limparRascunho(); return falar('Antes de anotar, cadastre no app o lugar onde você atende. Fica em Mais, Onde eu atendo.'); }
    if (!r.localId) {
      const lista = (r.candidatos?.length ? ativos.filter((x) => r.candidatos.includes(x.id)) : ativos).sort(usos('localId'));
      if (lista.length === 1) r.localId = lista[0].id;
      else {
        const mesma = new Set(lista.map((x) => x.unidade.id)).size === 1;
        return falar(mesma ? `Em qual endereço de ${lista[0].unidade.nome}?` : 'Onde foi?', lista.slice(0, MUITAS).map((x) => ({ id: `local:${x.id}`, nome: mesma ? x.cidade : x.unidade.nome, detalhe: nomes.local(x.id) })), 'local');
      }
    }
    const { unidade } = locais.get(r.localId);
    const semNome = r.itens.find((x) => !x.procedimentoId);
    if (semNome) {
      const lista = dados.procedimentos.filter((p) => p.ativo && (!semNome.procs || semNome.procs.includes(p.id))).sort(usos('procedimentoId', (l) => l.unidadeId === unidade.id));
      return falar(`Você fez ${semNome.qtd} de quê?`, lista.slice(0, MUITAS).map((p) => ({ id: `proc:${p.id}`, nome: p.nome })), 'proc');
    }
    const semConvenio = r.itens.find((x) => !x.convenioId);
    if (semConvenio) {
      const daqui = dados.convenios.filter((x) => x.ativo && aceita(unidade, x.id));
      const lista = (semConvenio.convs ? dados.convenios.filter((x) => semConvenio.convs.includes(x.id)) : daqui).sort(usos('convenioId', (l) => l.unidadeId === unidade.id));
      if (!lista.length) { limparRascunho(); return falar(`Nenhum convênio está ligado em ${unidade.nome}. Ligue no app, em Mais, Onde eu atendo.`); }
      if (lista.length > 1) return falar(r.itens.length > 1 && r.itens.every((x) => !x.convenioId) ? 'Foi tudo por qual convênio?' : `${nomes.procedimento(semConvenio.procedimentoId)} (${semConvenio.qtd}): por qual convênio?`, lista.slice(0, MUITAS).map((x) => ({ id: `conv:${x.id}`, nome: x.nome })), 'conv');
      semConvenio.convenioId = lista[0].id;
      return seguir();
    }
    for (const x of r.itens) x.valor ??= valorCombinado(dados.valores, { unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId });
    const semValor = r.itens.find((x) => x.valor == null);
    if (semValor) return falar(`Quanto ${unidade.nome} te paga por ${nomes.procedimento(semValor.procedimentoId)} pelo convênio ${nomes.convenio(semValor.convenioId).replace(/^conv[eê]nio /i, '')}? Escreva só o valor, como 120. Eu guardo para as próximas.`, [], 'valor');

    const total = r.itens.reduce((s, x) => s + x.qtd * x.valor, 0);
    const repetidos = r.itens.filter((x) => dados.lancamentos.some((l) => l.data === r.data && l.localId === r.localId && l.convenioId === x.convenioId && l.procedimentoId === x.procedimentoId));
    const linhas = r.itens.map((x) => `• ${nomes.procedimento(x.procedimentoId)}: ${x.qtd}, ${nomes.convenio(x.convenioId)}, ${real(x.valor)} cada`);
    return falar([`${r.origem === 'foto' ? 'Li isto na foto' : 'Entendi assim'}:`, '', `${maiuscula(quando(r.data))}`, `${unidade.nome}, ${nomes.local(r.localId)}`, ...linhas, '', `Total: ${real(total)}`,
      ...(repetidos.length ? ['', `Atenção: você já tinha anotado ${nomes.procedimento(repetidos[0].procedimentoId)} neste dia e lugar. Isto vai somar.`] : []), '', 'Posso anotar?'].join('\n'),
    [{ id: 'sim', nome: 'Pode anotar' }, { id: 'mudar', nome: 'Está errado' }, { id: 'cancelar', nome: 'Cancelar' }], 'confirmar');
  }

  function anotar() {
    const r = e.rascunho;
    const { unidade } = locais.get(r.localId);
    const lista = r.itens.map((x) => ({ id: novoId(), data: r.data, unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId, qtd: x.qtd, valorUnit: x.valor, turno: '', referencia: '', observacao: '' }));
    const novos = r.itens.filter((x) => x.definir && valorCombinado(dados.valores, { unidadeId: unidade.id, localId: r.localId, convenioId: x.convenioId, procedimentoId: x.procedimentoId }) == null)
      .map((x) => ({ unidadeId: unidade.id, localId: null, convenioId: x.convenioId, procedimentoId: x.procedimentoId, valor: x.valor }));
    acoes.push({ metodo: 'POST', caminho: 'lancamentos', corpo: { lista } });
    if (novos.length) acoes.push({ metodo: 'PUT', caminho: 'valores', corpo: { lista: novos } });
    const doDia = [...dados.lancamentos, ...lista].filter((l) => l.data === r.data);
    e.ultimos = lista.map((l) => l.id);
    limparRascunho();
    return falar(`Anotado! ${maiuscula(quando(r.data).split(',')[0])} você soma ${contar(doDia.reduce((s, l) => s + l.qtd, 0), 'atendimento', 'atendimentos')}, ${real(doDia.reduce((s, l) => s + l.qtd * l.valorUnit, 0))}.`, [{ id: 'cmd:desfazer', nome: 'Desfazer' }]);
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
    e.rascunho = { tipo: 'pagar', data: l.data ?? hoje, valor: null, unidades: null, locais: null, convenios: null, mes: null, chaves: null };
    juntarPagamento(l);
    return seguir();
  }
  function juntarPagamento(l) {
    const r = e.rascunho;
    if (l.data) r.data = l.data;
    if (l.dinheiro != null) r.valor = l.dinheiro;
    if (l.unidades.length) r.unidades = l.unidades.flat();
    if (l.locais.length) r.locais = l.locais.flat();
    if (l.convenios) r.convenios = l.convenios;
    if (l.mes) r.mes = l.mes;
    r.chaves = null;
  }
  function seguirPagamento() {
    const r = e.rascunho;
    if (r.valor == null) return falar('Quanto caiu na sua conta? Escreva só o valor, como 4500.', [], 'valorPago');
    const todos = emAberto();
    const lista = r.chaves ? todos.filter((x) => r.chaves.includes(x.chave)) : todos.filter((x) => (!r.unidades || r.unidades.includes(x.unidadeId)) && (!r.locais || r.locais.includes(x.localId)) && (!r.convenios || r.convenios.includes(x.convenioId)) && (!r.mes || Number(x.competencia.slice(5)) === r.mes));
    if (!lista.length) { limparRascunho(); return falar('Não achei nenhum pagamento em aberto assim. Me diga o lugar, o convênio e o mês, ou confira no app, em Recebi.'); }
    if (!r.chaves && lista.length > 1) {
      // O valor pode bater com um pagamento só, ou com tudo o que o lugar devia naquele mês.
      const iguais = lista.filter((x) => x.previsto === r.valor);
      const juntos = agrupar(lista, (x) => `${x.localId}|${x.competencia}`).filter((g) => g.previsto === r.valor);
      if (iguais.length === 1) r.chaves = [iguais[0].chave];
      else if (juntos.length === 1) r.chaves = juntos[0].lista.map((x) => x.chave);
      else return falar(`Caiu ${real(r.valor)}. É de qual destes?`, lista.slice(0, MUITAS).map((x) => ({ id: `pag:${x.chave}`, nome: nomes.convenio(x.convenioId), detalhe: `${mesLongo(x.competencia).split(' ')[0]}, ${nomes.unidade(x.unidadeId)}, ${realCurto(x.previsto)}` })), 'pagamento');
      return seguir();
    }
    r.chaves = lista.map((x) => x.chave);
    const esperado = lista.reduce((s, x) => s + x.previsto, 0), [p] = lista;
    const resultado = r.valor < esperado ? `Faltaram ${real(esperado - r.valor)}.` : r.valor > esperado ? `Veio ${real(r.valor - esperado)} a mais do que você anotou.` : 'Veio certinho.';
    return falar([`Caiu ${real(r.valor)}, ${quando(r.data)}.`, '', `${nomes.unidade(p.unidadeId)}, ${nomes.local(p.localId)}`, `${lista.map((x) => nomes.convenio(x.convenioId)).join(', ')}, atendimentos de ${mesLongo(p.competencia)}`, `Deveria cair: ${real(esperado)}`, resultado, '', 'Posso registrar?'].join('\n'),
      [{ id: 'sim', nome: 'Pode registrar' }, { id: 'mudar', nome: 'Está errado' }, { id: 'cancelar', nome: 'Cancelar' }], 'confirmar');
  }
  function registrarPagamento() {
    const r = e.rascunho;
    const lista = emAberto().filter((x) => r.chaves.includes(x.chave));
    const chave = (x) => ({ unidadeId: x.unidadeId, localId: x.localId, convenioId: x.convenioId, competencia: x.competencia });
    acoes.push({ metodo: 'PUT', caminho: 'repasses', corpo: { lista: lista.map((x) => (lista.length > 1
      ? { ...chave(x), recebidoEm: r.data, totalPago: null, itens: x.itens.map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: i.qtd, valorPago: i.previsto })) }
      : { ...chave(x), recebidoEm: r.data, totalPago: r.valor, itens: [] })) } });
    const falta = lista.length > 1 ? 0 : Math.max(0, lista[0].previsto - r.valor);
    limparRascunho();
    if (!falta) return falar('Registrei. Que bom que veio certo!', ATALHOS.slice(0, 1));
    return falar(`Registrei. Faltaram ${real(falta)}. Quer que eu escreva a cobrança?`, [{ id: `cob:${lista[0].chave}`, nome: 'Escrever a cobrança' }, { id: 'cancelar', nome: 'Agora não' }]);
  }

  /* ----- perguntas e atalhos ----- */

  const comandos = {
    ajuda: () => falar(['Oi! Me conte o que você atendeu, do seu jeito. Por exemplo:', '', ...frasesDeExemplo(dados).map((f) => `"${f}"`), '', 'Se mandar foto da agenda, cubra o nome dos pacientes.'].join('\n'), ATALHOS),
    obrigado: () => falar('Por nada. Estou aqui.'),
    resumo() {
      const s = somarPartes(repasses());
      const falta = s.aReceber + s.atrasado + s.faltando;
      if (!s.previsto) return falar('Você ainda não anotou nenhum atendimento. Me conte o primeiro!');
      return falar([`Ainda falta chegar ${real(falta)}.`, '', `• Vai chegar: ${real(s.aReceber)}`, ...(s.atrasado ? [`• Atrasou: ${real(s.atrasado)}`] : []), ...(s.faltando ? [`• Veio faltando: ${real(s.faltando)}`] : []), '', `Já recebido até hoje: ${real(s.recebido)}`].join('\n'), ATALHOS.slice(1));
    },
    faltou() {
      const grupos = agrupar(repasses().filter((r) => ['faltando', 'atrasado'].includes(r.situacao) && !r.cobrado), (r) => r.unidadeId);
      if (!grupos.length) return falar('Nada para cobrar. Está tudo em dia.', ATALHOS.slice(2));
      return falar(['De quem você quer cobrar?', '', ...grupos.map((g) => `• ${nomes.unidade(g.chave)}: ${[g.faltando && `${real(g.faltando)} a menos`, g.atrasado && `${real(g.atrasado)} atrasados`].filter(Boolean).join(' e ')}`)].join('\n'),
        grupos.slice(0, MUITAS).map((g) => ({ id: `unid:${g.chave}`, nome: nomes.unidade(g.chave), detalhe: real(g.faltando + g.atrasado) })), 'cobrar');
    },
    proximos() {
      const lista = agrupar(repasses().filter((r) => r.situacao === 'aReceber'), (r) => `${r.vencimento}|${r.unidadeId}`).sort((a, b) => a.chave.localeCompare(b.chave)).slice(0, 5);
      if (!lista.length) return falar('Nenhum pagamento a caminho agora.', ATALHOS.slice(0, 2));
      return falar(['O que vai cair:', '', ...lista.map((g) => { const [dia, u] = g.chave.split('|'); return `• ${dataCurta(dia)}: ${nomes.unidade(u)}, ${real(g.previsto)}`; })].join('\n'), ATALHOS.slice(0, 2));
    },
    dia() {
      const lista = dados.lancamentos.filter((l) => l.data === hoje);
      if (!lista.length) return falar('Hoje você ainda não anotou nada. Me conte o que fez.');
      return falar(['Hoje você anotou:', '', ...agrupar(lista, (l) => `${l.unidadeId}|${l.convenioId}|${l.procedimentoId}`).map(({ lista: [l], ...g }) => `• ${nomes.procedimento(l.procedimentoId)}: ${g.qtd}, ${nomes.convenio(l.convenioId)}, ${nomes.unidade(l.unidadeId)}`), '', `Total: ${real(lista.reduce((s, l) => s + l.qtd * l.valorUnit, 0))}`].join('\n'));
    },
    desfazer() {
      if (e.rascunho) { limparRascunho(); return falar('Tudo bem, não anotei nada.'); }
      const ainda = (e.ultimos ?? []).filter((id) => dados.lancamentos.some((l) => l.id === id));
      e.ultimos = null;
      if (!ainda.length) return falar('Não tenho nada recente para desfazer. Para corrigir algo antigo, abra no app Mais, Tudo que anotei.');
      for (const id of ainda) acoes.push({ metodo: 'DELETE', caminho: `lancamentos/${id}`, corpo: {} });
      return falar('Pronto, desfiz a última anotação.');
    },
  };

  function cobrar(lista) {
    if (!lista.length) return falar('Isso já foi resolvido.', ATALHOS.slice(0, 1));
    dizer('Encaminhe esta mensagem para o faturamento:');
    dizer(textoCobranca({ repasses: lista, nomes, medico: dados.usuario.nome }));
    e.rascunho = { tipo: 'cobranca', chaves: lista.map((r) => r.chave) };
    return falar('Já enviou? Se sim, eu marco e acompanho a resposta com você.', [{ id: 'enviei', nome: 'Já enviei' }, { id: 'cancelar', nome: 'Agora não' }], 'enviei');
  }

  function escolher(id) {
    const i = id.indexOf(':'), tipo = i < 0 ? id : id.slice(0, i), valor = i < 0 ? '' : id.slice(i + 1);
    const r = e.rascunho;
    if (tipo === 'cmd') { if (valor !== 'desfazer') limparRascunho(); return comandos[valor](); }
    if (tipo === 'unid') return cobrar(repasses().filter((x) => x.unidadeId === valor && ['faltando', 'atrasado'].includes(x.situacao) && !x.cobrado));
    if (tipo === 'cob') return cobrar(repasses().filter((x) => x.chave === valor && x.partes.faltando > 0));
    if (tipo === 'cancelar') { limparRascunho(); return falar('Tudo bem.', ATALHOS.slice(0, 1)); }
    if (!r) return falar('Essa conversa já terminou. O que você quer fazer agora?', ATALHOS);
    if (tipo === 'enviei') {
      acoes.push({ metodo: 'POST', caminho: 'repasses/acao', corpo: { acao: 'cobrar', quando: hoje, chaves: repasses().filter((x) => r.chaves.includes(x.chave)).map((x) => ({ unidadeId: x.unidadeId, localId: x.localId, convenioId: x.convenioId, competencia: x.competencia })) } });
      limparRascunho();
      return falar('Marquei como cobrado. Quando cair, me conte o valor.');
    }
    if (tipo === 'sim') return r.tipo === 'pagar' ? registrarPagamento() : anotar();
    if (tipo === 'mudar') return falar(r.tipo === 'pagar' ? 'O que está errado? Escreva só o certo. Por exemplo: "R$ 4.200", "foi ontem" ou o nome do convênio.' : 'O que está errado? Escreva só o certo. Por exemplo: "foi ontem", "eram 4 consultas" ou o nome do lugar.', [{ id: 'cancelar', nome: 'Cancelar' }], 'corrigir');
    if (tipo === 'local') Object.assign(r, { localId: valor, candidatos: null });
    if (tipo === 'proc') Object.assign(r.itens.find((x) => !x.procedimentoId), { procedimentoId: valor, procs: null });
    if (tipo === 'conv') { const todos = r.itens.every((x) => !x.convenioId); for (const x of r.itens.filter((y) => !y.convenioId).slice(0, todos ? undefined : 1)) Object.assign(x, { convenioId: valor, convs: null }); }
    if (tipo === 'pag') r.chaves = [valor];
    if (tipo === 'valor') { if (r.tipo === 'pagar') r.valor = Number(valor); else { const x = r.itens.find((y) => y.valor == null); for (const y of r.itens) if (y.procedimentoId === x.procedimentoId && y.convenioId === x.convenioId) Object.assign(y, { valor: Number(valor), definir: true }); } }
    return seguir();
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
