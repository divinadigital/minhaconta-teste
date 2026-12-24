import { useState } from '../../vendor/hooks.js';
import { Botao, Cabeca, Campo, CampoDinheiro, Contador, baixar, confirmar, Etiqueta, html, Icone, ICONE_PARTE, ir, Janela, Segmentos, Seletor, usarComputador, usarRota, Vazio } from '../ui.js';
import { Legenda, Regua, usarMedida } from '../graficos.js';
import { agrupar, competenciaDe, contar, dataCurta, dataLonga, diasEntre, dinheiroParaCampo, gerarCSV, mesesAte, mesLongo, mesNome, MOTIVOS, motivoProvavel, ORDEM_PARTES, PARTES, real, realCurto, realEnxuto, somarMeses, somarPartes } from '../dominio.js';
import { avisar, gravar, tentar, usarDados } from '../loja.js';
import { Cobranca, Recuperar } from './faltando.js';

const chaveDe = (r) => ({ unidadeId: r.unidadeId, localId: r.localId, convenioId: r.convenioId, competencia: r.competencia });
const tudoCerto = (r, quando) => ({ ...chaveDe(r), recebidoEm: quando, totalPago: null, itens: r.itens.map((i) => ({ procedimentoId: i.procedimentoId, qtdPaga: i.qtd, valorPago: i.previsto })) });

/** Frase curta sobre o resultado, para listas. */
function detalhe(r) {
  if (r.situacao === 'faltando') return `Faltam ${real(r.partes.faltando)}${r.cobrado ? ', já cobrado' : ''}`;
  if (r.situacao === 'perdido') return `${real(r.partes.perdido)} que você desistiu de cobrar`;
  return r.recuperado ? 'Completo depois que você cobrou' : `Pago em ${dataLonga(r.registro.recebidoEm)}`;
}

const ABAS = ['conferir', 'chegando', 'conferidos'];
const VAZIOS = {
  conferir: ['Nada para conferir', 'Quando o prazo de um pagamento chegar, eu pergunto aqui se ele caiu.'],
  chegando: ['Nada a caminho', 'Os pagamentos aparecem sozinhos, a partir do que você anota.'],
  conferidos: ['Nenhum pagamento conferido', 'Depois que você responder se o pagamento caiu, ele fica guardado aqui.'],
};

