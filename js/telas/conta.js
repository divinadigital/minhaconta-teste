import { useRef, useState } from '../../vendor/hooks.js';
import { baixar, Botao, Cabeca, Campo, confirmar, ErroForm, html, Janela, Segmentos, usarFormulario } from '../ui.js';
import { api, avisar, gravar, sair, tentar, trocarLetra, trocarTema, usarDados, usarLoja, usarSobre } from '../loja.js';
import { TESTE } from '../servidor.js';
import { retrato } from '../foto.js';
import { COLUNAS_ANOTACOES, COLUNAS_PAGAMENTOS, dataLonga, gerarCSV, linhaDaAnotacao, linhaDoPagamento, real } from '../dominio.js';
import { resumoCurto } from './assinatura.js';
import { Retrato } from './menu.js';

export function Conta() {
  const d = usarDados();
  const { tema, letra, fila } = usarLoja();
  const form = usarFormulario({ nome: d.usuario.nome, especialidade: d.usuario.especialidade });
  const [excluindo, setExcluindo] = useState(false);
  const [trocando, setTrocando] = useState(''); // 'email' ou 'senha'
  const comSenha = !TESTE && !d.usuario.demo;

  async function deixar() {
    if (fila.length && !(await confirmar({ titulo: 'Há anotações não enviadas', acao: 'Sair e perder', perigo: true, texto: 'Alguns atendimentos ainda estão só neste aparelho. Conecte à internet antes de sair para não perdê-los.' }))) return;
    await tentar(() => sair());
  }
  const recomecar = async () => {
    if (!(await confirmar({ titulo: 'Apagar tudo e recomeçar?', acao: 'Apagar tudo', perigo: true, texto: 'As anotações e os cadastros deste navegador são apagados. Não dá para recuperar.' }))) return;
    await tentar(() => sair('conta'));
  };
  const anotacoes = () => baixar(`anotacoes-${d.hoje}.csv`, gerarCSV(COLUNAS_ANOTACOES, [...d.lancamentos].sort((a, b) => b.data.localeCompare(a.data)).map((l) => linhaDaAnotacao(l, d.nomes, d.mapas.procedimentos))));
  const pagamentos = () => baixar(`pagamentos-${d.hoje}.csv`, gerarCSV(COLUNAS_PAGAMENTOS, d.repassesCalculados.map((r) => linhaDoPagamento(r, d.nomes))));
  const copiaCompleta = () => tentar(async () => baixar(`minhaconta-${d.hoje}.json`, JSON.stringify(await api('GET', 'exportar'), null, 2), 'application/json'));

  return html`<div class="estreita"><${Cabeca} titulo="Minha conta" texto=${TESTE ? 'Versão de teste. Seus dados ficam só neste navegador.' : d.usuario.demo ? 'Conta de exemplo. Ela some sozinha em um dia.' : ''} />
    <${Foto} usuario=${d.usuario} />
    <section class="folha bloco"><form onSubmit=${form.enviar(async (f) => { await gravar('PUT', 'conta', { nome: f.nome, especialidade: f.especialidade }); avisar('Dados salvos.'); })}>
      <${Campo} rotulo="Nome" ajuda="Assina as mensagens de cobrança."><input required maxlength="120" ...${form.campo('nome')} /><//>
      <${Campo} rotulo="Especialidade"><input maxlength="120" ...${form.campo('especialidade')} /><//>
      <${ErroForm}>${form.erro}<//><${Botao} tipo="submit" ocupado=${form.ocupado}>Salvar<//></form></section>
    ${comSenha && html`<section class="folha bloco"><h2>E-mail e senha</h2><p>Você entra com <strong class="email">${d.usuario.email}</strong>. Trocar a senha desconecta os outros aparelhos e o WhatsApp.</p>
      <div class="pe-form juntos"><${Botao} estilo="secundario" onClick=${() => setTrocando('email')}>Trocar e-mail<//><${Botao} estilo="secundario" onClick=${() => setTrocando('senha')}>Trocar senha<//></div></section>`}
    <section class="folha bloco"><h2>Assinatura</h2><p>${resumoCurto(d)}.</p><a class="botao secundario" href="#/assinatura"><span>Ver a assinatura</span></a></section>
    <section class="folha bloco"><h2>Tamanho da letra</h2><${Segmentos} rotulo="Tamanho da letra" valor=${letra} aoMudar=${trocarLetra} opcoes=${[['normal', 'Normal'], ['grande', 'Grande'], ['maior', 'Maior']]} /></section>
    <section class="folha bloco"><h2>Claro ou escuro</h2><${Segmentos} rotulo="Tema" valor=${tema} aoMudar=${trocarTema} opcoes=${[['auto', 'Igual ao aparelho'], ['claro', 'Claro'], ['escuro', 'Escuro']]} /></section>
    <section class="folha bloco"><h2>Baixar meus dados</h2><p>Tudo o que você anotou e recebeu, em planilhas que abrem no Excel.</p>
      <div class="pe-form juntos"><${Botao} estilo="secundario" icone="download-simple" onClick=${anotacoes} disabled=${!d.lancamentos.length}>Anotações<//><${Botao} estilo="secundario" icone="download-simple" onClick=${pagamentos} disabled=${!d.repassesCalculados.length}>Pagamentos<//></div>
      <button type="button" class="ligacao" onClick=${copiaCompleta}>Cópia completa, para levar a outro sistema</button></section>
    <div class="pe-form">${TESTE ? html`<${Botao} estilo="secundario" icone="trash" onClick=${recomecar}>Apagar tudo e recomeçar<//>`
      : html`<${Botao} estilo="secundario" icone="sign-out" onClick=${deixar}>Sair<//><${Botao} estilo="fantasma" icone="trash" onClick=${() => setExcluindo(true)}>Excluir minha conta<//>`}</div>
    ${trocando === 'email' && html`<${TrocarEmail} d=${d} aoFechar=${() => setTrocando('')} />`}
    ${trocando === 'senha' && html`<${TrocarSenha} aoFechar=${() => setTrocando('')} />`}
    ${excluindo && html`<${Excluir} d=${d} aoFechar=${() => setExcluindo(false)} />`}
  </div>`;
}

function Foto({ usuario }) {
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef();
  const guardar = async (foto, aviso) => { setOcupado(true); await tentar(async () => { await gravar('PUT', 'foto', { foto }); avisar(aviso); }); setOcupado(false); };
  async function escolher(e) {
    const [a] = e.target.files;
    e.target.value = '';
    if (!a) return;
    let foto;
    try { foto = await retrato(a); } catch { return avisar('Não consegui abrir essa foto. Tente outra.', { erro: true }); }
    await guardar(foto, 'Foto guardada.');
  }
  return html`<section class="folha bloco foto-conta"><${Retrato} usuario=${usuario} /><div><h2>Sua foto</h2><p>Aparece no menu. Só você vê.</p>
    <input ref=${arquivo} type="file" accept="image/*" hidden onChange=${escolher} />
    <${Botao} estilo="secundario" icone="camera" ocupado=${ocupado} onClick=${() => arquivo.current.click()}>${usuario.foto ? 'Trocar foto' : 'Colocar foto'}<//>
    ${usuario.foto && html`<${Botao} estilo="fantasma" onClick=${() => guardar('', 'Foto removida.')}>Remover foto<//>`}</div></section>`;
}

function TrocarEmail({ d, aoFechar }) {
  const form = usarFormulario({ email: '', senha: '' });
  return html`<${Janela} titulo="Trocar e-mail" aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => { await gravar('PUT', 'email', f); avisar('E-mail trocado. Da próxima vez, entre com o novo.'); aoFechar(); })}>
    <p>Hoje você entra com <strong class="email">${d.usuario.email}</strong>.${d.assinatura.cadastro ? ' As cobranças da assinatura também passam a chegar no novo.' : ''}</p>
    <${Campo} rotulo="E-mail novo"><input type="email" required autocomplete="email" inputmode="email" ...${form.campo('email')} /><//>
    <${Campo} rotulo="Sua senha"><input type="password" required autocomplete="current-password" ...${form.campo('senha')} /><//>
    <${ErroForm}>${form.erro}<//><${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Trocar e-mail<//></form><//>`;
}

