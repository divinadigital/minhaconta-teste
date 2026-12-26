import { useEffect, useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Bolao, Botao, BotaoIcone, Cabeca, Campo, CampoDinheiro, confirmar, ErroForm, html, Icone, Interruptor, ir, Janela, Segmentos, usarComputador, usarFormulario, usarRota, VALOR_INVALIDO, Vazio } from '../ui.js';
import { aceita, contar, dinheiroParaCampo, real, semAcento, TIPOS, UFS, valorCombinado } from '../dominio.js';
import { api, avisar, carregarCatalogo, gravar, gravarNaHora, recarregar, tentar, usarDados } from '../loja.js';
import { planoCom } from '../planos.js';
import { resumoCurto } from './assinatura.js';
import { Perfil } from './menu.js';

/* ---------- menu do celular ---------- */

export function Cadastros() {
  const d = usarDados();
  const n = (l) => l.filter((x) => x.ativo).length;
  const itens = [
    ['assistente', 'chat-circle-text', 'Assistente', 'Conte por texto, voz ou foto'],
    ['lembretes', 'bell', 'Lembretes e WhatsApp', 'Escolha o que quer receber'],
    ['numeros', 'chart-bar', 'Meus números', 'Gráficos e comparações'],
    ['lancamentos', 'notebook', 'Tudo que anotei', contar(d.lancamentos.length, 'registro', 'registros')],
    ['unidades', 'buildings', 'Onde eu atendo', contar(n(d.unidades), 'lugar', 'lugares')],
    ['convenios', 'identification-card', 'Convênios', `${contar(n(d.convenios), 'ligado', 'ligados')}, com os valores`],
    ['procedimentos', 'stethoscope', 'O que eu faço', 'Consultas, exames e procedimentos'],
    ['campos', 'sliders-horizontal', 'O que anotar', 'Ligue só o que você usa'],
    ['conta', 'user-circle', 'Minha conta', 'Sua foto, letra maior e tema'],
    ['assinatura', 'credit-card', 'Assinatura', resumoCurto(d)],
    ['dia', 'calendar-blank', 'Calendário', 'O que você fez em cada dia', 'so-celular'],
  ];
  return html`<div><${Cabeca} titulo="Mais" /><${Perfil} usuario=${d.usuario} class="folha so-celular" />
    <ul class="mais-opcoes">${itens.map(([rota, icone, nome, texto, classe]) => html`<li key=${rota} class=${classe}><a class="folha" href=${`#/${rota}`}><${Icone} nome=${icone} tam=${30} /><strong>${nome}</strong><small>${texto}</small></a></li>`)}</ul></div>`;
}

/** Botão de excluir com pergunta antes. Um toque duplo não apaga duas vezes. */
function Excluir({ nome, texto, caminho, aviso, depois, children }) {
  const [ocupado, setOcupado] = useState(false);
  const perguntando = useRef(false);
  async function excluir() {
    if (perguntando.current) return;
    perguntando.current = true;
    if (await confirmar({ titulo: `Excluir ${nome}?`, acao: 'Excluir', perigo: true, texto })) {
      setOcupado(true);
      await tentar(async () => { await api('DELETE', caminho); depois(); avisar(aviso); await recarregar().catch(() => {}); });
      setOcupado(false);
    }
    perguntando.current = false;
  }
  return html`<${Botao} estilo="fantasma" class="largo" icone="trash" ocupado=${ocupado} onClick=${excluir}>${children}<//>`;
}
const PERDE_VALORES = 'Os valores combinados com ele também são apagados. Não dá para recuperar.';

/* ---------- convênios ---------- */

