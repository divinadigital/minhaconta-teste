// Conta de exemplo: nomes, unidades e convênios inventados, com 8 meses de movimento.
// Os convênios são fictícios de propósito: o exemplo mostra pagamentos a menor,
// e isso não pode ser atribuído a uma operadora de verdade.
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
  const dados = { usuario: { nome: 'Dra. Marina Teles', email: '', especialidade: 'Gastroenterologia', campos: {}, demo: true }, convenios: [], unidades: [], procedimentos: [], valores: [], lancamentos: [], repasses: [] };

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
        dados.valores.push({ unidadeId, localId: null, convenioId: conv[c][0], procedimentoId: proc[p][0], valor });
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
      const [localId, c, competencia] = k.split('|');
      const vence = somarDias(ultimoDia(competencia), m.prazo);
      if (vence >= hoje || (vence > somarDias(hoje, -25) && r() < 0.45)) continue;
      const pagoEm = somarDias(vence, -inteiroEntre(0, 6));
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
        evento(cobrou, 'cobrar', null);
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
