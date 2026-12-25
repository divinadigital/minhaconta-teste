// Lembretes: o que avisar, a que horas, e a ligação com o WhatsApp.
import { useEffect, useState } from '../../vendor/hooks.js';
import { Botao, Cabeca, confirmar, html, Icone, Interruptor, Seletor } from '../ui.js';
import { mensagemDoDia, TIPOS_LEMBRETE } from '../lembretes.js';
import { dataCurta } from '../dominio.js';
import { api, avisar, gravarNaHora, tentar, usarDados } from '../loja.js';
import { TESTE } from '../servidor.js';
import { NoPlano } from './assinatura.js';

const HORAS = [7, 8, 12, 13, 17, 18, 19, 20, 21, 22];

export function Lembretes() {
  const d = usarDados();
  if (!d.acesso.tem('assistente')) return html`<div class="estreita"><${Cabeca} titulo="Lembretes e WhatsApp" /><${NoPlano} recurso="assistente" arte="relogio" titulo="Os lembretes estão no plano Completo">Quando o WhatsApp do app estiver ligado, eu aviso o prazo para cobrar, o dia do pagamento e o que ficou sem anotar.<//></div>`;
  return html`<${Escolher} d=${d} />`;
}
function Escolher({ d }) {
  const quero = d.usuario.lembretes;
  const mudar = (x) => gravarNaHora((y) => ({ ...y, usuario: { ...y.usuario, lembretes: { ...y.usuario.lembretes, ...x } } }), 'PUT', 'lembretes', x);
  const aviso = mensagemDoDia({ dados: d, hoje: d.hoje });
  const [w, setW] = useState(TESTE ? { disponivel: false } : null); // como está o WhatsApp; null enquanto pergunta
  const buscar = () => api('GET', 'whatsapp').then(setW, () => setW({ disponivel: false }));
  useEffect(() => { if (!TESTE) buscar(); }, []);
  const ligado = !w || w.ligado;
  return html`<div class="estreita"><${Cabeca} titulo="Lembretes e WhatsApp" texto=${ligado ? 'Eu aviso quando algo precisa de você. No máximo uma mensagem por dia.' : 'Deixe escolhido. Os avisos começam quando o seu WhatsApp for ligado.'} />
    <${WhatsApp} w=${w} buscar=${buscar} />
    <section class="folha bloco"><h2>O que você quer receber</h2>
      <ul class="lista-avisos">${TIPOS_LEMBRETE.map(([id, nome, ajuda]) => html`<li key=${id}><${Interruptor} ligado=${quero[id]} aoMudar=${(v) => mudar({ [id]: v })} rotulo=${nome} ajuda=${ajuda} /></li>`)}</ul>
      <p class="campo-rotulo">A que horas?</p>
      <${Seletor} rotulo="Hora do lembrete" valor=${quero.hora} ativo aoMudar=${(v) => mudar({ hora: Number(v) })}>${[...new Set([...HORAS, quero.hora])].sort((a, b) => a - b).map((h) => html`<option key=${h} value=${h}>${h} horas</option>`)}<//></section>
    <section class="folha bloco"><h2>${ligado ? 'O aviso de hoje' : 'O aviso seria assim'}</h2>
      ${aviso ? html`<p class="balao">${aviso.texto}</p>` : html`<p class="calmo"><${Icone} nome="check-circle" />Hoje não há nada para avisar.</p>`}</section>
  </div>`;
}

function WhatsApp({ w, buscar }) {
  const [codigo, setCodigo] = useState(null);
  useEffect(() => { // enquanto espera a mensagem chegar, confere sozinho
    if (!codigo || w?.ligado) return undefined;
    const t = setInterval(buscar, 4000);
    return () => clearInterval(t);
  }, [codigo, w?.ligado]);

  if (TESTE) {
    return html`<section class="folha bloco"><h2>No WhatsApp é assim</h2><p>Você manda texto, áudio ou foto para o MinhaConta, confere o que ele entendeu e pronto: está anotado aqui.</p>
      <p class="dica-texto">Nesta versão de teste o WhatsApp ainda não está ligado. A conversa funciona aqui dentro, igual.</p>
      <a class="botao principal" href="#/assistente"><${Icone} nome="chat-circle-text" /><span>Experimentar a conversa</span></a></section>`;
  }
  if (!w) return null;
  if (!w.disponivel) return html`<section class="folha bloco"><h2>WhatsApp</h2><p>Ainda não está ligado neste app. Enquanto isso, converse com o assistente aqui dentro.</p><a class="botao secundario" href="#/assistente"><span>Abrir o assistente</span></a></section>`;
  if (w.ligado) {
    const desligar = async () => {
      if (await confirmar({ titulo: 'Desligar o WhatsApp?', acao: 'Desligar', perigo: true, texto: 'Você para de receber lembretes e o número deixa de anotar na sua conta. O que já foi anotado continua.' })) await tentar(async () => { await api('DELETE', 'whatsapp'); setCodigo(null); avisar('WhatsApp desligado.'); await buscar(); });
    };
    return html`<section class="folha bloco ligar-whats"><h2>WhatsApp ligado</h2><p class="calmo"><${Icone} nome="check-circle" />Número com final ${w.final}, desde ${dataCurta(w.desde)}.</p>
      <a class="botao principal" href=${`https://wa.me/${w.numero}`} target="_blank" rel="noopener"><${Icone} nome="whatsapp-logo" /><span>Abrir a conversa</span></a>
      <button type="button" class="ligacao" onClick=${desligar}>Desligar este número</button></section>`;
  }
  const criar = () => tentar(async () => setCodigo(await api('POST', 'whatsapp/codigo', { fuso: Intl.DateTimeFormat().resolvedOptions().timeZone })));
  return html`<section class="folha bloco ligar-whats"><h2>Ligar o seu WhatsApp</h2>
    ${!codigo ? html`<p>Anote atendimentos por texto, áudio ou foto e receba os lembretes na hora certa.</p><${Botao} icone="whatsapp-logo" onClick=${criar}>Ligar agora<//>`
      : html`<ol><li>Toque no botão abaixo. A mensagem já vai pronta.</li><li>No WhatsApp, toque em enviar.</li><li>Volte aqui. Esta tela muda sozinha.</li></ol>
        <a class="botao principal" href=${`https://wa.me/${w.numero}?text=${encodeURIComponent(`Ligar minha conta ${codigo.codigo}`)}`} target="_blank" rel="noopener"><${Icone} nome="whatsapp-logo" /><span>Abrir o WhatsApp</span></a>
        <p>Está no computador? Envie do celular para <strong>+${w.numero}</strong> a mensagem <strong>Ligar minha conta</strong> e este código:</p><p class="codigo">${codigo.codigo}</p><small>Vale por 15 minutos e só uma vez.</small>`}</section>`;
}
