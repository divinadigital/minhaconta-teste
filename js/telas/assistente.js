// Conversa com o assistente dentro do app. É a mesma conversa do WhatsApp, com o mesmo cérebro.
import { useEffect, useRef, useState } from '../../vendor/hooks.js';
import { html, Icone } from '../ui.js';
import { Ajudante } from '../desenhos.js';
import { conversar, frasesDeExemplo, semEntender } from '../assistente.js';
import { aceita } from '../dominio.js';
import { mensagemDoDia } from '../lembretes.js';
import { api, avisar, lancar, recarregar, usarDados } from '../loja.js';
import { TESTE } from '../servidor.js';

// A conversa continua de onde parou se a pessoa sair da tela e voltar. Some ao fechar o app.
let guardada = { dono: null, falas: [], estado: null };
const Fala = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
let ultimaFala = 0;

export function Assistente() {
  const d = usarDados();
  const [c, setC] = useState(() => (guardada.dono === d.usuario.nome ? guardada : { dono: d.usuario.nome, falas: [], estado: null }));
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [leFoto, setLeFoto] = useState(false);
  const [ouvindo, setOuvindo] = useState(null);
  const agora = useRef(); agora.current = { d, c };
  const fim = useRef(), caixa = useRef(), arquivo = useRef();
  const temConversa = c.falas.length > 0;

  const guardar = (novo) => { guardada = { ...agora.current.c, ...novo }; agora.current.c = guardada; setC(guardada); };
  const dizer = (...falas) => guardar({ falas: [...agora.current.c.falas, ...falas.map((f) => ({ id: ++ultimaFala, ...f }))].slice(-60) });

  useEffect(() => { if (!TESTE) api('GET', 'sobre').then((s) => setLeFoto(Boolean(s.lefoto)), () => {}); }, []);
  useEffect(() => { if (temConversa) fim.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [c.falas.length, ocupado]);
  useEffect(() => () => ouvindo?.abort(), [ouvindo]);

  /** Um passo da conversa: entende, grava o que foi confirmado e responde. */
  async function passo(entrada, minha) {
    if (ocupado) return;
    dizer({ minha: true, ...minha });
    setOcupado(true);
    try {
      const antes = agora.current.c.estado;
      let r = conversar({ dados: agora.current.d, hoje: agora.current.d.hoje, estado: antes, entrada });
      if (r.naoEntendi && leFoto && entrada.texto && !antes?.rascunho) {
        const lido = await api('POST', 'assistente/ler', { texto: entrada.texto }).catch(() => null);
        if (lido?.itens?.length) r = conversar({ dados: agora.current.d, hoje: agora.current.d.hoje, estado: antes, entrada: { lido } });
      }
      if (r.naoEntendi) { r.respostas.push(semEntender(antes)); r.estado = antes; }
      for (const a of r.acoes) {
        if (a.caminho === 'lancamentos') await lancar(a.corpo.lista); // guarda no aparelho se estiver sem internet
        else await api(a.metodo, a.caminho, a.corpo);
      }
      if (r.acoes.length) await recarregar().catch(() => {});
      guardar({ estado: r.estado });
      dizer(...r.respostas);
    } catch (e) {
      dizer({ texto: `${e.message} Nada foi anotado. Pode tentar de novo.`, opcoes: agora.current.c.estado?.opcoes ?? [] });
    } finally { setOcupado(false); caixa.current?.focus({ preventScroll: true }); }
  }
  function enviar(e) {
    e?.preventDefault();
    const t = texto.trim();
    if (!t || ocupado) return;
    setTexto('');
    passo({ texto: t.slice(0, 1000) }, { texto: t.slice(0, 1000) });
  }

  function falar() {
    if (ouvindo) return ouvindo.stop();
    const f = new Fala();
    Object.assign(f, { lang: 'pt-BR', interimResults: true, continuous: false });
    let ouvido = '';
    f.onresult = (e) => { ouvido = [...e.results].map((r) => r[0].transcript).join(' '); setTexto(ouvido); };
    f.onerror = (e) => { if (e.error === 'not-allowed') avisar('Para falar, libere o microfone nas permissões do navegador.', { erro: true }); else if (e.error !== 'aborted') avisar('Não ouvi direito. Tente de novo ou escreva.', { erro: true }); };
    f.onend = () => { setOuvindo(null); caixa.current?.focus({ preventScroll: true }); };
    f.start();
    setOuvindo(f);
  }

  async function foto(e) {
    const [a] = e.target.files;
    e.target.value = '';
    if (!a || ocupado) return;
    let imagem;
    try { imagem = await reduzir(a); } catch { return avisar('Não consegui abrir essa foto. Tente outra.', { erro: true }); }
    dizer({ minha: true, imagem, texto: 'Foto enviada' });
    setOcupado(true);
    let lido;
    try { lido = await api('POST', 'assistente/ler', { imagem: imagem.slice(imagem.indexOf(',') + 1) }); } catch (x) { dizer({ texto: x.message, opcoes: [] }); }
    setOcupado(false);
    if (lido) responderFoto(lido);
  }
  function responderFoto(lido) {
    const r = conversar({ dados: agora.current.d, hoje: agora.current.d.hoje, estado: agora.current.c.estado, entrada: { lido } });
    guardar({ estado: r.estado });
    dizer(...r.respostas);
  }

  const frases = frasesDeExemplo(d);
  const semCadastro = !d.unidades.some((u) => u.ativo);
  return html`<div class="conversa">
    <header class="conversa-topo"><${Ajudante} altura=${76} /><div><h1>Conte o seu dia</h1><p>${Fala ? 'Escreva ou fale' : 'Escreva'} do seu jeito. Eu mostro o que entendi antes de anotar.${leFoto && ' Na foto, cubra o nome dos pacientes.'}</p></div></header>
    ${semCadastro ? html`<p class="fala">Antes de começar, preciso saber onde você atende. <a href="#/unidades?nova=1">Cadastrar meu primeiro lugar</a></p>` : html`
    <div class="falas" role="log" aria-label="Conversa com o assistente">
      ${!temConversa && html`<p class="fala">Oi! O que você atendeu hoje? Toque em um exemplo ou escreva o seu.</p>
        <div class="opcoes lista">${frases.map((f) => html`<button type="button" key=${f} onClick=${() => passo({ texto: f }, { texto: f })}>${f}</button>`)}</div>`}
      ${c.falas.map((f, i) => html`<div key=${f.id} class=${`fala ${f.minha ? 'minha' : ''}`}>${f.imagem && html`<img src=${f.imagem} alt="Foto que você enviou" />`}${f.som && html`<${Icone} nome="microphone" />`}${f.texto}</div>
        ${i === c.falas.length - 1 && f.opcoes?.length > 0 && html`<${Opcoes} lista=${f.opcoes} aoEscolher=${(o) => passo({ opcao: o.id }, { texto: o.nome })} travado=${ocupado} />`}`)}
      ${ocupado && html`<p class="fala" role="status">Só um instante</p>`}
      <span ref=${fim} />
    </div>
    <form class="escrever" onSubmit=${enviar}>
      <textarea ref=${caixa} rows="1" maxlength="1000" aria-label="Sua mensagem" placeholder=${ouvindo ? 'Pode falar' : 'Escreva aqui'} value=${texto} onInput=${(e) => setTexto(e.target.value)}
        onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) enviar(e); }} />
      <div class="escrever-botoes">
        ${leFoto && html`<input ref=${arquivo} type="file" accept="image/*" hidden onChange=${foto} /><button type="button" class="redondo" aria-label="Mandar foto" title="Mandar foto" onClick=${() => arquivo.current.click()}><${Icone} nome="camera" tam=${26} /></button>`}
        ${Fala && !texto.trim() || ouvindo ? html`<button type="button" class=${`redondo ${ouvindo ? 'ouvindo' : ''}`} aria-label=${ouvindo ? 'Parar de ouvir' : 'Falar'} title=${ouvindo ? 'Parar de ouvir' : 'Falar'} onClick=${falar}><${Icone} nome=${ouvindo ? 'stop' : 'microphone'} tam=${26} /></button>`
          : html`<button type="submit" class="redondo enviar" aria-label="Enviar" title="Enviar" disabled=${ocupado}><${Icone} nome="paper-plane-right" tam=${26} /></button>`}
      </div></form>`}
    ${TESTE && !semCadastro && html`<${Experimente} d=${d} aoFoto=${(imagem, lido) => { dizer({ minha: true, imagem, texto: 'Foto de exemplo' }); responderFoto(lido); }}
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
  const daqui = d.convenios.filter((c) => c.ativo && c.id !== 'cat-particular' && aceita(u, c.id));
  const temValor = (p) => d.valores.some((v) => v.unidadeId === u?.id && v.procedimentoId === p.id);
  const [p1, p2] = d.procedimentos.filter((p) => p.ativo && p.tipo !== 'plantao').sort((a, b) => temValor(b) - temValor(a));
  if (!daqui.length || !p2) return null;
  const local = u.locais.find((l) => l.ativo), [c1, c2 = c1] = daqui;
  return {
    titulo: u.nome, linhas: [`6  ${p1.nome}  ${c1.nome}`, `2  ${p2.nome}  ${c1.nome}`, ...(c2 !== c1 ? [`3  ${p1.nome}  ${c2.nome}`] : [])],
    lido: { data: d.hoje, localId: local.id, itens: [{ qtd: 6, procedimentoId: p1.id, convenioId: c1.id }, { qtd: 2, procedimentoId: p2.id, convenioId: c1.id }, ...(c2 !== c1 ? [{ qtd: 3, procedimentoId: p1.id, convenioId: c2.id }] : [])] },
    frase: `ontem fiz quatro ${p1.nome.toLowerCase()} ${c1.nome} no ${u.nome} em ${local.cidade}`,
  };
}
const escapar = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const desenharAgenda = (e) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="440" height="${150 + e.linhas.length * 44}" font-family="Segoe Print, Bradley Hand, Comic Sans MS, cursive" fill="#0a2342"><rect width="100%" height="100%" fill="#fffdf4"/><path d="M36 0V600" stroke="#e8a0aa" stroke-width="2"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M0 ${88 + i * 44}H440" stroke="#c9d8ec"/>`).join('')}<text x="50" y="52" font-size="24">${escapar(e.titulo)}, hoje</text>${e.linhas.map((l, i) => `<text x="50" y="${120 + i * 44}" font-size="17">${escapar(l)}</text>`).join('')}</svg>`)}`;

/** Foto menor que o limite do servidor, sem perder a leitura das letras. */
async function reduzir(arquivo) {
  const imagem = await createImageBitmap(arquivo);
  for (const [lado, qualidade] of [[1600, 0.8], [1280, 0.7], [1000, 0.6]]) {
    const k = Math.min(1, lado / Math.max(imagem.width, imagem.height));
    const tela = Object.assign(document.createElement('canvas'), { width: Math.round(imagem.width * k), height: Math.round(imagem.height * k) });
    tela.getContext('2d').drawImage(imagem, 0, 0, tela.width, tela.height);
    const saida = tela.toDataURL('image/jpeg', qualidade);
    if (saida.length < 950e3) return saida;
  }
  throw new Error('grande demais');
}
