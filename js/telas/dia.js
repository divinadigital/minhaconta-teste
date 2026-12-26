// O calendário e a tela de um dia: o que foi atendido e o dinheiro ligado àquela data.
import { useEffect, useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Acomodar, Bolao, Botao, BotaoIcone, html, Icone, ir, palavraComprida, usarComputador, usarRota, Vazio } from '../ui.js';
import { usarDeslizar, usarLado } from '../movimento.js';
import { competenciaDe, contar, diaDaSemana, diaPorExtenso, diaValido, juntar, marcasDosDias, mesLongo, pagamentosDoDia, real, somarDias, somarMeses, TURNOS, ultimoDia } from '../dominio.js';
import { usarDados } from '../loja.js';
import { apagarAnotacao, Editar } from './lancamentos.js';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const PASSOS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);

export function Calendario() {
  const d = usarDados();
  const { tela, id } = usarRota();
  const aberto = tela === 'dia' ? diaValido(id) ?? d.hoje : null;
  const [mes, setMes] = useState(competenciaDe(aberto ?? d.hoje));
  const [foco, setFoco] = useState(null); // { dia }: onde as setas do teclado estão. Objeto novo a cada seta, para valer mesmo repetindo o dia
  const grade = useRef(), lado = usarLado(mes);
  const andarMes = (n) => setMes((m) => somarMeses(m, n)), gesto = usarDeslizar(andarMes);
  useEffect(() => { if (aberto) setMes(competenciaDe(aberto)); }, [aberto]);
  useEffect(() => { if (foco) grade.current.querySelector(`[href="#/dia/${foco.dia}"]`)?.focus(); }, [foco]);
  const marcas = useMemo(() => marcasDosDias(d.lancamentos, d.pagamentos), [d.lancamentos, d.pagamentos]);

  const primeiro = `${mes}-01`;
  const inicio = somarDias(primeiro, -diaDaSemana(primeiro));
  const semanas = Math.max(5, Math.ceil((diaDaSemana(primeiro) + Number(ultimoDia(mes).slice(8))) / 7));
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicio, i));
  const doMes = (x) => x && competenciaDe(x) === mes;
  const alcancavel = [foco?.dia, aberto, d.hoje].find(doMes) ?? primeiro; // a tecla Tab para em um dia só
  const problemas = new Set(dias.map((x) => marcas.get(x)?.problema)); // a legenda só explica as bolinhas que estão na tela
  const andar = (e) => {
    const de = /\/dia\/(.+)$/.exec(e.target.hash)?.[1];
    if (!de || !PASSOS[e.key]) return;
    e.preventDefault();
    const para = somarDias(de, PASSOS[e.key]);
    setMes(competenciaDe(para));
    setFoco({ dia: para });
  };

  return html`<section class="calendario" aria-label="Calendário">
    <a class="cal-hoje" href=${`#/dia/${d.hoje}`} onClick=${() => setMes(competenciaDe(d.hoje))}>Hoje, ${diaPorExtenso(d.hoje).split(', ')[1]}</a>
    <header><strong aria-live="polite">${maiuscula(mesLongo(mes))}</strong>
      ${(mes !== competenciaDe(d.hoje) || (aberto && aberto !== d.hoje)) && html`<button type="button" class="cal-volta" onClick=${() => { setMes(competenciaDe(d.hoje)); if (aberto) ir(`dia/${d.hoje}`); }}>Hoje</button>`}
      <button type="button" aria-label="Mês anterior" onClick=${() => andarMes(-1)}><${Icone} nome="caret-left" tam=${18} /></button>
      <button type="button" aria-label="Próximo mês" onClick=${() => andarMes(1)}><${Icone} nome="caret-right" tam=${18} /></button></header>
    <div key=${mes} class=${`cal-grade ${lado}`} style=${{ '--semanas': semanas }} ref=${grade} onKeyDown=${andar} ...${gesto}>
      ${SEMANA.map((s, i) => html`<span key=${`s${i}`} aria-hidden="true">${s}</span>`)}
      ${dias.map((x) => {
        const m = marcas.get(x);
        const nome = [diaPorExtenso(x), m?.qtd && contar(m.qtd, 'atendimento', 'atendimentos'), m?.dinheiro && (NO_CALENDARIO[m.problema] ?? 'pagamento')].filter(Boolean).join(', ');
        return html`<a key=${x} href=${`#/dia/${x}`} class=${`${doMes(x) ? '' : 'fora'} ${m?.qtd ? 'fez' : ''} ${m?.dinheiro ? `pago ${m.problema ?? ''}` : ''}`} title=${nome} aria-label=${nome}
          aria-current=${x === aberto ? 'page' : x === d.hoje ? 'date' : undefined} tabindex=${x === alcancavel ? 0 : -1} draggable="false">${Number(x.slice(8))}</a>`;
      })}<${Bolao} alvo="[aria-current=page]" />
    </div>
    <p class="cal-legenda" aria-hidden="true"><span><i class="fez" />Atendi</span><span><i class="pago" />Pagamento</span>${problemas.has('atrasado') && html`<span><i class="pago atrasado" />Atrasou</span>`}${problemas.has('faltando') && html`<span><i class="pago faltando" />Faltou</span>`}</p>
  </section>`;
}
const NO_CALENDARIO = { atrasado: 'pagamento atrasado', faltando: 'faltou dinheiro' };

const DINHEIRO = {
  caiu: ['check-circle', 'recebido', 'Caiu na conta'],
  recuperou: ['check-circle', 'recebido', 'Pagaram o que faltava'],
  esperado: ['clock', 'aReceber', 'Dia combinado para pagar'],
  atrasou: ['warning', 'atrasado', 'Era para cair neste dia'],
  cobrou: ['paper-plane-right', 'perdido', 'Você cobrou'],
  prazo: ['warning-circle', 'faltando', 'Último dia para cobrar'],
};
/** Ícone, cor e frase. Vermelho é só do que falta: quem recebeu uma parte e não recebeu o resto tem falta, não atraso. */
const comoMostrar = ({ tipo, faltou, repasse }) => (faltou > 0 ? ['warning-circle', 'faltando', `Caiu na conta, e faltaram ${real(faltou)}`]
  : tipo === 'atrasou' && !repasse.partes.atrasado ? ['warning-circle', 'faltando', 'O resto era para cair neste dia'] : DINHEIRO[tipo]);

export function Dia({ id }) {
  const d = usarDados();
  const computador = usarComputador();
  const [editando, setEditando] = useState(null);
  const dia = diaValido(id) ?? d.hoje, lado = usarLado(dia);
  const doDia = d.lancamentos.filter((l) => l.data === dia);
  const dinheiro = pagamentosDoDia(d.pagamentos, dia);
  const qtd = doDia.reduce((s, l) => s + l.qtd, 0);
  const soma = (lista) => lista.reduce((s, l) => s + l.qtd * l.valorUnit, 0);
  const lugares = [...new Set(doDia.map((l) => l.localId))].map((x) => doDia.filter((l) => l.localId === x));
  const quando = { [d.hoje]: 'Hoje', [somarDias(d.hoje, -1)]: 'Ontem', [somarDias(d.hoje, 1)]: 'Amanhã' }[dia];
  const futuro = dia > d.hoje;
  const soDinheiro = futuro && !qtd && dinheiro.length > 0;
  const resumo = qtd ? `${contar(qtd, 'atendimento', 'atendimentos')} somando ${real(soma(doDia))}.` : futuro ? 'Este dia ainda não chegou.' : 'Nada anotado neste dia.';

  return html`<div class=${`dia ${dinheiro.length && !soDinheiro ? '' : 'so-um'}`}>
    ${!computador && html`<div class="folha bloco"><${Calendario} /></div>`}
    <header class="dia-topo">
      <${BotaoIcone} nome="caret-left" rotulo="Dia anterior" onClick=${() => ir(`dia/${somarDias(dia, -1)}`)} />
      <div aria-live="polite"><div key=${dia} class=${lado}><h1>${maiuscula(diaPorExtenso(dia, d.hoje))}</h1><p>${quando ? `${quando}. ` : ''}${resumo}</p></div></div>
      <${BotaoIcone} nome="caret-right" rotulo="Dia seguinte" onClick=${() => ir(`dia/${somarDias(dia, 1)}`)} />
      ${!futuro && qtd > 0 && html`<${Botao} icone="plus" onClick=${() => ir(`lancar?dia=${dia}`)}>Anotar neste dia<//>`}
    </header>
    <div class=${`dia-corpo ${lado}`} key=${dia}>
      ${!soDinheiro && html`<section aria-label="Atendimentos">
        ${lugares.map((g) => html`<article class="folha bloco" key=${g[0].localId}>
          <header><${Icone} nome="map-pin" tam=${24} /><h2>${d.nomes.unidade(g[0].unidadeId)}<small>${d.nomes.local(g[0].localId)}</small></h2><strong>${real(soma(g))}</strong></header>
          <${Acomodar} class="anotados">${g.map((l) => html`<li key=${l.id}>
            <b>${l.qtd}</b>
            <span style=${palavraComprida(d.nomes.procedimento(l.procedimentoId))}><strong>${d.nomes.procedimento(l.procedimentoId)}</strong><small>${d.nomes.convenio(l.convenioId)}</small>
              ${[TURNOS[l.turno], l.referencia, l.observacao].some(Boolean) && html`<small>${[TURNOS[l.turno], l.referencia, l.observacao].filter(Boolean).join('. ')}</small>`}</span>
            <span class="anotado-valor">${real(l.qtd * l.valorUnit)}</span>
            <span class="anotado-acoes">${l.pendente ? html`<small>Aguardando internet</small>` : html`<${BotaoIcone} nome="pencil-simple" rotulo="Editar" onClick=${() => setEditando(l)} /><${BotaoIcone} nome="trash" rotulo="Apagar" onClick=${() => apagarAnotacao(d, l)} />`}</span></li>`)}<//></article>`)}
        ${!qtd && (futuro ? html`<${Vazio} arte="relogio" titulo="Nada marcado" acao="">Quando um pagamento estiver combinado para este dia, ele aparece aqui.<//>`
          : html`<${Vazio} arte="calendario" titulo="Você não anotou nada aqui" acao=${html`<${Botao} icone="plus" onClick=${() => ir(`lancar?dia=${dia}`)}>Anotar neste dia<//>`}>Atendeu e esqueceu de registrar? Ainda dá tempo.<//>`)}
      </section>`}
      ${dinheiro.length > 0 && html`<section class="folha bloco dia-dinheiro" aria-labelledby="dinheiro-do-dia"><h2 id="dinheiro-do-dia">Dinheiro deste dia</h2>
        <ul>${dinheiro.map((x) => { const [icone, parte, frase] = comoMostrar(x), r = x.repasse; return html`<li key=${x.tipo + r.chave}><a href=${`#/conferir/${r.chave}`} class=${`p-${parte}`}>
          <${Icone} nome=${icone} tam=${24} /><span><strong>${frase}</strong><small>${d.nomes.unidade(r.unidadeId)}, ${juntar(r.juntos.map((y) => d.nomes.convenio(y.convenioId)))}</small><small>Atendimentos de ${mesLongo(r.competencia)}</small></span><b>${real(x.valor)}</b></a></li>`; })}</ul></section>`}
    </div>
    ${editando && html`<${Editar} l=${editando} d=${d} aoFechar=${() => setEditando(null)} />`}
  </div>`;
}