const POR_VEZ = 60;
export function Convenios() {
  const d = usarDados();
  const [catalogo, setCatalogo] = useState(null);
  const [falha, setFalha] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [editando, setEditando] = useState(null);
  useEffect(() => { carregarCatalogo().then(setCatalogo, (e) => setFalha(e.message)); }, []);

  const lista = useMemo(() => {
    const meus = new Map(d.convenios.map((c) => [c.id, c]));
    const base = (catalogo ?? []).map((c) => ({ ...c, ativo: meus.get(c.id)?.ativo ?? false }));
    return [...d.convenios.filter((c) => c.proprio || !catalogo), ...base]
      .map((c) => ({ ...c, chave: semAcento(`${c.nome} ${c.razaoSocial ?? ''} ${c.registroAns ?? ''}`) }));
  }, [catalogo, d.convenios]);
  const tipos = [...new Set(lista.map((c) => c.modalidade).filter(Boolean))].sort();
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  // Quem começa com a busca vem antes, depois quem tem no nome, por fim quem só tem na razão social.
  const distancia = (c) => { const n = semAcento(c.nome); return !termos.length || n.startsWith(termos.join(' ')) ? 0 : termos.every((x) => n.includes(x)) ? 1 : 2; };
  const achados = lista.filter((c) => (!tipo || c.modalidade === tipo) && termos.every((t) => c.chave.includes(t))).sort((a, b) => distancia(a) - distancia(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  const ligados = achados.filter((c) => c.ativo);
  const outros = achados.filter((c) => !c.ativo);
  // Sem busca, os que quase todo médico atende vêm antes das centenas de operadoras menores.
  const conhecido = (c) => c.proprio || c.id.startsWith('cat-');
  const grupos = (termos.length ? [['Outros convênios', outros]] : [['Mais conhecidos', outros.filter(conhecido)], ['Restante da lista da ANS', outros.filter((c) => !conhecido(c))]]).filter(([, itens]) => itens.length);
  const comValor = new Map(); // convênio: o que já tem valor nele
  for (const v of d.valores) comValor.set(v.convenioId, (comValor.get(v.convenioId) ?? new Set()).add(v.procedimentoId));
  const existe = lista.some((c) => semAcento(c.nome) === semAcento(busca.trim()));

  const trocar = (c, ativo) => {
    const jaTem = d.convenios.some((x) => x.id === c.id);
    return gravarNaHora((x) => ({ ...x, convenios: jaTem ? x.convenios.map((y) => (y.id === c.id ? { ...y, ativo } : y)) : [...x.convenios, { id: c.id, nome: c.nome, modalidade: c.modalidade, proprio: false, ativo }] }), 'PUT', `convenios/${c.id}/ativo`, { ativo });
  };
  const cadastrando = useRef(false);
  async function adicionar(nome) {
    if (cadastrando.current) return;
    cadastrando.current = true;
    await tentar(async () => { const { id } = await gravar('POST', 'convenios', { nome }); avisar(`${nome} cadastrado. Agora coloque os valores.`); ir(`convenios/${id}`); });
    cadastrando.current = false;
  }

  const linha = (c) => html`<li key=${c.id}><${Interruptor} ligado=${c.ativo} rotulo=${c.nome} ajuda=${[c.modalidade, c.registroAns && `ANS ${c.registroAns}`, c.uf].filter(Boolean).join(', ')} aoMudar=${(v) => trocar(c, v)} />
    ${c.ativo ? html`<a class="ver-valores" href=${`#/convenios/${c.id}`}>${comValor.has(c.id) ? contar(comValor.get(c.id).size, 'valor', 'valores') : 'Colocar valores'}<span class="so-leitor"> de ${c.nome}</span><${Icone} nome="caret-right" tam=${14} /></a>`
      : c.proprio && html`<${BotaoIcone} nome="pencil-simple" rotulo=${`Editar ${c.nome}`} onClick=${() => setEditando(c)} />`}</li>`;

  return html`<div>
    <${Cabeca} titulo="Convênios" texto="Ligue os que você atende e diga quanto cada um paga. Os desligados somem da tela Atendi, mas o histórico continua.">
      <${Botao} icone="plus" onClick=${() => setEditando({ nome: '' })}>Cadastrar convênio<//><//>
    <div class="busca"><${Icone} nome="magnifying-glass" /><input type="search" placeholder="Buscar pelo nome ou registro ANS" aria-label="Buscar convênio" value=${busca} onInput=${(e) => { setBusca(e.target.value); }} /></div>
    ${tipos.length > 1 && html`<div class="fichas rolante" role="group" aria-label="Tipo de convênio"><button type="button" aria-pressed=${String(!tipo)} onClick=${() => setTipo('')}>Todos</button>${tipos.map((t) => html`<button type="button" key=${t} aria-pressed=${String(t === tipo)} onClick=${() => { setTipo(t === tipo ? '' : t); }}>${t}</button>`)}<${Bolao} /></div>`}
    ${falha && html`<${ErroForm}>${falha}<//>`}
    ${busca.trim() && !existe && catalogo && html`<button type="button" class="adicionar" onClick=${() => adicionar(busca.trim())}><${Icone} nome="plus" />Cadastrar “${busca.trim()}” como novo convênio</button>`}
    <div class="duas-listas">
      <section><h2 class="lista-titulo">Você atende <b>${ligados.length}</b></h2>${ligados.length ? html`<ul class="folha lista-liga">${ligados.map(linha)}</ul>` : html`<p class="calmo">Nenhum ligado${busca || tipo ? ' neste filtro' : ''}.</p>`}</section>
      <div>${grupos.map(([titulo, itens]) => html`<${GrupoConvenios} key=${`${titulo}|${tipo}|${busca}`} titulo=${titulo} itens=${itens} linha=${linha} />`)}</div>
    </div>
    ${editando && html`<${EditarConvenio} c=${editando} aoFechar=${() => setEditando(null)} />`}
  </div>`;
}

function GrupoConvenios({ titulo, itens, linha }) {
  const [quantos, setQuantos] = useState(POR_VEZ);
  return html`<section><h2 class="lista-titulo">${titulo} <b>${itens.length}</b></h2>
    <ul class="folha lista-liga">${itens.slice(0, quantos).map(linha)}</ul>
    ${itens.length > quantos && html`<${Botao} estilo="secundario" class="largo" onClick=${() => setQuantos(quantos + POR_VEZ)}>Mostrar mais ${Math.min(POR_VEZ, itens.length - quantos)}<//>`}</section>`;
}

function EditarConvenio({ c, aoFechar }) {
  const form = usarFormulario({ nome: c.nome });
  return html`<${Janela} titulo=${c.id ? 'Editar convênio' : 'Cadastrar convênio'} aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => {
    const r = await gravar(c.id ? 'PUT' : 'POST', c.id ? `convenios/${c.id}` : 'convenios', f);
    avisar(c.id ? 'Nome corrigido.' : `${f.nome.trim()} cadastrado. Agora coloque os valores.`);
    aoFechar();
    if (!c.id) ir(`convenios/${r.id}`);
  })}>
    <${Campo} rotulo="Nome do convênio" ajuda="Só você vê este cadastro."><input required maxlength="120" autofocus ...${form.campo('nome')} /><//>
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>${c.id ? 'Salvar' : 'Cadastrar'}<//>
    ${c.id && html`<${Excluir} nome=${c.nome} texto=${PERDE_VALORES} caminho=${`convenios/${c.id}`} aviso="Convênio excluído." depois=${() => { aoFechar(); ir('convenios'); }}>Excluir convênio<//>`}
  </form><//>`;
}

