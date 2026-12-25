import { useState } from '../../vendor/hooks.js';
import { Botao, Campo, ErroForm, html, Segmentos, trocarRota, usarFormulario, usarRota } from '../ui.js';
import { Frasco } from '../desenhos.js';
import { contar, hojeISO, real } from '../dominio.js';
import { avisar, entrar, memoria, usarLoja, usarSobre } from '../loja.js';

/** O link de um colega traz o código no endereço. Fica guardado até a conta ser criada, mesmo que a pessoa olhe o exemplo antes. */
function usarConvite() {
  const { busca } = usarRota();
  const [codigo] = useState(() => {
    const novo = /^[A-Z0-9]{4,12}$/i.test(busca.indicacao ?? '') ? busca.indicacao : '';
    if (novo) memoria.guardar('mc.convite', novo);
    return novo || memoria.ler('mc.convite', '');
  });
  return { codigo, criar: async (f) => { await entrar('contas', codigo ? { ...f, indicacao: codigo } : f); memoria.guardar('mc.convite', null); } };
}
const Convite = ({ codigo }) => codigo && html`<p class="aviso-fixo">Você veio pelo link de um colega. Se assinar, vocês dois ganham 1 mês grátis.</p>`;
const verExemplo = () => { trocarRota('inicio'); return entrar('demo', { hoje: hojeISO() }); };

