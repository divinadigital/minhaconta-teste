// Conversa com o assistente dentro do app. É a mesma conversa do WhatsApp, com o mesmo cérebro.
import { useEffect, useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Cabeca, html, Icone } from '../ui.js';
import { Ajudante } from '../desenhos.js';
import { conversar, frasesDeExemplo, ondeParar, plural, semEntender } from '../assistente.js';
import { aceita } from '../dominio.js';
import { PAGO_PELA_UNIDADE, PARTICULAR } from '../regras.js';
import { mensagemDoDia } from '../lembretes.js';
import { apagarLancamentos, api, avisar, contaAberta, lancar, recarregar, usarDados, usarLoja, usarSobre } from '../loja.js';
import { TESTE } from '../servidor.js';
import { reduzir } from '../foto.js';
import { NoPlano, SemAnotar } from './assinatura.js';

// A conversa mora fora da tela: quem sai enquanto ela responde encontra a resposta ao voltar. Some ao fechar o app.
const nova = (dono) => ({ dono, falas: [], estado: null, ocupado: false });
let guardada = nova(null);
let atual = null; // a tela aberta agora
let ultimaFala = 0;
const guardar = (novo) => { guardada = { ...guardada, ...novo }; atual?.(guardada); };
const dizer = (...falas) => guardar({ falas: [...guardada.falas, ...falas.map((f) => ({ id: ++ultimaFala, ...f }))].slice(-60) });

/** Responde a um pedido por vez. Se a pessoa sair da conta no meio, a resposta não aparece para quem entrar depois. */
async function responder(minha, fazer) {
  if (guardada.ocupado) return;
  const conta = contaAberta(), vale = () => contaAberta() === conta;
  dizer({ minha: true, ...minha });
  guardar({ ocupado: true });
  try {
    const { estado, respostas } = await fazer();
    if (vale()) { guardar({ estado }); dizer(...respostas); }
  } catch (e) {
    const esperado = e.rede || e.status;
    if (!esperado) console.error(e);
    if (vale()) dizer({ texto: esperado ? `${e.message} ${e.oque ?? 'Nada foi anotado. Pode tentar de novo.'}`.trim() : 'Algo falhou aqui. Confira em Tudo que anotei antes de tentar de novo.', opcoes: guardada.estado?.opcoes ?? [] });
  } finally { if (vale()) guardar({ ocupado: false }); }
}

/** Faz o que a conversa decidiu. Os atendimentos passam pela fila do aparelho, que funciona sem internet. Devolve se algo ficou guardado nele. */
async function cumprir(acoes) {
  const apaga = (a) => a.metodo === 'DELETE' && a.caminho.startsWith('lancamentos/');
  const apagar = acoes.filter(apaga).map((a) => a.caminho.split('/')[1]);
  const anota = acoes.some((a) => a.caminho === 'lancamentos'), valores = acoes.find((a) => a.caminho === 'valores')?.corpo.lista ?? [];
  let guardado = false;
  try {
    if (apagar.length) await apagarLancamentos(apagar);
    for (const a of acoes) {
      if (a.caminho === 'lancamentos') ({ guardadoNoAparelho: guardado } = await lancar(a.corpo.lista, valores));
      else if (!apaga(a) && !(anota && a.caminho === 'valores')) await api(a.metodo, a.caminho, a.corpo);
    }
  } catch (e) { throw apagar.length ? Object.assign(e, { oque: 'Não consegui desfazer. Pode tentar de novo.' }) : e; }
  if (acoes.length && !guardado) await recarregar().catch(() => {});
  return guardado;
}

const Fala = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

