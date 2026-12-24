import { useEffect, useMemo, useState } from '../../vendor/hooks.js';
import { Bolao, Botao, Campo, CampoDinheiro, Contador, html, Icone, ir, Janela, Segmentos, usarRota, Vazio } from '../ui.js';
import { aceita, contar, dataCurta, dataLonga, diaValido, real, somarDias, valorCombinado } from '../dominio.js';
import { api, avisar, gravar, lancar, memoria, recarregar, tentar, usarDados } from '../loja.js';

const chaveLinha = (convenioId, procedimentoId) => `${convenioId}|${procedimentoId}`;

export function Lancar() {
  const d = usarDados();
  const opcoes = useMemo(() => d.unidades.filter((u) => u.ativo).flatMap((u) => u.locais.filter((l) => l.ativo).map((l) => ({ unidade: u, local: l }))), [d.unidades]);
  const { busca } = usarRota();
  const [guardado] = useState(() => memoria.ler('mc.rascunho', null));
  const pedido = diaValido(busca.dia) && busca.dia <= d.hoje ? busca.dia : null; // veio do calendário
  const outroRascunho = pedido && guardado && guardado.data !== pedido;
  const [r, setR] = useState(() => (guardado && !outroRascunho ? guardado : { data: pedido ?? d.hoje, localId: memoria.ler('mc.local', null), linhas: {}, turno: '', observacao: '' }));
  useEffect(() => {
    if (outroRascunho) avisar(`Você tinha contado atendimentos do dia ${dataCurta(guardado.data)} sem anotar.`, { acao: { nome: 'Voltar a eles', fazer: () => setR(guardado) } });
  }, []);
  const [convenioId, setConvenioId] = useState(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [todos, setTodos] = useState(false);
  const [outroDia, setOutroDia] = useState(false);
  const [maisConvenios, setMaisConvenios] = useState(false);
  const [estado, setEstado] = useState('livre'); // livre, salvando, destacado
  useEffect(() => memoria.guardar('mc.rascunho', Object.keys(r.linhas).length ? r : null), [r]);

  const atual = opcoes.find((o) => o.local.id === r.localId) ?? opcoes[0];
  if (!atual) {
    return html`<${Vazio} titulo="Cadastre onde você atende" acao=${html`<${Botao} icone="buildings" onClick=${() => ir('unidades?nova=1')}>Cadastrar unidade<//>`}>
      Para anotar, eu preciso saber em que lugar e cidade você atendeu.<//>`;
  }
  const { unidade, local } = atual;
  // Os mais usados neste local vêm primeiro.
  const usoConvenio = new Map();
  for (const l of d.lancamentos) if (l.unidadeId === unidade.id) usoConvenio.set(l.convenioId, (usoConvenio.get(l.convenioId) ?? 0) + 1);
  const convenios = d.convenios.filter((c) => c.ativo && aceita(unidade, c.id)).sort((a, b) => (usoConvenio.get(b.id) ?? 0) - (usoConvenio.get(a.id) ?? 0));
  const convenio = convenios.find((c) => c.id === convenioId) ?? convenios[0];

  const valorDe = (cId, pId) => r.linhas[chaveLinha(cId, pId)]?.valor ?? valorCombinado(d.valores, { unidadeId: unidade.id, localId: local.id, convenioId: cId, procedimentoId: pId });
  const mexer = (cId, pId, mudanca) => setR((x) => {
    const k = chaveLinha(cId, pId);
    const linhas = { ...x.linhas, [k]: { qtd: 0, ...x.linhas[k], ...mudanca } };
    return { ...x, localId: local.id, linhas };
  });

  const cheias = Object.entries(r.linhas).filter(([, l]) => l.qtd > 0).map(([k, l]) => { const [cId, pId] = k.split('|'); return { ...l, convenioId: cId, procedimentoId: pId, valor: valorDe(cId, pId) }; })
    .filter((l) => convenios.some((c) => c.id === l.convenioId));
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

  const anterior = useMemo(() => {
    const doLocal = d.lancamentos.filter((l) => l.localId === local.id && l.data < r.data);
    const dia = doLocal.reduce((m, l) => (l.data > m ? l.data : m), '');
    return dia ? { dia, itens: doLocal.filter((l) => l.data === dia) } : null;
  }, [d.lancamentos, local.id, r.data]);

  function repetir() {
    const linhas = {};
    for (const l of anterior.itens) { const k = chaveLinha(l.convenioId, l.procedimentoId); linhas[k] = { qtd: (linhas[k]?.qtd ?? 0) + l.qtd }; }
    setR((x) => ({ ...x, localId: local.id, linhas }));
  }

  async function salvar() {
    if (semValor.length) {
      setConvenioId(semValor[0].convenioId);
      setTodos(true);
      return avisar(`Falta o valor de ${d.nomes.procedimento(semValor[0].procedimentoId)} em ${d.nomes.convenio(semValor[0].convenioId)}.`, { erro: true });
    }
    setEstado('salvando');
    const lista = cheias.map((l) => ({
      id: crypto.randomUUID?.() ?? idReserva(), data: r.data, unidadeId: unidade.id, localId: local.id, convenioId: l.convenioId, procedimentoId: l.procedimentoId,
      qtd: l.qtd, valorUnit: l.valor, turno: d.usuario.campos.turno ? r.turno : '', referencia: d.usuario.campos.referencia ? l.referencia ?? '' : '', observacao: d.usuario.campos.observacao ? r.observacao : '',
    }));
    const novos = cheias.filter((l) => l.definir).map((l) => ({ unidadeId: unidade.id, localId: null, convenioId: l.convenioId, procedimentoId: l.procedimentoId, valor: l.valor }));
    try {
      const { guardadoNoAparelho } = await lancar(lista);
      if (novos.length && !guardadoNoAparelho) await tentar(() => gravar('PUT', 'valores', { lista: novos }));
      setEstado('destacado');
      memoria.guardar('mc.local', local.id);
      setTimeout(() => { setR({ data: r.data, localId: local.id, linhas: {}, turno: r.turno, observacao: '' }); setEstado('livre'); }, 450);
      avisar(guardadoNoAparelho ? `${contar(qtd, 'atendimento guardado', 'atendimentos guardados')} no aparelho. Envio quando a internet voltar.` : `${contar(qtd, 'atendimento anotado', 'atendimentos anotados')}.`,
        guardadoNoAparelho ? {} : { acao: { nome: 'Desfazer', fazer: () => tentar(async () => { for (const l of lista) await api('DELETE', `lancamentos/${l.id}`); await recarregar(); avisar('Pronto, desfiz.'); }) } });
    } catch (e) {
      setEstado('livre');
      avisar(e.message, { erro: true });
    }
  }

  const ontem = somarDias(d.hoje, -1);
  const poucos = convenios.length <= 6 || maisConvenios;
  const naTela = poucos ? convenios : convenios.filter((c, i) => i < 5 || c.id === convenio.id || cheias.some((l) => l.convenioId === c.id));

  return html`<div class="lancar">
    <header class="lancar-topo"><h1>O que você atendeu?</h1>
      <a class="falar" href="#/assistente"><${Icone} nome="microphone" />Prefiro falar ou escrever</a></header>

    <div class="lancar-corpo"><div>
    <div class="folha bloco">
      <h2 class="passo"><b>1</b>Quando e onde</h2>
      <div class="dias"><${Segmentos} rotulo="Dia" valor=${outroDia ? 'outro' : r.data === d.hoje ? 'hoje' : r.data === ontem ? 'ontem' : 'outro'} opcoes=${[['hoje', 'Hoje'], ['ontem', 'Ontem'], ['outro', 'Outro dia']]}
        aoMudar=${(v) => { setOutroDia(v === 'outro'); if (v !== 'outro') setR((x) => ({ ...x, data: v === 'hoje' ? d.hoje : ontem })); }} />
        ${(outroDia || (r.data !== d.hoje && r.data !== ontem)) && html`<label class="data-livre"><span class="so-leitor">Data do atendimento</span><input type="date" value=${r.data} max=${d.hoje} onInput=${(e) => e.target.value && setR((x) => ({ ...x, data: e.target.value }))} /></label>`}</div>
      <button type="button" class="timbre" onClick=${() => setEscolhendo(true)} disabled=${opcoes.length < 2}>
        <${Icone} nome="map-pin" tam=${26} /><span><strong>${unidade.nome}</strong><small>${d.nomes.local(local.id)}</small></span>
        ${opcoes.length > 1 && html`<span class="timbre-trocar">Trocar</span>`}
      </button>

      ${!convenios.length ? html`<${Vazio} titulo="Nenhum convênio ligado aqui" acao=${html`<${Botao} onClick=${() => ir(`unidades/${unidade.id}`)}>Escolher convênios<//>`}>Ligue os convênios que ${unidade.nome} atende.<//>` : html`
      <h2 class="passo"><b>2</b>Qual convênio</h2>
      <div class="fichas grandes" role="group" aria-label="Convênio">${naTela.map((c) => {
        const n = cheias.filter((l) => l.convenioId === c.id).reduce((s, l) => s + l.qtd, 0);
        return html`<button type="button" key=${c.id} aria-pressed=${String(c.id === convenio.id)} onClick=${() => { setConvenioId(c.id); setTodos(false); }}>${c.nome}${n > 0 && html`<b>${n}</b>`}</button>`;
      })}${naTela.length < convenios.length && html`<button type="button" class="ver-todos" onClick=${() => setMaisConvenios(true)}>Ver os ${convenios.length}</button>`}<${Bolao} /></div>

      <h2 class="passo"><b>3</b>Quantos você fez</h2>
      ${anterior && !qtd && html`<button type="button" class="repetir" onClick=${repetir}><${Icone} nome="arrow-counter-clockwise" tam=${18} />Foi igual ao dia ${dataCurta(anterior.dia)}</button>`}

      <ul class="linhas">${visiveis.map((p) => {
        const linha = r.linhas[chaveLinha(convenio.id, p.id)] ?? { qtd: 0 };
        const valor = valorDe(convenio.id, p.id);
        const pedeValor = linha.qtd > 0 && (linha.definir || valor == null || d.usuario.campos.valor);
        return html`<li key=${convenio.id + p.id} class=${linha.qtd ? 'tem' : ''}>
          <div class="linha-nome"><strong>${p.nome}</strong><small>${valor == null ? `Ainda sem valor` : `${real(valor)} cada`}</small></div>
          <${Contador} rotulo=${p.nome} valor=${linha.qtd} aoMudar=${(n) => mexer(convenio.id, p.id, { qtd: n })} />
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

    <div class=${`canhoto ${qtd ? 'tem' : ''} ${estado}`} aria-live="polite">
      <div><strong>${real(total)}</strong><small>${qtd ? `${contar(qtd, 'atendimento', 'atendimentos')} em ${contar(new Set(cheias.map((l) => l.convenioId)).size, 'convênio', 'convênios')}` : 'Toque no + para contar'}</small></div>
      <${Botao} onClick=${salvar} disabled=${!qtd || estado !== 'livre'}>${estado === 'salvando' ? 'Anotando' : 'Anotar'}<//>
    </div>
    </div><${DoDia} d=${d} data=${r.data} /></div>

    ${escolhendo && html`<${Janela} titulo="Onde você atendeu?" aoFechar=${() => setEscolhendo(false)}>
      ${qtd > 0 && html`<p>As quantidades que você já contou continuam na tela.</p>`}
      <ul class="escolha">${d.unidades.filter((u) => u.ativo).map((u) => html`<li key=${u.id}><h3>${u.nome}</h3>${u.locais.filter((l) => l.ativo).map((l) => html`<button type="button" key=${l.id} aria-pressed=${String(l.id === local.id)} onClick=${() => { setR((x) => ({ ...x, localId: l.id })); setConvenioId(null); setEscolhendo(false); }}>
        <${Icone} nome="map-pin" />${d.nomes.local(l.id)}${l.id === local.id && html`<${Icone} nome="check" />`}</button>`)}</li>`)}</ul><//>`}
  </div>`;
}

// O que já foi lançado no dia, de todas as unidades. Evita contar o mesmo atendimento duas vezes.
function DoDia({ d, data }) {
  const doDia = d.lancamentos.filter((l) => l.data === data);
  const quando = data === d.hoje ? 'hoje' : data === somarDias(d.hoje, -1) ? 'ontem' : `em ${dataLonga(data)}`;
  const soma = (lista) => lista.reduce((s, l) => s + l.qtd * l.valorUnit, 0);
  const juntar = (lista, chave) => { const m = new Map(); for (const l of lista) m.set(chave(l), [...(m.get(chave(l)) ?? []), l]); return [...m.values()]; };
  return html`<aside class="do-dia" aria-label="Já anotado neste dia">
    <h2>Já anotado ${quando}</h2>
    ${!doDia.length ? html`<p>Nada ainda. O que você anotar aparece aqui.</p>` : html`
      <p>${contar(doDia.reduce((s, l) => s + l.qtd, 0), 'atendimento', 'atendimentos')} somando ${real(soma(doDia))}.</p>
      ${juntar(doDia, (l) => l.localId).map((lugar) => html`<section key=${lugar[0].localId}>
        <h3>${d.nomes.unidade(lugar[0].unidadeId)}</h3><small>${d.nomes.local(lugar[0].localId)}</small>
        <ul>${juntar(lugar, (l) => `${l.convenioId}|${l.procedimentoId}`).map((g) => html`<li key=${g[0].id}>
          <span>${g.reduce((s, l) => s + l.qtd, 0)} ${d.nomes.procedimento(g[0].procedimentoId)}<small>${d.nomes.convenio(g[0].convenioId)}</small></span><b>${real(soma(g))}</b></li>`)}</ul>
      </section>`)}
      <a class="mais" href=${`#/dia/${data}`}>Corrigir algo que anotei</a>`}
  </aside>`;
}

// randomUUID só existe em endereço seguro (https ou localhost); no teste pela rede local usa este.
const idReserva = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));
