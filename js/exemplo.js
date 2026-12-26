// Conta de exemplo: nomes, unidades e convênios inventados, com 8 meses de movimento.
// Os convênios são fictícios de propósito: o exemplo mostra pagamentos a menor,
// e isso não pode ser atribuído a uma operadora de verdade.
import { novaAssinatura } from './assinatura.js';
import { competenciaDe, mesesAte, somarDias, ultimoDia } from './dominio.js';

function sorteador(semente) {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONVENIOS = {
  azul: ['Convênio Azul', 0.12], horizonte: ['Convênio Horizonte', 0.45], cerrado: ['Convênio Cerrado', 0.25],
  litoral: ['Convênio Litoral', 0.6], serra: ['Convênio Serra', 0.18],
};
const PROCEDIMENTOS = {
  consulta: ['Consulta', 'consulta', 110], retorno: ['Retorno', 'consulta', 0], visita: ['Visita hospitalar', 'consulta', 95],
  eda: ['Endoscopia digestiva alta', 'exame', 260], colono: ['Colonoscopia', 'exame', 480], us: ['Ultrassom de abdome', 'exame', 130],
  polipo: ['Retirada de pólipo', 'procedimento', 390], plantao: ['Plantão 12 horas', 'plantao', 1400],
};
const UNIDADES = [
  { nome: 'Hospital Aroeira', tipo: 'hospital', prazo: 45, contestar: 30, contato: ['Setor de faturamento', 'faturamento@aroeira.example', ''],
    locais: [['Centro', 'Campinas', 'SP'], ['Zona Sul', 'Ribeirão Preto', 'SP'], ['', 'Uberlândia', 'MG']],
    convenios: ['azul', 'horizonte', 'cerrado', 'litoral'], faz: ['consulta', 'visita', 'eda', 'colono', 'polipo'], fator: 1, dias: [1, 3] },
  { nome: 'Clínica Vértice', tipo: 'clinica', prazo: 30, contestar: 20, contato: ['Administração', 'financeiro@vertice.example', ''],
    locais: [['', 'São Paulo', 'SP']], convenios: ['azul', 'horizonte', 'serra'], faz: ['consulta', 'retorno', 'us'], fator: 1.15, dias: [2] },
  { nome: 'Diagnóstico Ipê-Roxo', tipo: 'laboratorio', prazo: 60, contestar: null, contato: ['', '', ''],
    locais: [['', 'Goiânia', 'GO'], ['Asa Norte', 'Brasília', 'DF']], convenios: ['cerrado', 'litoral', 'serra'], faz: ['eda', 'colono', 'us'], fator: 0.92, dias: [4] },
  { nome: 'Consultório próprio', tipo: 'consultorio', prazo: 0, contestar: null, contato: ['', '', ''],
    locais: [['', 'Campinas', 'SP']], convenios: ['particular'], faz: ['consulta', 'retorno'], fator: 3.6, dias: [5] },
];

/** Devolve a conta pronta, no mesmo formato que as telas usam. */
export function montarExemplo(hoje) {
  const novoId = () => crypto.randomUUID();
  const r = sorteador(20261);
  const inteiroEntre = (a, b) => a + Math.floor(r() * (b - a + 1));
  const dados = { usuario: { nome: 'Dra. Marina Teles', email: '', especialidade: 'Gastroenterologia', foto: RETRATO, campos: {}, demo: true }, convenios: [], unidades: [], procedimentos: [], valores: [], lancamentos: [], repasses: [], assinatura: novaAssinatura(somarDias(hoje, -5)) };

  // de cada convênio: id e chance de o pagamento vir errado
  const conv = { particular: ['cat-particular', 0], direto: ['cat-pago-pela-unidade-plantao-ou-fixo', 0] };
  dados.convenios.push(
    { id: conv.particular[0], nome: 'Particular', modalidade: 'Sem convênio', proprio: false, ativo: true },
    { id: conv.direto[0], nome: 'Pago pela unidade (plantão ou fixo)', modalidade: 'Sem convênio', proprio: false, ativo: true },
  );
  for (const [k, [nome, risco]] of Object.entries(CONVENIOS)) {
    conv[k] = [novoId(), risco];
    dados.convenios.push({ id: conv[k][0], nome, modalidade: 'Cadastrado por você', proprio: true, ativo: true });
  }
  const proc = {};
  for (const [k, [nome, tipo, base]] of Object.entries(PROCEDIMENTOS)) {
    proc[k] = [novoId(), base];
    dados.procedimentos.push({ id: proc[k][0], nome, tipo, codigo: '', ativo: true });
  }

  const gerais = new Map();
  const meses = mesesAte(competenciaDe(hoje), 8);
  for (const m of UNIDADES) {
    const unidadeId = novoId();
    const locais = m.locais.map(([nome, cidade, uf]) => ({ id: novoId(), nome, cidade, uf, ativo: true }));
    const aceitos = m.nome === 'Hospital Aroeira' ? [...m.convenios, 'direto'] : m.convenios;
    dados.unidades.push({
      id: unidadeId, nome: m.nome, tipo: m.tipo, prazoDias: m.prazo, prazoContestacaoDias: m.contestar,
      contatoNome: m.contato[0], contatoEmail: m.contato[1], contatoWhatsapp: m.contato[2], ativo: true, locais,
      convenios: Object.entries(conv).filter(([c]) => !aceitos.includes(c)).map(([, [convenioId]]) => ({ convenioId, ativo: false, prazoDias: null })),
    });
    const preco = {};
    aceitos.forEach((c, ci) => {
      for (const p of c === 'direto' ? ['plantao'] : m.faz) {
        const valor = Math.round((proc[p][1] * m.fator * (1 + (ci - 1) * 0.06)) / 5) * 500;
        preco[`${c}|${p}`] = valor;
        // o primeiro lugar dá o valor do convênio; os outros só guardam o que for diferente
        const geral = gerais.get(`${c}|${p}`);
        if (geral == null) gerais.set(`${c}|${p}`, valor);
        if (geral !== valor) dados.valores.push({ unidadeId: geral == null ? null : unidadeId, localId: null, convenioId: conv[c][0], procedimentoId: proc[p][0], valor });
      }
    });

    // produção: alguns dias por semana, rodando entre os locais
    const soma = new Map();
    let volta = 0;
    for (let dia = `${meses[0]}-01`; dia <= hoje; dia = somarDias(dia, 1)) {
      const semana = new Date(`${dia}T00:00:00Z`).getUTCDay();
      if (!m.dias.includes(semana) || r() < 0.08) continue;
      const localId = locais[volta++ % locais.length].id;
      const doDia = aceitos.filter((c) => c === 'direto' ? r() < 0.25 : r() < 0.62);
      for (const c of doDia) {
        const feitos = c === 'direto' ? ['plantao'] : m.faz.filter(() => r() < 0.6);
        for (const p of feitos) {
          const qtd = c === 'direto' ? 1 : ['colono', 'polipo'].includes(p) ? inteiroEntre(1, 3) : inteiroEntre(2, 7);
          const valorUnit = preco[`${c}|${p}`];
          dados.lancamentos.push({ id: novoId(), data: dia, unidadeId, localId, convenioId: conv[c][0], procedimentoId: proc[p][0], qtd, valorUnit, turno: '', referencia: '', observacao: '' });
          const k = [localId, c, competenciaDe(dia)].join('|');
          const g = soma.get(k) ?? soma.set(k, new Map()).get(k);
          const i = g.get(p) ?? { qtd: 0, valor: 0 };
          g.set(p, { qtd: i.qtd + qtd, valor: i.valor + qtd * valorUnit });
        }
      }
    }

    // pagamentos: o que já venceu foi conferido, com falhas típicas; alguns ficam sem conferir
    for (const [k, itens] of soma) {
      if (![...itens.values()].some((i) => i.valor)) continue; // mês só de retornos, sem nada a receber
      const [localId, c, competencia] = k.split('|');
      const vence = somarDias(ultimoDia(competencia), m.prazo);
      if (vence >= hoje || (vence > somarDias(hoje, -25) && r() < 0.45)) continue;
      // Ninguém paga o mês antes de ele acabar.
      const cedo = somarDias(vence, -inteiroEntre(0, 6)), pagoEm = cedo > ultimoDia(competencia) ? cedo : vence;
      const falhou = r() < conv[c][1] * 1.6;
      let esperado = 0, pagoTotal = 0;
      const repasse = { unidadeId, localId, convenioId: conv[c][0], competencia, recebidoEm: pagoEm, totalPago: null, situacao: 'aberto', motivo: '', contestadoEm: null, recuperado: 0, itens: [], eventos: [] };
      dados.repasses.push(repasse);
      // uma falha típica atinge um ou dois procedimentos do mesmo pagamento
      const atingidos = new Set(falhou ? [...itens.keys()].filter((p) => itens.get(p).valor > 0).sort(() => r() - 0.5).slice(0, inteiroEntre(1, 2)) : []);
      for (const [p, i] of itens) {
        let qtd = i.qtd, valor = i.valor;
        if (atingidos.has(p)) {
          if (r() < 0.65) { qtd = Math.max(0, i.qtd - inteiroEntre(1, Math.max(1, Math.ceil(i.qtd * 0.4)))); valor = Math.round((i.valor * qtd) / i.qtd); }
          else valor = Math.round(i.valor * (0.78 + r() * 0.12));
        }
        esperado += i.valor; pagoTotal += valor;
        repasse.itens.push({ procedimentoId: proc[p][0], qtdPaga: qtd, valorPago: valor });
      }
      const evento = (quando, tipo, valor) => repasse.eventos.push({ quando, tipo, valor, texto: '' });
      evento(pagoEm, 'conferido', pagoTotal);
      const falta = esperado - pagoTotal;
      if (falta > 0 && pagoEm < somarDias(hoje, -40)) {
        const cobrou = somarDias(pagoEm, inteiroEntre(2, 6));
        repasse.contestadoEm = cobrou;
        evento(cobrou, 'cobrar', falta);
        if (r() < 0.55) {
          const voltou = somarDias(cobrou, inteiroEntre(8, 25));
          repasse.recuperado = r() < 0.75 ? falta : Math.round(falta * 0.6);
          evento(voltou, 'recuperar', repasse.recuperado);
        }
      }
    }
  }
  return dados;
}

// Desenho feito para o exemplo: a Dra. Marina não existe.
const RETRATO = 'data:image/jpeg;base64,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';
