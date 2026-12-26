import { useEffect, useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Bolao, Botao, Cabeca, Campo, CampoDinheiro, confirmar, Contador, html, Icone, ir, Janela, novoId, Segmentos, usarRota, Valor, valorInvalido, VALOR_INVALIDO, Vazio } from '../ui.js';
import { despedir, jogarMoeda, usarAcomodar, usarLado, vibrar } from '../movimento.js';
import { aceita, contar, dataCurta, dataLonga, diaValido, mudarDeLugar, real, somarDias, valorCombinado } from '../dominio.js';
import { apagarLancamentos, avisar, fecharAviso, gravar, lancar, memoria, obter, tentar, usarDados, usarLoja } from '../loja.js';
import { PAGO_PELA_UNIDADE, PARTICULAR } from '../regras.js';
import { SemAnotar } from './assinatura.js';

const chaveLinha = (convenioId, procedimentoId) => `${convenioId}|${procedimentoId}`;
const contou = (r) => Object.values(r?.linhas ?? {}).some((l) => l.qtd > 0);

export function Lancar() {
  const d = usarDados(), { semRede } = usarLoja();
  // Sem internet a cópia do aparelho pode estar velha: deixa anotar, e o servidor confere quando receber.
  if (d.acesso.podeAnotar || semRede) return html`<${Formulario} />`;
  return html`<div class="estreita"><${Cabeca} titulo="O que você atendeu?" /><${SemAnotar} d=${d} /></div>`;
}
function Formulario() {
  const d = usarDados();
  const opcoes = useMemo(() => d.unidades.filter((u) => u.ativo).flatMap((u) => u.locais.filter((l) => l.ativo).map((l) => ({ unidade: u, local: l }))), [d.unidades]);
  const { busca } = usarRota();
  const quem = d.usuario.id;
  const [guardado] = useState(() => { // o que a pessoa contou e não anotou da última vez
    const g = memoria.ler('mc.rascunho', null);
    return contou(g) && (g.dono ?? quem) === quem ? g : null;
  });
  const pedido = diaValido(busca.dia) && busca.dia <= d.hoje ? busca.dia : null; // veio do calendário
  const [outroRascunho] = useState(() => Boolean(pedido && guardado && guardado.data !== pedido));
  const [r, setR] = useState(() => (guardado && !outroRascunho ? guardado : { dono: quem, data: pedido ?? d.hoje, localId: memoria.ler('mc.local', null), linhas: {}, turno: '', observacao: '' }));
  const doAviso = useRef(), avisarAqui = (texto, acao) => { doAviso.current = avisar(texto, { acao }); };
  useEffect(() => {
    if (outroRascunho) avisarAqui(`Você tinha contado atendimentos do dia ${dataCurta(guardado.data)} sem anotar.`, { nome: 'Voltar a eles', fazer: () => setR(guardado) });
    return () => fecharAviso(doAviso.current); // o botão dele mexe nesta contagem: em outra tela, não faria nada
  }, []);
  const [convenioId, setConvenioId] = useState(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [todos, setTodos] = useState(false);
  const [outroDia, setOutroDia] = useState(false);
  const [maisConvenios, setMaisConvenios] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const canhoto = useRef(), [folha, setFolha] = useState(0); // cada anotação leva o canhoto embora: a conta recomeça do zero em uma folha nova

  const deOutroDia = useRef(outroRascunho); // enquanto a pessoa não contar nada aqui, a contagem do outro dia continua guardada
  useEffect(() => {
    if (contou(r)) deOutroDia.current = false;
    if (!deOutroDia.current) memoria.guardar('mc.rascunho', contou(r) ? r : null);
  }, [r]);
  const hojeAntes = useRef(d.hoje);
  useEffect(() => { // o app ficou aberto de um dia para o outro
    const antes = hojeAntes.current;
    hojeAntes.current = d.hoje;
    if (antes !== d.hoje) setR((x) => (x.data === antes && !contou(x) ? { ...x, data: d.hoje } : x));
  }, [d.hoje]);
  const diaPedido = useRef(busca.dia);
  useEffect(() => { // pediu outro dia com esta tela já aberta
    if (diaPedido.current === busca.dia) return;
    diaPedido.current = busca.dia;
    setR((x) => (contou(x) ? x : { ...x, data: pedido ?? d.hoje }));
    setOutroDia(false);
  }, [busca.dia]);

  const [ordemDoConvenio, setOrdemDoConvenio] = useState(0); // só para a lista entrar do lado certo ao trocar de convênio
  const lado = usarLado(ordemDoConvenio);
  const atual = opcoes.find((o) => o.local.id === r.localId) ?? opcoes[0];
  const localId = atual?.local.id;
  const anterior = useMemo(() => {
    const doLocal = d.lancamentos.filter((l) => l.localId === localId && l.data < r.data);
    const dia = doLocal.reduce((m, l) => (l.data > m ? l.data : m), '');
    return dia ? { dia, itens: doLocal.filter((l) => l.data === dia) } : null;
  }, [d.lancamentos, localId, r.data]);
  if (!atual && d.unidades.length) {
    return html`<${Cabeca} titulo="O que você atendeu?" /><${Vazio} arte="lugar" titulo="Seus lugares estão desligados" acao=${html`<${Botao} icone="buildings" onClick=${() => ir('unidades')}>Ligar um lugar<//>`}>
      Ligue onde você atende para voltar a anotar.<//>`;
  }
  if (!atual) {
    return html`<${Cabeca} titulo="O que você atendeu?" /><${Vazio} arte="lugar" titulo="Cadastre onde você atende" acao=${html`<${Botao} icone="buildings" onClick=${() => ir('unidades?nova=1')}>Cadastrar unidade<//>`}>
      Para anotar, eu preciso saber em que lugar e cidade você atendeu.<//>`;
  }
  const { unidade, local } = atual;
  // Os mais usados neste local vêm primeiro.
  const usoConvenio = new Map();
  for (const l of d.lancamentos) if (l.unidadeId === unidade.id) usoConvenio.set(l.convenioId, (usoConvenio.get(l.convenioId) ?? 0) + 1);
  const noFim = (c) => [PARTICULAR, PAGO_PELA_UNIDADE].indexOf(c.id); // sem histórico, primeiro os convênios que ele mesmo ligou
  const convenios = d.convenios.filter((c) => c.ativo && aceita(unidade, c.id)).sort((a, b) => (usoConvenio.get(b.id) ?? 0) - (usoConvenio.get(a.id) ?? 0) || noFim(a) - noFim(b));
  const convenio = convenios.find((c) => c.id === convenioId) ?? convenios[0], casa = convenios.find((c) => c.id === PAGO_PELA_UNIDADE);
  const abrirConvenio = (c) => { setConvenioId(c.id); setOrdemDoConvenio(convenios.indexOf(c)); setTodos(false); };

  const valorDe = (cId, pId) => r.linhas[chaveLinha(cId, pId)]?.valor ?? valorCombinado(d.valores, { unidadeId: unidade.id, localId: local.id, convenioId: cId, procedimentoId: pId });
  const mexer = (cId, pId, mudanca) => setR((x) => {
    const k = chaveLinha(cId, pId);
    const linhas = { ...x.linhas, [k]: { qtd: 0, ...x.linhas[k], ...mudanca } };
    return { ...x, localId: local.id, linhas };
  });

  const cheias = Object.entries(r.linhas).filter(([, l]) => l.qtd > 0).map(([k, l]) => { const [cId, pId] = k.split('|'); return { ...l, convenioId: cId, procedimentoId: pId, valor: valorDe(cId, pId) }; })
    .filter((l) => convenios.some((c) => c.id === l.convenioId) && d.mapas.procedimentos.get(l.procedimentoId)?.ativo);
  const qtd = cheias.reduce((s, l) => s + l.qtd, 0);
  const total = cheias.reduce((s, l) => s + l.qtd * (l.valor ?? 0), 0);
  const semValor = cheias.filter((l) => l.valor == null);

  const usos = new Map();
  for (const l of d.lancamentos) if (l.unidadeId === unidade.id && l.convenioId === convenio?.id) usos.set(l.procedimentoId, (usos.get(l.procedimentoId) ?? 0) + 1);
  const ativos = d.procedimentos.filter((p) => p.ativo).sort((a, b) => (usos.get(b.id) ?? 0) - (usos.get(a.id) ?? 0));
  // Conta só histórico e tabela: o que está sendo digitado agora não pode encolher a lista.
  const combinado = (p) => valorCombinado(d.valores, { unidadeId: unidade.id, localId: local.id, convenioId: convenio?.id, procedimentoId: p.id }) != null;
  const conhecidos = ativos.filter((p) => usos.has(p.id) || combinado(p));
  const visiveis = todos || !conhecidos.length ? ativos : ativos.filter((p) => conhecidos.includes(p) || r.linhas[chaveLinha(convenio?.id, p.id)]?.qtd > 0);

  // O que foi desligado depois daquele dia não entra na repetição.
  const repetiveis = (anterior?.itens ?? []).filter((l) => convenios.some((c) => c.id === l.convenioId) && d.mapas.procedimentos.get(l.procedimentoId)?.ativo);
  function repetir() {
    const linhas = {};
    for (const l of repetiveis) { const k = chaveLinha(l.convenioId, l.procedimentoId); linhas[k] = { qtd: (linhas[k]?.qtd ?? 0) + l.qtd }; }
    setR((x) => ({ ...x, localId: local.id, linhas }));
    const fora = new Set(anterior.itens.filter((l) => !repetiveis.includes(l)).map((l) => chaveLinha(l.convenioId, l.procedimentoId))).size;
    if (fora) avisar(`${contar(fora, 'item ficou', 'itens ficaram')} de fora: você desligou.`);
  }

  /** Leva a tela e o cursor até o valor que falta. Devolve se achou o campo. */
  function irAoValor(procedimentoId) {
    const linha = [...document.querySelectorAll('.lancar .linhas li')].find((li) => li.dataset.id === procedimentoId), campo = linha?.querySelector('.dinheiro input');
    if (!campo) return false;
    linha.scrollIntoView({ block: 'center' }); // a linha toda: o aviso no alto da tela não pode cobrir a pergunta
    campo.focus({ preventScroll: true });
    return true;
  }
  /** O plantão foi contado no convênio que estava aberto, mas quem paga é o próprio lugar: a contagem muda de convênio. */
  function passarParaCasa(p) {
    const de = chaveLinha(convenio.id, p.id), para = chaveLinha(casa.id, p.id), eram = { [de]: r.linhas[de], [para]: r.linhas[para] };
    const semVazias = (linhas) => Object.fromEntries(Object.entries(linhas).filter(([, l]) => l));
    const { valor, definir, ...contagem } = eram[de], temValor = valorDe(casa.id, p.id) != null;
    setR((x) => ({ ...x, linhas: semVazias({ ...x.linhas, [de]: null, [para]: { ...eram[para], ...(temValor ? contagem : eram[de]), qtd: contagem.qtd + (eram[para]?.qtd ?? 0) } }) }));
    const mostrar = (c) => { abrirConvenio(c); requestAnimationFrame(() => { if (c === casa && !temValor && valor == null && irAoValor(p.id)) return; const ficha = document.querySelector('.lancar .fichas [aria-pressed="true"]'); ficha?.scrollIntoView({ block: 'center' }); ficha?.focus({ preventScroll: true }); }); };
    mostrar(casa);
    avisarAqui('Passei para Pago pela unidade.', { nome: 'Desfazer', fazer: () => { setR((x) => ({ ...x, linhas: semVazias({ ...x.linhas, ...eram }) })); mostrar(convenio); } });
  }

  async function trocarLugar(u, l) {
    setEscolhendo(false);
    const fora = cheias.filter((x) => !aceita(u, x.convenioId));
    if (fora.length) {
      const quais = [...new Set(fora.map((x) => d.nomes.convenio(x.convenioId)))].join(' nem ');
      const n = fora.reduce((s, x) => s + x.qtd, 0);
      if (!(await confirmar({ titulo: `${u.nome} não atende ${quais}`, acao: 'Trocar assim mesmo', texto: `${contar(n, 'atendimento já contado sai', 'atendimentos já contados saem')} da conta.` }))) return;
    }
    setConvenioId(null);
    setR((x) => {
      const linhas = Object.fromEntries(Object.entries(x.linhas).filter(([k]) => aceita(u, k.split('|')[0])));
      return { ...x, localId: l.id, linhas: mudarDeLugar(linhas, d.valores, { unidadeId: unidade.id, localId: local.id }, { unidadeId: u.id, localId: l.id }) };
    });
  }

  async function salvar() {
    if (valorInvalido()) return avisar(VALOR_INVALIDO, { erro: true });
    if (r.data > d.hoje) return avisar('Esse dia ainda não chegou. Confira a data.', { erro: true });
    if (semValor.length) {
      setConvenioId(semValor[0].convenioId);
      setTodos(true);
      requestAnimationFrame(() => irAoValor(semValor[0].procedimentoId));
      return avisar(`Falta o valor de ${d.nomes.procedimento(semValor[0].procedimentoId)} em ${d.nomes.convenio(semValor[0].convenioId)}.`, { erro: true });
    }
    setSalvando(true);
    const lista = cheias.map((l) => ({
      id: novoId(), data: r.data, unidadeId: unidade.id, localId: local.id, convenioId: l.convenioId, procedimentoId: l.procedimentoId,
      qtd: l.qtd, valorUnit: l.valor, turno: d.usuario.campos.turno ? r.turno : '', referencia: d.usuario.campos.referencia ? l.referencia ?? '' : '', observacao: d.usuario.campos.observacao ? r.observacao : '',
    }));
    const novos = cheias.filter((l) => l.definir).map((l) => ({ unidadeId: unidade.id, localId: null, convenioId: l.convenioId, procedimentoId: l.procedimentoId, valor: l.valor }));
    const desfazer = () => tentar(async () => {
      const enviados = await apagarLancamentos(lista.map((l) => l.id));
      if (enviados && novos.length) await gravar('PUT', 'valores', { lista: novos.map((v) => ({ ...v, valor: null })) });
      avisar('Pronto, desfiz.');
    });
    try {
      const envio = lancar(lista, novos);
      memoria.guardar('mc.rascunho', null); // já está na fila de envio: voltar à tela não pode trazer a mesma contagem
      const { guardadoNoAparelho, soNaMemoria } = await envio;
      memoria.guardar('mc.local', local.id);
      destacar(canhoto.current);
      setFolha((n) => n + 1);
      setR({ dono: quem, data: r.data, localId: local.id, linhas: {}, turno: r.turno, observacao: '' });
      if (!soNaMemoria) avisar(guardadoNoAparelho ? `${contar(qtd, 'atendimento guardado', 'atendimentos guardados')} no aparelho. Envio quando a internet voltar.` : `${contar(qtd, 'atendimento anotado', 'atendimentos anotados')}.`, { acao: { nome: 'Desfazer', fazer: desfazer } });
      if (document.activeElement === document.body || document.activeElement?.closest('.canhoto')) document.getElementById('conteudo')?.focus({ preventScroll: true }); // o botão apagou com o cursor nele
    } catch (e) {
      if (obter().dados) memoria.guardar('mc.rascunho', r); // com a sessão vencida, a anotação continua na fila e vai sozinha depois
      avisar(e.message, { erro: true });
    }
    setSalvando(false);
  }

  const planos = new Set(cheias.map((l) => l.convenioId)).size;
  const ontem = somarDias(d.hoje, -1);
  const poucos = convenios.length <= 6 || maisConvenios;
  const naTela = poucos ? convenios : convenios.filter((c, i) => i < 5 || c.id === convenio.id || cheias.some((l) => l.convenioId === c.id));

  return html`<div class="lancar">
    <header class="lancar-topo"><h1>O que você atendeu?</h1>
      ${d.acesso.tem('assistente') && html`<a class="falar" href="#/assistente"><${Icone} nome="microphone" />Prefiro falar ou escrever</a>`}</header>

    <div class="lancar-corpo"><div>
    <div class="folha bloco" inert=${salvando}>
      <h2 class="passo"><b>1</b>Quando e onde</h2>
      <div class="dias"><${Segmentos} rotulo="Dia" valor=${outroDia ? 'outro' : r.data === d.hoje ? 'hoje' : r.data === ontem ? 'ontem' : 'outro'} opcoes=${[['hoje', 'Hoje'], ['ontem', 'Ontem'], ['outro', 'Outro dia']]}
        aoMudar=${(v) => { setOutroDia(v === 'outro'); if (v !== 'outro') setR((x) => ({ ...x, data: v === 'hoje' ? d.hoje : ontem })); }} />
        ${(outroDia || (r.data !== d.hoje && r.data !== ontem)) && html`<label class="data-livre"><span class="so-leitor">Data do atendimento</span><input type="date" value=${r.data} max=${d.hoje} onInput=${(e) => e.target.value && setR((x) => ({ ...x, data: e.target.value }))} /></label>`}</div>
      <button type="button" class="timbre" onClick=${() => setEscolhendo(true)} disabled=${opcoes.length < 2}>
        <${Icone} nome="map-pin" tam=${26} /><span><strong>${unidade.nome}</strong><small>${d.nomes.local(local.id)}</small></span>
        ${opcoes.length > 1 && html`<span class="timbre-trocar">Trocar</span>`}
      </button>

      ${!convenios.length ? html`<${Vazio} arte="conferir" titulo="Nenhum convênio ligado aqui" acao=${html`<${Botao} onClick=${() => ir(`unidades/${unidade.id}`)}>Escolher convênios<//>`}>Ligue os convênios que ${unidade.nome} atende.<//>` : html`
      <h2 class="passo"><b>2</b>Qual convênio</h2>
      <div class="fichas grandes" role="group" aria-label="Convênio">${naTela.map((c) => {
        const n = cheias.filter((l) => l.convenioId === c.id).reduce((s, l) => s + l.qtd, 0);
        return html`<button type="button" key=${c.id} aria-pressed=${String(c.id === convenio.id)} onClick=${() => abrirConvenio(c)}>${c.nome}${n > 0 && html`<b>${n}</b>`}</button>`;
      })}${naTela.length < convenios.length && html`<button type="button" class="ver-todos" onClick=${() => setMaisConvenios(true)}>Ver os ${convenios.length}</button>`}<${Bolao} /></div>

      <h2 class="passo" id="quantos"><b>3</b>Quantos você fez</h2>
      ${repetiveis.length > 0 && !qtd ? html`<button type="button" class="repetir" onClick=${repetir}><${Icone} nome="arrow-counter-clockwise" tam=${18} />Foi igual ao dia ${dataCurta(anterior.dia)}</button>`
        : html`<p class="repetir">Fez muitos? Toque no número e digite.</p>` /* ocupa o mesmo lugar do botão: a lista não pode andar debaixo do dedo */}

      <ul class=${`linhas ${lado}`} key=${convenio.id}>${visiveis.map((p) => {
        const linha = r.linhas[chaveLinha(convenio.id, p.id)] ?? { qtd: 0 };
        const valor = valorDe(convenio.id, p.id);
        const pedeValor = linha.qtd > 0 && (linha.definir || valor == null || d.usuario.campos.valor);
        return html`<li key=${convenio.id + p.id} data-id=${p.id} class=${linha.qtd ? 'tem' : ''}>
          <div class="linha-nome"><strong>${p.nome}</strong><small>${valor == null ? `Ainda sem valor` : `${real(valor)} cada`}</small></div>
          <${Contador} rotulo=${p.nome} valor=${linha.qtd} aoMudar=${(n, botao) => { mexer(convenio.id, p.id, { qtd: n }); if (botao && valor) jogarMoeda(botao, canhoto.current.querySelector('strong')); }} />
          ${linha.qtd > 0 && p.tipo === 'plantao' && casa && casa !== convenio && !usos.has(p.id) && !combinado(p) && html`<div class="linha-extra"><span>Quem paga este plantão é o próprio lugar?</span><${Botao} estilo="secundario" onClick=${() => passarParaCasa(p)}>Sim, é o lugar que paga<//></div>`}
          ${pedeValor && html`<div class="linha-extra"><span>Quanto você recebe por cada</span><${CampoDinheiro} rotulo=${`Valor de ${p.nome}`} valor=${valor} aoMudar=${(v) => mexer(convenio.id, p.id, { valor: v, definir: linha.definir || valorCombinado(d.valores, { unidadeId: unidade.id, localId: local.id, convenioId: convenio.id, procedimentoId: p.id }) == null })} />
            ${linha.definir && html`<small>Fica guardado como valor combinado com ${unidade.nome}.</small>`}</div>`}
          ${linha.qtd > 0 && d.usuario.campos.referencia && html`<div class="linha-extra cheia"><input maxlength="500" aria-label=${`Guias de ${p.nome}`} placeholder="Guias ou iniciais" value=${linha.referencia ?? ''} onInput=${(e) => mexer(convenio.id, p.id, { referencia: e.target.value })} /></div>`}
        </li>`;
      })}</ul>
      ${visiveis.length < ativos.length ? html`<button type="button" class="mais" onClick=${() => setTodos(true)}>Mostrar tudo o que eu faço</button>` : html`<a class="mais" href="#/procedimentos?novo=1">Cadastrar outro exame ou procedimento</a>`}

      ${(d.usuario.campos.turno || d.usuario.campos.observacao) && html`<div class="lancar-extras">
        ${d.usuario.campos.turno && html`<${Campo} rotulo="Turno"><select value=${r.turno} onChange=${(e) => setR((x) => ({ ...x, turno: e.target.value }))}><option value="">Não informar</option><option value="manha">Manhã</option><option value="tarde">Tarde</option><option value="noite">Noite</option></select><//>`}
        ${d.usuario.campos.observacao && html`<${Campo} rotulo="Observação"><input maxlength="500" value=${r.observacao} onInput=${(e) => setR((x) => ({ ...x, observacao: e.target.value }))} /><//>`}
      </div>`}`}
    </div>

    <div class=${`canhoto ${qtd ? 'tem' : ''}`} aria-live="polite" ref=${canhoto}>
      <div><strong><${Valor} key=${folha} centavos=${total} /></strong><small>${qtd ? `${contar(qtd, 'atendimento', 'atendimentos')} em ${contar(planos, 'convênio', 'convênios')}` : 'Role e diga quantos você fez'}</small></div>
      <${Botao} onClick=${salvar} disabled=${!qtd || salvando}>${salvando ? 'Anotando' : 'Anotar'}<//>
    </div>
    </div><${DoDia} d=${d} data=${r.data} /></div>

    ${escolhendo && html`<${Janela} titulo="Onde você atendeu?" aoFechar=${() => setEscolhendo(false)}>
      ${qtd > 0 && html`<p>As quantidades que você já contou continuam na tela.</p>`}
      <ul class="escolha">${d.unidades.filter((u) => u.ativo).map((u) => html`<li key=${u.id}><h3>${u.nome}</h3>${u.locais.filter((l) => l.ativo).map((l) => html`<button type="button" key=${l.id} aria-pressed=${String(l.id === local.id)} onClick=${() => trocarLugar(u, l)}>
        <${Icone} nome="map-pin" />${d.nomes.local(l.id)}${l.id === local.id && html`<${Icone} nome="check" />`}</button>`)}</li>`)}</ul><//>`}
  </div>`;
}

/** O canhoto se solta da folha e vai para onde a anotação ficou: a lista do dia no computador, o recado no celular. */
function destacar(e) {
  vibrar([10, 40, 14]);
  if (!e) return;
  const de = e.getBoundingClientRect(), lista = document.querySelector('.do-dia h2')?.getBoundingClientRect();
  const aoLado = lista && lista.left > de.right;
  const x = aoLado ? lista.left + lista.width / 2 - de.left - de.width / 2 : 0, y = (aoLado ? lista.bottom + 40 : 40) - de.top - de.height / 2;
  despedir(e, [{ transform: 'none', opacity: 1, easing: 'cubic-bezier(.3, 0, .6, 1)' }, { transform: 'translateY(-12px) rotate(-1.2deg)', opacity: 1, offset: 0.22, easing: 'cubic-bezier(.6, 0, .8, .5)' }, { transform: `translate(${x}px, ${y}px) scale(.35) rotate(3deg)`, opacity: 0 }], { ms: 560, curva: 'linear', dentroDe: 'lancar' });
}

// O que já foi lançado no dia, de todas as unidades. Evita contar o mesmo atendimento duas vezes.
function DoDia({ d, data }) {
  const lugares = usarAcomodar();
  const doDia = d.lancamentos.filter((l) => l.data === data);
  const quando = data === d.hoje ? 'hoje' : data === somarDias(d.hoje, -1) ? 'ontem' : `em ${dataLonga(data)}`;
  const soma = (lista) => lista.reduce((s, l) => s + l.qtd * l.valorUnit, 0);
  const juntar = (lista, chave) => { const m = new Map(); for (const l of lista) m.set(chave(l), [...(m.get(chave(l)) ?? []), l]); return [...m.values()]; };
  return html`<aside class="do-dia" aria-label="Já anotado neste dia">
    <h2>Já anotado ${quando}</h2>
    ${!doDia.length ? html`<p>Nada ainda. O que você anotar aparece aqui.</p>` : html`
      <p>${contar(doDia.reduce((s, l) => s + l.qtd, 0), 'atendimento', 'atendimentos')} somando ${real(soma(doDia))}.</p>
      <div ref=${lugares}>${juntar(doDia, (l) => l.localId).map((lugar) => html`<section key=${lugar[0].localId}>
        <h3>${d.nomes.unidade(lugar[0].unidadeId)}</h3><small>${d.nomes.local(lugar[0].localId)}</small>
        <ul>${juntar(lugar, (l) => `${l.convenioId}|${l.procedimentoId}`).map((g) => html`<li key=${`${g[0].convenioId}|${g[0].procedimentoId}`}>
          <span>${g.reduce((s, l) => s + l.qtd, 0)} ${d.nomes.procedimento(g[0].procedimentoId)}<small>${d.nomes.convenio(g[0].convenioId)}</small></span><b>${real(soma(g))}</b></li>`)}</ul>
      </section>`)}</div>
      <a class="mais" href=${`#/dia/${data}`}>Corrigir algo que anotei</a>`}
  </aside>`;
}