/* ---------- unidades ---------- */

const TIPOS_UNIDADE = { hospital: 'Hospital', clinica: 'Clínica', laboratorio: 'Laboratório ou centro de exames', consultorio: 'Consultório', outro: 'Outro' };

export function Unidades() {
  const d = usarDados();
  const { busca } = usarRota();
  const [nova, setNova] = useState(Boolean(busca.nova));
  useEffect(() => { if (busca.nova) history.replaceState(null, '', '#/unidades'); }, []); // o Voltar do celular não pode reabrir o cadastro vazio
  const trocar = (u, ativo) => gravarNaHora((x) => ({ ...x, unidades: x.unidades.map((y) => (y.id === u.id ? { ...y, ativo } : y)) }), 'PUT', `unidades/${u.id}`, { ...u, ativo });
  return html`<div>
    <${Cabeca} titulo="Onde eu atendo" texto="Cada lugar que te paga. O mesmo hospital pode ter endereços em várias cidades e estados."><${Botao} icone="plus" onClick=${() => setNova(true)}>Cadastrar unidade<//><//>
    ${!d.unidades.length ? html`<${Vazio} arte="lugar" titulo="Nenhuma unidade ainda" acao=${html`<${Botao} icone="buildings" onClick=${() => setNova(true)}>Cadastrar a primeira<//>`}>Cadastre o hospital, a clínica ou o consultório onde você atende.<//>`
      : html`<ul class="unidades">${d.unidades.map((u) => html`<li key=${u.id} class=${`folha ${u.ativo ? '' : 'desligada'}`}>
        <div class="unidade-topo"><a href=${`#/unidades/${u.id}`}><h2>${u.nome}</h2><small>${TIPOS_UNIDADE[u.tipo]}${u.ativo ? '' : '. Desligada'}</small></a><${Interruptor} escondeRotulo rotulo=${`Usar ${u.nome}`} ligado=${u.ativo} aoMudar=${(v) => trocar(u, v)} /></div>
        <ul class="locais-mini">${u.locais.map((l) => html`<li key=${l.id} class=${l.ativo ? '' : 'desligado'}><b>${l.uf}</b>${l.cidade}${l.nome && html`<small>${l.nome}</small>`}</li>`)}</ul>
        <a class="unidade-pe" href=${`#/unidades/${u.id}`}>${[contar(d.convenios.filter((c) => c.ativo && aceita(u, c.id)).length, 'convênio', 'convênios'), ...[d.valores.filter((v) => v.unidadeId === u.id).length].filter(Boolean).map((n) => contar(n, 'valor só daqui', 'valores só daqui'))].join(', ')}<${Icone} nome="caret-right" tam=${14} /></a></li>`)}</ul>`}
    ${nova && html`<${NovaUnidade} aoFechar=${() => setNova(false)} />`}
  </div>`;
}

const CamposUnidade = ({ form }) => html`
  <${Campo} rotulo="Nome da unidade" class="inteiro"><input required maxlength="120" placeholder="Hospital, clínica ou rede" ...${form.campo('nome')} /><//>
  <${Campo} rotulo="Tipo"><select value=${form.f.tipo} onChange=${(e) => form.setF((x) => ({ ...x, tipo: e.target.value }))}>${Object.entries(TIPOS_UNIDADE).map(([k, n]) => html`<option key=${k} value=${k}>${n}</option>`)}</select><//>
  <${Campo} rotulo="Paga em quantos dias" ajuda="Depois que o mês fecha."><input required inputmode="numeric" pattern="[0-9]{1,3}" ...${form.campo('prazoDias')} /><//>`;
