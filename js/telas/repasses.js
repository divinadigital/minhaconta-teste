import { useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Acomodar, Botao, Cabeca, Campo, CampoDinheiro, Contador, baixar, confirmar, ErroForm, Etiqueta, html, Icone, ICONE_PARTE, ir, Janela, novoId, Segmentos, Seletor, trocarRota, usarComputador, usarFormulario, usarRota, Valor, valorInvalido, VALOR_INVALIDO, Vazio } from '../ui.js';
import { festejar, usarLado } from '../movimento.js';
import { Legenda, Regua, usarMedida } from '../graficos.js';
import { aCair, agrupar, chaveDe, chaveDoDeposito, chaveRepasse, chavesPara, COLUNAS_PAGAMENTOS, competenciaDe, contar, dataCurta, dataLonga, diasEntre, dividirTotal, gerarCSV, historico, inteiros, juntar, linhaDoPagamento, mesesAte, mesLongo, mesNome, MOTIVOS, motivoProvavel, ORDEM_PARTES, porDeposito, prever, quantoFez, real, realCurto, realEnxuto, separarDeposito, somarMeses, somarPartes, tudoCerto } from '../dominio.js';
import { api, avisar, gravar, recarregar, tentar, usarDados } from '../loja.js';

import { Cobranca, Recuperar } from './faltando.js';

const jaRecebeu = (r) => Boolean(r.registro?.recebidoEm);
const nomesDe = (repasses, d) => juntar(repasses.map((r) => d.nomes.convenio(r.convenioId)));
/** Como a conta fica depois de gravar, para mostrar enquanto a pessoa digita. */
function usarPrevia(d, repasses) {
  const chaves = repasses.map((r) => r.chave).join();
  const lancamentos = useMemo(() => { const meus = new Set(chaves.split(',')); return d.lancamentos.filter((l) => meus.has(chaveRepasse({ ...l, competencia: competenciaDe(l.data) }))); }, [d.lancamentos, chaves]);
  return (lista) => prever({ unidades: d.unidades, lancamentos }, repasses, lista, d.hoje);
}
const erroNoDia = (quando, r, d) => (quando > d.hoje ? 'Essa data ainda não chegou.' : quando < `${r.competencia}-01` ? 'Essa data é de antes dos atendimentos. Confira o dia e o ano.' : '');
const resultado = ({ faltando, perdido, veioAMais, aReceber }) => [
  faltando > 0 ? `Faltam ${real(faltando)}.${perdido > 0 ? ` Outros ${real(perdido)}, você desistiu de cobrar.` : ''}` : perdido > 0 ? `Faltam ${real(perdido)}, que você desistiu de cobrar.` : veioAMais > 0 ? `Veio ${real(veioAMais)} a mais.` : 'Veio tudo certo.',
  aReceber > 0 && `Ainda vão chegar ${real(aReceber)}.`].filter(Boolean).join(' ');

/** Frase curta sobre o resultado, para a lista de "Já conferi". O que caiu já aparece ao lado, em número. */
function detalhe(r) {
  if (r.situacao === 'faltando') return `Faltam ${real(r.partes.faltando)}${r.cobrado ? ', já cobrado' : ''}`;
  if (r.situacao === 'perdido') return `${real(r.partes.perdido)} que você desistiu de cobrar`;
  if (r.partes.aReceber > 0) return `Ainda vão chegar ${real(r.partes.aReceber)}`;
  return r.recuperado ? 'Completo depois que você cobrou' : `Pago em ${dataLonga(r.registro.recebidoEm)}`;
}

const ABAS = ['conferir', 'chegando', 'conferidos'];
const AOS_POUCOS = 20; // quem ficou anos sem conferir não espera a lista inteira
const VAZIOS = {
  conferir: ['Nada para conferir', 'Quando o prazo de um pagamento chegar, eu pergunto aqui se ele caiu.', 'conferir'],
  chegando: ['Nada a caminho', 'Os pagamentos aparecem sozinhos, a partir do que você anota.', 'relogio'],
  conferidos: ['Nenhum pagamento conferido', 'Depois que você responder se o pagamento caiu, ele fica guardado aqui.', 'mao-moeda'],
};