export function Assistente() {
  const d = usarDados(), { semRede } = usarLoja();
  if (!d.acesso.tem('assistente')) return html`<${Cabeca} titulo="Assistente" /><${NoPlano} recurso="assistente" arte="conversa" titulo="O assistente está no plano Completo">Você escreve ou fala como foi o dia, e ele anota nos lugares certos. No seu plano, você continua anotando em Atendi.<//>`;
  if (!d.acesso.podeAnotar && !semRede) return html`<${Cabeca} titulo="Assistente" /><${SemAnotar} d=${d} />`;
  return html`<${Conversa} />`;
}
/** Leva a tela até o que veio depois da última frase da pessoa. A caixa de escrever fica presa embaixo e cobre o que está atrás dela. */
function mostrarResposta(falas, escrever) {
  const minha = [...falas.querySelectorAll('.fala.minha')].at(-1), novas = [];
  for (let e = minha?.nextElementSibling; e; e = e.nextElementSibling) novas.push(e);
  if (!novas.length) return;
  const y = (e, lado, folga = 0) => e.getBoundingClientRect()[lado] + scrollY + folga, botao = novas.map((e) => e.matches('.opcoes') && e.querySelector('button, a')).find(Boolean);
  const livre = innerHeight - (parseFloat(getComputedStyle(escrever).bottom) || 0) - escrever.offsetHeight;
  const top = ondeParar({ pergunta: y(minha, 'top', -14), resposta: y(novas[0], 'top', -14), botao: botao ? y(botao, 'bottom', 14) : 0, fim: y(novas.at(-1), 'bottom', 14), livre });
  scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/** As telas que a resposta pode abrir com um toque. */
const ABRIR = { assinatura: 'Assinatura', numeros: 'Meus números', convenios: 'Convênios', lancamentos: 'Tudo que anotei', unidades: 'Onde eu atendo', procedimentos: 'O que eu faço', lembretes: 'Lembretes', cadastros: 'Mais' };
function Conversa() {
  const d = usarDados();
  const quem = contaAberta();
  if (guardada.dono !== quem) guardada = nova(quem);
  const [c, setC] = useState(guardada);
  const { ocupado } = c;
  const [texto, setTexto] = useState('');
  const leFoto = usarSobre().lefoto && !TESTE && !d.usuario.demo;
  const [ouvindo, setOuvindo] = useState(null);
  const agora = useRef(); agora.current = d;
  const conversa = useRef(), escrever = useRef(), caixa = useRef(), arquivo = useRef(), mandar = useRef();
  const temConversa = c.falas.length > 0;

  useEffect(() => { atual = setC; setC(guardada); return () => { if (atual === setC) atual = null; }; }, []);
  useEffect(() => { if (temConversa && conversa.current) mostrarResposta(conversa.current, escrever.current); }, [c.falas.length, ocupado]);
  useEffect(() => () => ouvindo?.abort(), [ouvindo]);

  const entender = (entrada) => conversar({ dados: agora.current, hoje: agora.current.hoje, estado: guardada.estado, entrada, leFoto: Boolean(leFoto) });
  /** Um passo da conversa: entende, grava o que foi confirmado e responde. */
  const passo = (entrada, minha) => responder(minha, async () => {
    const antes = guardada.estado;
    let r = entender(entrada);
    if (r.naoEntendi && leFoto && entrada.texto && !antes?.rascunho) {
      const lido = await api('POST', 'assistente/ler', { texto: entrada.texto }).catch(() => null);
      if (lido?.itens?.length) r = entender({ lido });
    }
    if (r.naoEntendi) return { estado: antes, respostas: [...r.respostas, semEntender(antes, agora.current)] };
    const guardado = await cumprir(r.acoes), ultima = r.respostas.at(-1);
    if (guardado && ultima) ultima.texto += ' Está guardado neste aparelho. Eu envio quando a internet voltar.';
    return r;
  });
  async function enviar(e) {
    e?.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    setTexto('');
    await passo({ texto: t.slice(0, 1000) }, { texto: t.slice(0, 1000) });
    caixa.current?.focus({ preventScroll: true }); // só para quem digita: com as opções, o teclado do celular cobriria a resposta
  }

  function falar() {
    if (ouvindo) return ouvindo.stop();
    const f = new Fala();
    Object.assign(f, { lang: 'pt-BR', interimResults: true, continuous: false });
    let ouvido = '';
    f.onresult = (e) => { ouvido = [...e.results].map((r) => r[0].transcript).join(' '); setTexto(ouvido); };
    f.onerror = (e) => { if (e.error === 'not-allowed') avisar('Para falar, libere o microfone nas permissões do navegador.', { erro: true }); else if (e.error !== 'aborted') avisar('Não ouvi direito. Tente de novo ou escreva.', { erro: true }); };
    f.onend = () => { setOuvindo(null); requestAnimationFrame(() => mandar.current?.focus({ preventScroll: true })); };
    f.start();
    setOuvindo(f);
  }

  async function foto(e) {
    const [a] = e.target.files;
    e.target.value = '';
    if (!a || ocupado) return;
    let imagem;
    try { imagem = await reduzir(a); } catch { return avisar('Não consegui abrir essa foto. Tente outra.', { erro: true }); }
    await responder({ imagem, texto: 'Foto enviada' }, async () => entender({ lido: await api('POST', 'assistente/ler', { imagem: imagem.slice(imagem.indexOf(',') + 1) }).catch((x) => { throw Object.assign(x, { oque: '' }); }) }));
  }

  const frases = useMemo(() => frasesDeExemplo(d, d.hoje), [d]);
  const semCadastro = !d.unidades.some((u) => u.ativo);
  return html`<div class="conversa">
    <header class="conversa-topo"><${Ajudante} altura=${76} /><div><h1>Conte o seu dia</h1><p>${Fala ? 'Escreva ou fale' : 'Escreva'} do seu jeito. Eu mostro o que entendi antes de anotar.${leFoto && ' Na foto, cubra o nome dos pacientes.'}</p></div></header>
    ${semCadastro ? html`<p class="fala">Antes de começar, preciso saber onde você atende. <a href="#/unidades?nova=1">Cadastrar meu primeiro lugar</a></p>` : html`
    <div ref=${conversa} class="falas" role="log" aria-label="Conversa com o assistente">
      ${!temConversa && html`<p class="fala">Oi! O que você atendeu hoje? Toque em um exemplo ou escreva o seu.</p>
        <div class="opcoes lista">${frases.map((f) => html`<button type="button" key=${f} onClick=${() => passo({ texto: f }, { texto: f })}>${f}</button>`)}</div>`}
      ${c.falas.map((f, i) => html`<div key=${f.id} class=${`fala ${f.minha ? 'minha' : ''}`}>${f.imagem && html`<img src=${f.imagem} alt="Foto que você enviou" />`}${f.som && html`<${Icone} nome="microphone" />`}${f.texto}</div>
        ${ABRIR[f.rota] && html`<div class="opcoes"><a class="botao secundario" href=${`#/${f.rota}`}><span>Abrir ${ABRIR[f.rota]}</span></a></div>`}
        ${i === c.falas.length - 1 && f.opcoes?.length > 0 && html`<${Opcoes} lista=${f.opcoes} aoEscolher=${(o) => passo({ opcao: o.id }, { texto: o.nome })} travado=${ocupado} />`}`)}
      ${ocupado && html`<p class="fala" role="status">Só um instante</p>`}
    </div>
    <form ref=${escrever} class="escrever" onSubmit=${enviar}>
      <textarea ref=${caixa} rows="1" maxlength="1000" aria-label="Sua mensagem" placeholder=${ouvindo ? 'Pode falar' : 'Escreva aqui'} value=${texto} onInput=${(e) => setTexto(e.target.value)}
        onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) enviar(e); }} />
      <div class="escrever-botoes">
        ${leFoto && html`<input ref=${arquivo} type="file" accept="image/*" hidden onChange=${foto} /><button type="button" class="redondo" aria-label="Mandar foto" title="Mandar foto" onClick=${() => arquivo.current.click()}><${Icone} nome="camera" tam=${26} /></button>`}
        ${Fala && !texto.trim() || ouvindo ? html`<button type="button" class=${`redondo ${ouvindo ? 'ouvindo' : ''}`} aria-label=${ouvindo ? 'Parar de ouvir' : 'Falar'} title=${ouvindo ? 'Parar de ouvir' : 'Falar'} onClick=${falar}><${Icone} nome=${ouvindo ? 'stop' : 'microphone'} tam=${26} /></button>`
          : html`<button ref=${mandar} type="submit" class="redondo enviar" aria-label="Enviar" title="Enviar" disabled=${ocupado}><${Icone} nome="paper-plane-right" tam=${26} /></button>`}
      </div></form>`}
    ${TESTE && !semCadastro && html`<${Experimente} d=${d} aoFoto=${(imagem, lido) => responder({ imagem, texto: 'Foto de exemplo' }, async () => entender({ lido }))}
      aoAudio=${(t) => passo({ texto: t }, { som: true, texto: `Áudio de exemplo: "${t}"` })}
      aoLembrete=${() => { const m = mensagemDoDia({ dados: d, hoje: d.hoje, estado: c.estado }); if (m) guardar({ estado: m.estado }); dizer(m ?? { texto: 'Hoje não há nada para avisar. Está tudo em dia.', opcoes: [] }); }} />`}
  </div>`;
}

