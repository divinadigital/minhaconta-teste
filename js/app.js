import { render } from '../vendor/preact.js';
import { useEffect, useLayoutEffect, useRef } from '../vendor/hooks.js';
import { Aviso, Bolao, confirmar, html, Icone, Pergunta, trocarRota, usarRota, Vazio } from './ui.js';
import { aplicarLetra, aplicarTema, avisar, descartarRecusados, iniciar, sair, sincronizar, tentar, usarDados, usarLoja } from './loja.js';
import { chaveDoDeposito, contar, dataCurta } from './dominio.js';
import { TESTE } from './servidor.js';
import { calmo, ordenarTelas } from './movimento.js';
import { Ajudante } from './desenhos.js';
import { ComecarTeste, Entrar, NovaSenha } from './telas/entrar.js';
import { Inicio } from './telas/inicio.js';
import { Numeros } from './telas/numeros.js';
import { Assistente } from './telas/assistente.js';
import { Lembretes } from './telas/lembretes.js';
import { Lancar } from './telas/lancar.js';
import { Conferir, Repasses } from './telas/repasses.js';
import { Faltando } from './telas/faltando.js';
import { Lancamentos } from './telas/lancamentos.js';
import { Cadastros, Campos, Convenio, Convenios, Procedimentos, Unidade, Unidades } from './telas/cadastros.js';
import { Conta } from './telas/conta.js';
import { Assinatura, situacao } from './telas/assinatura.js';
import { Calendario, Dia } from './telas/dia.js';
import { Perfil } from './telas/menu.js';

// tela: [componente, item do menu que fica marcado, título da aba]
const TELAS = {
  inicio: [Inicio, 'inicio', 'Início'], lancar: [Lancar, 'lancar', 'Atendi'], repasses: [Repasses, 'repasses', 'Recebi'], conferir: [Conferir, 'repasses', 'Conferir pagamento'],
  faltando: [Faltando, 'faltando', 'Faltou'], assistente: [Assistente, 'assistente', 'Assistente'], numeros: [Numeros, 'numeros', 'Meus números'],
  lancamentos: [Lancamentos, 'lancamentos', 'Tudo que anotei'], dia: [Dia, 'lancamentos', 'Calendário'], cadastros: [Cadastros, 'cadastros', 'Mais'],
  convenios: [Convenios, 'convenios', 'Convênios'], unidades: [Unidades, 'unidades', 'Onde eu atendo'], procedimentos: [Procedimentos, 'procedimentos', 'O que eu faço'],
  lembretes: [Lembretes, 'lembretes', 'Lembretes e WhatsApp'], campos: [Campos, 'campos', 'O que anotar'], conta: [Conta, 'conta', 'Minha conta'],
  assinatura: [Assinatura, 'assinatura', 'Assinatura'], criar: [Inicio, 'inicio', 'Início'], entrar: [Inicio, 'inicio', 'Início'],
};
const COM_ID = { unidades: [Unidade, 'unidades', 'Unidade'], convenios: [Convenio, 'convenios', 'Convênio'] };
const PRINCIPAL = [['inicio', 'house', 'Início'], ['repasses', 'hand-coins', 'Recebi'], ['lancar', 'plus', 'Atendi'], ['faltando', 'warning-circle', 'Faltou'], ['cadastros', 'list', 'Mais']];
const LATERAL = [
  ['inicio', 'house', 'Início'], ['lancar', 'plus', 'Atendi'], ['repasses', 'hand-coins', 'Recebi'], ['faltando', 'warning-circle', 'Faltou'],
  ['assistente', 'chat-circle-text', 'Assistente'], ['numeros', 'chart-bar', 'Meus números'], ['lancamentos', 'notebook', 'Tudo que anotei'], ['cadastros', 'list', 'Mais'],
];
ordenarTelas(PRINCIPAL.map(([tela]) => tela), LATERAL.map(([tela]) => tela));
const DE_MAIS = new Set(['numeros', 'lancamentos', 'convenios', 'unidades', 'procedimentos', 'lembretes', 'campos', 'conta', 'assistente', 'assinatura']);

