// Assinatura: como está, escolher o plano, pagar, indicar um colega e cancelar. Tudo aqui dentro, sem falar com ninguém.
import { useEffect, useRef, useState } from '../../vendor/hooks.js';
import { Arte, baixar, Bolao, Botao, Cabeca, Campo, ErroForm, html, Icone, Janela, Segmentos, usarFormulario, usarRota } from '../ui.js';
import { Cartela } from '../desenhos.js';
import { cancelar, condicoes, diasDaCartela, mesmoDia, prever, sobrou, verAssinatura } from '../assinatura.js';
import { DIAS_DE_TESTE, DIAS_PARA_DESISTIR, MEIOS, MESES_ENTRE_DEVOLUCOES, MESES_POR_INDICACAO, plano, planoCom, PLANOS } from '../planos.js';
import { contar, dataLonga, diaPorExtenso, diasEntre, real, realEnxuto, somarDias, somarPartes } from '../dominio.js';
import { avisar, gravar, memoria, tentar, usarDados, usarSobre } from '../loja.js';
import { calmo, festejar, usarLado } from '../movimento.js';
import { TESTE } from '../servidor.js';

const ICONE_MEIO = { cartao: 'credit-card', pix: 'pix-logo', boleto: 'barcode' };
/** "2 de janeiro", que não se parte em duas linhas. O ano só aparece quando faz falta. */
const dia = (iso, hoje) => diaPorExtenso(iso, Math.abs(diasEntre(hoje, iso)) < 180 ? iso : hoje).split(', ')[1].replace(/^(\d+) de /, '$1\u00a0de\u00a0');

/** O que dizer sobre a assinatura, em uma frase curta e uma explicação. */
export function situacao({ acesso: v, assinatura: a, hoje }) {
  const nome = plano(v.plano)?.nome, ate = v.usaAte && dia(v.usaAte, hoje), quando = v.vence && dia(v.vence, hoje);
  const faltam = v.fim >= hoje ? diasEntre(hoje, v.fim) + 1 : 0;
  const guardado = 'O que você anotou está guardado, e dá para ver e baixar.';
  switch (v.fase) {
    case 'livre': return ['Por enquanto é grátis', `Use tudo à vontade. Quando a cobrança começar, você ganha ${DIAS_DE_TESTE} dias para decidir.`];
    case 'teste': return [faltam === 1 ? 'Hoje é o último dia do teste' : `Faltam ${faltam} dias de teste`, `Use tudo até ${ate}. Se você não escolher um plano, nada é cobrado.`];
    case 'marcada': return [`Você escolheu o ${nome}`, `O teste continua até ${dia(v.fim, hoje)}. Pague agora ou até ${quando}: o mês só começa a contar nesse dia.`];
    case 'ativa': return v.faltaCartao ? ['Falta colocar o cartão', `Pago até ${dia(v.fim, hoje)}. Abra a cobrança e pague com o cartão até ${quando}. Depois disso, o mês renova sozinho.`]
      : [`${nome}, em dia`, `Pago até ${dia(v.fim, hoje)}. A próxima cobrança é de ${real(v.proxima.valor)}, em ${quando}.`];
    case 'atrasada': return v.vence !== hoje ? ['O pagamento ainda não caiu', `${v.faltaCartao ? 'Abra a cobrança e pague com o cartão. ' : ''}Você usa tudo até ${ate}. Depois disso, só para de anotar.`]
      : v.pagarAMao ? ['O pagamento vence hoje', `Pague ${real(v.aberto.valor)} hoje para continuar em dia. Se atrasar, você ainda usa tudo até ${ate}.`]
        : ['A cobrança sai hoje no cartão', `São ${real(v.proxima.valor)}. Você não precisa fazer nada.`];
    case 'terminando': return ['Assinatura cancelada', a.devolucao && !a.devolucao.feita ? 'O acesso pago termina quando o dinheiro voltar. Depois, você continua vendo e baixando o que anotou.'
      : `Você usa tudo até ${ate}. Depois não há mais cobrança, e você continua vendo e baixando o que anotou.`];
    default: return a.desde && !a.cancelada ? ['Falta o pagamento', `${guardado} Para voltar a anotar, é só pagar a cobrança.`]
      : [a.desde ? 'Sua assinatura terminou' : 'Seu teste acabou', `${guardado} Para voltar a anotar, escolha um plano.`];
  }
}
/** A troca de plano que está marcada. O plano menor entra no dia em que o mês dele começa; o maior, quando é pago. */
function trocaMarcada({ acesso: v, hoje }) {
  if (!v.proximo) return '';
  const novo = plano(v.proximo), quando = v.trocaEm ?? v.vence;
  if (novo.centavos < plano(v.plano).centavos && quando > hoje) return `Em ${dia(quando, hoje)} você passa para o ${novo.nome}.`;
  return `Quando ${v.fase === 'ativa' ? 'a próxima cobrança for paga' : 'o pagamento cair'}, você passa para o ${novo.nome}.`;
}
/** A mesma coisa em poucas palavras, para a lista de Mais e para Minha conta. */
export const resumoCurto = (d) => (d.acesso.fase === 'livre' ? 'Grátis por enquanto' : situacao(d)[0]);