export function Repasses() {
  const d = usarDados();
  const { busca } = usarRota();
  const computador = usarComputador();
  const [cobrando, setCobrando] = useState(null);
  const [diferente, setDiferente] = useState(null);
  const aba = [...ABAS, 'mapa'].includes(busca.aba) && (busca.aba !== 'mapa' || computador) ? busca.aba : 'conferir';
  const mudar = (x) => { const q = new URLSearchParams(Object.entries({ ...busca, ...x }).filter(([, v]) => v)); ir(`repasses${q.size ? `?${q}` : ''}`); };

  const lista = d.repassesCalculados.filter((r) => !busca.unidade || r.unidadeId === busca.unidade);
  const cartoes = (f) => agrupar(lista.filter(f), (r) => `${r.competencia}|${r.localId}`).map((g) => ({ ...g, vencimento: g.lista.map((r) => r.vencimento).sort()[0] })).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const grupos = { conferir: cartoes((r) => r.situacao === 'atrasado'), chegando: cartoes((r) => r.situacao === 'aReceber') };
  const conferidos = lista.filter((r) => r.registro?.recebidoEm);

  function exportar() {
    const linhas = lista.map((r) => [mesLongo(r.competencia), d.nomes.unidade(r.unidadeId), d.nomes.local(r.localId), d.nomes.convenio(r.convenioId), r.qtd, dinheiroParaCampo(r.previsto), dinheiroParaCampo(r.partes.recebido), dinheiroParaCampo(r.partes.faltando + r.partes.perdido), PARTES[r.situacao].nome, dataLonga(r.vencimento)]);
    baixar('pagamentos.csv', gerarCSV(['Mês', 'Unidade', 'Local', 'Convênio', 'Atendimentos', 'Esperado (R$)', 'Recebido (R$)', 'Falta (R$)', 'Situação', 'Previsão'], linhas));
  }
  async function veioCerto(g) {
    const sim = await confirmar({ titulo: 'Veio tudo certo?', acao: 'Sim, veio tudo', texto: `Vou marcar que ${real(g.previsto)} caíram na sua conta sem diferença. ${d.nomes.unidade(g.lista[0].unidadeId)}, ${mesLongo(g.lista[0].competencia)}.` });
    if (sim) await tentar(async () => { await gravar('PUT', 'repasses', { lista: g.lista.map((r) => tudoCerto(r, d.hoje)) }); avisar('Que bom! Pagamento conferido.'); });
  }
  const outro = (g) => (g.lista.length === 1 ? ir(`conferir/${g.lista[0].chave}`) : setDiferente(g));

  return html`<div>
    <${Cabeca} titulo="O pagamento caiu?" texto="Olhe o extrato e me conte. Eu faço a conta do que faltou.">
      ${computador && html`<${Botao} estilo="secundario" icone="download-simple" onClick=${exportar} disabled=${!lista.length}>Baixar planilha<//>`}
    <//>
    <div class="abas"><${Segmentos} rotulo="Pagamentos" valor=${aba} aoMudar=${(v) => mudar({ aba: v })} opcoes=${[['conferir', `Para conferir${grupos.conferir.length ? ` ${grupos.conferir.length}` : ''}`], ['chegando', 'Vai chegar'], ['conferidos', 'Já conferi'], ...(computador ? [['mapa', 'Mês a mês']] : [])]} />
      ${d.unidades.length > 1 && html`<${Seletor} rotulo="Unidade" valor=${busca.unidade ?? ''} ativo=${busca.unidade} aoMudar=${(v) => mudar({ unidade: v })}><option value="">Todos os lugares</option>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}<//>`}</div>

    ${aba === 'mapa' ? (lista.length ? html`<${MesAMes} lista=${lista} d=${d} />` : html`<${Vazio} titulo="Nada por aqui ainda">Quando você anotar atendimentos, eu mostro aqui o que caiu e o que falta em cada mês.<//>`)
      : !(aba === 'conferidos' ? conferidos : grupos[aba]).length ? html`<${Vazio} titulo=${VAZIOS[aba][0]}>${VAZIOS[aba][1]}<//>`
      : aba === 'conferidos' ? html`<${Conferidos} lista=${conferidos} d=${d} />`
      : html`<div class="pagamentos">${grupos[aba].map((g) => html`<${Pagamento} key=${g.chave} g=${g} d=${d} aoCerto=${() => veioCerto(g)} aoDiferente=${() => outro(g)} aoCobrar=${() => setCobrando(g.lista)} />`)}</div>`}
    ${diferente && html`<${Janela} titulo="Qual convênio veio diferente?" aoFechar=${() => setDiferente(null)}>
      <p>${d.nomes.unidade(diferente.lista[0].unidadeId)}, ${mesLongo(diferente.lista[0].competencia)}. Escolha um de cada vez.</p>
      <ul class="escolha">${diferente.lista.map((r) => html`<li key=${r.chave}><button type="button" onClick=${() => ir(`conferir/${r.chave}`)}><span>${d.nomes.convenio(r.convenioId)}<small>Você atendeu ${real(r.previsto)}</small></span><${Icone} nome="caret-right" /></button></li>`)}</ul><//>`}
    ${cobrando && html`<${Cobranca} repasses=${cobrando} aoFechar=${() => setCobrando(null)} />`}
  </div>`;
}

/** Um pagamento esperado, com a pergunta que interessa: caiu ou não? */
function Pagamento({ g, d, aoCerto, aoDiferente, aoCobrar }) {
  const [r] = g.lista;
  const atrasou = r.situacao === 'atrasado';
  const dias = Math.abs(diasEntre(d.hoje, g.vencimento));
  const cobrou = g.lista.map((x) => x.registro?.contestadoEm).filter(Boolean).sort().at(-1);
  return html`<section class="folha pagamento">
    <header><div><h2>${d.nomes.unidade(r.unidadeId)}</h2><small>${d.nomes.local(r.localId)}</small></div><strong>${real(g.previsto)}</strong></header>
    <p>Atendimentos de ${mesLongo(r.competencia)}${g.lista.length > 1 ? `, ${g.lista.length} convênios` : `, ${d.nomes.convenio(r.convenioId)}`}.</p>
    <p class=${`quando ${atrasou ? 'atrasou' : ''}`}><${Icone} nome="calendar-blank" />${atrasou ? `Era para cair em ${dataCurta(g.vencimento)}, há ${contar(dias, 'dia', 'dias')}` : dias === 0 ? 'Deve cair hoje' : `Deve cair até ${dataCurta(g.vencimento)}, em ${contar(dias, 'dia', 'dias')}`}</p>
    ${cobrou && html`<p class="quando"><${Icone} nome="check-circle" />Você cobrou em ${dataCurta(cobrou)}</p>`}
    <div class="respostas" role="group" aria-label=${`O pagamento de ${d.nomes.unidade(r.unidadeId)} caiu?`}>
      <button type="button" class="sim" onClick=${aoCerto}><${Icone} nome="check" tam=${26} />Veio certo</button>
      <button type="button" onClick=${aoDiferente}><${Icone} nome="pencil-simple" tam=${26} />Veio diferente</button>
      ${atrasou && html`<button type="button" onClick=${aoCobrar}><${Icone} nome="x" tam=${26} />${cobrou ? 'Cobrar de novo' : 'Não caiu'}</button>`}
    </div></section>`;
}

/** O que já foi respondido, mês a mês. */
function Conferidos({ lista, d }) {
  const [quantos, setQuantos] = useState(3);
  const meses = agrupar(lista, (r) => r.competencia).sort((a, b) => b.chave.localeCompare(a.chave));
  return html`${meses.slice(0, quantos).map((m) => html`<section class="mes" key=${m.chave}>
      <header><h2>${mesLongo(m.chave)}</h2><span>${real(m.previsto)}</span></header>
      ${agrupar(m.lista, (r) => r.localId).map((g) => html`<div class="folha grupo" key=${g.chave}>
        <div class="grupo-topo"><div><h3>${d.nomes.unidade(g.lista[0].unidadeId)}</h3><small><${Icone} nome="map-pin" tam=${14} />${d.nomes.local(g.chave)}</small></div><strong>${real(g.previsto)}</strong></div>
        <${Regua} partes=${g} rotulo=${d.nomes.unidade(g.lista[0].unidadeId)} />
        <ul class="repasses">${g.lista.map((r) => html`<li key=${r.chave}><a href=${`#/conferir/${r.chave}`}>
          <span class="repasse-nome"><strong>${d.nomes.convenio(r.convenioId)}</strong><small>${detalhe(r)}</small></span>
          <${Etiqueta} parte=${r.situacao} /><b>${real(r.previsto)}</b><${Icone} nome="caret-right" tam=${14} /></a></li>`)}</ul></div>`)}</section>`)}
    ${meses.length > quantos && html`<${Botao} estilo="secundario" class="largo" onClick=${() => setQuantos(quantos + 3)}>Mostrar meses anteriores<//>`}`;
}

const PALAVRA = { recebido: 'Recebi', aReceber: 'Vai chegar', atrasado: 'Atrasou', faltando: 'Faltou', perdido: 'Desisti' };

/** Um mês em um lugar (ou convênio): uma palavra e um valor. Se há problema, é o valor do problema que aparece. */
function DoMes({ repasses, mes }) {
  const s = somarPartes(repasses);
  const p = s.atrasado > s.faltando ? 'atrasado' : ['faltando', 'aReceber', 'recebido', 'perdido'].find((x) => s[x] > 0);
  if (!p) return null;
  const tudo = `${mesLongo(mes)}: ${ORDEM_PARTES.filter((x) => s[x] > 0).map((x) => `${PALAVRA[x].toLowerCase()} ${real(s[x])}`).join(', ')}`;
  const dentro = html`<b>${realCurto(p === 'faltando' || p === 'atrasado' ? s.faltando + s.atrasado : s[p])}</b><small><${Icone} nome=${ICONE_PARTE[p]} tam=${15} />${PALAVRA[p]}</small>`;
  return repasses.length === 1
    ? html`<a class=${`do-mes p-${p}`} href=${`#/conferir/${repasses[0].chave}`} title=${tudo}>${dentro}</a>`
    : html`<span class=${`do-mes p-${p}`} title=${tudo}>${dentro}</span>`;
}

/** Visão de computador: uma linha por lugar e uma coluna por mês. O que falta vem primeiro; os convênios abrem ao clicar. */
function MesAMes({ lista, d }) {
  const [ref, largura] = usarMedida();
  const [volta, setVolta] = useState(0); // quantos meses para trás
  const [aberto, setAberto] = useState(null);
  const agora = competenciaDe(d.hoje);
  const letra = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const quantos = Math.max(3, Math.min(6, Math.floor((largura / letra - 20.5) / 6.8)));
  const primeiro = lista.reduce((m, r) => (r.competencia < m ? r.competencia : m), agora);
  let maximo = 0; // até onde dá para voltar sem mostrar coluna vazia
  while (somarMeses(agora, -maximo - quantos) >= primeiro) maximo += 1;
  const atras = Math.min(volta, maximo);
  const meses = mesesAte(somarMeses(agora, -atras), quantos);

  const emAberto = (g) => g.faltando + g.atrasado;
  const naTela = (r) => r.competencia >= meses[0] && r.competencia <= meses.at(-1);
  const linhas = (rs, chave, nome) => agrupar(rs, chave).filter((g) => emAberto(g) > 0 || g.lista.some((r) => naTela(r) && r.previsto > 0)).sort((a, b) => emAberto(b) - emAberto(a) || nome(a).localeCompare(nome(b), 'pt-BR'));
  const lugares = linhas(lista, (r) => r.localId, (g) => d.nomes.unidade(g.lista[0].unidadeId));
  const total = emAberto(somarPartes(lista)), fora = total - emAberto(somarPartes(lista.filter(naTela)));
  const devem = lugares.filter((g) => emAberto(g) > 0).length;
  const colunas = (g) => html`${meses.map((m) => html`<td key=${m}><${DoMes} mes=${m} repasses=${g.lista.filter((r) => r.competencia === m)} /></td>`)}
    <td class="mapa-falta">${emAberto(g) > 0 ? html`<b>${realEnxuto(emAberto(g))}</b>` : 'Nada'}</td>`;

  return html`<div class="folha mapa" ref=${ref}>
    <header><div><h2>${total ? `Faltam ${real(total)}` : 'Nada faltando'}</h2>
        <p>${total ? `É o que atrasou mais o que veio faltando, em ${contar(devem, 'lugar', 'lugares')}.${fora ? ` Desse total, ${real(fora)} são de outros meses.` : ''}` : 'Tudo o que já venceu caiu certo na sua conta.'}</p></div>
      ${maximo > 0 && html`<div class="mapa-meses"><${Botao} estilo="secundario" icone="caret-left" disabled=${atras >= maximo} onClick=${() => setVolta(Math.min(maximo, atras + quantos))}>Meses anteriores<//>
        <${Botao} estilo="secundario" disabled=${!atras} onClick=${() => setVolta(Math.max(0, atras - quantos))}>Meses seguintes<${Icone} nome="caret-right" /><//></div>`}</header>
    ${largura > 0 && html`<div class="rola"><table>
      <thead><tr><th scope="col">Onde você atendeu</th>${meses.map((m) => html`<th scope="col" key=${m}>${mesNome(m)}${m.slice(0, 4) !== agora.slice(0, 4) && html`<small>${m.slice(0, 4)}</small>`}</th>`)}<th scope="col">Falta</th></tr></thead>
      ${lugares.map((g) => {
        const [{ unidadeId, localId }] = g.lista;
        const convenios = linhas(g.lista, (r) => r.convenioId, (c) => d.nomes.convenio(c.chave));
        const varios = convenios.length > 1, abriu = varios && aberto === g.chave;
        const nome = html`<span><strong>${d.nomes.unidade(unidadeId)}</strong><small>${d.nomes.local(localId)}</small>${!varios && html`<small>${d.nomes.convenio(convenios[0].chave)}</small>`}</span>`;
        return html`<tbody key=${g.chave} class=${abriu ? 'aberto' : ''}>
          <tr class=${varios ? 'abre' : ''} onClick=${varios && ((e) => { if (!e.target.closest('a')) setAberto(abriu ? null : g.chave); })}>
            <th scope="row">${varios ? html`<button type="button" aria-expanded=${String(abriu)}><${Icone} nome=${abriu ? 'caret-down' : 'caret-right'} tam=${16} />${nome}</button>` : html`<div>${nome}</div>`}</th>${colunas(g)}</tr>
          ${abriu && convenios.map((c) => html`<tr key=${c.chave} class="do-convenio"><th scope="row">${d.nomes.convenio(c.chave)}</th>${colunas(c)}</tr>`)}</tbody>`;
      })}</table></div>
    ${lugares.length > 0 && html`<p class="dica-texto">Clique em um lugar para ver cada convênio. Clique em um valor do convênio para abrir o pagamento.</p>`}`}</div>`;
}

/* ---------- conferência de um repasse ---------- */

export function Conferir({ id }) {
  const d = usarDados();
  const r = d.repassesCalculados.find((x) => x.chave === id);
  if (!r) return html`<${Vazio} titulo="Pagamento não encontrado" acao=${html`<${Botao} onClick=${() => ir('repasses')}>Ver pagamentos<//>`}>O que você anotou nele pode ter sido apagado.<//>`;
  return html`<${Conferencia} key=${id + (r.registro?.recebidoEm ?? '')} r=${r} d=${d} />`;
}

function Conferencia({ r, d }) {
  const reg = r.registro;
  const recebeu = Boolean(reg?.recebidoEm);
  const [editando, setEditando] = useState(!recebeu);
  const [modo, setModo] = useState(recebeu && !r.porTotal ? 'itens' : 'total');
  const [quando, setQuando] = useState(reg?.recebidoEm ?? d.hoje);
  const [total, setTotal] = useState(r.porTotal ? r.pago : null);
  const [linhas, setLinhas] = useState(() => Object.fromEntries(r.itens.map((i) => [i.procedimentoId, { qtdPaga: i.qtdPaga ?? i.qtd, valorPago: i.pago ?? i.previsto }])));
  const [janela, setJanela] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const pago = modo === 'total' ? total ?? 0 : r.itens.reduce((s, i) => s + linhas[i.procedimentoId].valorPago, 0);
  const falta = modo === 'total' ? Math.max(0, r.previsto - pago) : r.itens.reduce((s, i) => s + Math.max(0, i.previsto - linhas[i.procedimentoId].valorPago), 0);
  const mudarLinha = (i, m) => setLinhas((x) => ({ ...x, [i.procedimentoId]: { ...x[i.procedimentoId], ...m } }));

  async function salvar() {
    if (modo === 'total' && total == null) return avisar('Digite o total que caiu na conta.', { erro: true });
    setOcupado(true);
    await tentar(async () => {
      const itens = modo === 'total' ? [] : r.itens.map((i) => ({ procedimentoId: i.procedimentoId, ...linhas[i.procedimentoId] }));
      await gravar('PUT', 'repasses', { lista: [{ ...chaveDe(r), recebidoEm: quando, totalPago: modo === 'total' ? total : null, itens }] });
      setEditando(false);
      avisar(falta > 0 ? `Conferido. Faltam ${real(falta)}.` : 'Conferido. Veio tudo certo.');
    });
    setOcupado(false);
  }
  const acao = (nome, extra = {}) => tentar(() => gravar('POST', 'repasses/acao', { acao: nome, quando: d.hoje, chaves: [chaveDe(r)], ...extra }));
  async function desfazer() {
    if (await confirmar({ titulo: 'Desfazer a conferência?', acao: 'Desfazer', perigo: true, texto: 'O pagamento volta a ficar em aberto e o histórico de cobrança deste repasse é apagado. Seus lançamentos continuam.' })) {
      await tentar(async () => { await gravar('DELETE', 'repasses', chaveDe(r)); avisar('Conferência desfeita.'); });
    }
  }

  return html`<div class="conferir">
    <${Cabeca} titulo=${d.nomes.convenio(r.convenioId)} voltar=${[recebeu ? 'repasses?aba=conferidos' : r.situacao === 'atrasado' ? 'repasses' : 'repasses?aba=chegando', 'Recebi']} texto=${`${d.nomes.unidade(r.unidadeId)}, ${d.nomes.local(r.localId)}. Atendimentos de ${mesLongo(r.competencia)}.`} />

    <div class="conferir-grade">
    <section class="folha bloco">
      ${editando ? html`
        <div class="conferir-topo">
          <${Segmentos} rotulo="Como conferir" valor=${modo} aoMudar=${setModo} opcoes=${[['total', 'Sei o total'], ['itens', 'Item por item']]} />
          <${Campo} rotulo="Dia em que caiu"><input type="date" value=${quando} max=${d.hoje} onInput=${(e) => e.target.value && setQuando(e.target.value)} /><//>
        </div>
        ${modo === 'total' ? html`<div class="total-unico"><p>Você fez ${contar(r.qtd, 'atendimento', 'atendimentos')}. Deveriam cair <strong>${real(r.previsto)}</strong>.</p>
            <${Campo} rotulo="Quanto caiu na sua conta?"><${CampoDinheiro} rotulo="Total recebido" valor=${total} aoMudar=${setTotal} /><//>
            <button type="button" class="ligacao" onClick=${() => setTotal(r.previsto)}>Caiu exatamente ${real(r.previsto)}</button>
            <p class="dica-texto">Tem o demonstrativo da unidade? Toque em Item por item: a cobrança sai mais completa.</p></div>`
          : html`<p class="dica-texto">Já deixei tudo como pago. Mude só o que veio diferente.</p>
          <ul class="itens">${r.itens.map((i) => {
            const l = linhas[i.procedimentoId];
            const dif = i.previsto - l.valorPago;
            const nome = d.nomes.procedimento(i.procedimentoId);
            return html`<li key=${i.procedimentoId} class=${dif > 0 ? 'falta' : ''}>
              <div class="item-nome"><strong>${nome}</strong><small>Você fez ${i.qtd}, a ${real(i.valorUnit)}</small></div>
              <div class="item-pago"><span>Pagos</span><${Contador} rotulo=${`${nome} pagos`} valor=${l.qtdPaga} aoMudar=${(n) => mudarLinha(i, { qtdPaga: n, valorPago: i.qtd ? Math.round((i.previsto * n) / i.qtd) : l.valorPago })} /></div>
              <div class="item-valor"><span>Valor que veio</span><${CampoDinheiro} rotulo=${`Valor pago de ${nome}`} valor=${l.valorPago} aoMudar=${(v) => mudarLinha(i, { valorPago: v ?? 0 })} /></div>
              ${dif > 0 && html`<p class="item-falta"><${Icone} nome="warning-circle" tam=${16} />Faltam ${real(dif)}</p>`}
            </li>`;
          })}</ul>`}`
      : html`<${Resultado} r=${r} d=${d} />`}
    </section>

    <aside class=${`canhoto fixo ${falta > 0 ? 'falta' : ''}`}>
      <dl><div><dt>Deveria cair</dt><dd>${real(r.previsto)}</dd></div><div><dt>${editando ? 'Caiu' : 'Pagaram'}</dt><dd>${real(editando ? pago : r.pago)}</dd></div>
        ${!editando && r.recuperado > 0 && html`<div><dt>Recuperado depois</dt><dd>${real(r.recuperado)}</dd></div>`}</dl>
      <p class="canhoto-saldo"><small>${(editando ? falta : r.partes.faltando) > 0 ? 'Faltou' : 'Diferença'}</small><strong>${real(editando ? falta : r.partes.faltando + r.partes.perdido)}</strong></p>
      ${editando ? html`<${Botao} class="largo" onClick=${salvar} ocupado=${ocupado}>${falta > 0 && !(modo === 'total' && total == null) ? 'Salvar com a diferença' : modo === 'total' && total == null ? 'Salvar' : 'Veio tudo certo'}<//>${recebeu && html`<${Botao} estilo="secundario" class="largo" onClick=${() => setEditando(false)}>Cancelar<//>`}`
        : html`
        ${r.partes.faltando > 0 && html`<${Botao} class="largo" icone="clipboard-text" onClick=${() => setJanela('cobrar')}>${r.cobrado ? 'Cobrar de novo' : 'Cobrar o que faltou'}<//>
          <${Botao} estilo="secundario" class="largo" icone="hand-coins" onClick=${() => setJanela('recuperar')}>Já me pagaram<//>
          <${Botao} estilo="fantasma" class="largo" onClick=${() => acao('encerrar')}>Desistir de cobrar<//>`}
        ${r.partes.perdido > 0 && html`<${Botao} estilo="secundario" class="largo" onClick=${() => acao('reabrir')}>Voltar a cobrar<//>`}
        <div class="canhoto-mini"><button type="button" class="ligacao" onClick=${() => setEditando(true)}>Corrigir</button><button type="button" class="ligacao" onClick=${desfazer}>Desfazer</button></div>`}
      ${!recebeu && r.situacao === 'atrasado' && html`<${Botao} estilo="secundario" class="largo" icone="clipboard-text" onClick=${() => setJanela('cobrar')}>Ainda não caiu, cobrar<//>`}
    </aside></div>
    ${janela === 'cobrar' && html`<${Cobranca} repasses=${[r]} aoFechar=${() => setJanela(null)} />`}
    ${janela === 'recuperar' && html`<${Recuperar} r=${r} aoFechar=${() => setJanela(null)} />`}
  </div>`;
}

const EVENTOS = {
  conferido: (e) => `Conferido: vieram ${real(e.valor)}`, cobrar: () => 'Cobrança enviada', recuperar: (e) => `Recuperado: ${real(e.valor)}`,
  encerrar: () => 'Você desistiu de cobrar', reabrir: () => 'Cobrança reaberta',
};
function Resultado({ r, d }) {
  return html`<div class="resultado">
    <div class="resultado-topo"><${Etiqueta} parte=${r.situacao} />${r.limiteContestacao && r.partes.faltando > 0 && html`<span class="prazo">${prazoTexto(r, d.hoje)}</span>`}</div>
    <${Regua} partes=${r.partes} alta rotulo="Resultado" />
    <${Legenda} partes=${ORDEM_PARTES.filter((p) => r.partes[p] > 0)} />
    ${r.faltouNoInicio > 0 && html`<p>${MOTIVOS[motivoProvavel(r)]}.</p>`}
    ${r.veioAMais > 0 && html`<p>Veio ${real(r.veioAMais)} a mais do que você lançou. Confira se esqueceu de lançar algum atendimento.</p>`}
    ${!r.porTotal && html`<div class="rola"><table class="tabela"><thead><tr><th>Procedimento</th><th>Feitos</th><th>Pagos</th><th class="so-largo">Esperado</th><th class="so-largo">Veio</th><th>Falta</th></tr></thead>
      <tbody>${r.itens.map((i) => html`<tr key=${i.procedimentoId} class=${i.faltou > 0 ? 'falta' : ''}><td>${d.nomes.procedimento(i.procedimentoId)}</td><td>${i.qtd}</td><td>${i.qtdPaga}</td><td class="so-largo">${real(i.previsto)}</td><td class="so-largo">${real(i.pago)}</td><td>${i.faltou ? real(i.faltou) : 'Nada'}</td></tr>`)}</tbody></table></div>`}
    <h3>Histórico</h3>
    <ol class="historico">${r.registro.eventos.map((e, i) => html`<li key=${i}><time>${dataLonga(e.quando)}</time>${EVENTOS[e.tipo]?.(e) ?? e.tipo}</li>`)}</ol>
  </div>`;
}
export function prazoTexto(r, hoje) {
  const n = diasEntre(hoje, r.limiteContestacao);
  return n < 0 ? `O prazo para cobrar terminou em ${dataLonga(r.limiteContestacao)}` : n === 0 ? 'Último dia para cobrar' : `${contar(n, 'dia', 'dias')} para cobrar`;
}