const numero = (v, nome, min = 0) => {
  const n = parseInt(v, 10);
  if (!(n >= min && n <= 365)) throw new Error(`${nome}: use um número de ${min} a 365${min ? ', ou deixe em branco se não souber' : ''}.`);
  return n;
};

function CamposLocal({ l, mudar, tirar }) {
  return html`<div class="local-form">
    <${Campo} rotulo="Cidade"><input required maxlength="120" value=${l.cidade} onInput=${(e) => mudar({ cidade: e.target.value })} /><//>
    <${Campo} rotulo="Estado"><select required value=${l.uf} onChange=${(e) => mudar({ uf: e.target.value })}><option value="">UF</option>${UFS.map((u) => html`<option key=${u} value=${u}>${u}</option>`)}</select><//>
    <${Campo} rotulo="Bairro ou filial (opcional)"><input maxlength="120" value=${l.nome} onInput=${(e) => mudar({ nome: e.target.value })} /><//>
    ${tirar && html`<${BotaoIcone} nome="trash" rotulo="Tirar este local" onClick=${tirar} />`}</div>`;
}

function NovaUnidade({ aoFechar }) {
  const form = usarFormulario({ nome: '', tipo: 'hospital', prazoDias: '30' });
  const vazio = () => ({ k: Math.random(), cidade: '', uf: '', nome: '' });
  const [locais, setLocais] = useState([vazio()]);
  return html`<${Janela} titulo="Cadastrar unidade" larga aoFechar=${aoFechar}><form class="formulario" onSubmit=${form.enviar(async (f) => {
    const { id } = await gravar('POST', 'unidades', { ...f, prazoDias: numero(f.prazoDias, 'Prazo'), locais });
    avisar('Unidade cadastrada. Agora confira os convênios e os valores.');
    aoFechar();
    ir(`unidades/${id}`);
  })}>
    <${CamposUnidade} form=${form} />
    <div class="inteiro"><h3>Onde ela atende</h3><p class="dica-texto">Some um local para cada cidade ou filial em que você trabalha.</p>
      ${locais.map((l) => html`<${CamposLocal} key=${l.k} l=${l} mudar=${(m) => setLocais((ls) => ls.map((x) => (x.k === l.k ? { ...x, ...m } : x)))} tirar=${locais.length > 1 && (() => setLocais((ls) => ls.filter((x) => x.k !== l.k)))} />`)}
      <button type="button" class="adicionar" onClick=${() => setLocais([...locais, vazio()])}><${Icone} nome="plus" />Somar outra cidade</button></div>
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo inteiro" ocupado=${form.ocupado}>Cadastrar unidade<//>
  </form><//>`;
}

export function Unidade({ id }) {
  const d = usarDados();
  const u = d.mapas.unidades.get(id);
  if (!u) return html`<${Vazio} titulo="Unidade não encontrada" acao=${html`<${Botao} onClick=${() => ir('unidades')}>Ver unidades<//>`}>Ela pode ter sido excluída.<//>`;
  return html`<${DetalheUnidade} key=${id} u=${u} d=${d} />`;
}