export function Assinatura() {
  const d = usarDados(), sobre = usarSobre();
  const { busca } = usarRota();
  const { acesso: v, assinatura: a, hoje } = d;
  const [titulo, texto] = situacao(d), dias = diasDaCartela(a, hoje);
  const pedido = plano(busca.plano)?.id;
  const [trocando, setTrocando] = useState(Boolean(pedido));
  const [assinando, setAssinando] = useState(null); // o plano que a janela está mostrando
  const [saindo, setSaindo] = useState(false);
  const meu = v.proxima && plano(v.proxima.plano); // o que vale na próxima cobrança
  const subir = () => scrollTo({ top: 0, behavior: calmo() ? 'auto' : 'smooth' });
  const recusado = v.aberto?.situacao === 'recusado';
  // Com o mês em dia, só perto do vencimento. No dia, quem renova no cartão não precisa fazer nada.
  const precisaPagar = v.fase === 'ativa' ? v.lembrar || v.faltaCartao || recusado : v.pagarAMao || v.vence < hoje;
  const achou = somarPartes(d.repassesCalculados);

  return html`<div><${Cabeca} titulo="Assinatura" voltar=${['cadastros', 'Mais']} />
    <div class="assinatura">
      <div>
        <section class=${`assinatura-estado f-${v.fase}`}>
          <div><h2>${titulo}</h2><p>${texto}</p>
            ${v.proximo && html`<p>${trocaMarcada(d)}</p>`}
            ${recusado && html`<p><strong>O cartão foi recusado.</strong> Abra a cobrança para tentar de novo ou usar outro.</p>`}</div>
          ${dias.length ? html`<${Cartela} key=${dias[0]} dias=${dias} hoje=${hoje} class=${v.fase === 'atrasada' ? 'urgente' : ''} />` : html`<${Arte} nome="presente" tam=${112} />`}
          ${precisaPagar && html`<${Pagar} d=${d} />`}
        </section>
        ${achou.faltouNoInicio > 0 && html`<a class="folha assinatura-achou" href="#/faltando"><${Icone} nome="hand-coins" tam=${30} /><span>Até hoje eu encontrei <strong>${real(achou.faltouNoInicio)}</strong> a menos nos seus pagamentos.${achou.recuperado > 0 && html` Você já recuperou <strong>${real(achou.recuperado)}</strong>.`}</span></a>`}
        <${DeVolta} d=${d} sobre=${sobre} aoPedir=${() => setSaindo(true)} />
        <${Recados} d=${d} />
        ${a.pagamentos.length > 0 && html`<${Cobrancas} d=${d} sobre=${sobre} />`}
      </div>
      <div>
        ${meu && !trocando ? html`<section class="folha bloco plano-meu"><h2>Seu plano</h2><p class="preco"><strong>${plano(v.plano).nome}</strong> ${v.proximo && `Depois, ${meu.nome}, `}${real(v.proxima.valor)} por mês</p>
            <p class="calmo"><${Icone} nome=${ICONE_MEIO[a.meio]} />${MEIOS[a.meio].nome}. ${MEIOS[a.meio].ajuda}</p>
            <div class="pe-form"><${Botao} estilo="secundario" onClick=${() => setTrocando(true)}>Trocar de plano ou de pagamento<//><${Botao} estilo="fantasma" icone="download-simple" onClick=${() => guardarResumo(d, sobre)}>Baixar o resumo<//></div></section>`
          : html`<${Planos} d=${d} inicial=${pedido ?? meu?.id ?? v.plano ?? plano(memoria.ler('mc.plano', ''))?.id ?? 'completo'} aoEscolher=${setAssinando} />`}
        ${a.cobranca !== 'desligada' && html`<${Indique} d=${d} />`}
        ${meu && html`<${Botao} estilo="fantasma" class="largo" onClick=${() => setSaindo(true)}>Cancelar assinatura<//>`}
      </div>
    </div>
    ${assinando && html`<${Assinar} d=${d} sobre=${sobre} id=${assinando} aoFechar=${() => setAssinando(null)} aoTrocar=${() => { setAssinando(null); setTrocando(false); subir(); }} />`}
    ${saindo && html`<${Cancelar} d=${d} sobre=${sobre} aoFechar=${() => setSaindo(false)} aoSair=${() => { setSaindo(false); setTrocando(false); subir(); }} />`}
  </div>`;
}

/* ---------- escolher ---------- */

/** Como a assinatura ficaria se a pessoa confirmasse, pelas mesmas regras do servidor. O que ela lê aqui é o que vai valer. */
function conferir(d, pedido) {
  try { return { previsto: prever(d.assinatura, pedido, d.hoje, d.unidades.filter((u) => u.ativo).length) }; } catch (e) { return { motivo: e.message }; }
}
/** O que acontece ao confirmar o plano "id", em uma ou duas frases. */
function oQueMuda({ acesso: v, hoje }, previsto, id) {
  const p = plano(id), nome = (x) => plano(x).nome, { contaDe, porEscrito } = previsto.combinado;
  const outraVez = previsto.subiuSemPagar && previsto.subiuSemPagar !== id ? ` Se quiser o ${nome(previsto.subiuSemPagar)} outra vez, ele só começa depois da próxima cobrança paga.` : '';
  const cartao = v.proxima && previsto.faltaCartao && !v.faltaCartao ? ' Depois de confirmar, abra a cobrança e pague com o cartão: aí o mês renova sozinho.' : '';
  if (previsto.proximo === id && p.centavos > plano(previsto.plano).centavos) return `Você já usou o ${p.nome} uma vez e saiu antes de pagar por ele. Desta vez, o ${p.nome} começa quando a próxima cobrança for paga.${cartao}`;
  if (previsto.proximo === id && id !== v.proxima?.plano) return `Você continua no ${nome(previsto.plano)} até ${dia(somarDias(previsto.trocaEm ?? previsto.vence, -1), hoje)}. Depois passa para o ${p.nome}.${p.unidades ? ` A partir de agora, só dá para ter ${p.unidades} lugares ligados.` : ''}${outraVez}${cartao}`;
  if (!v.proxima) {
    if (previsto.fase === 'ativa') return `Nada é cobrado agora: o mês está pago até ${dia(previsto.fim, hoje)}.`;
    if (contaDe) return `O mês conta de ${dia(contaDe, hoje)}, para incluir os dias que você usou depois do vencimento, e vai até ${dia(somarDias(mesmoDia(contaDe, 1, previsto.combinado.dia), -1), hoje)}.`;
    if (v.fim >= hoje) return `Você só paga a partir do dia ${dia(previsto.vence, hoje)}. Se cancelar antes, não paga nada.`;
    return `Nos primeiros ${DIAS_PARA_DESISTIR} dias você pode desistir e receber tudo de volta${porEscrito ? ', pelo atendimento' : ''}.`;
  }
  if (id === v.proxima.plano) return cartao.trim();
  if (id === v.plano) return `Você continua no ${p.nome}, e a mudança para o ${nome(v.proximo)} deixa de valer.${cartao}`;
  if (p.centavos > plano(v.plano).centavos) return `Vale na hora. O valor novo entra na cobrança de ${dia(previsto.vence, hoje)}.${cartao}`;
  return `${previsto.fase === 'ativa' ? `Vale na hora, porque o ${p.nome} é o plano que você pagou neste mês.` : `Vale na hora. A cobrança de ${dia(previsto.vence, hoje)} passa para ${real(previsto.proxima.valor)}.`}${outraVez}${cartao}`;
}

function Planos({ d, inicial, aoEscolher }) {
  const { acesso: v, assinatura: a } = d;
  const [id, setId] = useState(inicial);
  const lado = usarLado(PLANOS.findIndex((x) => x.id === id));
  const p = plano(id), meu = v.proxima?.plano === id, livre = v.fase === 'livre', escolhido = livre && a.plano === id;
  const ligados = d.unidades.filter((u) => u.ativo).length, demais = !livre && !meu && p.unidades != null && ligados > p.unidades;
  const { previsto, motivo } = livre || p.fechado || meu || demais ? {} : conferir(d, { plano: id, meio: a.meio ?? 'cartao' });
  const recado = livre ? 'Nada é cobrado. É só para eu saber qual serve para você.' : previsto && oQueMuda(d, previsto, id);
  return html`<section class="planos" aria-labelledby="planos"><h2 id="planos">${livre ? 'Conheça os planos' : v.proxima ? 'Trocar de plano' : 'Escolha o seu plano'}</h2>
    <${Segmentos} rotulo="Planos" valor=${id} aoMudar=${setId} opcoes=${PLANOS.map((x) => [x.id, x.nome])} />
    <div class=${`folha recorte plano ${lado}`} key=${id}>
      <header><h3>${p.nome}</h3>${p.melhor && html`<span class="etiqueta p-recebido">Melhor custo-benefício</span>`}<p>${p.para}</p></header>
      <p class="preco"><strong>${realEnxuto(p.centavos)}</strong> por mês</p>
      <ul class="inclui">${p.itens.map((t) => html`<li key=${t}><${Icone} nome="check" />${t}</li>`)}</ul>
      ${p.emBreve && html`<h4>Ainda não está pronto, mas vem aí</h4><ul class="inclui depois">${p.emBreve.map((t) => html`<li key=${t}><${Icone} nome="clock" />${t}</li>`)}</ul>`}
      ${p.fechado ? html`<p class="calmo">Este plano ainda não abriu. Quando abrir, ele aparece aqui.</p>`
        : escolhido ? html`<p class="calmo"><${Icone} nome="check-circle" />É este que você deixou escolhido.</p>`
        : meu ? html`<p class="calmo"><${Icone} nome="check-circle" />É este que vale na próxima cobrança.</p><${Botao} estilo="secundario" class="largo" onClick=${() => aoEscolher(id)}>Mudar a forma de pagamento<//>`
        : demais ? html`<p class="aviso-fixo">Você tem ${ligados} lugares ligados, e este plano vai até ${p.unidades}. Para escolher este, desligue os outros.</p><a class="botao secundario largo" href="#/unidades"><span>Ver meus lugares</span></a>`
        : motivo ? html`<p class="aviso-fixo">${motivo}</p>`
        : html`<${Botao} class="largo" onClick=${() => (livre ? preferir(id) : aoEscolher(id))}>${livre ? `Prefiro o ${p.nome}` : v.proxima ? `Mudar para o ${p.nome}` : `Assinar o ${p.nome}`}<//><p class="miudo">${recado}</p>`}
    </div></section>`;
}
const preferir = (id) => tentar(async () => { await gravar('POST', 'assinatura', { plano: id }); avisar('Anotado. Nada é cobrado por enquanto.'); });

/** Confirmar o plano: mostra tudo o que está sendo contratado antes do último toque. */
function Assinar({ d, sobre, id, aoFechar, aoTrocar }) {
  const { assinatura: a, acesso: v, hoje } = d, p = plano(id);
  const [troca] = useState(Boolean(v.proxima)), [pronto, setPronto] = useState(false);
  const pedeDados = a.cobranca === 'ligada' && !a.cadastro;
  const form = usarFormulario({ meio: a.meio ?? 'cartao', nome: d.usuario.nome, documento: '' });
  const { meio } = form.f;
  const conta = useRef({}); // enquanto grava, a tela continua mostrando o que a pessoa confirmou
  if (!form.ocupado && !pronto) conta.current = conferir(d, { plano: id, meio });
  const { previsto, motivo } = conta.current;
  const muda = previsto && (v.proxima || previsto.fase === 'ativa' || previsto.combinado.contaDe) && oQueMuda(d, previsto, id);
  const pagos = a.pagamentos.filter((x) => x.situacao === 'pago').length, [antes] = useState(pagos), caiu = pagos > antes;
  const titulo = useRef();
  useEffect(() => { if (pronto) titulo.current?.focus(); }, [pronto]); // o botão que tinha o foco sumiu da janela
  if (pronto) {
    const qual = v.combinado.troca ? 'próximo' : 'primeiro', paga = !caiu && v.aberto;
    return html`<${Janela} titulo="Assinatura feita" aoFechar=${aoTrocar}><div class="assinou">
      <${Arte} nome="conferir" tam=${96} />
      <h3 ref=${titulo} tabindex="-1">Pronto, você está no ${plano(v.plano).nome}</h3>
      <p role="status">${caiu ? `Pagamento recebido. Pago até ${dia(v.fim, hoje)}.`
        : v.aberto ? v.vence > hoje ? `Nada foi cobrado. O ${qual} pagamento pode ser agora ou até ${dia(v.vence, hoje)}.` : `Falta só o ${qual} pagamento.`
        : v.fase === 'ativa' ? `Nada foi cobrado agora. A próxima cobrança é em ${dia(v.vence, hoje)}.` : 'A primeira cobrança aparece aqui em instantes.'} ${trocaMarcada(d)}</p>
      ${paga ? html`<${Pagar} d=${d} aoPagar=${aoTrocar} />` : html`<${Botao} class="largo" onClick=${aoTrocar}>Continuar<//>`}
      <${Botao} estilo="secundario" class="largo" icone="download-simple" onClick=${() => guardarResumo(d, sobre)}>Baixar o resumo<//>
      ${paga && v.vence > hoje && html`<${Botao} estilo="fantasma" class="largo" onClick=${aoTrocar}>Pagar depois<//>`}</div><//>`;
  }
  return html`<${Janela} titulo=${troca ? 'Mudar a assinatura' : `Assinar o ${p.nome}`} aoFechar=${aoFechar}>
    <form onSubmit=${form.enviar(async (f) => {
      await gravar('POST', 'assinatura', { plano: id, meio, ...(pedeDados && { nome: f.nome, documento: f.documento }) });
      if (!troca) return setPronto(true);
      avisar('Pronto. Sua assinatura mudou.');
      aoTrocar();
    })}>
      <fieldset class="meios"><legend>Como você quer pagar?</legend><div>
        ${Object.entries(MEIOS).map(([k, m]) => html`<label key=${k}><input type="radio" name="meio" value=${k} checked=${meio === k} onChange=${() => form.setF((x) => ({ ...x, meio: k }))} />
          <${Icone} nome=${ICONE_MEIO[k]} tam=${28} /><span><strong>${m.nome}</strong><small>${m.ajuda}</small></span><${Icone} nome="check-circle" tam=${24} /></label>`)}<${Bolao} alvo="label:has(:checked)" /></div></fieldset>
      ${pedeDados && html`<${Campo} rotulo="Nome para a nota"><input required maxlength="120" autocomplete="name" ...${form.campo('nome')} /><//>
        <${Campo} rotulo="CPF ou CNPJ" ajuda="Vai na nota fiscal. Eu passo para a empresa de pagamento e não guardo."><input required maxlength="20" autocomplete="off" ...${form.campo('documento')} /><//>`}
      ${previsto && html`<h3 class="confira">Confira antes de confirmar</h3>${muda && html`<p class="aviso-fixo">${muda}</p>`}<${Condicoes} linhas=${condicoes({ ...previsto.proxima, quando: previsto.vence, meio, ...previsto.combinado })} />`}
      ${a.cobranca === 'ligada' ? html`<p class="miudo">${sobre.empresa && `Quem vende: ${sobre.empresa.replace(/\.$/, '')}. `}O pagamento é na página segura do Asaas. O número do cartão não passa por aqui.${sobre.site && html` Ao confirmar, você aceita os <a href=${`${sobre.site}/termos`} target="_blank" rel="noopener">termos de uso</a>.`}</p>`
        : html`<p class="aviso-fixo">${TESTE ? 'Nesta versão de teste' : 'Na conta de exemplo'} o pagamento é de mentira. Nada será cobrado.</p>`}
      <${ErroForm}>${form.erro || motivo}<//>
      <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado} disabled=${Boolean(motivo)}>${troca ? 'Confirmar a mudança' : 'Confirmar assinatura'}<//>
    </form><//>`;
}
const Condicoes = ({ linhas }) => html`<dl class="condicoes">${linhas.map(([nome, valor]) => html`<div key=${nome}><dt>${nome}</dt><dd>${valor}</dd></div>`)}</dl>`;

