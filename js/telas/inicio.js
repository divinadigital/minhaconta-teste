import { useState } from '../../vendor/hooks.js';
import { Botao, html, Icone, ir, Segmentos, Seletor, usarComputador } from '../ui.js';
import { BarrasTaxa, ColunasMes, ColunasSimples, Legenda, Quadro, Regua } from '../graficos.js';
import { agrupar, competenciaDe, contar, diasEntre, filtrar, mesCurto, mesesAte, mesLongo, ORDEM_PARTES, PARTES, partesVazias, porcento, real, realCurto, somarPartes, TIPOS, UFS } from '../dominio.js';
import { definir, usarDados, usarLoja } from '../loja.js';

const PERIODOS = [[1, 'Este mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];

export function Inicio() {
  const d = usarDados();
  const { filtros } = usarLoja();
  if (!d.lancamentos.length) return html`<${PrimeirosPassos} d=${d} />`;

  const filtrarPor = (x) => definir({ filtros: { ...filtros, ...x } });
  const meses = mesesAte(competenciaDe(d.hoje), filtros.meses);
  const semMes = filtrar(d.repassesCalculados, { ...filtros, de: meses[0], ate: meses.at(-1) }, d.nomes.uf);
  const lista = filtros.mes ? semMes.filter((r) => r.competencia === filtros.mes) : semMes;
  const s = somarPartes(lista);
  const ufs = [...new Set([...d.mapas.locais.values()].map((l) => l.uf))].sort((a, b) => UFS.indexOf(a) - UFS.indexOf(b));
  const temFiltro = filtros.unidadeId || filtros.convenioId || filtros.uf || filtros.mes;
  const periodo = filtros.mes ? mesLongo(filtros.mes) : filtros.meses === 1 ? mesLongo(meses[0]) : `últimos ${filtros.meses} meses`;
  const abrir = (situacao) => ir(`repasses?situacao=${situacao}`);

  return html`<div class="inicio">
    <div class="filtros" role="group" aria-label="Filtros do painel">
      <${Seletor} rotulo="Período" valor=${filtros.meses} aoMudar=${(v) => filtrarPor({ meses: Number(v), mes: null })}>${PERIODOS.map(([n, t]) => html`<option key=${n} value=${n}>${t}</option>`)}<//>
      <${Seletor} rotulo="Unidade" valor=${filtros.unidadeId} ativo=${filtros.unidadeId} aoMudar=${(v) => filtrarPor({ unidadeId: v })}><option value="">Todas as unidades</option>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}<//>
      <${Seletor} rotulo="Convênio" valor=${filtros.convenioId} ativo=${filtros.convenioId} aoMudar=${(v) => filtrarPor({ convenioId: v })}><option value="">Todos os convênios</option>${d.convenios.map((c) => html`<option key=${c.id} value=${c.id}>${c.nome}</option>`)}<//>
      ${ufs.length > 1 && html`<${Seletor} rotulo="Estado" valor=${filtros.uf} ativo=${filtros.uf} aoMudar=${(v) => filtrarPor({ uf: v })}><option value="">Todos os estados</option>${ufs.map((u) => html`<option key=${u} value=${u}>${u}</option>`)}<//>`}
      ${temFiltro && html`<button type="button" class="limpar" onClick=${() => filtrarPor({ unidadeId: '', convenioId: '', uf: '', mes: null })}>Limpar filtros</button>`}
    </div>

    <div class="topo">
      <section class="resumo" aria-label="Resumo">
        <div class="resumo-painel">
          <h1>${s.faltando > 0 ? 'Faltou no que já te pagaram' : s.atrasado > 0 ? 'Passou do prazo e não foi conferido' : 'Você tem a receber'}</h1>
          <p class="numero">${real(s.faltando || s.atrasado || s.aReceber)}</p>
          <p class="resumo-periodo">${periodo[0].toUpperCase() + periodo.slice(1)}, ${contar(s.qtd, 'atendimento', 'atendimentos')} somando ${real(s.previsto)}</p>
        </div>
        ${s.previsto > 0 && html`<${Regua} partes=${s} alta rotulo="Divisão do valor" aoEscolher=${abrir} />`}
        <ul class="partes">${ORDEM_PARTES.filter((p) => s[p] > 0).map((p) => html`<li key=${p}><button type="button" onClick=${() => abrir(p)}>
          <i class=${`quadro p-${p}`} /><span><strong>${PARTES[p].nome}</strong><small>${PARTES[p].ajuda}</small></span><b>${real(s[p])}</b><${Icone} nome="caret-right" tam=${14} /></button></li>`)}</ul>
      </section>
      <${ParaFazer} d=${d} />
    </div>

    <div class="folha recorte painel">
      <div class="par">
        <${MesAMes} meses=${meses} lista=${semMes} escolhido=${filtros.mes} aoEscolher=${(m) => filtrarPor({ mes: filtros.mes === m ? null : m })} />
        <${Proximos} lista=${lista} d=${d} />
      </div>
      <div class="par">
        <${Comparar} lista=${lista} d=${d} />
        <${QuemPagaMenos} lista=${lista} d=${d} />
      </div>
      <${Producao} d=${d} meses=${meses} filtros=${filtros} />
    </div>
  </div>`;
}

/* ---------- o que precisa de atenção ---------- */

function ParaFazer({ d }) {
  const itens = [];
  const grupos = agrupar(d.repassesCalculados.filter((r) => r.situacao === 'faltando' && !r.cobrado), (r) => r.unidadeId);
  for (const g of grupos) {
    const limites = g.lista.map((r) => r.limiteContestacao).filter((x) => x && x >= d.hoje).sort();
    const dias = limites.length ? diasEntre(d.hoje, limites[0]) : null;
    itens.push({ parte: 'faltando', ordem: dias ?? 99, titulo: `Cobrar ${real(g.faltando)}`, texto: `${d.nomes.unidade(g.chave)}${dias == null ? '' : dias === 0 ? ', último dia para contestar' : `, ${contar(dias, 'dia', 'dias')} para contestar`}`, rota: 'faltando' });
  }
  for (const g of agrupar(d.repassesCalculados.filter((r) => r.situacao === 'atrasado'), (r) => r.unidadeId)) {
    itens.push({ parte: 'atrasado', ordem: 100, titulo: `Conferir ${real(g.atrasado)}`, texto: `${d.nomes.unidade(g.chave)}, ${contar(g.lista.length, 'pagamento passou', 'pagamentos passaram')} do prazo`, rota: `repasses?situacao=atrasado&unidade=${g.chave}` });
  }
  const lancouHoje = d.lancamentos.some((l) => l.data === d.hoje);
  return html`<section class="fazer" aria-label="Para fazer agora">
    <h2>Para fazer agora</h2>
    ${itens.length === 0 && html`<p class="calmo"><${Icone} nome="check-circle" />Nada atrasado e nada para cobrar.</p>`}
    <ul>${itens.sort((a, b) => a.ordem - b.ordem).slice(0, 4).map((i) => html`<li key=${i.parte + i.texto}><a href=${`#/${i.rota}`} class=${`tarefa p-${i.parte}`}><i /><span><strong>${i.titulo}</strong><small>${i.texto}</small></span><${Icone} nome="caret-right" tam=${16} /></a></li>`)}
    </ul>
    <${Botao} icone="plus" class="largo" onClick=${() => ir('lancar')}>${lancouHoje ? 'Lançar mais atendimentos' : 'Lançar atendimentos de hoje'}<//>
  </section>`;
}

/* ---------- gráficos ---------- */

function MesAMes({ meses, lista, escolhido, aoEscolher }) {
  const computador = usarComputador();
  const linhas = meses.map((m) => ({ competencia: m, ...partesVazias(), ...somarPartes(lista.filter((r) => r.competencia === m)) }));
  const usadas = ORDEM_PARTES.filter((p) => linhas.some((l) => l[p] > 0));
  return html`<${Quadro} titulo="Mês a mês" texto=${escolhido ? `Mostrando só ${mesLongo(escolhido)}. Toque de novo para voltar.` : 'Pelo mês em que você atendeu. Toque em um mês para ver só ele.'}
    tabela=${{ cabeca: ['Mês', ...usadas.map((p) => PARTES[p].nome), 'Total'], linhas: linhas.map((l) => [mesLongo(l.competencia), ...usadas.map((p) => real(l[p])), real(l.previsto)]) }}>
    <${Legenda} partes=${usadas} />
    <${ColunasMes} altura=${computador ? 320 : 220} meses=${linhas} escolhido=${escolhido} aoEscolher=${aoEscolher} />
  <//>`;
}

function Proximos({ lista, d }) {
  const datas = agrupar(lista.filter((r) => r.situacao === 'aReceber'), (r) => `${r.vencimento}|${r.unidadeId}`).sort((a, b) => a.chave.localeCompare(b.chave)).slice(0, 6);
  return html`<section class="quadro-g"><header><div><h2>Próximos pagamentos</h2><p>Pelo prazo que você cadastrou em cada unidade.</p></div></header>
    ${datas.length ? html`<ol class="agenda">${datas.map((g) => {
      const [dia, unidade] = g.chave.split('|');
      const faltam = diasEntre(d.hoje, dia);
      return html`<li key=${g.chave}><time datetime=${dia}><b>${dia.slice(8)}</b>${mesCurto(dia)}</time><span><strong>${d.nomes.unidade(unidade)}</strong><small>${faltam === 0 ? 'Hoje' : `Em ${contar(faltam, 'dia', 'dias')}`}</small></span><b>${realCurto(g.aReceber)}</b></li>`;
    })}</ol>` : html`<p class="calmo">Nenhum pagamento previsto neste filtro.</p>`}</section>`;
}

function Comparar({ lista, d }) {
  const [por, setPor] = useState('unidade');
  const [aberto, setAberto] = useState(null);
  const chaves = { unidade: (r) => r.unidadeId, convenio: (r) => r.convenioId, uf: (r) => d.nomes.uf(r.localId) };
  const nome = { unidade: d.nomes.unidade, convenio: d.nomes.convenio, uf: (x) => x || 'Sem estado' }[por];
  const grupos = agrupar(lista, chaves[por]);
  const maximo = grupos[0]?.previsto || 1;
  const usadas = ORDEM_PARTES.filter((p) => grupos.some((g) => g[p] > 0));
  const linha = (g, titulo, sub) => html`<span class="compara-nome">${titulo}</span><span class="compara-valor">${realCurto(g.previsto)}</span><${Regua} partes=${g} escalaMax=${maximo} rotulo=${titulo} />${sub}`;
  return html`<${Quadro} titulo="Onde está o seu dinheiro" texto=${por === 'unidade' ? 'Toque na unidade para separar por cidade.' : 'O tamanho da barra é o total produzido.'}
    controles=${html`<${Segmentos} rotulo="Comparar por" valor=${por} aoMudar=${(v) => { setPor(v); setAberto(null); }} opcoes=${[['unidade', 'Unidade'], ['convenio', 'Convênio'], ['uf', 'Estado']]} />`}
    tabela=${{ cabeca: ['Nome', ...usadas.map((p) => PARTES[p].nome), 'Total'], linhas: grupos.map((g) => [nome(g.chave), ...usadas.map((p) => real(g[p])), real(g.previsto)]) }}>
    <${Legenda} partes=${usadas} />
    <ul class="compara">${grupos.map((g) => {
      const locais = por === 'unidade' && aberto === g.chave ? agrupar(g.lista, (r) => r.localId) : [];
      const podeAbrir = por === 'unidade' && new Set(g.lista.map((r) => r.localId)).size > 1;
      return html`<li key=${g.chave}>
        ${podeAbrir ? html`<button type="button" class="compara-linha" aria-expanded=${String(aberto === g.chave)} onClick=${() => setAberto(aberto === g.chave ? null : g.chave)}>${linha(g, html`${nome(g.chave)} <${Icone} nome=${aberto === g.chave ? 'caret-down' : 'caret-right'} tam=${12} />`)}</button>` : html`<div class="compara-linha">${linha(g, nome(g.chave))}</div>`}
        ${locais.length > 0 && html`<ul class="compara-locais">${locais.map((l) => html`<li key=${l.chave} class="compara-linha">${linha(l, d.nomes.local(l.chave))}</li>`)}</ul>`}
      </li>`;
    })}</ul>
  <//>`;
}

function QuemPagaMenos({ lista, d }) {
  const linhas = agrupar(lista.filter((r) => r.registro?.recebidoEm), (r) => r.convenioId)
    .map((g) => ({ chave: g.chave, nome: d.nomes.convenio(g.chave), taxa: g.conferido ? g.faltouNoInicio / g.conferido : 0, faltou: g.faltouNoInicio, base: g.conferido, recuperado: g.recuperado }))
    .filter((l) => l.faltou > 0).sort((a, b) => b.taxa - a.taxa).slice(0, 6);
  const recuperado = linhas.reduce((s, l) => s + l.recuperado, 0);
  return html`<${Quadro} titulo="Quem mais paga a menos" texto="Parte do valor conferido que veio faltando, antes de você cobrar."
    tabela=${linhas.length ? { cabeca: ['Convênio', 'Veio faltando', 'De', 'Taxa'], linhas: linhas.map((l) => [l.nome, real(l.faltou), real(l.base), porcento(l.taxa)]) } : null}>
    ${linhas.length ? html`<${BarrasTaxa} linhas=${linhas} />` : html`<p class="calmo"><${Icone} nome="check-circle" />Nenhum pagamento conferido veio menor.</p>`}
    ${recuperado > 0 && html`<p class="nota-boa"><${Icone} nome="hand-coins" /><span>Cobrando, você já recuperou <strong>${real(recuperado)}</strong>.</span></p>`}
  <//>`;
}

function Producao({ d, meses, filtros }) {
  const [tipo, setTipo] = useState('consulta');
  const existentes = Object.keys(TIPOS).filter((t) => d.procedimentos.some((p) => p.tipo === t && d.lancamentos.some((l) => l.procedimentoId === p.id)));
  const atual = existentes.includes(tipo) ? tipo : existentes[0];
  const vale = (l) => d.mapas.procedimentos.get(l.procedimentoId)?.tipo === atual && (!filtros.unidadeId || l.unidadeId === filtros.unidadeId) && (!filtros.convenioId || l.convenioId === filtros.convenioId) && (!filtros.uf || d.nomes.uf(l.localId) === filtros.uf);
  const feitos = d.lancamentos.filter(vale);
  const pontos = meses.map((m) => {
    const doMes = feitos.filter((l) => competenciaDe(l.data) === m);
    return { chave: m, nome: mesCurto(m), titulo: mesLongo(m), valor: doMes.reduce((s, l) => s + l.qtd, 0), extra: real(doMes.reduce((s, l) => s + l.qtd * l.valorUnit, 0)) };
  });
  const noPeriodo = feitos.filter((l) => meses.includes(competenciaDe(l.data)) && (!filtros.mes || competenciaDe(l.data) === filtros.mes));
  const porProc = [...noPeriodo.reduce((m, l) => { const x = m.get(l.procedimentoId) ?? { qtd: 0, valor: 0 }; return m.set(l.procedimentoId, { qtd: x.qtd + l.qtd, valor: x.valor + l.qtd * l.valorUnit }); }, new Map())].sort((a, b) => b[1].valor - a[1].valor).slice(0, 6);
  const fmt = (n) => contar(n, TIPOS[atual].nome.toLowerCase(), TIPOS[atual].plural.toLowerCase());
  return html`<${Quadro} titulo="Quanto você produziu"
    controles=${html`<${Segmentos} rotulo="Tipo de atendimento" valor=${atual} aoMudar=${setTipo} opcoes=${existentes.map((t) => [t, TIPOS[t].plural])} />`}
    tabela=${{ cabeca: ['Mês', TIPOS[atual].plural, 'Valor'], linhas: pontos.map((p) => [p.titulo, p.valor.toLocaleString('pt-BR'), p.extra]) }}>
    <div class="par producao"><${ColunasSimples} pontos=${pontos} formato=${fmt} rotulo=${`${TIPOS[atual].plural} por mês`} />
      <div class="rola"><table class="tabela"><thead><tr><th>Procedimento</th><th>Feitos</th><th>Valor</th></tr></thead><tbody>
        ${porProc.map(([id, x]) => html`<tr key=${id}><td>${d.nomes.procedimento(id)}</td><td>${x.qtd.toLocaleString('pt-BR')}</td><td>${real(x.valor)}</td></tr>`)}</tbody></table></div></div>
  <//>`;
}

/* ---------- começo de conta ---------- */

function PrimeirosPassos({ d }) {
  const passos = [
    [d.convenios.some((c) => c.ativo && c.id !== 'cat-particular'), 'Ligue os convênios que você atende', 'A lista já vem pronta. Falta algum? Você cadastra na hora.', 'convenios', 'Escolher convênios'],
    [d.unidades.length > 0, 'Cadastre onde você atende', 'Hospital, clínica ou consultório, com as cidades de cada um.', 'unidades?nova=1', 'Cadastrar unidade'],
    [d.valores.length > 0, 'Informe quanto recebe por atendimento', 'Pode pular: o app também pergunta o valor no primeiro lançamento.', d.unidades[0] ? `unidades/${d.unidades[0].id}` : 'unidades', 'Informar valores'],
    [false, 'Lance o primeiro dia de atendimento', 'Leva menos de um minuto.', 'lancar', 'Lançar'],
  ];
  const vez = passos.findIndex(([feito], i) => !feito && (i !== 2 || d.unidades.length === 0));
  return html`<div class="comeco">
    <h1>Vamos preparar sua conta, ${d.usuario.nome.split(' ').slice(0, 2).join(' ')}</h1>
    <ol class="folha recorte passos">${passos.map(([feito, titulo, texto, rota, botao], i) => html`<li key=${rota} class=${feito ? 'feito' : i === vez ? 'vez' : ''}>
      <span class="passo-sinal">${feito ? html`<${Icone} nome="check" />` : i + 1}</span>
      <div><h2>${titulo}</h2><p>${texto}</p></div>
      <${Botao} estilo=${i === vez ? 'principal' : 'secundario'} onClick=${() => ir(rota)}>${feito ? 'Rever' : botao}<//></li>`)}</ol>
  </div>`;
}