function DetalheUnidade({ u, d }) {
  const form = usarFormulario({ ...u, prazoDias: String(u.prazoDias), prazoContestacaoDias: u.prazoContestacaoDias == null ? '' : String(u.prazoContestacaoDias) });
  const [local, setLocal] = useState(null);
  const trocarLocal = (l, ativo) => gravarNaHora((x) => ({ ...x, unidades: x.unidades.map((y) => (y.id === u.id ? { ...y, locais: y.locais.map((z) => (z.id === l.id ? { ...z, ativo } : z)) } : y)) }), 'PUT', `locais/${l.id}`, { ...l, ativo });
  const mudarConvenio = (convenioId, m) => {
    const antes = u.convenios.find((c) => c.convenioId === convenioId) ?? { convenioId, ativo: true, prazoDias: null };
    const novo = { ...antes, ...m };
    return gravarNaHora((x) => ({ ...x, unidades: x.unidades.map((y) => (y.id === u.id ? { ...y, convenios: [...y.convenios.filter((c) => c.convenioId !== convenioId), novo] } : y)) }), 'PUT', `unidades/${u.id}/convenios`, novo);
  };
  function mudarPrazo(e, convenioId, atual) {
    const t = e.target.value.trim(), n = Number(t);
    if (t && !(/^\d+$/.test(t) && n <= 365)) {
      e.target.value = atual ?? '';
      return avisar('Use de 0 a 365 dias.', { erro: true });
    }
    return mudarConvenio(convenioId, { prazoDias: t ? n : null });
  }
  async function excluir() {
    if (await confirmar({ titulo: `Excluir ${u.nome}?`, acao: 'Excluir', perigo: true, texto: 'Os locais e valores combinados desta unidade também são apagados. Isso só é possível se ela nunca teve lançamentos.' })) {
      await tentar(async () => { await api('DELETE', `unidades/${u.id}`); ir('unidades'); avisar('Unidade excluída.'); await recarregar().catch(() => {}); });
    }
  }
  const convenios = d.convenios.filter((c) => c.ativo);
  return html`<div>
    <${Cabeca} titulo=${u.nome} voltar=${['unidades', 'Onde eu atendo']} />
    <div class="unidade-grade">
      <section class="folha bloco"><h2>Locais de atendimento</h2>
        <ul class="lista-liga">${u.locais.map((l) => html`<li key=${l.id}><${Interruptor} ligado=${l.ativo} rotulo=${html`${l.cidade}/<wbr />${l.uf}`} ajuda=${l.nome} aoMudar=${(v) => trocarLocal(l, v)} /><${BotaoIcone} nome="pencil-simple" rotulo=${`Editar ${l.cidade}`} onClick=${() => setLocal(l)} /></li>`)}</ul>
        <button type="button" class="adicionar" onClick=${() => setLocal({ cidade: '', uf: '', nome: '' })}><${Icone} nome="plus" />Somar outra cidade</button></section>

      <section class="folha bloco"><h2>Convênios aceitos aqui</h2>
        ${convenios.length ? html`<ul class="lista-liga">${convenios.map((c) => { const x = u.convenios.find((y) => y.convenioId === c.id); return html`<li key=${c.id}><${Interruptor} ligado=${aceita(u, c.id)} rotulo=${c.nome} aoMudar=${(v) => mudarConvenio(c.id, { ativo: v })} />
          ${aceita(u, c.id) && html`<label class="prazo-mini"><span class="so-leitor">Prazo de ${c.nome} em dias</span><input inputmode="numeric" placeholder=${u.prazoDias} value=${x?.prazoDias ?? ''} onChange=${(e) => mudarPrazo(e, c.id, x?.prazoDias)} />dias</label>`}</li>`; })}</ul>
          <p class="dica-texto">Desligue os que não valem aqui. Preencha os dias só se o convênio pagar em prazo diferente do da unidade.</p>` : html`<p class="calmo">Você ainda não ligou nenhum convênio.</p>`}
        <a class="mais" href="#/convenios">Ligar outros convênios</a></section>
    </div>

    <${Valores} u=${u} d=${d} />

    <section class="folha bloco"><h2>Dados e contato do faturamento</h2>
      <form class="formulario" onSubmit=${form.enviar(async (f) => {
        await gravar('PUT', `unidades/${u.id}`, { ...f, ativo: u.ativo, prazoDias: numero(f.prazoDias, 'Prazo'), prazoContestacaoDias: String(f.prazoContestacaoDias).trim() ? numero(f.prazoContestacaoDias, 'Dias para contestar', 1) : null });
        avisar('Unidade atualizada.');
      })}>
        <${CamposUnidade} form=${form} />
        <${Campo} rotulo="Dias para contestar" ajuda=${`Está no contrato. ${d.acesso.tem('prazos') ? 'O app' : `No plano ${planoCom('prazos').nome}, o app`} conta dias corridos desde o dia em que o dinheiro caiu. Se o seu contrato conta de outro dia, ponha um número menor.`}><input inputmode="numeric" pattern="[0-9]{0,3}" placeholder="Não sei" ...${form.campo('prazoContestacaoDias')} /><//>
        <${Campo} rotulo="Contato"><input maxlength="120" placeholder="Nome ou setor" ...${form.campo('contatoNome')} /><//>
        <${Campo} rotulo="E-mail do contato"><input type="email" maxlength="200" ...${form.campo('contatoEmail')} /><//>
        <${Campo} rotulo="WhatsApp do contato"><input type="tel" maxlength="30" placeholder="(19) 90000-0000" ...${form.campo('contatoWhatsapp')} /><//>
        <${ErroForm}>${form.erro}<//>
        <div class="inteiro pe-form"><${Botao} tipo="submit" ocupado=${form.ocupado}>Salvar dados<//><${Botao} estilo="fantasma" icone="trash" onClick=${excluir}>Excluir unidade<//></div>
      </form></section>
    ${local && html`<${EditarLocal} l=${local} u=${u} aoFechar=${() => setLocal(null)} />`}
  </div>`;
}

