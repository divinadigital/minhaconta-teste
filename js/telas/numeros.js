// Meus números: os gráficos e filtros para quem quer olhar com calma.
import { useLayoutEffect, useRef, useState } from '../../vendor/hooks.js';
import { Cabeca, html, Icone, ir, Segmentos, Seletor, usarComputador, Vazio } from '../ui.js';
import { BarrasTaxa, ColunasMes, ColunasSimples, Legenda, Quadro, Regua, somaPartes } from '../graficos.js';
import { agrupar, caiuJunto, competenciaDe, contar, diasEntre, faltaChegar, filtrar, mesCurto, mesesAte, mesLongo, ORDEM_PARTES, PARTES, partesVazias, porcento, porDeposito, real, realCurto, somarMeses, somarPartes, TIPOS, UFS } from '../dominio.js';
import { definir, usarDados, usarLoja } from '../loja.js';
import { NoPlano } from './assinatura.js';
import { rotaDaParte } from './inicio.js';

const PERIODOS = [[1, 'Este mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];

export function Numeros() {
  const d = usarDados(), loja = usarLoja(), completo = d.acesso.tem('graficos');
  const filtros = completo ? loja.filtros : { ...loja.filtros, unidadeId: '', convenioId: '', uf: '' };
  // Escolher um mês encurta o que está acima do gráfico. A tela anda junto, para ele ficar onde a pessoa tocou.
  const painel = useRef(), altura = useRef(null);
  useLayoutEffect(() => {
    if (altura.current == null) return;
    scrollBy({ top: painel.current.getBoundingClientRect().top - altura.current, behavior: 'instant' });
    altura.current = null;
  }, [filtros.mes]);
  if (!d.lancamentos.length) return html`<${Cabeca} titulo="Meus números" /><${Vazio} arte="calculadora" titulo="Ainda não há números" acao=${html`<a class="botao principal" href="#/lancar"><span>Anotar atendimentos</span></a>`}>Os gráficos aparecem depois que você anota os primeiros atendimentos.<//>`;

  const filtrarPor = (x) => definir({ filtros: { ...filtros, ...x } });
  const meses = mesesAte(competenciaDe(d.hoje), filtros.meses);
  const semMes = filtrar(d.repassesCalculados, { ...filtros, de: meses[0], ate: meses.at(-1) }, d.nomes.uf);
  const lista = filtros.mes ? semMes.filter((r) => r.competencia === filtros.mes) : semMes;
  const s = somarPartes(lista);
  // O Início soma tudo o que está em aberto, por mais antigo que seja. Aqui vale só o período: o que ficou de antes é dito à parte.
  const deAntes = filtros.mes ? null : somarPartes(filtrar(d.repassesCalculados, { ...filtros, ate: somarMeses(meses[0], -1) }, d.nomes.uf));
  const ufs = [...new Set([...d.mapas.locais.values()].map((l) => l.uf))].sort((a, b) => UFS.indexOf(a) - UFS.indexOf(b));
  const temFiltro = filtros.unidadeId || filtros.convenioId || filtros.uf || filtros.mes;
  const periodo = filtros.mes ? mesLongo(filtros.mes) : filtros.meses === 1 ? mesLongo(meses[0]) : `últimos ${filtros.meses} meses`;
  const abrir = (situacao) => ir(rotaDaParte(situacao));

  return html`<div class="numeros">
    <${Cabeca} titulo="Meus números" texto="Quanto você produziu, quanto chegou e onde está a diferença." />
    <div class="filtros" role="group" aria-label="Filtros do painel">
      <${Seletor} rotulo="Período" valor=${filtros.meses} aoMudar=${(v) => filtrarPor({ meses: Number(v), mes: null })}>${PERIODOS.map(([n, t]) => html`<option key=${n} value=${n}>${t}</option>`)}<//>
      ${completo && html`<${Seletor} rotulo="Unidade" valor=${filtros.unidadeId} ativo=${filtros.unidadeId} aoMudar=${(v) => filtrarPor({ unidadeId: v })}><option value="">Todas as unidades</option>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}<//>
      <${Seletor} rotulo="Convênio" valor=${filtros.convenioId} ativo=${filtros.convenioId} aoMudar=${(v) => filtrarPor({ convenioId: v })}><option value="">Todos os convênios</option>${d.convenios.map((c) => html`<option key=${c.id} value=${c.id}>${c.nome}</option>`)}<//>`}
      ${completo && ufs.length > 1 && html`<${Seletor} rotulo="Estado" valor=${filtros.uf} ativo=${filtros.uf} aoMudar=${(v) => filtrarPor({ uf: v })}><option value="">Todos os estados</option>${ufs.map((u) => html`<option key=${u} value=${u}>${u}</option>`)}<//>`}
      ${temFiltro && html`<button type="button" class="limpar" onClick=${() => filtrarPor({ unidadeId: '', convenioId: '', uf: '', mes: null })}>Limpar filtros</button>`}
    </div>

    <div class="topo">
      <section class="resumo" aria-label="Resumo">
        <h2>${periodo[0].toUpperCase() + periodo.slice(1)}</h2>
        <p>${contar(s.qtd, 'atendimento', 'atendimentos')} somando ${real(s.previsto)}</p>
        ${s.previsto > 0 && html`<${Regua} partes=${s} alta rotulo="Divisão do valor" aoEscolher=${abrir} />`}
        <ul class="partes">${ORDEM_PARTES.filter((p) => s[p] > 0).map((p) => html`<li key=${p}><button type="button" onClick=${() => abrir(p)}>
          <i class=${`quadro p-${p}`} /><span><strong>${PARTES[p].nome}</strong><small>${PARTES[p].ajuda}</small></span><b>${real(s[p])}</b><${Icone} nome="caret-right" tam=${14} /></button></li>`)}</ul>
        ${deAntes && faltaChegar(deAntes) > 0 && html`<p class="de-antes">De meses anteriores, ainda falta chegar <strong>${real(faltaChegar(deAntes))}</strong>.${deAntes.faltando + deAntes.atrasado > 0 && html` <a href="#/faltando">Ver em Faltou</a>`}</p>`}
      </section>
      <${Proximos} lista=${lista} d=${d} />
    </div>

    <div class="folha recorte painel" ref=${painel}>
      <${MesAMes} meses=${meses} lista=${semMes} escolhido=${filtros.mes} aoEscolher=${(m) => { altura.current = painel.current.getBoundingClientRect().top; filtrarPor({ mes: filtros.mes === m ? null : m }); }} />
      ${completo && html`<div class="par">
        <${Comparar} lista=${lista} d=${d} />
        <${QuemPagaMenos} lista=${lista} d=${d} />
      </div>`}
      <${Producao} d=${d} meses=${meses} filtros=${filtros} />
    </div>
    ${!completo && html`<${NoPlano} recurso="graficos" arte="calculadora" titulo="Veja quem paga menos e o que está atrasado">No Completo, os gráficos comparam cada lugar, convênio e estado, e você filtra o que quiser.<//>`}
  </div>`;
}

/* ---------- gráficos ---------- */

function MesAMes({ meses, lista, escolhido, aoEscolher }) {
  const computador = usarComputador();
  const linhas = meses.map((m) => ({ competencia: m, ...partesVazias(), ...somarPartes(lista.filter((r) => r.competencia === m)) }));
  const usadas = ORDEM_PARTES.filter((p) => linhas.some((l) => l[p] > 0));
  return html`<${Quadro} titulo="Mês a mês" texto=${escolhido ? `Mostrando só ${mesLongo(escolhido)}. Toque de novo para voltar.` : 'Pelo mês em que você atendeu. Toque em um mês para ver só ele.'}
    tabela=${{ cabeca: ['Mês', ...usadas.map((p) => PARTES[p].nome), 'Total'], linhas: linhas.map((l) => [mesLongo(l.competencia), ...usadas.map((p) => real(l[p])), real(somaPartes(l))]) }}>
    <${Legenda} partes=${usadas} />
    <${ColunasMes} altura=${computador ? 320 : 220} meses=${linhas} escolhido=${escolhido} aoEscolher=${aoEscolher} />
  <//>`;
}

export function Proximos({ lista, d }) {
  const datas = agrupar(lista.filter((r) => r.partes.aReceber > 0), (r) => `${r.vencimento}|${r.unidadeId}`).sort((a, b) => a.chave.localeCompare(b.chave)).slice(0, 6);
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
  // A barra soma as partes: quando veio a mais, ela passa do esperado e continua cabendo.
  const grupos = agrupar(lista, chaves[por]).sort((a, b) => somaPartes(b) - somaPartes(a));
  const maximo = grupos.length ? somaPartes(grupos[0]) || 1 : 1;
  const usadas = ORDEM_PARTES.filter((p) => grupos.some((g) => g[p] > 0));
  const linha = (g, titulo, sub) => html`<span class="compara-nome">${titulo}</span><span class="compara-valor">${realCurto(somaPartes(g))}</span><${Regua} partes=${g} escalaMax=${maximo} rotulo=${titulo} />${sub}`;
  return html`<${Quadro} titulo="Onde está o seu dinheiro" texto=${por === 'unidade' ? 'Toque na unidade para separar por cidade.' : 'O tamanho da barra é o total produzido.'}
    controles=${html`<${Segmentos} rotulo="Comparar por" valor=${por} aoMudar=${(v) => { setPor(v); setAberto(null); }} opcoes=${[['unidade', 'Unidade'], ['convenio', 'Convênio'], ['uf', 'Estado']]} />`}
    tabela=${{ cabeca: ['Nome', ...usadas.map((p) => PARTES[p].nome), 'Total'], linhas: grupos.map((g) => [nome(g.chave), ...usadas.map((p) => real(g[p])), real(somaPartes(g))]) }}>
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
  const linhas = agrupar(lista.filter((r) => r.registro?.recebidoEm && !caiuJunto(r)), (r) => r.convenioId)
    .map((g) => ({ chave: g.chave, nome: d.nomes.convenio(g.chave), taxa: g.conferido ? g.faltouNoInicio / g.conferido : 0, faltou: g.faltouNoInicio, base: g.conferido, recuperado: g.recuperado }))
    .filter((l) => l.faltou > 0).sort((a, b) => b.taxa - a.taxa).slice(0, 6);
  const { recuperado } = somarPartes(lista), juntos = porDeposito(lista.filter(caiuJunto)).length; // sem o valor de cada convênio, não dá para dizer quem pagou menos
  return html`<${Quadro} titulo="Quem mais paga a menos" texto="Parte do valor conferido que veio faltando, antes de você cobrar."
    tabela=${linhas.length ? { cabeca: ['Convênio', 'Veio faltando', 'De', 'Taxa'], linhas: linhas.map((l) => [l.nome, real(l.faltou), real(l.base), porcento(l.taxa)]) } : null}>
    ${linhas.length ? html`<${BarrasTaxa} linhas=${linhas} />` : !juntos && html`<p class="calmo"><${Icone} nome="check-circle" />Nenhum pagamento conferido veio menor.</p>`}
    ${juntos > 0 && html`<p class="dica-texto">${juntos === 1 ? 'Um depósito de vários convênios ficou' : `${juntos} depósitos de vários convênios ficaram`} de fora. Informe quanto foi de cada um em <a href="#/repasses?aba=conferidos">Já conferi</a>.</p>`}
    ${recuperado > 0 && html`<p class="nota-boa"><${Icone} nome="hand-coins" /><span>Cobrando, você recuperou <strong>${real(recuperado)}</strong> nesse período.</span></p>`}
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