/* ---------- pagar ---------- */

function Pagar({ d, aoPagar }) {
  const { aberto } = d.acesso, [ocupado, setOcupado] = useState(false), lugar = useRef();
  if (!aberto) return null;
  if (d.assinatura.cobranca === 'ligada') {
    return aberto.pagar ? html`<a class="botao principal largo" href=${aberto.pagar} target="_blank" rel="noopener noreferrer"><${Icone} nome=${ICONE_MEIO[aberto.meio]} /><span>Pagar ${realEnxuto(aberto.valor)}</span></a>`
      : html`<p class="calmo">A cobrança está sendo preparada. Ela aparece aqui em instantes.</p>`;
  }
  const fingir = async () => {
    setOcupado(true);
    await tentar(async () => { await gravar('POST', 'assinatura/pagar', {}); festejar(lugar.current); avisar('Pagamento de mentira feito. Nada foi cobrado.'); aoPagar?.(); });
    setOcupado(false);
  };
  return html`<span class="pagar" ref=${lugar}><${Botao} class="largo" ocupado=${ocupado} onClick=${fingir}>Fingir o pagamento de ${realEnxuto(aberto.valor)}<//></span>`;
}

function Cobrancas({ d, sobre }) {
  const { assinatura: a, acesso: v } = d, [todas, setTodas] = useState(false);
  const lista = a.pagamentos.filter((p) => !sobrou(a, p)).sort((x, y) => (x.vence < y.vence ? 1 : -1));
  const porPagar = (p) => (p.meio !== 'cartao' || p.vence < d.hoje || (v.faltaCartao && v.fase !== 'ativa') ? 'A pagar' : v.faltaCartao ? 'Falta o cartão' : 'Sai no cartão');
  const depois = (p) => p.situacao === 'aberto' && v.aberto && p.vence > v.aberto.vence; // a cobrança do mês seguinte nasce antes de a deste vencer
  const nome = (p) => (depois(p) ? 'Mês seguinte' : { pago: 'Pago', recusado: 'Cartão recusado', devolvido: 'Devolvido', gratis: 'Grátis' }[p.situacao] ?? porPagar(p));
  const cor = { pago: 'recebido', gratis: 'recebido', recusado: 'faltando', aberto: 'aReceber', devolvido: 'perdido' };
  const recibo = (p) => baixar(`recibo-${p.vence}.txt`, folhaDeTexto(d, sobre, 'Recibo da assinatura MinhaConta', [['Plano', plano(p.plano).nome], ['Valor', real(p.valor)], ['Vencimento', dataLonga(p.vence)], ['Pago em', dataLonga(p.pagoEm)], ['Forma de pagamento', MEIOS[p.meio].nome]]), 'text/plain;charset=utf-8');
  return html`<section class="folha bloco"><h2>Suas cobranças</h2>
    <ul class="cobrancas-lista">${lista.slice(0, todas ? undefined : 4).map((p) => html`<li key=${p.id}>
      <span><strong>${dataLonga(p.vence)}</strong><small>${plano(p.plano).nome}, ${p.situacao === 'gratis' ? 'mês de indicação' : MEIOS[p.meio].curto}</small></span>
      <span><b>${p.situacao === 'gratis' ? 'R$ 0' : real(p.valor)}</b><span class=${`etiqueta p-${cor[p.situacao]}`}>${nome(p)}</span></span>
      ${p.situacao === 'pago' && (p.recibo ? html`<a class="ligacao" href=${p.recibo} target="_blank" rel="noopener noreferrer">Ver recibo</a>` : a.cobranca === 'simulada' && html`<button type="button" class="ligacao" onClick=${() => recibo(p)}>Baixar recibo</button>`)}
      ${['aberto', 'recusado'].includes(p.situacao) && p.pagar && !depois(p) && html`<a class="ligacao" href=${p.pagar} target="_blank" rel="noopener noreferrer">Abrir a cobrança</a>`}</li>`)}</ul>
    ${lista.length > 4 && !todas && html`<button type="button" class="mais" onClick=${() => setTodas(true)}>Ver todas</button>`}</section>`;
}