function EditarLocal({ l, u, aoFechar }) {
  const form = usarFormulario({ ...l });
  return html`<${Janela} titulo=${l.id ? 'Editar local' : 'Somar outra cidade'} aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => {
    await gravar(l.id ? 'PUT' : 'POST', l.id ? `locais/${l.id}` : `unidades/${u.id}/locais`, f);
    avisar('Local salvo.');
    aoFechar();
  })}><${CamposLocal} l=${form.f} mudar=${(m) => form.setF((x) => ({ ...x, ...m }))} /><${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Salvar<//>
    ${l.id && u.locais.length > 1 && html`<${Excluir} nome=${`${l.nome ? `${l.nome}, ` : ''}${l.cidade}`} texto="Os valores combinados só deste local também são apagados. Não dá para recuperar." caminho=${`locais/${l.id}`} aviso="Local excluído." depois=${aoFechar}>Excluir local<//>`}</form><//>`;
}

/* ---------- valores ---------- */

const CHAVE_VALOR = ['unidadeId', 'localId', 'convenioId', 'procedimentoId'];
const acharValor = (d, k) => d.valores.find((v) => CHAVE_VALOR.every((c) => (v[c] ?? null) === k[c]))?.valor ?? null;
async function salvarValor(d, k, valor, invalido) {
  if (invalido) return avisar(VALOR_INVALIDO, { erro: true });
  if (valor === acharValor(d, k)) return;
  const igual = (v) => CHAVE_VALOR.every((c) => (v[c] ?? null) === k[c]);
  await gravarNaHora((x) => ({ ...x, valores: [...x.valores.filter((v) => !igual(v)), ...(valor == null ? [] : [{ ...k, valor }])] }), 'PUT', 'valores', { lista: [{ ...k, valor }] });
}

/** Uma linha para cada coisa que o médico faz e uma coluna para cada convênio ou lugar. Cada coluna traz a chave (k) do que guarda. */
function TabelaValores({ d, colunas, nota, igual = 'Igual a todos' }) {
  const grupos = Object.entries(TIPOS).map(([tipo, t]) => [t.plural, d.procedimentos.filter((p) => p.ativo && p.tipo === tipo)]).filter(([, lista]) => lista.length);
  return html`<div class="rola"><table class=${`valores ${colunas.length === 1 ? 'so-uma' : ''}`}><thead class=${colunas.length === 1 ? 'so-leitor' : ''}><tr><th scope="col">O que você faz</th>${colunas.map((c) => html`<th scope="col" key=${c.id}>${c.titulo}</th>`)}</tr></thead>
    ${grupos.map(([titulo, lista]) => html`<tbody key=${titulo}>${grupos.length > 1 && html`<tr class="valores-grupo"><th scope="rowgroup" colspan=${colunas.length + 1}>${titulo}</th></tr>`}
      ${lista.map((p) => html`<tr key=${p.id}><th scope="row">${p.nome}${nota?.(p)}</th>${colunas.map((c) => {
        const k = { ...c.k, procedimentoId: p.id }, valor = acharValor(d, k), vale = valor ?? valorCombinado(d.valores, k);
        const nosLocais = c.k.unidadeId && !c.k.localId ? d.valores.filter((v) => v.localId && ['unidadeId', 'convenioId', 'procedimentoId'].every((x) => v[x] === k[x])) : [];
        return html`<td key=${c.id}><${CampoDinheiro} rotulo=${`${p.nome}, ${c.titulo}`} valor=${valor} placeholder=${dinheiroParaCampo(vale) || '0,00'} aoSair=${(v, invalido) => salvarValor(d, k, v, invalido)} />${valor == null && vale != null && html`<small>${igual}</small>`}${nosLocais.map((v) => html`<small key=${v.localId}>${d.nomes.local(v.localId)}: ${real(v.valor)}</small>`)}</td>`;
      })}</tr>`)}</tbody>`)}</table></div>`;
}

