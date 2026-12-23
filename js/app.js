import { render } from '../vendor/preact.js';
import { useEffect } from '../vendor/hooks.js';
import { Aviso, html, Icone, Pergunta, usarRota, Vazio } from './ui.js';
import { aplicarTema, descartarFila, enviarFila, iniciar, tentar, usarDados, usarLoja } from './loja.js';
import { contar } from './dominio.js';
import { TESTE } from './servidor.js';
import { ComecarTeste, Entrar, Marca, NovaSenha } from './telas/entrar.js';
import { Inicio } from './telas/inicio.js';
import { Lancar } from './telas/lancar.js';
import { Conferir, Repasses } from './telas/repasses.js';
import { Faltando } from './telas/faltando.js';
import { Lancamentos } from './telas/lancamentos.js';
import { Cadastros, Campos, Convenios, Procedimentos, Unidade, Unidades } from './telas/cadastros.js';
import { Conta } from './telas/conta.js';

// tela: [componente, item do menu que fica marcado, título da aba]
const TELAS = {
  inicio: [Inicio, 'inicio', 'Início'], lancar: [Lancar, 'lancar', 'Lançar'], repasses: [Repasses, 'repasses', 'Repasses'], conferir: [Conferir, 'repasses', 'Conferir repasse'],
  faltando: [Faltando, 'faltando', 'Faltando'], lancamentos: [Lancamentos, 'lancamentos', 'Lançamentos'], cadastros: [Cadastros, 'cadastros', 'Cadastros'],
  convenios: [Convenios, 'convenios', 'Convênios'], unidades: [Unidades, 'unidades', 'Unidades'], procedimentos: [Procedimentos, 'procedimentos', 'Procedimentos'],
  campos: [Campos, 'campos', 'Campos'], conta: [Conta, 'conta', 'Minha conta'],
};
const PRINCIPAL = [['inicio', 'house', 'Início'], ['repasses', 'receipt', 'Repasses'], ['lancar', 'plus', 'Lançar'], ['faltando', 'warning-circle', 'Faltando'], ['cadastros', 'list', 'Cadastros']];
const LATERAL = [
  [['inicio', 'house', 'Início'], ['lancar', 'plus', 'Lançar'], ['repasses', 'receipt', 'Repasses'], ['faltando', 'warning-circle', 'Faltando'], ['lancamentos', 'notebook', 'Lançamentos']],
  [['convenios', 'identification-card', 'Convênios'], ['unidades', 'buildings', 'Unidades'], ['procedimentos', 'stethoscope', 'Procedimentos'], ['campos', 'sliders-horizontal', 'Campos'], ['conta', 'user-circle', 'Minha conta']],
];
const DE_CADASTRO = new Set(['convenios', 'unidades', 'procedimentos', 'campos', 'lancamentos', 'conta']);

function App() {
  const { pronto, dados } = usarLoja();
  const { tela, id } = usarRota();
  useEffect(() => { if (!dados) document.title = 'MinhaConta'; }, [!dados]);
  if (!pronto) return html`<p class="abrindo" role="status">Abrindo sua conta</p>`;
  return html`${tela === 'nova-senha' && !TESTE ? html`<${NovaSenha} token=${id} />` : dados ? html`<${Dentro} />` : html`<${TESTE ? ComecarTeste : Entrar} />`}<${Pergunta} /><${Aviso} />`;
}

function Dentro() {
  const d = usarDados();
  const { semRede, fila } = usarLoja();
  const { tela, id } = usarRota();
  const [Tela, marcado, titulo] = tela === 'unidades' && id ? [Unidade, 'unidades', 'Unidade'] : TELAS[tela] ?? [NaoAchei, '', 'Página não encontrada'];
  useEffect(() => scrollTo(0, 0), []);
  useEffect(() => { document.title = `${titulo} | MinhaConta`; }, [titulo]);
  const cobrar = d.repassesCalculados.filter((r) => (r.situacao === 'faltando' || r.situacao === 'atrasado') && !r.cobrado).length;
  const link = ([rota, icone, nome], atual) => html`<a key=${rota} href=${`#/${rota}`} class=${rota === 'lancar' ? 'lancar-nav' : ''} aria-current=${atual === rota ? 'page' : undefined}>
    <span class="nav-icone"><${Icone} nome=${icone} tam=${22} />${rota === 'faltando' && cobrar > 0 && html`<b class="nav-conta" aria-label=${`${cobrar} para cobrar`}>${cobrar}</b>`}</span><span>${nome}</span></a>`;
  const recusado = fila.find((f) => f.recusado);
  return html`<div class="app">
    <a class="pular" href="#conteudo" onClick=${(e) => { e.preventDefault(); document.getElementById('conteudo').focus(); }}>Ir para o conteúdo</a>
    <nav class="lateral" aria-label="Menu"><a class="marca" href="#/inicio"><${Marca} />MinhaConta</a>${LATERAL.map((g, i) => html`<div key=${i}>${g.map((x) => link(x, marcado))}</div>`)}</nav>
    <main id="conteudo" tabindex="-1">
      ${TESTE ? html`<p class="faixa">Versão de teste. O que você lançar fica só neste navegador. <a href="#/conta">Recomeçar</a></p>`
        : d.usuario.demo && html`<p class="faixa">Conta de exemplo, com dados inventados. <a href="#/conta">Sair</a></p>`}
      ${(semRede || fila.length > 0) && html`<p class="faixa alerta"><${Icone} nome="cloud-slash" /><span>${recusado ? `Um lançamento não foi aceito: ${recusado.recusado}` : fila.length ? `${contar(fila.length, 'lançamento guardado', 'lançamentos guardados')} neste aparelho, esperando internet.` : 'Sem internet. Você pode lançar normalmente; eu envio depois.'}</span>
        ${fila.length > 0 && html`<button type="button" onClick=${() => tentar(enviarFila)}>Enviar agora</button>`}${recusado && html`<button type="button" onClick=${descartarFila}>Descartar</button>`}</p>`}
      <${Tela} key=${tela} id=${id} />
    </main>
    <nav class="inferior" aria-label="Menu">${PRINCIPAL.map((x) => link(x, DE_CADASTRO.has(marcado) ? 'cadastros' : marcado))}</nav>
  </div>`;
}

const NaoAchei = () => html`<${Vazio} titulo="Esta página não existe" acao=${html`<a class="botao principal" href="#/inicio"><span>Ir para o início</span></a>`}>O endereço pode ter mudado.<//>`;

aplicarTema();
render(html`<${App} />`, document.getElementById('app'));
iniciar();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