/** O que a pessoa precisa saber e não cabe no quadro de cima. */
function Recados({ d }) {
  const { acesso: v, assinatura: a } = d, recados = [];
  if (a.devolucao) recados.push(`A devolução de ${real(a.devolucao.valor)} ${a.devolucao.feita ? `pedida em ${dataLonga(a.devolucao.em)} foi feita. No cartão, o dia em que aparece na fatura depende do banco.` : `está pedida desde ${dataLonga(a.devolucao.em)}. Quando o dinheiro sair, eu mostro aqui.`}`);
  if (a.meses) recados.push(`Você tem ${mesesGuardados(a)}. ${a.cancelada ? aindaValem(a) : v.fase === 'ativa' ? (a.meses > 1 ? 'Eles entram no lugar das próximas cobranças.' : 'Ele entra no lugar da próxima cobrança.') : `${a.meses > 1 ? 'Eles entram' : 'Ele entra'} depois que você pagar o ${v.combinado.troca ? 'próximo' : 'primeiro'} mês.`}`);
  if (a.convidado) recados.push(`Você veio pela indicação de um colega. Vocês dois ganham 1\u00a0mês grátis ${DIAS_PARA_DESISTIR} dias depois do seu primeiro pagamento.`);
  return recados.map((t) => html`<p key=${t} class="aviso-fixo">${t}</p>`);
}

