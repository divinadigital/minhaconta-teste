// Início: quanto falta chegar, o que dá para fazer e o que não pode passar.
import { Botao, html, Icone, ir, Seletor } from '../ui.js';
import { Ajudante, Desenho, Frasco } from '../desenhos.js';
import { agrupar, competenciaDe, contar, dataCurta, diasEntre, filtrar, mesesAte, ORDEM_PARTES, PARTES, real, realCurto, somarPartes } from '../dominio.js';
import { definir, usarDados, usarLoja } from '../loja.js';

const PERIODOS = [[1, 'Este mês'], [3, '3 meses'], [6, '6 meses'], [12, '12 meses']];

/** Cada situação do dinheiro tem um lugar onde se resolve. */
export const rotaDaParte = (parte) => ({ recebido: 'repasses?aba=conferidos', aReceber: 'repasses?aba=chegando', atrasado: 'repasses', faltando: 'faltando', perdido: 'faltando?aba=fechados' })[parte];

const saudacao = (h = new Date().getHours()) => (h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite');
/** "Dra. Marina" e não o nome completo. */
export const chamar = (nome) => nome.split(' ').slice(0, /^dra?\.?$/i.test(nome.split(' ')[0]) ? 2 : 1).join(' ');

export function Inicio() {
  const d = usarDados();
  const { filtros } = usarLoja();
  if (!d.lancamentos.length) return html`<${PrimeirosPassos} d=${d} />`;

  const meses = mesesAte(competenciaDe(d.hoje), filtros.meses);
  const s = somarPartes(filtrar(d.repassesCalculados, { de: meses[0], ate: meses.at(-1) }));
  const falta = s.aReceber + s.atrasado + s.faltando;
  const camadas = ORDEM_PARTES.filter((p) => s[p] > 0).reverse(); // mesma ordem do frasco, de cima para baixo
  const conferir = new Set(d.repassesCalculados.filter((r) => r.situacao === 'atrasado' && !r.cobrado).map((r) => `${r.localId}|${r.competencia}`)).size;
  const cobrar = d.repassesCalculados.filter((r) => r.situacao === 'faltando' && !r.cobrado).length;
  const anotouHoje = d.lancamentos.filter((l) => l.data === d.hoje).reduce((t, l) => t + l.qtd, 0);

  return html`<div class="inicio">
    <h1>${saudacao()}, ${chamar(d.usuario.nome)}</h1>
    <div class="topo">
      <section class="cofre" aria-label="Seu dinheiro">
        <header><h2>${falta ? 'Ainda falta chegar' : 'Está tudo na sua conta'}</h2>
          <${Seletor} rotulo="Período" valor=${filtros.meses} aoMudar=${(v) => definir({ filtros: { ...filtros, meses: Number(v), mes: null } })}>${PERIODOS.map(([n, t]) => html`<option key=${n} value=${n}>${t}</option>`)}<//></header>
        <p class="numero">${realCurto(falta || s.recebido)}</p>
        ${s.previsto > 0 ? html`<div class="cofre-corpo"><${Frasco} partes=${s} altura=${212} />
          <ul>${camadas.map((p) => html`<li key=${p}><button type="button" onClick=${() => ir(rotaDaParte(p))}><i class=${`quadro p-${p}`} /><span>${PARTES[p].nome}<strong>${realCurto(s[p])}</strong></span><${Icone} nome="caret-right" tam=${16} /></button></li>`)}</ul></div>`
          : html`<p>Nada anotado neste período.</p>`}
      </section>

      <section class="acoes-grandes" aria-labelledby="fazer-o-que">
        <h2 id="fazer-o-que">O que você quer fazer?</h2>
        <${Acao} rota="lancar" desenho="atendi" titulo="Atendi" texto=${anotouHoje ? `Hoje você já anotou ${anotouHoje}. Anotar mais` : 'Anotar as consultas e exames de hoje'} destaque />
        <${Acao} rota="repasses" desenho="recebi" titulo="Recebi" texto="Conferir se o pagamento veio certo" n=${conferir} />
        <${Acao} rota="faltando" desenho="faltou" titulo="Faltou" texto="Cobrar o que não pagaram" n=${cobrar} />
        <a class="conte" href="#/assistente"><${Ajudante} /><span><strong>Prefere falar ou escrever?</strong><small>Conte o seu dia e eu anoto para você.</small></span><${Icone} nome="caret-right" tam=${18} /></a>
      </section>
    </div>
    <${NaoDeixePassar} d=${d} />
    <a class="botao secundario largo ver-numeros" href="#/numeros"><${Icone} nome="chart-bar" /><span>Ver meus números em gráficos</span></a>
  </div>`;
}

const Acao = ({ rota, desenho, titulo, texto, n, destaque }) => html`<a class=${`acao ${destaque ? 'destaque' : ''}`} href=${`#/${rota}`}>
  <${Desenho} nome=${desenho} /><span><strong>${titulo}</strong><small>${texto}</small></span>${n > 0 ? html`<b aria-label=${`${n} esperando você`}>${n}</b>` : html`<${Icone} nome="caret-right" tam=${18} />`}</a>`;

/* ---------- o que precisa de atenção ---------- */

function NaoDeixePassar({ d }) {
  const itens = [];
  for (const g of agrupar(d.repassesCalculados.filter((r) => r.situacao === 'faltando' && !r.cobrado), (r) => r.unidadeId)) {
    const limites = g.lista.map((r) => r.limiteContestacao).filter((x) => x && x >= d.hoje).sort();
    const dias = limites.length ? diasEntre(d.hoje, limites[0]) : null;
    itens.push({ parte: 'faltando', ordem: dias ?? 99, titulo: `${d.nomes.unidade(g.chave)} pagou ${real(g.faltando)} a menos`, texto: dias == null ? 'Você ainda não cobrou.' : dias === 0 ? 'Hoje é o último dia para cobrar.' : `Você tem ${contar(dias, 'dia', 'dias')} para cobrar.`, rota: 'faltando', acao: 'Cobrar' });
  }
  for (const g of agrupar(d.repassesCalculados.filter((r) => r.situacao === 'atrasado' && !r.cobrado), (r) => r.unidadeId)) {
    const era = g.lista.map((r) => r.vencimento).sort()[0];
    itens.push({ parte: 'atrasado', ordem: 100, titulo: `${real(g.atrasado)} de ${d.nomes.unidade(g.chave)} já deveriam ter caído`, texto: `O prazo mais antigo era ${dataCurta(era)}. Caiu na sua conta?`, rota: `repasses?unidade=${g.chave}`, acao: 'Conferir' });
  }
  if (!itens.length) return html`<p class="calmo tudo-em-dia"><${Icone} nome="check-circle" />Tudo em dia. Nada atrasado e nada para cobrar.</p>`;
  return html`<section class="fazer" aria-labelledby="nao-deixe"><h2 id="nao-deixe">Não deixe passar</h2>
    <ul>${itens.sort((a, b) => a.ordem - b.ordem).slice(0, 3).map((i) => html`<li key=${i.titulo}><a href=${`#/${i.rota}`} class=${`tarefa p-${i.parte}`}>
      <${Icone} nome=${i.parte === 'faltando' ? 'warning-circle' : 'clock'} tam=${28} /><span><strong>${i.titulo}</strong><small>${i.texto}</small></span><b>${i.acao}</b></a></li>`)}</ul></section>`;
}

/* ---------- começo de conta ---------- */

function PrimeirosPassos({ d }) {
  const passos = [
    [d.convenios.some((c) => c.ativo && c.id !== 'cat-particular'), 'Ligue os convênios que você atende', 'A lista já vem pronta. Falta algum? Você cadastra na hora.', 'convenios', 'Escolher convênios'],
    [d.unidades.length > 0, 'Cadastre onde você atende', 'Hospital, clínica ou consultório, com as cidades de cada um.', 'unidades?nova=1', 'Cadastrar unidade'],
    [d.valores.length > 0, 'Diga quanto recebe por atendimento', 'Pode pular: eu pergunto o valor quando você anotar.', d.unidades[0] ? `unidades/${d.unidades[0].id}` : 'unidades', 'Informar valores'],
    [false, 'Anote o primeiro dia de atendimento', 'Leva menos de um minuto.', 'lancar', 'Anotar'],
  ];
  const vez = passos.findIndex(([feito], i) => !feito && (i !== 2 || d.unidades.length === 0));
  return html`<div class="comeco">
    <div class="comeco-ola"><${Ajudante} altura=${84} /><div><h1>${saudacao()}, ${chamar(d.usuario.nome)}</h1><p>Faltam poucos passos para começar. Vou com você.</p></div></div>
    <ol class="folha recorte passos">${passos.map(([feito, titulo, texto, rota, botao], i) => html`<li key=${rota} class=${feito ? 'feito' : i === vez ? 'vez' : ''}>
      <span class="passo-sinal">${feito ? html`<${Icone} nome="check" />` : i + 1}</span>
      <div><h2>${titulo}</h2><p>${texto}</p></div>
      <${Botao} estilo=${i === vez ? 'principal' : 'secundario'} onClick=${() => ir(rota)}>${feito ? 'Rever' : botao}<//></li>`)}</ol>
  </div>`;
}