function Opcoes({ lista, aoEscolher, travado }) {
  const emLista = lista.length > 3 || lista.some((o) => o.detalhe);
  return html`<div class=${`opcoes ${emLista ? 'lista' : ''}`} role="group" aria-label="Respostas">${lista.map((o) => html`<button type="button" key=${o.id} disabled=${travado} class=${/\|(sim|enviei)$/.test(o.id) ? 'sim' : ''} onClick=${() => aoEscolher(o)}>${o.nome}${o.detalhe && !o.nome.includes(o.detalhe) && html`<small>${o.detalhe}</small>`}</button>`)}</div>`;
}

/* ---------- só na versão de teste ---------- */

function Experimente({ d, aoFoto, aoAudio, aoLembrete }) {
  const e = exemploDe(d);
  return html`<section class="experimente"><h2>Para experimentar nesta versão de teste</h2>
    <div class="opcoes">${e && html`<button type="button" onClick=${() => aoFoto(desenharAgenda(e), e.lido)}>Foto da agenda</button><button type="button" onClick=${() => aoAudio(e.frase)}>Áudio</button>`}<button type="button" onClick=${aoLembrete}>Receber um lembrete</button></div>
    <p class="miudo">Aqui a foto e o áudio são de mentira. Com o WhatsApp ligado, você manda os seus. <a href="#/lembretes">Ver lembretes</a></p></section>`;
}
/** Monta um exemplo com os cadastros da pessoa, para a resposta fazer sentido para ela. */
function exemploDe(d) {
  const [u] = d.unidades.filter((x) => x.ativo && x.locais.some((l) => l.ativo));
  const daqui = d.convenios.filter((c) => c.ativo && ![PARTICULAR, PAGO_PELA_UNIDADE].includes(c.id) && aceita(u, c.id));
  const temValor = (p) => d.valores.some((v) => [u?.id, null].includes(v.unidadeId) && v.procedimentoId === p.id);
  const [p1, p2] = d.procedimentos.filter((p) => p.ativo && p.tipo !== 'plantao').sort((a, b) => temValor(b) - temValor(a));
  if (!daqui.length || !p2) return null;
  const local = u.locais.find((l) => l.ativo), [c1, c2 = c1] = daqui;
  return {
    titulo: u.nome, linhas: [`6  ${p1.nome}  ${c1.nome}`, `2  ${p2.nome}  ${c1.nome}`, ...(c2 !== c1 ? [`3  ${p1.nome}  ${c2.nome}`] : [])],
    lido: { data: d.hoje, localId: local.id, itens: [{ qtd: 6, procedimentoId: p1.id, convenioId: c1.id }, { qtd: 2, procedimentoId: p2.id, convenioId: c1.id }, ...(c2 !== c1 ? [{ qtd: 3, procedimentoId: p1.id, convenioId: c2.id }] : [])] },
    frase: `ontem fiz quatro ${plural(p1.nome.toLowerCase())}, ${c1.nome}, ${u.nome}, ${local.cidade}`,
  };
}
const escapar = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const desenharAgenda = (e) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="440" height="${150 + e.linhas.length * 44}" font-family="Segoe Print, Bradley Hand, Comic Sans MS, cursive" fill="#0a2342"><rect width="100%" height="100%" fill="#fffdf4"/><path d="M36 0V600" stroke="#e8a0aa" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M0 ${88 + i * 44}H440" stroke="#c9d8ec"/>`).join('')}<text x="50" y="52" font-size="24">${escapar(e.titulo)}, hoje</text>${e.linhas.map((l, i) => `<text x="50" y="${120 + i * 44}" font-size="17">${escapar(l)}</text>`).join('')}</svg>`)}`;