const mesesGuardados = (a) => contar(a.meses, 'mês grátis guardado', 'meses grátis guardados');
const aindaValem = (a) => `Se assinar de novo, ${a.meses > 1 ? 'eles continuam' : 'ele continua'} valendo.`;

/** Cancelou e ainda está no prazo de desistir: dá para mudar de ideia e pedir o dinheiro. */
function DeVolta({ d, sobre, aoPedir }) {
  const { acesso: v, hoje } = d;
  if (v.proxima || !(v.devolverAte || v.devolverPorEscrito)) return null;
  return html`<section class="folha bloco"><h2>Quer o dinheiro de volta?</h2>${v.devolverAte
    ? html`<p>Você pode pedir até ${dia(v.devolverAte, hoje)}. O acesso pago termina quando o dinheiro volta.</p><${Botao} estilo="secundario" onClick=${aoPedir}>Receber ${real(v.devolver)} de volta<//>`
    : html`<p>${peloAtendimento(d, sobre)}</p>`}</section>`;
}
const peloAtendimento = ({ acesso: v, hoje }, sobre) => `Pelo app, o dinheiro volta uma vez a cada ${MESES_ENTRE_DEVOLUCOES} meses, e você já usou a sua. Desta vez, peça pelo atendimento até ${dia(v.devolverPorEscrito, hoje)}${sobre.suporte ? `: ${sobre.suporte}` : ''}.`;

/* ---------- indicar ---------- */

function Indique({ d }) {
  const { codigo, indicados: n } = d.assinatura;
  const endereco = `${location.origin}${location.pathname}#/criar?indicacao=${codigo}`;
  const convite = `Eu uso o MinhaConta para conferir se os hospitais e convênios me pagaram certo. Entre pelo meu link, teste ${DIAS_DE_TESTE} dias sem pagar e, se assinar, nós dois ganhamos ${contar(MESES_POR_INDICACAO, 'mês', 'meses')}: ${endereco}`;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(endereco); avisar('Link copiado.'); } catch { avisar(`Não consegui copiar. O seu link é ${endereco}`, { erro: true }); }
  };
  return html`<section class="folha bloco indique"><${Arte} nome="presente" tam=${56} />
    <h2>Indique um colega: 1 mês grátis para cada um</h2>
    <p>Mande o seu link. O mês de vocês dois entra depois que ele paga o primeiro e passam os ${DIAS_PARA_DESISTIR} dias de desistência.</p>
    ${n.entraram > 0 && html`<p><strong>${contar(n.entraram, 'colega entrou', 'colegas entraram')} pelo seu link.</strong> ${n.valeram ? `Você já ganhou ${contar(n.valeram, 'mês', 'meses')}.` : 'Nenhum mês liberado ainda.'}</p>`}
    ${d.usuario.demo && !TESTE ? html`<p class="miudo">Na conta de exemplo o link não vale. Crie a sua conta para ter o seu.</p>` : html`<div class="envios">
      <a class="botao secundario" href=${`https://wa.me/?text=${encodeURIComponent(convite)}`} target="_blank" rel="noopener noreferrer"><${Icone} nome="whatsapp-logo" /><span>WhatsApp</span></a>
      <${Botao} estilo="secundario" icone="copy" onClick=${copiar}>Copiar o link<//></div>`}
    <p class="miudo">Não vale se o CPF ou CNPJ do colega já tinha conta aqui.</p></section>`;
}

/* ---------- cancelar ---------- */

function Cancelar({ d, sobre, aoFechar, aoSair }) {
  const { acesso: v, assinatura: a, hoje } = d;
  const [jaCancelou] = useState(!v.proxima); // veio só pedir o dinheiro de volta
  const [devolver, setDevolver] = useState(jaCancelou), [valor] = useState(v.devolver);
  const form = usarFormulario({});
  const [ate] = useState(() => (jaCancelou ? v.usaAte : verAssinatura(cancelar(structuredClone(a), {}, hoje), hoje).usaAte));
  const depois = 'O que você anotou continua guardado, para ver e baixar quando quiser.';
  const enviar = form.enviar(async () => {
    await gravar('DELETE', 'assinatura', { devolver });
    avisar(jaCancelou ? 'Pedido feito. Eu mostro aqui quando o dinheiro sair.' : 'Assinatura cancelada. Não há mais cobranças.');
    aoSair();
  });
  if (jaCancelou) {
    return html`<${Janela} titulo="Receber de volta" aoFechar=${aoFechar}><form onSubmit=${enviar}>
      <p>Você recebe ${real(valor)} de volta. O acesso pago termina quando o dinheiro volta. ${depois}</p>
      <${ErroForm}>${form.erro}<//>
      <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Pedir o dinheiro de volta<//>
      <${Botao} estilo="fantasma" class="largo" onClick=${aoFechar}>Continuar usando até ${dia(ate, hoje)}<//>
    </form><//>`;
  }
  const Opcao = ({ valor, titulo, texto }) => html`<label class="sem-icone"><input type="radio" name="como" checked=${devolver === valor} onChange=${() => setDevolver(valor)} /><span><strong>${titulo}</strong><small>${texto}</small></span><${Icone} nome="check-circle" tam=${24} /></label>`;
  return html`<${Janela} titulo="Cancelar assinatura" aoFechar=${aoFechar}><form onSubmit=${enviar}>
    ${v.devolverAte ? html`<fieldset class="meios"><legend>Você está nos primeiros ${DIAS_PARA_DESISTIR} dias. O que prefere?</legend><div>
        ${Opcao({ valor: false, titulo: `Usar até ${dia(ate, hoje)}`, texto: 'Esse mês já está pago. Depois não há mais cobrança.' })}
        ${Opcao({ valor: true, titulo: `Receber ${real(valor)} de volta`, texto: `Você pode pedir até ${dia(v.devolverAte, hoje)}. O acesso pago termina quando o dinheiro volta.` })}<${Bolao} alvo="label:has(:checked)" /></div></fieldset><p>${depois}</p>`
      : html`<p>${ate >= hoje ? `Você usa tudo até ${dia(ate, hoje)}. Depois não há mais cobrança.` : 'Nenhuma cobrança nova é feita, e as anotações novas param hoje.'} ${depois}</p>`}
    ${v.devolverPorEscrito && html`<p>Quer o dinheiro de volta? ${peloAtendimento(d, sobre)}</p>`}
    ${a.meses > 0 && html`<p>Você ainda tem ${mesesGuardados(a)}. ${aindaValem(a)}</p>`}
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" estilo="perigo" class="largo" ocupado=${form.ocupado}>Cancelar assinatura<//>
    <${Botao} estilo="fantasma" class="largo" onClick=${aoFechar}>Ficar com a assinatura<//>
  </form><//>`;
}