export function Entrar() {
  const { sessaoVencida } = usarLoja();
  const { tela } = usarRota();
  const convite = usarConvite();
  const [modo, setModo] = useState(sessaoVencida || tela === 'entrar' ? 'entrar' : 'criar');
  const { campo, enviar, ocupado, erro, setErro } = usarFormulario({ nome: '', email: '', senha: '', especialidade: '' });
  const demo = usarFormulario({});
  const sobre = usarSobre();
  const [esqueceu, setEsqueceu] = useState(false);
  return html`<main class="entrada">
    <${Fala} />
    <section class="entrada-form folha">
      <${Segmentos} rotulo="Entrar ou criar conta" valor=${modo} aoMudar=${(m) => { setModo(m); setErro(''); }} opcoes=${[['criar', 'Criar conta'], ['entrar', 'Já tenho conta']]} />
      ${sessaoVencida && html`<p class="aviso-fixo" role="status">Sua sessão venceu. Entre de novo; o que você anotou está guardado.</p>`}
      ${modo === 'criar' && html`<${Convite} codigo=${convite.codigo} />`}
      <form onSubmit=${enviar((f) => (modo === 'criar' ? convite.criar(f) : entrar('sessao', f)))}>
        ${modo === 'criar' && html`<${Campo} rotulo="Como quer ser chamado(a)"><input required maxlength="120" autocomplete="name" placeholder="Dra. Ana Souza" ...${campo('nome')} /><//>
          <${Campo} rotulo="Especialidade (opcional)"><input maxlength="120" ...${campo('especialidade')} /><//>`}
        <${Campo} rotulo="E-mail"><input required type="email" autocomplete="email" inputmode="email" ...${campo('email')} /><//>
        <${Campo} rotulo="Senha" ajuda=${modo === 'criar' ? 'Pelo menos 8 caracteres.' : ''}><input required type="password" minlength=${modo === 'criar' ? 8 : undefined} autocomplete=${modo === 'criar' ? 'new-password' : 'current-password'} ...${campo('senha')} /><//>
        <${ErroForm}>${erro}<//>
        <${Botao} tipo="submit" ocupado=${ocupado} class="largo">${modo === 'criar' ? 'Criar minha conta' : 'Entrar'}<//>
        ${modo === 'criar' && sobre.privacidade && html`<p class="miudo">Ao criar a conta, você concorda com a <a href="/privacidade" target="_blank">política de privacidade</a>.</p>`}
        ${modo === 'entrar' && (esqueceu ? html`<p class="miudo" role="status">${sobre.suporte ? html`Escreva para <strong>${sobre.suporte}</strong> do mesmo e-mail da sua conta. Você recebe um link para escolher outra senha.` : 'Fale com quem te passou o acesso ao MinhaConta e peça um link de nova senha.'}</p>`
          : html`<button type="button" class="ligacao" onClick=${() => setEsqueceu(true)}>Esqueci minha senha</button>`)}
      </form>
      ${sobre.demo && html`<div class="entrada-demo">
        <p>Quer olhar antes? Abra uma conta de exemplo, com dados inventados.</p>
        <${ErroForm}>${demo.erro}<//>
        <${Botao} estilo="secundario" class="largo" ocupado=${demo.ocupado} onClick=${demo.enviar(verExemplo)}>Ver com dados de exemplo<//>
      </div>`}
    </section>
  </main>`;
}

const Fala = () => html`<section class="entrada-fala">
  <p class="marca"><${Marca} />MinhaConta</p>
  <h1>Atendeu, anotou, recebeu certo</h1>
  <p class="entrada-texto">Anote o que você fez em cada hospital e convênio. Quando o pagamento cair, o app mostra se faltou dinheiro e escreve a cobrança para você.</p>
  <${Exemplo} />
</section>`;

/** Primeira tela da versão de teste: sem conta nem senha. */
export function ComecarTeste() {
  const convite = usarConvite();
  const exemplo = usarFormulario({});
  const { campo, enviar, ocupado, erro } = usarFormulario({ nome: '' });
  return html`<main class="entrada">
    <${Fala} />
    <section class="entrada-form folha">
      <h2>Experimente o app</h2>
      <${Convite} codigo=${convite.codigo} />
      <p class="miudo">Esta é uma versão de teste. O que você anotar fica só neste navegador, e ninguém mais vê.</p>
      <${ErroForm}>${exemplo.erro}<//>
      <${Botao} class="largo" ocupado=${exemplo.ocupado} onClick=${exemplo.enviar(verExemplo)}>Ver com dados de exemplo<//>
      <form class="entrada-demo" onSubmit=${enviar(convite.criar)}>
        <p>Ou comece do zero e cadastre suas unidades. Não escreva nome nem CPF de paciente.</p>
        <${Campo} rotulo="Como quer ser chamado(a)"><input required maxlength="120" autocomplete="name" placeholder="Dra. Ana Souza" ...${campo('nome')} /><//>
        <${ErroForm}>${erro}<//>
        <${Botao} tipo="submit" estilo="secundario" class="largo" ocupado=${ocupado}>Começar do zero<//>
      </form>
    </section>
  </main>`;
}

/** Aberta pelo link que o suporte envia. */
export function NovaSenha({ token }) {
  const { campo, enviar, ocupado, erro } = usarFormulario({ senha: '' });
  return html`<main class="entrada so-form"><section class="entrada-form folha">
    <p class="marca"><${Marca} />MinhaConta</p>
    <h1>Escolha uma senha nova</h1>
    <form onSubmit=${enviar(async (f) => { await entrar('senha', { token, senha: f.senha }); location.hash = '#/'; avisar('Senha trocada. Os outros aparelhos saíram e o WhatsApp precisa ser ligado de novo.'); })}>
      <${Campo} rotulo="Senha nova" ajuda="Pelo menos 8 caracteres."><input required type="password" minlength="8" autocomplete="new-password" ...${campo('senha')} /><//>
      <${ErroForm}>${erro}<//>
      <${Botao} tipo="submit" ocupado=${ocupado} class="largo">Salvar e entrar<//>
    </form></section></main>`;
}

/** Mostra a ideia do produto em um gesto: a pessoa mexe no que foi pago e vê a falta aparecer. */
function Exemplo() {
  const [pagas, setPagas] = useState(33);
  const feitas = 40, valor = 11000;
  const partes = { recebido: pagas * valor, aReceber: 0, atrasado: 0, faltando: (feitas - pagas) * valor, perdido: 0 };
  return html`<div class="exemplo">
    <div class="exemplo-corpo"><${Frasco} partes=${partes} altura=${150} enfeite />
      <div><p>Você fez <strong>${feitas} consultas</strong> de ${real(valor)}. O hospital pagou <strong>${pagas}</strong>.</p>
        <p class="exemplo-falta" aria-live="polite">${pagas === feitas ? 'Veio tudo certo!' : html`Faltaram <strong>${real(partes.faltando)}</strong>, de ${contar(feitas - pagas, 'consulta', 'consultas')}.`}</p></div></div>
    <label>Mexa e veja: quantas pagaram?<input type="range" min="0" max=${feitas} value=${pagas} onInput=${(e) => setPagas(Number(e.target.value))} /></label>
  </div>`;
}

export const Marca = () => html`<svg class="marca-sinal" width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
  <rect width="30" height="30" rx="7" fill="#1650b8" /><rect x="6" y="8" width="18" height="4" rx="2" fill="#fff" /><rect x="6" y="18" width="10" height="4" rx="2" fill="#fff" /><rect x="18" y="18" width="6" height="4" rx="2" fill="var(--destaque)" /></svg>`;