export function Repasses() {
  const d = usarDados();
  const { busca } = usarRota();
  const computador = usarComputador();
  const [cobrando, setCobrando] = useState(null);
  const [diferente, setDiferente] = useState(null);
  const [certo, setCerto] = useState(null);
  const [total, setTotal] = useState(null);
  const [quantos, setQuantos] = useState(AOS_POUCOS);
  const aba = [...ABAS, 'mapa'].includes(busca.aba) && (busca.aba !== 'mapa' || computador) ? busca.aba : 'conferir';
  const lado = usarLado([...ABAS, 'mapa'].indexOf(aba));
  const mudar = (x) => { setQuantos(AOS_POUCOS); const q = new URLSearchParams(Object.entries({ ...busca, ...x }).filter(([, v]) => v)); trocarRota(`repasses${q.size ? `?${q}` : ''}`); };

  const lista = d.repassesCalculados.filter((r) => !busca.unidade || r.unidadeId === busca.unidade);
  const cartoes = (f) => agrupar(lista.filter(f), chaveDoDeposito).map((g) => ({ ...g, vencimento: g.lista[0].vencimento })).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const grupos = { conferir: cartoes((r) => r.situacao === 'atrasado'), chegando: cartoes((r) => r.partes.aReceber > 0) };
  const conferidos = lista.filter(jaRecebeu), proximo = aba === 'conferir' && grupos.chegando[0];

  const exportar = () => baixar('pagamentos.csv', gerarCSV(COLUNAS_PAGAMENTOS, lista.map((r) => linhaDoPagamento(r, d.nomes))));
  const abrir = (r) => (jaRecebeu(r) ? setTotal([r]) : ir(`conferir/${r.chave}`));
  const escolher = (fazer) => { setDiferente(null); fazer(); };

  return html`<div>
    <${Cabeca} titulo="O pagamento caiu?" texto="Olhe o extrato e me conte. Eu faço a conta do que faltou.">
      ${computador && html`<${Botao} estilo="secundario" icone="download-simple" onClick=${exportar} disabled=${!lista.length}>Baixar planilha<//>`}
    <//>
    <div class="abas"><${Segmentos} rotulo="Pagamentos" valor=${aba} aoMudar=${(v) => mudar({ aba: v })} opcoes=${[['conferir', `Para conferir${grupos.conferir.length ? ` ${grupos.conferir.length}` : ''}`], ['chegando', 'Vai chegar'], ['conferidos', 'Já conferi'], ...(computador ? [['mapa', 'Mês a mês']] : [])]} />
      ${d.unidades.length > 1 && html`<${Seletor} rotulo="Unidade" valor=${busca.unidade ?? ''} ativo=${busca.unidade} aoMudar=${(v) => mudar({ unidade: v })}><option value="">Todos os lugares</option>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}<//>`}</div>

    <div key=${aba} class=${lado}>${aba === 'mapa' ? (lista.length ? html`<${MesAMes} lista=${lista} d=${d} />` : html`<${Vazio} arte="calendario" titulo="Nada por aqui ainda">Quando você anotar atendimentos, eu mostro aqui o que caiu e o que falta em cada mês.<//>`)
      : !(aba === 'conferidos' ? conferidos : grupos[aba]).length ? html`<${Vazio} arte=${VAZIOS[aba][2]} titulo=${VAZIOS[aba][0]} acao=${proximo && html`<${Botao} estilo="secundario" onClick=${() => mudar({ aba: 'chegando' })}>Ver o que vai chegar<//>`}>${proximo ? `O próximo deve cair até ${dataCurta(proximo.vencimento)}: ${real(aCair(proximo))}, ${d.nomes.unidade(proximo.lista[0].unidadeId)}.` : VAZIOS[aba][1]}<//>`
      : aba === 'conferidos' ? html`<${Conferidos} lista=${conferidos} d=${d} />`
      : html`<${Acomodar} tag="div" class="pagamentos">${grupos[aba].slice(0, quantos).map((g) => html`<${Pagamento} key=${g.chave} g=${g} d=${d} aoCerto=${() => setCerto(g)} aoDiferente=${() => (g.lista.length > 1 ? setDiferente(g) : abrir(g.lista[0]))} aoCobrar=${() => setCobrando(g.lista)} />`)}<//>
        ${grupos[aba].length > quantos && html`<${Botao} estilo="secundario" class="largo" onClick=${() => setQuantos(quantos + AOS_POUCOS)}>Mostrar mais<//>`}`}</div>
    ${diferente && html`<${Janela} titulo="O que você sabe desse depósito?" aoFechar=${() => setDiferente(null)}>
      <p>${d.nomes.unidade(diferente.lista[0].unidadeId)}, ${mesLongo(diferente.lista[0].competencia)}.</p>
      <ul class="escolha"><li key="total"><button type="button" onClick=${() => escolher(() => setTotal(diferente.lista))}><span>Só sei o total que caiu<small>Deveriam cair ${real(aCair(diferente))}, de ${diferente.lista.length} convênios</small></span><${Icone} nome="caret-right" /></button></li></ul>
      <h3>Sei o valor de um convênio</h3>
      <ul class="escolha">${diferente.lista.map((r) => html`<li key=${r.chave}><button type="button" onClick=${() => escolher(() => abrir(r))}><span>${d.nomes.convenio(r.convenioId)}<small>Deveriam cair ${real(aCair(r.partes))}</small></span><${Icone} nome="caret-right" /></button></li>`)}</ul><//>`}
    ${certo && html`<${VeioCerto} g=${certo} d=${d} aoFechar=${() => setCerto(null)} />`}
    ${total && html`<${QuantoCaiu} repasses=${total} d=${d} aoFechar=${() => setTotal(null)} />`}
    ${cobrando && html`<${Cobranca} repasses=${cobrando} aoFechar=${() => setCobrando(null)} />`}
  </div>`;
}

function VeioCerto({ g, d, aoFechar }) {
  const [r] = g.lista;
  const [pedido] = useState(novoId); // se a resposta se perder, tocar de novo não soma duas vezes
  const form = usarFormulario({ quando: d.hoje });
  const botao = useRef();
  return html`<${Janela} titulo="Veio tudo certo?" aoFechar=${aoFechar}><form ref=${botao} onSubmit=${form.enviar(async ({ quando }) => {
    const erro = erroNoDia(quando, r, d);
    if (erro) throw new Error(erro);
    await gravar('PUT', 'repasses', { lista: g.lista.map((x) => tudoCerto(x, quando, pedido)) });
    avisar('Que bom! Pagamento conferido.');
    festejar(botao.current?.querySelector('[type=submit]'));
    aoFechar();
  })}>
    <p>Vou marcar que <strong>${real(aCair(g))}</strong> caíram na sua conta sem diferença. ${d.nomes.unidade(r.unidadeId)}, ${mesLongo(r.competencia)}.</p>
    <${Campo} rotulo="Dia em que caiu"><input type="date" required min=${`${r.competencia}-01`} max=${d.hoje} ...${form.campo('quando')} /><//>
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" icone="check" ocupado=${form.ocupado}>Sim, veio tudo<//>
  </form><//>`;
}

/** O total que caiu: de vários convênios juntos, de mais uma parte do mês ou, em "corrigir", o de um depósito junto que foi digitado errado. */
function QuantoCaiu({ repasses, corrigir, d, aoFechar }) {
  const [r] = repasses, outra = !corrigir && repasses.some(jaRecebeu), junto = repasses.length > 1;
  // A conta de um depósito junto só fecha com todos os convênios dele, mesmo quando só um ainda tinha o que receber.
  const [pedido] = useState(novoId), prever = usarPrevia(d, inteiros(repasses, d.repassesCalculados));
  const form = usarFormulario({ total: corrigir ? repasses.reduce((s, x) => s + x.pago, 0) : null, quando: corrigir ? repasses.map((x) => x.registro.recebidoEm).sort().at(-1) : d.hoje });
  const { total, quando } = form.f, montar = () => dividirTotal(repasses, total, quando, { pedido, corrigir });
  const ficam = total != null && quando ? prever(montar()) : null, previa = ficam && somarPartes(ficam), faltou = previa ? previa.faltando + previa.perdido : 0;
  const devia = repasses.reduce((s, x) => s + (corrigir ? x.previsto - x.partes.aReceber : aCair(x.partes)), 0);
  return html`<${Janela} titulo=${corrigir ? 'Corrigir o total' : outra ? 'Caiu mais uma parte' : 'Quanto caiu ao todo?'} aoFechar=${aoFechar}><form onSubmit=${form.enviar(async () => {
    const erro = total == null || (outra && !total) ? 'Digite quanto caiu na sua conta.' : erroNoDia(quando, r, d);
    if (erro) throw new Error(erro);
    await gravar('PUT', 'repasses', { lista: montar() });
    avisar(`Conferido. ${resultado(previa)}`);
    aoFechar();
    if (previa.faltando > 0) ir(`conferir/${ficam.find((x) => x.partes.faltando > 0).chave}`); // onde fica o botão de cobrar
  })}>
    <p>${d.nomes.unidade(r.unidadeId)}, ${mesLongo(r.competencia)}. ${nomesDe(repasses, d)}. ${corrigir ? 'Deveriam ter caído' : outra ? 'Ainda deveriam cair' : 'Deveriam cair'} <strong>${real(devia)}</strong>${junto ? ' ao todo' : ''}.</p>
    <${Campo} rotulo=${outra ? 'Quanto caiu agora' : 'Total que caiu na conta'}><${CampoDinheiro} rotulo="Total que caiu" valor=${total} aoMudar=${(v) => form.setF((x) => ({ ...x, total: v }))} /><//>
    <${Campo} rotulo="Dia em que caiu"><input type="date" required min=${`${r.competencia}-01`} max=${d.hoje} ...${form.campo('quando')} /><//>
    ${previa && html`<p class=${`previa ${faltou > 0 ? 'falta' : ''}`} role="status"><strong>${resultado(previa)}</strong>${junto && !repasses.some((x) => x.recuperado) && (previa.faltando > 0 || previa.veioAMais > 0) ? ' Se depois você souber quanto foi de cada convênio, é só me contar.' : ''}</p>`}
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>${faltou > 0 ? 'Salvar com a diferença' : 'Salvar'}<//>
  </form><//>`;
}

/** Com o demonstrativo na mão, cada convênio de um depósito junto passa a ter o seu valor. */
function ValorDeCada({ r, d, aoFechar }) {
  const form = usarFormulario({});
  const digitou = (x) => form.f[x.chave] != null, resta = r.pago - r.juntos.reduce((s, x) => s + (form.f[x.chave] ?? 0), 0);
  const vazios = r.juntos.filter((x) => !digitou(x)), por = (x, v) => form.setF((f) => ({ ...f, [x.chave]: v }));
  return html`<${Janela} titulo="Quanto foi de cada convênio?" aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => {
    if (vazios.length) throw new Error(`Digite quanto veio de ${nomesDe(vazios, d)}. Se não veio nada, coloque 0.`);
    if (resta) throw new Error(resta > 0 ? `Ainda falta dividir ${real(resta)}.` : `Passou ${real(-resta)} do que caiu.`);
    const { lista, acoes } = separarDeposito(d, r, r.juntos.map((x) => f[x.chave]), d.hoje);
    await api('PUT', 'repasses', { lista });
    for (const acao of acoes) await api('POST', 'repasses/acao', acao);
    avisar('Pronto. Agora cada convênio tem o seu valor.');
    aoFechar();
    ir('repasses?aba=conferidos');
    await recarregar();
  })}>
    <p>Olhe no demonstrativo da unidade. Ao todo, caíram <strong>${real(r.pago)}</strong>.</p>
    ${r.juntos.map((x) => html`<${Campo} key=${x.chave} rotulo=${d.nomes.convenio(x.convenioId)} ajuda=${`Eu esperava ${real(x.previsto - x.partes.aReceber)}`}><${CampoDinheiro} rotulo=${`Valor de ${d.nomes.convenio(x.convenioId)}`} valor=${form.f[x.chave] ?? null} aoMudar=${(v) => por(x, v)} /><//>`)}
    <p class=${`previa ${resta < 0 ? 'falta' : ''}`} role="status">${resta > 0 ? `Ainda falta dividir ${real(resta)}.` : resta < 0 ? `Passou ${real(-resta)} do que caiu.` : 'A soma fecha com o que caiu.'}
      ${resta > 0 && vazios.length === 1 && vazios.length < r.juntos.length && html` <button type="button" class="ligacao" onClick=${() => por(vazios[0], resta)}>É tudo de ${d.nomes.convenio(vazios[0].convenioId)}</button>`}</p>
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Salvar<//>
  </form><//>`;
}

/** Um pagamento esperado, com a pergunta que interessa: caiu ou não? */
function Pagamento({ g, d, aoCerto, aoDiferente, aoCobrar }) {
  const [r] = g.lista;
  const atrasou = r.situacao === 'atrasado';
  const dias = Math.abs(diasEntre(d.hoje, g.vencimento));
  const cobrou = atrasou && g.lista.map((x) => x.registro?.contestadoEm).filter(Boolean).sort().at(-1), { recebido } = somarPartes(inteiros(g.lista, d.repassesCalculados));
  return html`<section class="folha pagamento">
    <header><div><h2>${d.nomes.unidade(r.unidadeId)}</h2><small>${d.nomes.local(r.localId)}</small></div><strong>${real(aCair(g))}</strong></header>
    <p>Atendimentos de ${mesLongo(r.competencia)}${g.lista.length > 1 ? `, ${g.lista.length} convênios` : `, ${d.nomes.convenio(r.convenioId)}`}.${recebido > 0 ? ` Já caíram ${real(recebido)} deste mês.` : ''}</p>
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
      <header><h2>${mesLongo(m.chave)}</h2><span>Caíram ${real(m.recebido)}</span></header>
      ${agrupar(m.lista, (r) => r.localId).map((g) => html`<div class="folha grupo" key=${g.chave}>
        <div class="grupo-topo"><div><h3>${d.nomes.unidade(g.lista[0].unidadeId)}</h3><small><${Icone} nome="map-pin" tam=${14} />${d.nomes.local(g.chave)}</small></div><strong>${real(g.recebido)}</strong></div>
        <${Regua} partes=${g} rotulo=${d.nomes.unidade(g.lista[0].unidadeId)} />
        <ul class="repasses">${porDeposito(g.lista).map((r) => html`<li key=${r.chave}><a href=${`#/conferir/${r.chave}`}>
          <span class="repasse-nome"><strong>${nomesDe(r.juntos, d)}</strong><small>${detalhe(r)}</small></span>
          <${Etiqueta} parte=${r.situacao} /><b>${real(r.partes.recebido)}</b><${Icone} nome="caret-right" tam=${14} /></a></li>`)}</ul></div>`)}</section>`)}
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
  const emAberto = (g) => g.faltando + g.atrasado, total = emAberto(somarPartes(lista));
  const falta = Math.max(7, real(total).length * 0.6 + 1); // a coluna do que falta cabe o total, que é o maior valor dela
  const cabem = (nome) => Math.floor((largura / letra - nome - falta) / 6.8); // em tamanhos de letra: o nome do lugar, a coluna do que falta e 6,8 por mês
  const estreito = cabem(13.5) < 3, quantos = Math.max(1, Math.min(6, cabem(estreito ? 10 : 13.5)));
  const primeiro = lista.reduce((m, r) => (r.competencia < m ? r.competencia : m), agora);
  let maximo = 0; // até onde dá para voltar sem mostrar coluna vazia
  while (somarMeses(agora, -maximo - quantos) >= primeiro) maximo += 1;
  const atras = Math.min(volta, maximo);
  const meses = mesesAte(somarMeses(agora, -atras), quantos);

  const naTela = (r) => r.competencia >= meses[0] && r.competencia <= meses.at(-1);
  const linhas = (rs, chave, nome) => agrupar(rs, chave).filter((g) => emAberto(g) > 0 || g.lista.some((r) => naTela(r) && r.previsto > 0)).sort((a, b) => emAberto(b) - emAberto(a) || nome(a).localeCompare(nome(b), 'pt-BR'));
  const lugares = linhas(lista, (r) => r.localId, (g) => d.nomes.unidade(g.lista[0].unidadeId));
  const fora = total - emAberto(somarPartes(lista.filter(naTela)));
  const devem = lugares.filter((g) => emAberto(g) > 0).length;
  const colunas = (g) => html`${meses.map((m) => html`<td key=${m}><${DoMes} mes=${m} repasses=${g.lista.filter((r) => r.competencia === m)} /></td>`)}
    <td class="mapa-falta">${emAberto(g) > 0 ? html`<b>${realEnxuto(emAberto(g))}</b>` : 'Nada'}</td>`;

  return html`<div class="folha mapa" ref=${ref}>
    <header><div><h2>${total ? `Faltam ${real(total)}` : 'Nada faltando'}</h2>
        <p>${total ? `É o que atrasou mais o que veio faltando, em ${contar(devem, 'lugar', 'lugares')}.${fora === total ? ' Tudo isso é de outros meses.' : fora ? ` Desse total, ${real(fora)} são de outros meses.` : ''}` : 'Tudo o que já venceu caiu certo na sua conta.'}</p></div>
      ${maximo > 0 && html`<div class="mapa-meses"><${Botao} estilo="secundario" icone="caret-left" disabled=${atras >= maximo} onClick=${() => setVolta(Math.min(maximo, atras + quantos))}>Meses anteriores<//>
        <${Botao} estilo="secundario" disabled=${!atras} onClick=${() => setVolta(Math.max(0, atras - quantos))}>Meses seguintes<${Icone} nome="caret-right" /><//></div>`}</header>
    ${largura > 0 && html`<div class="rola"><table class=${estreito ? 'estreito' : ''} style=${{ '--falta': `${falta}rem` }}>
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
  const r = d.pagamentos.find((x) => x.juntos.some((y) => y.chave === id));
  if (!r) return html`<${Vazio} titulo="Pagamento não encontrado" acao=${html`<${Botao} onClick=${() => ir('repasses')}>Ver pagamentos<//>`}>O que você anotou nele pode ter sido apagado.<//>`;
  return html`<${Conferencia} key=${`${r.chave} ${r.juntos.length} ${r.registro?.recebidoEm ?? ''}`} r=${r} d=${d} />`;
}

/** Um pagamento. O de um depósito junto traz todos os convênios dele e só se corrige pelo total. */
function Conferencia({ r, d }) {
  const reg = r.registro, nome = nomesDe(r.juntos, d), junto = r.juntos.length > 1;
  const recebeu = jaRecebeu(r);
  const [pedido] = useState(novoId); // para "É de todos juntos", quando um deles já tinha recebido uma parte
  const [editando, setEditando] = useState(!recebeu);
  // linhas guarda só o que a pessoa mudou; o resto vale o que está gravado ou, na primeira vez, o combinado.
  const inicial = () => ({ modo: recebeu && !r.porTotal ? 'itens' : 'total', quando: reg?.recebidoEm ?? d.hoje, total: r.porTotal ? r.pago : null, linhas: {}, motivo: ['glosa', 'nao_faturado'].includes(reg?.motivo) ? reg.motivo : '' });
  const [f, setF] = useState(inicial);
  const mudar = (x) => setF((y) => ({ ...y, ...x }));
  const [janela, setJanela] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const { modo, quando, total } = f;
  const lado = usarLado(modo === 'itens' ? 1 : 0), canhoto = useRef();
  const linhaDe = (i, x = f) => x.linhas[i.procedimentoId] ?? { qtdPaga: i.qtdPaga ?? i.qtd, valorPago: i.pago ?? i.previsto };
  const mudarLinha = (i, m) => setF((x) => ({ ...x, linhas: { ...x.linhas, [i.procedimentoId]: { ...linhaDe(i, x), ...m } } }));

  // A prévia sai da mesma conta que vale depois de salvar, com os prazos e o que foi atendido depois do depósito.
  const porTotal = modo === 'total', digitou = !porTotal || total != null;
  const itens = porTotal ? [] : r.itens.map((i) => ({ procedimentoId: i.procedimentoId, ...linhaDe(i) }));
  const [previa] = usarPrevia(d, r.juntos)([{ ...chaveDe(r), recebidoEm: quando, totalPago: porTotal ? total ?? 0 : null, itens: itens.map((i) => ({ ...i, valorPago: i.valorPago ?? 0 })), motivo: '' }]);
  const pago = previa.pago, falta = previa.partes.faltando, deixado = previa.partes.perdido, sobra = previa.veioAMais, depois = previa.partes.aReceber;

  async function salvar() {
    if (valorInvalido()) return avisar(VALOR_INVALIDO, { erro: true });
    if (!digitou) return avisar('Digite o total que caiu na conta.', { erro: true });
    const vazio = itens.find((i) => i.valorPago == null);
    if (vazio) return avisar(`Digite quanto veio em ${d.nomes.procedimento(vazio.procedimentoId)}. Se não veio nada, coloque 0.`, { erro: true });
    const erro = erroNoDia(quando, r, d);
    if (erro) return avisar(erro, { erro: true });
    // Há outros para cair no mesmo depósito, e o valor está mais perto do total de todos do que do deste convênio.
    const outros = recebeu || !porTotal || !sobra ? [] : d.repassesCalculados.filter((x) => x.chave !== r.chave && aCair(x.partes) > 0 && chaveDoDeposito(x) === chaveDoDeposito(r));
    if (outros.length && sobra * 2 >= outros.reduce((s, x) => s + aCair(x.partes), 0)) {
      const todos = [r, ...outros], resposta = await confirmar({ titulo: 'Esse valor é de um convênio só?', acao: 'É de todos juntos', senao: `É só de ${nome}`, texto: `De ${nome}, eu esperava ${real(r.previsto)}. Para o mesmo dia, espero também ${nomesDe(outros, d)}: ao todo, ${real(todos.reduce((s, x) => s + aCair(x.partes), 0))}.` });
      if (!resposta) return;
      if (resposta === true) {
        const lista = dividirTotal(todos, total, quando, { pedido });
        setOcupado(true);
        await tentar(async () => { await gravar('PUT', 'repasses', { lista }); avisar('Conferido, com todos os convênios desse depósito.'); setEditando(false); });
        return setOcupado(false);
      }
    }
    setOcupado(true);
    await tentar(async () => {
      await gravar('PUT', 'repasses', { lista: [{ ...chaveDe(r), recebidoEm: quando, totalPago: porTotal ? total : null, itens, motivo: falta + deixado > 0 ? f.motivo : '' }] });
      if (falta + deixado <= 0) festejar(canhoto.current?.querySelector('.botao'));
      setEditando(false);
      avisar(`Conferido. ${resultado({ faltando: falta, perdido: deixado, veioAMais: sobra, aReceber: depois })}`);
    });
    setOcupado(false);
  }
  const cancelar = () => { setF(inicial()); setEditando(false); };
  const desistir = () => acao({ acao: 'encerrar', chaves: chavesPara('encerrar', r.juntos) }, 'Pronto. Fica guardado em Faltou, na aba Resolvido.');
  const reabrir = () => acao({ acao: 'reabrir', chaves: chavesPara('reabrir', r.juntos) }, 'Voltou para a lista de cobrança.');
  async function acao(corpo, aviso) {
    setOcupado(true);
    await tentar(async () => { await gravar('POST', 'repasses/acao', { quando: d.hoje, ...corpo }); avisar(aviso); });
    setOcupado(false);
  }
  async function desmarcar() {
    setOcupado(true);
    await tentar(async () => { await gravar('DELETE', 'repasses', chaveDe(r)); avisar('Cobrança desmarcada.'); });
    setOcupado(false);
  }
  async function desfazer() {
    if (await confirmar({ titulo: 'Desfazer a conferência?', acao: 'Desfazer', perigo: true, texto: `O pagamento${junto ? ` de ${nome}` : ''} volta a ficar em aberto e o histórico de cobrança dele é apagado. O que você anotou continua.` })) {
      await tentar(async () => { await gravar('DELETE', 'repasses', { chaves: r.juntos.map(chaveDe) }); avisar('Conferência desfeita.'); });
    }
  }

  // A linha de baixo do canhoto: o que faltou, o que sobrou ou nada de diferença. O que ele deixou para lá só vai nela quando é tudo o que falta.
  const { faltando, perdido } = r.partes, naTela = editando ? previa : r, deixou = !(editando && !digitou) && naTela.partes.faltando > 0 && naTela.partes.perdido > 0;
  const [f1, s1] = [naTela.partes.faltando || naTela.partes.perdido, naTela.veioAMais];
  const saldo = editando && !digitou ? null : f1 > 0 ? ['Faltou', f1] : s1 > 0 ? ['Veio a mais', s1] : ['Diferença', 0];
  const maisUma = !editando && recebeu && r.partes.aReceber > 0;

  return html`<div class="conferir">
    <${Cabeca} titulo=${nome} voltar=${[recebeu ? 'repasses?aba=conferidos' : r.situacao === 'atrasado' ? 'repasses' : 'repasses?aba=chegando', 'Recebi']} texto=${`${d.nomes.unidade(r.unidadeId)}, ${d.nomes.local(r.localId)}. Atendimentos de ${mesLongo(r.competencia)}.`} />

    <div class="conferir-grade">
    <section class="folha bloco">
      ${editando ? html`
        <div class="conferir-topo">
          <${Segmentos} rotulo="Como conferir" valor=${modo} aoMudar=${(v) => mudar({ modo: v })} opcoes=${[['total', 'Sei o total'], ['itens', 'Item por item']]} />
          <${Campo} rotulo="Dia em que caiu"><input type="date" value=${quando} min=${`${r.competencia}-01`} max=${d.hoje} onInput=${(e) => e.target.value && mudar({ quando: e.target.value })} /><//>
        </div>
        <div key=${modo} class=${lado}>${porTotal ? html`<div class="total-unico"><p>Você fez ${contar(r.qtd, 'atendimento', 'atendimentos')}. Deveriam cair <strong>${real(r.previsto)}</strong>.</p>
            <${Campo} rotulo="Quanto caiu na sua conta?"><${CampoDinheiro} rotulo="Total recebido" valor=${total} aoMudar=${(v) => mudar({ total: v })} /><//>
            <button type="button" class="ligacao" onClick=${() => mudar({ total: r.previsto })}>Caiu exatamente ${real(r.previsto)}</button>
            <p class="dica-texto">Tem o demonstrativo da unidade? Toque em Item por item: a cobrança sai mais completa.</p></div>`
          : html`<p class="dica-texto">${recebeu ? 'Mude só o que está diferente do demonstrativo.' : 'Já deixei tudo como pago. Mude só o que veio diferente.'}</p>
          <ul class="itens">${r.itens.map((i) => {
            const l = linhaDe(i);
            const dif = previa.itens.find((x) => x.procedimentoId === i.procedimentoId).faltou;
            const nome = d.nomes.procedimento(i.procedimentoId);
            return html`<li key=${i.procedimentoId} class=${dif > 0 ? 'falta' : ''}>
              <div class="item-nome"><strong>${nome}</strong><small>${quantoFez(i)}</small></div>
              <div class="item-pago"><span>Pagos</span><${Contador} rotulo=${`${nome} pagos`} valor=${l.qtdPaga} aoMudar=${(n) => mudarLinha(i, { qtdPaga: n, valorPago: i.qtd ? Math.round((i.previsto * n) / i.qtd) : l.valorPago })} /></div>
              <div class="item-valor"><span>Valor que veio</span><${CampoDinheiro} rotulo=${`Valor pago de ${nome}`} valor=${l.valorPago} aoMudar=${(v) => mudarLinha(i, { valorPago: v })} /></div>
              ${dif > 0 && html`<p class="item-falta"><${Icone} nome="warning-circle" tam=${16} />Faltam ${real(dif)}</p>`}
            </li>`;
          })}</ul>`}</div>
        ${digitou && falta > 0 && html`<${Campo} rotulo="Sabe o motivo? (opcional)" class="motivo-falta"><select value=${f.motivo} onChange=${(e) => mudar({ motivo: e.target.value })}><option value="">Não sei</option>${['glosa', 'nao_faturado'].map((m) => html`<option key=${m} value=${m}>${MOTIVOS[m]}</option>`)}</select><//>`}`
      : html`<${Resultado} r=${r} d=${d} aoDividir=${() => setJanela('dividir')} />`}
    </section>

    <aside class=${`canhoto fixo ${saldo && f1 > 0 ? 'falta' : ''}`} ref=${canhoto}>
      <dl><div><dt>Deveria cair</dt><dd>${real(r.previsto)}</dd></div><div><dt>${editando ? 'Caiu' : 'Pagaram'}</dt><dd>${!editando ? real(r.pago) : digitou ? real(pago) : 'Falta digitar'}</dd></div>
        ${(editando ? digitou && previa.recuperado : r.recuperado) > 0 && html`<div><dt>Recuperado depois</dt><dd>${real(editando ? previa.recuperado : r.recuperado)}</dd></div>`}
        ${(editando ? digitou && depois : recebeu && r.partes.aReceber) > 0 && html`<div><dt>Ainda no prazo</dt><dd>${real(editando ? depois : r.partes.aReceber)}</dd></div>`}
        ${deixou && html`<div><dt>Desistiu de cobrar</dt><dd>${real(naTela.partes.perdido)}</dd></div>`}</dl>
      ${saldo && html`<p class="canhoto-saldo"><small>${saldo[0]}</small><strong><${Valor} centavos=${saldo[1]} /></strong></p>`}
      ${editando ? html`<${Botao} class="largo" onClick=${salvar} ocupado=${ocupado}>${!digitou ? 'Salvar' : f1 > 0 ? 'Salvar com a diferença' : sobra > 0 ? 'Salvar assim mesmo' : 'Veio tudo certo'}<//>${recebeu && html`<${Botao} estilo="secundario" class="largo" onClick=${cancelar}>Cancelar<//>`}`
        : html`
        ${faltando > 0 && r.jaCobrei > 0 && !r.cobrado && html`<p class="dica-texto">Você já cobrou ${real(r.jaCobrei)} em ${dataCurta(reg.contestadoEm)}. O resto apareceu depois.</p>`}
        ${faltando > 0 && html`<${Botao} class="largo" icone="clipboard-text" onClick=${() => setJanela('cobrar')}>${r.cobrado ? 'Cobrar de novo' : 'Cobrar o que faltou'}<//>
          <${Botao} estilo="secundario" class="largo" icone="hand-coins" onClick=${() => setJanela('recuperar')}>Já me pagaram<//>`}
        ${maisUma && html`<${Botao} estilo=${faltando > 0 ? 'secundario' : 'principal'} class="largo" icone="plus" onClick=${() => setJanela('somar')}>Caiu mais uma parte<//>`}
        ${faltando > 0 && html`<${Botao} estilo="fantasma" class="largo" ocupado=${ocupado} onClick=${desistir}>Desistir de cobrar<//>`}
        ${perdido > 0 && html`<${Botao} estilo="secundario" class="largo" ocupado=${ocupado} onClick=${reabrir}>Voltar a cobrar<//>`}
        <div class="canhoto-mini"><button type="button" class="ligacao" onClick=${() => (junto ? setJanela('corrigir') : setEditando(true))}>Corrigir</button><button type="button" class="ligacao" onClick=${desfazer}>Desfazer</button></div>`}
      ${!recebeu && r.situacao === 'atrasado' && html`<${Botao} estilo="secundario" class="largo" icone="clipboard-text" onClick=${() => setJanela('cobrar')}>${r.cobrado ? 'Cobrar de novo' : 'Ainda não caiu, cobrar'}<//>`}
      ${!recebeu && r.cobrado && html`<${Botao} estilo="fantasma" class="largo" ocupado=${ocupado} onClick=${desmarcar}>Desmarcar cobrança<//>`}
    </aside></div>
    ${janela === 'cobrar' && html`<${Cobranca} repasses=${r.juntos} aoFechar=${() => setJanela(null)} />`}
    ${janela === 'recuperar' && html`<${Recuperar} r=${r} aoFechar=${() => setJanela(null)} />`}
    ${janela === 'dividir' && html`<${ValorDeCada} r=${r} d=${d} aoFechar=${() => setJanela(null)} />`}
    ${janela === 'somar' && html`<${QuantoCaiu} repasses=${r.juntos.filter((x) => x.partes.aReceber > 0)} d=${d} aoFechar=${() => setJanela(null)} />`}
    ${janela === 'corrigir' && html`<${QuantoCaiu} corrigir repasses=${r.juntos} d=${d} aoFechar=${() => setJanela(null)} />`}
  </div>`;
}

const EVENTOS = {
  conferido: (e) => `Conferido: vieram ${real(e.valor)}`, somar: (e) => `Caiu mais uma parte: ${real(e.valor)}`,
  cobrar: (e) => (e.valor ? `Você cobrou ${real(e.valor)}` : 'Cobrança enviada'), recuperar: (e) => `Recuperado: ${real(e.valor)}`,
  encerrar: (e) => (e.valor ? `Você desistiu de cobrar ${real(e.valor)}` : 'Você desistiu de cobrar'), reabrir: () => 'Cobrança reaberta',
};
function Resultado({ r, d, aoDividir }) {
  const junto = r.juntos.length > 1;
  return html`<div class="resultado">
    <div class="resultado-topo"><${Etiqueta} parte=${r.situacao} />${r.limiteContestacao && r.partes.faltando > 0 && html`<span class="prazo">${prazoTexto(r, d.hoje)}</span>`}</div>
    <${Regua} partes=${r.partes} alta rotulo="Resultado" />
    <${Legenda} partes=${ORDEM_PARTES.filter((p) => r.partes[p] > 0)} />
    ${junto ? html`<p>Estes convênios caíram em um depósito só.${r.recuperado ? '' : ' Enquanto você não souber quanto foi de cada um, eu mostro e cobro o total.'}</p>
      <h3>Quanto deveria vir de cada um</h3>
      <ul class="do-dia">${r.juntos.map((x) => html`<li key=${x.chave}><span>${d.nomes.convenio(x.convenioId)}</span><b>${real(x.previsto - x.partes.aReceber)}</b></li>`)}</ul>
      ${r.recuperado ? html`<p class="dica-texto">Você já recuperou uma parte do que faltava. Por isso, a conta segue pelo total.</p>` : html`<${Botao} estilo="secundario" onClick=${aoDividir}>Informar quanto foi de cada um<//>`}`
      : r.faltouNoInicio > 0 && html`<p>${MOTIVOS[r.registro.motivo] ?? MOTIVOS[motivoProvavel(r)]}.</p>`}
    ${r.veioAMais > 0 && html`<p>Veio ${real(r.veioAMais)} a mais do que você lançou. Confira se esqueceu de lançar algum atendimento.</p>`}
    ${!r.porTotal && html`<div class="rola"><table class="tabela"><thead><tr><th>Procedimento</th><th>Feitos</th><th>Pagos</th><th class="so-largo">Esperado</th><th class="so-largo">Veio</th><th>Falta</th></tr></thead>
      <tbody>${r.itens.map((i) => html`<tr key=${i.procedimentoId} class=${i.faltou > 0 ? 'falta' : ''}><td>${d.nomes.procedimento(i.procedimentoId)}</td><td>${i.qtd}</td><td>${i.qtdPaga}</td><td class="so-largo">${real(i.previsto)}</td><td class="so-largo">${real(i.pago)}</td><td>${i.faltou ? real(i.faltou) : 'Nada'}</td></tr>`)}</tbody></table></div>`}
    <h3>Histórico</h3>
    <ol class="historico">${historico(r).map((e, i) => html`<li key=${i}><time>${dataLonga(e.quando)}</time><span>${EVENTOS[e.tipo]?.(e) ?? e.tipo}</span></li>`)}</ol>
  </div>`;
}
export function prazoTexto(r, hoje) {
  const n = diasEntre(hoje, r.limiteContestacao);
  return n < 0 ? `O prazo para cobrar terminou em ${dataLonga(r.limiteContestacao)}` : n === 0 ? 'Último dia para cobrar' : `${contar(n, 'dia', 'dias')} para cobrar`;
}