function TrocarSenha({ aoFechar }) {
  const form = usarFormulario({ atual: '', nova: '' });
  return html`<${Janela} titulo="Trocar senha" aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => { await api('PUT', 'senha', f); avisar('Senha trocada. Os outros aparelhos saíram e o WhatsApp precisa ser ligado de novo.'); aoFechar(); })}>
    <${Campo} rotulo="Senha atual"><input type="password" required autocomplete="current-password" ...${form.campo('atual')} /><//>
    <${Campo} rotulo="Senha nova" ajuda="Pelo menos 8 caracteres."><input type="password" required minlength="8" autocomplete="new-password" ...${form.campo('nova')} /><//>
    <${ErroForm}>${form.erro}<//><${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Trocar senha<//></form><//>`;
}

function Excluir({ d, aoFechar }) {
  const { demo } = d.usuario, { proxima, devolverAte, devolverPorEscrito } = d.acesso, { devolucao } = d.assinatura, { suporte } = usarSobre();
  const form = usarFormulario({ senha: '' });
  return html`<${Janela} titulo="Excluir minha conta" aoFechar=${aoFechar}><form onSubmit=${form.enviar(async (f) => { await sair('conta', f); avisar('Conta excluída.'); })}>
    <p>Todas as anotações, pagamentos e cadastros são apagados na hora. Não dá para recuperar. Se quiser guardar, baixe seus dados antes.</p>
    ${proxima && html`<p>A assinatura termina junto e nada mais é cobrado.</p>`}
    ${(devolverAte || devolverPorEscrito) && html`<p>Para receber de volta o que pagou, peça antes ${devolverAte ? `em Assinatura, até ${dataLonga(devolverAte)}` : `pelo atendimento${suporte && `, ${suporte}`}, até ${dataLonga(devolverPorEscrito)}`}.</p>`}
    ${devolucao && !devolucao.feita && html`<p>A devolução de ${real(devolucao.valor)} continua, mesmo sem a conta.${suporte && ` Se o dinheiro não chegar, escreva para ${suporte}.`}</p>`}
    ${!demo && html`<${Campo} rotulo="Sua senha"><input type="password" required autocomplete="current-password" ...${form.campo('senha')} /><//>`}
    <${ErroForm}>${form.erro}<//><${Botao} tipo="submit" estilo="perigo" class="largo" ocupado=${form.ocupado}>Excluir tudo<//></form><//>`;
}