function App() {
  const { pronto, dados } = usarLoja();
  const { tela, id, busca } = usarRota();
  useEffect(() => { if (!dados) document.title = 'MinhaConta'; }, [!dados]);
  useLayoutEffect(() => { // quem já entrou e tocou em um link do site segue para o plano que escolheu lá
    if (dados && (tela === 'criar' || tela === 'entrar')) trocarRota(busca.plano ? `assinatura?plano=${busca.plano}` : 'inicio');
  }, [!dados, tela]);
  if (!pronto) return html`<div class="abrindo" role="status"><${Ajudante} altura=${96} /><p>Abrindo sua conta</p></div>`;
  return html`${tela === 'nova-senha' && !TESTE ? html`<${NovaSenha} token=${id} />` : dados ? html`<${Dentro} />` : html`<${TESTE ? ComecarTeste : Entrar} />`}<${Pergunta} /><${Aviso} />`;
}

function Dentro() {
  const d = usarDados();
  const { semRede, fila } = usarLoja();
  const { tela, id } = usarRota();
  const [Tela, marcado, titulo] = ((id && COM_ID[tela]) || TELAS[tela]) ?? [NaoAchei, '', 'Página não encontrada'];
  useEffect(() => scrollTo(0, 0), []);
  useEffect(() => { document.title = `${titulo} | MinhaConta`; }, [titulo]);
  const abriu = useRef(false);
  useEffect(() => { // ao trocar de tela, o teclado e o leitor de tela começam pelo conteúdo novo
    if (abriu.current) document.getElementById('conteudo')?.focus({ preventScroll: true });
    abriu.current = true;
  }, [tela, tela === 'dia' ? '' : id]);
  const abertos = d.pagamentos.filter((r) => !r.cobrado);
  const avisos = {
    faltando: [abertos.filter((r) => r.situacao === 'faltando').length, 'para cobrar'],
    repasses: [new Set(abertos.filter((r) => r.situacao === 'atrasado').map(chaveDoDeposito)).size, 'para conferir'],
  };
  // Quem já está em Atendi e toca no + quer contar: a tela leva até lá, em vez de não fazer nada.
  const irContar = (e) => { const passo = tela === 'lancar' && document.getElementById('quantos'); if (passo) { e.preventDefault(); passo.scrollIntoView({ block: 'start', behavior: calmo() ? 'instant' : 'smooth' }); } };
  const link = ([rota, icone, nome], atual) => html`<a key=${rota} href=${`#/${rota}`} class=${rota === 'lancar' ? 'lancar-nav' : ''} onClick=${rota === 'lancar' ? irContar : undefined} aria-current=${atual === rota ? 'page' : undefined}>
    <span class="nav-icone"><${Icone} nome=${icone} tam=${24} />${avisos[rota]?.[0] > 0 && html`<b class=${`nav-conta c-${rota}`} aria-label=${avisos[rota].join(' ')}>${avisos[rota][0]}</b>`}</span><span>${nome}</span></a>`;
  const vez = LATERAL.findIndex(([rota]) => rota === marcado);
  const aba = vez < 0 && DE_MAIS.has(marcado) ? LATERAL.length - 1 : vez; // onde a barra para
  const recusadas = fila.filter((f) => f.recusado), esperando = fila.filter((f) => f.lista.length && !f.recusado);
  async function descartar() {
    const itens = recusadas.flatMap((f) => f.lista).map((l) => `${d.nomes.procedimento(l.procedimentoId)}: ${l.qtd}, dia ${dataCurta(l.data)}`);
    const texto = `${itens.slice(0, 5).join('. ')}${itens.length > 5 ? ` e mais ${itens.length - 5}` : ''}. Não dá para recuperar.`;
    if (await confirmar({ titulo: itens.length > 1 ? 'Descartar estas anotações?' : 'Descartar esta anotação?', acao: 'Descartar', perigo: true, texto })) descartarRecusados();
  }
  return html`<div class="app">
    <a class="pular" href="#conteudo" onClick=${(e) => { e.preventDefault(); document.getElementById('conteudo').focus(); }}>Ir para o conteúdo</a>
    <nav class="lateral" aria-label="Menu">
      <${Perfil} usuario=${d.usuario} />
      <div class="lateral-itens"><span class=${`aba ${aba < 0 ? 'fora' : ''}`} style=${{ '--vez': Math.max(aba, 0) }} />${LATERAL.map((x) => link(x, LATERAL[aba]?.[0]))}</div>
      <${Calendario} />
    </nav>
    <main id="conteudo" tabindex="-1">
      ${TESTE ? html`<p class="faixa">Versão de teste neste aparelho. <a href="#/conta">Recomeçar</a></p>`
        : d.usuario.demo && html`<p class="faixa">Conta de exemplo, dados inventados. <button type="button" onClick=${() => tentar(() => sair())}>Sair e criar a minha</button></p>`}
      ${(semRede || esperando.length > 0 || recusadas.length > 0) && html`<p class="faixa alerta" role="status"><${Icone} nome="cloud-slash" /><span>${recusadas.length ? `${recusadas.length > 1 ? `${recusadas.length} anotações não foram aceitas` : 'Uma anotação não foi aceita'}: ${recusadas[0].recusado}` : esperando.length ? `${contar(esperando.length, 'anotação guardada', 'anotações guardadas')} neste aparelho, esperando internet.` : 'Sem internet. Pode anotar normalmente; eu envio depois.'}</span>
        ${(esperando.length > 0 || recusadas.length > 0) && html`<button type="button" onClick=${() => tentar(() => sincronizar({ tudo: true }))}>Enviar agora</button>`}${recusadas.length > 0 && html`<button type="button" onClick=${descartar}>Descartar</button>`}</p>`}
      ${!d.acesso.podeAnotar && !/^(assinatura|lancar|assistente)$/.test(tela) && html`<p class="faixa alerta"><${Icone} nome="credit-card" /><span>${situacao(d)[0]}. Você vê e baixa tudo, mas não anota.</span><a href="#/assinatura">Abrir Assinatura</a></p>`}
      <${Tela} key=${tela} id=${id} />
    </main>
    <nav class="inferior" aria-label="Menu">${PRINCIPAL.map((x) => link(x, DE_MAIS.has(marcado) ? 'cadastros' : marcado))}<${Bolao} alvo="[aria-current]" /></nav>
  </div>`;
}

const NaoAchei = () => html`<${Vazio} titulo="Esta página não existe" acao=${html`<a class="botao principal" href="#/inicio"><span>Ir para o início</span></a>`}>O endereço pode ter mudado.<//>`;

aplicarTema();
aplicarLetra();
render(html`<${App} />`, document.getElementById('app'));
iniciar();
if ('serviceWorker' in navigator) guardarNoAparelho().catch(() => {});

/** O app abre da cópia guardada no aparelho. A versão nova espera a pessoa tocar em Atualizar, ou fechar e abrir de novo. */
async function guardarNoAparelho() {
  const zelador = navigator.serviceWorker, registro = await zelador.register('sw.js');
  let pediu = false, olhou = Date.now();
  zelador.addEventListener('controllerchange', () => { if (pediu) location.reload(); });
  const oferecer = () => {
    const novo = registro.waiting;
    if (novo && zelador.controller) avisar('Há uma versão nova do app.', { acao: { nome: 'Atualizar', fazer: () => { pediu = true; novo.postMessage('atualizar'); } } });
  };
  oferecer();
  registro.addEventListener('updatefound', () => registro.installing?.addEventListener('statechange', (e) => { if (e.target.state === 'installed') oferecer(); }));
  document.addEventListener('visibilitychange', () => { // o app instalado passa dias aberto
    if (!document.hidden && Date.now() - olhou > 36e5) { olhou = Date.now(); registro.update().catch(() => {}); }
  });
}