/** Na unidade: uma coluna por convênio no computador; no celular, um convênio por vez. */
function Valores({ u, d }) {
  const computador = usarComputador();
  const convenios = d.convenios.filter((c) => c.ativo && aceita(u, c.id));
  const [localId, setLocalId] = useState('');
  const [convenioId, setConvenioId] = useState('');
  if (!convenios.length || !d.procedimentos.some((p) => p.ativo)) return null;
  const visiveis = computador ? convenios : [convenios.find((c) => c.id === convenioId) ?? convenios[0]];
  return html`<section class="folha bloco"><h2>Quanto você recebe por atendimento</h2>
    <p class="dica-texto">Digite o valor que chega para você, já sem a parte da unidade. Salva sozinho. Mudar aqui não altera o que já foi lançado.</p>
    <div class="filtros">
      ${u.locais.length > 1 && html`<${Segmentos} rotulo="Local" valor=${localId} aoMudar=${setLocalId} opcoes=${[['', 'Todos os locais'], ...u.locais.map((l) => [l.id, d.nomes.local(l.id)])]} />`}
      ${!computador && html`<${Segmentos} rotulo="Convênio" valor=${visiveis[0].id} aoMudar=${setConvenioId} opcoes=${convenios.map((c) => [c.id, c.nome])} />`}
    </div>
    <${TabelaValores} key=${localId} d=${d} igual=${localId ? 'Igual aos outros' : 'Valor do convênio'} colunas=${visiveis.map((c) => ({ id: c.id, titulo: c.nome, k: { unidadeId: u.id, localId: localId || null, convenioId: c.id } }))} /></section>`;
}

