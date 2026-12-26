// Início: quanto falta chegar, o que dá para fazer e o que não pode passar.
import { useState } from '../../vendor/hooks.js';
import { Botao, html, Icone, ir, Seletor, Valor } from '../ui.js';
import { Ajudante, Desenho, Frasco } from '../desenhos.js';
import { DIAS_DE_AVISO, MEIOS } from '../planos.js';
import { agrupar, chaveDoDeposito, competenciaDe, contar, dataCurta, diasEntre, doLugar, faltaChegar, mesesAte, ORDEM_PARTES, PARTES, real, realCurto, somarComAbertos } from '../dominio.js';
import { definir, usarDados, usarLoja } from '../loja.js';
import { PAGO_PELA_UNIDADE, PARTICULAR } from '../regras.js';
import { situacao } from './assinatura.js';

const PERIODOS = [[1, 'Este mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];

/** Cada situação do dinheiro tem um lugar onde se resolve. */
export const rotaDaParte = (parte) => ({ recebido: 'repasses?aba=conferidos', aReceber: 'repasses?aba=chegando', atrasado: 'repasses', faltando: 'faltando', perdido: 'faltando?aba=fechados' })[parte];

const saudacao = (h = new Date().getHours()) => (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite');
/** "Dra. Marina" e não o nome completo. */
export const chamar = (nome) => nome.split(' ').slice(0, /^dra?\.?$/i.test(nome.split(' ')[0]) ? 2 : 1).join(' ');

export function Inicio() {
  const d = usarDados();
  const { filtros } = usarLoja();
  const [aceso, setAceso] = useState(null); // a camada do frasco que a pessoa está apontando na lista
  if (!d.lancamentos.length) return html`<${PrimeirosPassos} d=${d} />`;

  const meses = mesesAte(competenciaDe(d.hoje), filtros.meses);
  const s = somarComAbertos(d.repassesCalculados, { de: meses[0], ate: meses.at(-1) });
  const falta = faltaChegar(s);
  const camadas = ORDEM_PARTES.filter((p) => s[p] > 0).reverse(); // mesma ordem do frasco, de cima para baixo
  const letras = Math.max(...camadas.map((p) => realCurto(s[p]).length));
  const conferir = new Set(d.repassesCalculados.filter((r) => r.situacao === 'atrasado' && !r.cobrado).map(chaveDoDeposito)).size;
  const cobrar = d.pagamentos.filter((r) => r.situacao === 'faltando' && !r.cobrado).length;
  const anotouHoje = d.lancamentos.filter((l) => l.data === d.hoje).reduce((t, l) => t + l.qtd, 0);

  return html`<div class="inicio">
    <h1>${saudacao()}, ${chamar(d.usuario.nome)}</h1>
    <div class="topo">
      <section class="cofre" aria-label="Seu dinheiro">
        <header><h2>${falta ? 'Ainda falta chegar' : 'Está tudo na sua conta'}</h2>
          <${Seletor} rotulo="Período" valor=${filtros.meses} aoMudar=${(v) => definir({ filtros: { ...filtros, meses: Number(v), mes: null } })}>${PERIODOS.map(([n, t]) => html`<option key=${n} value=${n}>${t}</option>`)}<//></header>
        <p class="numero"><${Valor} centavos=${falta || s.recebido} formato=${realCurto} lembrar=${`${d.usuario.id} início`} /></p>
        ${camadas.length > 0 ? html`<div class="cofre-corpo"><${Frasco} partes=${s} altura=${212} aceso=${aceso} lembrar=${`${d.usuario.id} início`} />
          <ul>${camadas.map((p) => html`<li key=${p}><button type="button" onClick=${() => ir(rotaDaParte(p))} onPointerEnter=${(e) => e.pointerType === 'mouse' && setAceso(p)} onPointerLeave=${() => setAceso(null)}><i class=${`quadro p-${p}`} /><span>${PARTES[p].nome}<strong><${Valor} centavos=${s[p]} formato=${realCurto} letras=${letras} lembrar=${`${d.usuario.id} ${p}`} /></strong></span><${Icone} nome="caret-right" tam=${16} /></button></li>`)}</ul></div>`
          : html`<p>Nada anotado neste período.</p>`}
      </section>

      <section class="acoes-grandes" aria-labelledby="fazer-o-que">
        <h2 id="fazer-o-que">O que você quer fazer?</h2>
        <${Acao} rota="lancar" desenho="atendi" titulo="Atendi" texto=${anotouHoje ? `Hoje você já anotou ${anotouHoje}. Anotar mais` : 'Anotar as consultas e exames de hoje'} destaque />
        <${Acao} rota="repasses" desenho="recebi" titulo="Recebi" texto="Conferir se o pagamento veio certo" n=${conferir} />
        <${Acao} rota="faltando" desenho="faltou" titulo="Faltou" texto="Cobrar o que não pagaram" n=${cobrar} />
        ${d.acesso.tem('assistente') && html`<a class="conte" href="#/assistente"><${Ajudante} /><span><strong>Prefere falar ou escrever?</strong><small>Conte o seu dia e eu anoto para você.</small></span><${Icone} nome="caret-right" tam=${18} /></a>`}
      </section>
    </div>
    <${NaoDeixePassar} d=${d} />
    <a class="botao secundario largo ver-numeros" href="#/numeros"><${Icone} nome="chart-bar" /><span>Ver meus números em gráficos</span></a>
  </div>`;
}

const Acao = ({ rota, desenho, titulo, texto, n, destaque }) => html`<a class=${`acao ${destaque ? 'destaque' : ''}`} href=${`#/${rota}`}>
  <${Desenho} nome=${desenho} /><span><strong>${titulo}</strong><small>${texto}</small></span>${n > 0 ? html`<b aria-label=${`${n} esperando você`}>${n}</b>` : html`<${Icone} nome="caret-right" tam=${18} />`}</a>`;

/* ---------- o que precisa de atenção ---------- */

/** Avisa antes de a pessoa ficar sem anotar. Com tudo já parado, quem avisa é a faixa do topo, em todas as telas. */
function daAssinatura(d) {
  const v = d.acesso, [titulo, texto] = situacao(d);
  const recado = (titulo, texto, parte = 'aReceber', acao = 'Pagar') => ({ parte, ordem: -1, rota: 'assinatura', titulo, texto, acao });
  if (v.fase === 'teste') return diasEntre(d.hoje, v.fim) < 3 ? recado(titulo, texto, 'aReceber', 'Ver planos') : null;
  if (!['marcada', 'ativa', 'atrasada'].includes(v.fase)) return null;
  if (v.aberto?.situacao === 'recusado') return recado('O cartão da assinatura foi recusado', 'Abra a cobrança para tentar de novo ou usar outro.', 'atrasado');
  if (v.vence < d.hoje) return recado('O pagamento da assinatura não caiu', texto, 'atrasado');
  const dias = diasEntre(d.hoje, v.vence), quando = dias > 1 ? `em ${dias} dias` : dias ? 'amanhã' : 'hoje';
  if (v.fase === 'marcada') return dias < 3 ? recado(`O primeiro pagamento é até ${dataCurta(v.vence)}`, 'Pague para continuar anotando depois do teste.') : null;
  if (!v.pagarAMao || dias > DIAS_DE_AVISO) return null;
  return v.faltaCartao ? recado('Falta colocar o cartão da assinatura', `A cobrança de ${real(v.aberto.valor)} vence ${quando}.`)
    : recado(`A assinatura vence ${quando}`, `São ${real(v.aberto.valor)}, no ${MEIOS[v.aberto.meio].curto}.`);
}

const ATRASOU = 100; // o que veio a menos tem prazo para cobrar e vem antes
function NaoDeixePassar({ d }) {
  const itens = [daAssinatura(d)].filter(Boolean);
  for (const g of agrupar(d.pagamentos.filter((r) => r.situacao === 'faltando' && !r.cobrado), (r) => r.unidadeId)) {
    const limites = g.lista.map((r) => r.limiteContestacao).filter((x) => x && x >= d.hoje).sort();
    const dias = limites.length ? diasEntre(d.hoje, limites[0]) : null, ja = g.lista.reduce((s, r) => s + r.jaCobrei, 0);
    const prazo = dias == null ? '' : dias === 0 ? 'Hoje é o último dia para cobrar.' : `Você tem ${contar(dias, 'dia', 'dias')} para cobrar.`;
    itens.push({ parte: 'faltando', ordem: Math.min(dias ?? ATRASOU, ATRASOU - 1), valor: g.faltando, titulo: `${d.nomes.unidade(g.chave)} pagou ${real(g.faltando)} a menos`, texto: ja ? `Você só cobrou ${real(ja)} até agora. ${prazo}`.trim() : prazo || 'Você ainda não cobrou.', rota: 'faltando', acao: 'Cobrar' });
  }
  for (const g of agrupar(d.repassesCalculados.filter((r) => r.situacao === 'atrasado' && !r.cobrado), (r) => r.unidadeId)) {
    const era = g.lista.map((r) => r.vencimento).sort()[0];
    itens.push({ parte: 'atrasado', ordem: ATRASOU, valor: g.atrasado, titulo: `${real(g.atrasado)} ${doLugar(d.nomes.unidade(g.chave))} já deveriam ter caído`, texto: `O prazo mais antigo era ${dataCurta(era)}. Caiu na sua conta?`, rota: `repasses?unidade=${g.chave}`, acao: 'Conferir' });
  }
  const cobrei = d.pagamentos.filter((r) => r.cobrado).reduce((s, r) => s + r.jaCobrei, 0); // os mesmos da aba Já cobrei
  if (cobrei) itens.push({ parte: 'aReceber', ordem: 200, titulo: `Você já cobrou ${real(cobrei)}, e ainda não caiu`, texto: 'Quando pagarem, é só me contar.', rota: 'faltando?aba=cobrados', acao: 'Acompanhar' });
  if (!itens.length) return html`<p class="calmo tudo-em-dia"><${Icone} nome="check-circle" />Tudo em dia. Nada atrasado e nada para cobrar.</p>`;
  // Cabem três. Com a mesma pressa, o maior valor vem antes, e o que atrasou não some atrás de três lugares que pagaram a menos.
  itens.sort((a, b) => a.ordem - b.ordem || b.valor - a.valor);
  const atraso = itens.findIndex((i) => i.ordem === ATRASOU);
  if (atraso > 2) itens.splice(2, 0, ...itens.splice(atraso, 1));
  return html`<section class="fazer" aria-labelledby="nao-deixe"><h2 id="nao-deixe">Não deixe passar</h2>
    <ul>${itens.slice(0, 3).map((i) => html`<li key=${i.titulo}><${Tarefa} ...${i} /></li>`)}</ul></section>`;
}
const Tarefa = ({ parte, rota, titulo, texto, acao }) => html`<a href=${`#/${rota}`} class=${`tarefa p-${parte}`}>
  <${Icone} nome=${parte === 'faltando' ? 'warning-circle' : 'clock'} tam=${28} /><span><strong>${titulo}</strong><small>${texto}</small></span><b>${acao}</b></a>`;

/* ---------- começo de conta ---------- */

function PrimeirosPassos({ d }) {
  const passos = [
    [d.convenios.some((c) => c.ativo && ![PARTICULAR, PAGO_PELA_UNIDADE].includes(c.id)), 'Ligue os convênios que você atende', 'A lista já vem pronta. Só faz particular ou plantão? Pode pular.', 'convenios', 'Escolher convênios'],
    [d.unidades.length > 0, 'Cadastre onde você atende', 'Hospital, clínica ou consultório, com as cidades de cada um.', 'unidades?nova=1', 'Cadastrar unidade'],
    [d.valores.length > 0, 'Diga quanto recebe por atendimento', 'Pode pular: eu pergunto o valor quando você anotar.', 'convenios', 'Informar valores'],
    [false, 'Anote o primeiro dia de atendimento', 'Leva menos de um minuto.', 'lancar', 'Anotar'],
  ];
  const vez = passos.findIndex(([feito], i) => !feito && ([1, 3].includes(i) || !d.unidades.length)), assinatura = daAssinatura(d); // os outros dois ele pode pular
  return html`<div class="comeco">
    <div class="comeco-ola"><${Ajudante} altura=${104} cheio=${0.12 + passos.filter(([feito]) => feito).length * 0.22} /><div><h1>${saudacao()}, ${chamar(d.usuario.nome)}</h1><p>Faltam poucos passos para começar. Vou com você.</p></div></div>
    ${assinatura && html`<div class="fazer"><${Tarefa} ...${assinatura} /></div>`}
    <ol class="folha recorte passos">${passos.map(([feito, titulo, texto, rota, botao], i) => html`<li key=${i} class=${feito ? 'feito' : i === vez ? 'vez' : ''}>
      <span class="passo-sinal">${feito ? html`<${Icone} nome="check" />` : i + 1}</span>
      <div><h2>${titulo}</h2><p>${texto}</p></div>
      <${Botao} estilo=${i === vez ? 'principal' : 'secundario'} onClick=${() => ir(rota)}>${feito ? 'Rever' : botao}<//></li>`)}</ol>
  </div>`;
}