/* ---------- papéis para guardar ---------- */

const folhaDeTexto = (d, sobre, titulo, linhas) => [titulo, '', ...linhas.map(([k, t]) => `${k}: ${t}`), '', `Conta: ${d.usuario.nome}${d.usuario.email ? `, ${d.usuario.email}` : ''}`,
  ...(sobre.empresa ? [`Quem vende: ${sobre.empresa}`] : []), ...(sobre.suporte ? [`Atendimento: ${sobre.suporte}`] : []), ...(d.assinatura.cobranca === 'simulada' ? ['Este papel é de teste. Nada foi cobrado.'] : []), `Baixado em ${dataLonga(d.hoje)}`].join('\r\n');
function guardarResumo(d, sobre) {
  const { proxima, vence, combinado } = d.acesso, { meio, desde } = d.assinatura;
  baixar(`minhaconta-assinatura-${d.hoje}.txt`, folhaDeTexto(d, sobre, 'Resumo da assinatura MinhaConta', [['Confirmada em', dataLonga(desde)], ...condicoes({ ...proxima, quando: vence, meio, ...combinado })]), 'text/plain;charset=utf-8');
}

/* ---------- em outras telas ---------- */

/** No lugar de algo que o plano não tem: diz o que é e leva para a escolha. */
export const NoPlano = ({ recurso, titulo, arte, children }) => {
  const p = planoCom(recurso);
  return html`<section class="folha bloco no-plano">${arte && html`<${Arte} nome=${arte} tam=${96} />`}<h2>${titulo}</h2><p>${children}</p><a class="botao secundario" href=${`#/assinatura?plano=${p.id}`}><span>Ver o plano ${p.nome}</span></a></section>`;
};
/** No lugar do formulário de anotar, quando a assinatura não está em dia. */
export const SemAnotar = ({ d }) => {
  const [titulo, texto] = situacao(d);
  return html`<section class="folha bloco no-plano"><${Arte} nome="calendario" tam=${96} /><h2>${titulo}</h2><p>${texto}</p><a class="botao principal" href="#/assinatura"><span>Abrir Assinatura</span></a></section>`;
};