/** Dentro do convênio: o valor de cada consulta, exame e procedimento. Vale em todo lugar, menos onde houver um próprio. */
export function Convenio({ id }) {
  const d = usarDados();
  const c = d.mapas.convenios.get(id);
  const computador = usarComputador();
  const [lugarId, setLugarId] = useState('');
  const [editando, setEditando] = useState(null); // 'nome' ou 'procedimento'
  if (!c) return html`<${Vazio} titulo="Convênio não encontrado" acao=${html`<${Botao} onClick=${() => ir('convenios')}>Ver convênios<//>`}>Ele pode ter sido excluído.<//>`;

  const aceitam = d.unidades.filter((u) => u.ativo && aceita(u, id));
  const proprios = d.valores.filter((v) => v.convenioId === id && v.unidadeId != null);
  const lugares = aceitam.length > 1 || proprios.some((v) => aceitam.some((u) => u.id === v.unidadeId)) ? aceitam : [];
  const colunas = [{ id: '', titulo: 'Todos os lugares', k: { unidadeId: null, localId: null, convenioId: id } }, ...lugares.map((u) => ({ id: u.id, titulo: u.nome, k: { unidadeId: u.id, localId: null, convenioId: id } }))];
  const coluna = colunas.find((x) => x.id === lugarId) ?? colunas[0];
  // No celular só cabe um lugar por vez: em "Todos os lugares", a lista avisa onde o valor é outro.
  const outros = (p) => lugares.map((u) => [u, acharValor(d, { unidadeId: u.id, localId: null, convenioId: id, procedimentoId: p.id })]).filter(([, v]) => v != null);
  return html`<div class=${lugares.length ? '' : 'estreita'}>
    <${Cabeca} titulo=${c.nome} voltar=${['convenios', 'Convênios']} texto="Quanto este convênio paga por cada coisa que você faz.">
      ${c.proprio && html`<${Botao} estilo="secundario" icone="pencil-simple" onClick=${() => setEditando('nome')}>Editar nome<//>`}<//>
    <section class="folha bloco"><h2>Valor de cada atendimento</h2>
      <p class="dica-texto">${lugares.length ? 'Preencha “Todos os lugares”. Se algum lugar paga diferente, coloque o valor dele também.' : 'Digite o valor que chega para você.'} Salva sozinho, e o que você já anotou não muda.</p>
      ${!computador && lugares.length > 0 && html`<div class="filtros"><${Segmentos} rotulo="Lugar" valor=${coluna.id} aoMudar=${setLugarId} opcoes=${colunas.map((x) => [x.id, x.titulo])} /></div>`}
      <${TabelaValores} key=${computador ? '' : coluna.id} d=${d} colunas=${computador ? colunas : [coluna]}
        nota=${computador || coluna.id ? null : (p) => outros(p).map(([u, v]) => html`<small key=${u.id}>${u.nome}: ${real(v)}</small>`)} />
      <button type="button" class="adicionar" onClick=${() => setEditando('procedimento')}><${Icone} nome="plus" />Cadastrar outra consulta, exame ou procedimento</button></section>
    ${editando === 'nome' && html`<${EditarConvenio} c=${c} aoFechar=${() => setEditando(null)} />`}
    ${editando === 'procedimento' && html`<${EditarProcedimento} p=${{ nome: '', tipo: 'exame', codigo: '' }} aoFechar=${() => setEditando(null)} />`}
  </div>`;
}

/* ---------- procedimentos ---------- */

export function Procedimentos() {
  const d = usarDados();
  const { busca } = usarRota();
  const [editando, setEditando] = useState(busca.novo ? { nome: '', tipo: 'exame', codigo: '' } : null);
  useEffect(() => { if (busca.novo) history.replaceState(null, '', '#/procedimentos'); }, []);
  const trocar = (p, ativo) => gravarNaHora((x) => ({ ...x, procedimentos: x.procedimentos.map((y) => (y.id === p.id ? { ...y, ativo } : y)) }), 'PUT', `procedimentos/${p.id}`, { ...p, ativo });
  return html`<div>
    <${Cabeca} titulo="O que eu faço" texto="As consultas, exames e procedimentos que você conta."><${Botao} icone="plus" onClick=${() => setEditando({ nome: '', tipo: 'exame', codigo: '' })}>Cadastrar<//><//>
    <div class="duas-listas">${Object.entries(TIPOS).map(([tipo, t]) => {
      const lista = d.procedimentos.filter((p) => p.tipo === tipo);
      return html`<section key=${tipo}><h2 class="lista-titulo">${t.plural} <b>${lista.length}</b></h2>${lista.length ? html`<ul class="folha lista-liga">${lista.map((p) => html`<li key=${p.id}><${Interruptor} ligado=${p.ativo} rotulo=${p.nome} ajuda=${p.codigo && `Código ${p.codigo}`} aoMudar=${(v) => trocar(p, v)} /><${BotaoIcone} nome="pencil-simple" rotulo=${`Editar ${p.nome}`} onClick=${() => setEditando(p)} /></li>`)}</ul>` : html`<p class="calmo">Nenhum cadastrado.</p>`}</section>`;
    })}</div>
    ${editando && html`<${EditarProcedimento} p=${editando} aoFechar=${() => setEditando(null)} />`}
  </div>`;
}

function EditarProcedimento({ p, aoFechar }) {
  const form = usarFormulario({ ...p });
  return html`<${Janela} titulo=${p.id ? 'Editar' : 'Cadastrar'} aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => {
    await gravar(p.id ? 'PUT' : 'POST', p.id ? `procedimentos/${p.id}` : 'procedimentos', f);
    avisar(`${f.nome.trim()} salvo.`);
    aoFechar();
  })}>
    <${Campo} rotulo="Nome"><input required maxlength="120" autofocus placeholder="Endoscopia, ultrassom, consulta" ...${form.campo('nome')} /><//>
    <${Campo} rotulo="Tipo"><select value=${form.f.tipo} onChange=${(e) => form.setF((x) => ({ ...x, tipo: e.target.value }))}>${Object.entries(TIPOS).map(([k, t]) => html`<option key=${k} value=${k}>${t.nome}</option>`)}</select><//>
    <${Campo} rotulo="Código TUSS (opcional)" ajuda="Ajuda a unidade a achar o item quando você cobrar."><input maxlength="30" inputmode="numeric" ...${form.campo('codigo')} /><//>
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Salvar<//>
    ${p.id && html`<${Excluir} nome=${p.nome} texto=${PERDE_VALORES} caminho=${`procedimentos/${p.id}`} aviso="Excluído." depois=${aoFechar}>Excluir<//>`}
  </form><//>`;
}

/* ---------- o que anotar ---------- */

const CAMPOS = [
  ['valor', 'Mudar o valor na hora', 'Mostra o preço de cada item na hora de anotar, para um dia fora do combinado.'],
  ['turno', 'Turno', 'Manhã, tarde ou noite.'],
  ['referencia', 'Número da guia ou iniciais', 'É a melhor prova na hora de cobrar. Use guia ou iniciais, nunca o nome completo do paciente.'],
  ['observacao', 'Observação', 'Um texto livre para o dia.'],
];
export function Campos() {
  const d = usarDados();
  const trocar = (c, v) => gravarNaHora((x) => ({ ...x, usuario: { ...x.usuario, campos: { ...x.usuario.campos, [c]: v } } }), 'PUT', 'conta', { campos: { [c]: v } });
  return html`<div class="estreita"><${Cabeca} titulo="O que anotar" texto="Dia, lugar, convênio e quantidade aparecem sempre. O resto, você escolhe." />
    <ul class="folha lista-liga">${CAMPOS.map(([c, nome, ajuda]) => html`<li key=${c}><${Interruptor} ligado=${d.usuario.campos[c]} rotulo=${nome} ajuda=${ajuda} aoMudar=${(v) => trocar(c, v)} /></li>`)}</ul></div>`;
}
