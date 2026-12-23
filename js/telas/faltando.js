import { useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Botao, Cabeca, Campo, CampoDinheiro, ErroForm, html, Icone, Janela, Segmentos, usarFormulario, Vazio } from '../ui.js';
import { agrupar, contar, dataLonga, diasEntre, mesLongo, real, somarPartes, textoCobranca } from '../dominio.js';
import { avisar, gravar, tentar, usarDados } from '../loja.js';

const chaveDe = (r) => ({ unidadeId: r.unidadeId, localId: r.localId, convenioId: r.convenioId, competencia: r.competencia });

export function Faltando() {
  const d = usarDados();
  const [aba, setAba] = useState('cobrar');
  const [cobrando, setCobrando] = useState(null);
  const [recuperando, setRecuperando] = useState(null);
  const s = somarPartes(d.repassesCalculados);
  const abertos = d.repassesCalculados.filter((r) => r.partes.faltando > 0 || r.situacao === 'atrasado');
  const listas = {
    cobrar: abertos.filter((r) => !r.cobrado),
    cobrados: abertos.filter((r) => r.cobrado),
    fechados: d.repassesCalculados.filter((r) => r.recuperado > 0 && r.partes.faltando === 0 || r.partes.perdido > 0),
  };
  const lista = listas[aba];
  const valor = (r) => (aba === 'fechados' ? r.recuperado || r.partes.perdido : r.partes.faltando + r.partes.atrasado);

  return html`<div>
    <${Cabeca} titulo="Dinheiro faltando" texto="Pagamentos que vieram menores e pagamentos que não vieram." />
    <dl class="placar">
      <div><dt>Em aberto</dt><dd>${real(s.faltando + s.atrasado)}</dd></div>
      <div><dt>Recuperado com cobrança</dt><dd>${real(s.recuperado)}</dd></div>
      <div><dt>Dado como perdido</dt><dd>${real(s.perdido)}</dd></div>
    </dl>
    <${Segmentos} rotulo="Etapa da cobrança" valor=${aba} aoMudar=${setAba} opcoes=${[['cobrar', `Para cobrar ${listas.cobrar.length}`], ['cobrados', `Cobrados ${listas.cobrados.length}`], ['fechados', `Resolvidos ${listas.fechados.length}`]]} />

    ${!lista.length && html`<${Vazio} titulo=${{ cobrar: 'Nada para cobrar', cobrados: 'Nenhuma cobrança em andamento', fechados: 'Nada resolvido ainda' }[aba]}>
      ${{ cobrar: 'Quando um pagamento vier menor ou passar do prazo, ele aparece aqui.', cobrados: 'Depois de enviar uma cobrança, acompanhe a resposta por aqui.', fechados: 'Diferenças que você recuperou, ou desistiu de cobrar, ficam guardadas aqui.' }[aba]}<//>`}

    <div class="cobrancas">${agrupar(lista, (r) => r.unidadeId).map((g) => html`<section class="folha grupo" key=${g.chave}>
      <div class="grupo-topo"><div><h3>${d.nomes.unidade(g.chave)}</h3><small>${contar(g.lista.length, 'repasse', 'repasses')}</small></div><strong>${real(g.lista.reduce((t, r) => t + valor(r), 0))}</strong></div>
      <ul class="faltas">${g.lista.sort((a, b) => a.competencia.localeCompare(b.competencia)).map((r) => html`<li key=${r.chave}>
        <a href=${`#/conferir/${r.chave}`}><strong>${d.nomes.convenio(r.convenioId)}</strong><small>${mesLongo(r.competencia)}, ${d.nomes.local(r.localId)}</small>
          <small class=${`motivo p-${r.situacao}`}><${Icone} nome=${r.situacao === 'atrasado' ? 'warning' : r.situacao === 'recebido' ? 'check-circle' : 'warning-circle'} tam=${14} />${explicar(r, d)}</small></a>
        <b>${real(valor(r))}</b>
        ${aba === 'cobrados' && r.partes.faltando > 0 && html`<button type="button" class="ligacao" onClick=${() => setRecuperando(r)}>Recebi a diferença</button>`}
      </li>`)}</ul>
      ${aba !== 'fechados' && html`<div class="grupo-acao"><${Botao} estilo=${aba === 'cobrar' ? 'principal' : 'secundario'} icone="clipboard-text" onClick=${() => setCobrando(g.lista)}>${aba === 'cobrar' ? 'Escrever cobrança' : 'Cobrar de novo'}<//></div>`}
    </section>`)}</div>
    ${cobrando && html`<${Cobranca} repasses=${cobrando} aoFechar=${() => setCobrando(null)} />`}
    ${recuperando && html`<${Recuperar} r=${recuperando} aoFechar=${() => setRecuperando(null)} />`}
  </div>`;
}

function explicar(r, d) {
  if (r.situacao === 'atrasado') return `Era para ${dataLonga(r.vencimento)}`;
  if (r.situacao === 'recebido') return 'Recuperado por completo';
  if (r.situacao === 'perdido') return 'Você desistiu de cobrar';
  if (r.cobrado) return `Cobrado há ${contar(Math.max(0, diasEntre(r.registro.contestadoEm, d.hoje)), 'dia', 'dias')}`;
  if (r.limiteContestacao) { const n = diasEntre(d.hoje, r.limiteContestacao); return n < 0 ? 'Prazo para contestar já passou' : n === 0 ? 'Último dia para contestar' : `${contar(n, 'dia', 'dias')} para contestar`; }
  return `Pago a menos em ${dataLonga(r.registro.recebidoEm)}`;
}

/* ---------- mensagem de cobrança ---------- */

export function Cobranca({ repasses, aoFechar }) {
  const d = usarDados();
  const unidade = d.mapas.unidades.get(repasses[0].unidadeId);
  const sugestao = useMemo(() => textoCobranca({ repasses, nomes: d.nomes, medico: d.usuario.nome }), [repasses]);
  const [texto, setTexto] = useState(sugestao);
  const area = useRef();
  const telefone = (unidade?.contatoWhatsapp ?? '').replace(/\D/g, '');
  const numero = telefone && (telefone.length <= 11 ? `55${telefone}` : telefone);

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); } catch { area.current.select(); document.execCommand('copy'); }
    avisar('Mensagem copiada.');
  }
  const marcar = () => tentar(async () => {
    await gravar('POST', 'repasses/acao', { acao: 'cobrar', quando: d.hoje, chaves: repasses.map(chaveDe) });
    avisar('Marcado como cobrado.');
    aoFechar();
  });

  return html`<${Janela} titulo=${`Cobrança para ${unidade?.nome ?? 'a unidade'}`} larga aoFechar=${aoFechar}
    rodape=${html`<${Botao} estilo="secundario" onClick=${aoFechar}>Fechar<//><${Botao} icone="check" onClick=${marcar}>Já enviei, acompanhar<//>`}>
    <p>Leia, ajuste o que quiser e envie por onde preferir. O app não envia nada sozinho.</p>
    <textarea ref=${area} class="mensagem" rows="14" aria-label="Mensagem de cobrança" value=${texto} onInput=${(e) => setTexto(e.target.value)} />
    <div class="envios">
      <${Botao} estilo="secundario" icone="copy" onClick=${copiar}>Copiar<//>
      <a class="botao secundario" target="_blank" rel="noopener noreferrer" href=${`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`}><${Icone} nome="whatsapp-logo" /><span>WhatsApp</span></a>
      <a class="botao secundario" href=${`mailto:${encodeURIComponent(unidade?.contatoEmail ?? '')}?subject=${encodeURIComponent('Diferença nos meus repasses')}&body=${encodeURIComponent(texto)}`}><${Icone} nome="envelope-simple" /><span>E-mail</span></a>
      <${Botao} estilo="secundario" icone="printer" onClick=${() => print()}>Imprimir ou PDF<//>
    </div>
    ${!unidade?.contatoEmail && !telefone && html`<p class="dica-texto">Cadastre o contato do faturamento em <a href=${`#/unidades/${unidade?.id}`}>${unidade?.nome}</a> para já abrir com o destinatário certo.</p>`}
    <div class="impressao">${texto}</div>
  <//>`;
}

export function Recuperar({ r, aoFechar }) {
  const d = usarDados();
  const form = usarFormulario({ valor: r.partes.faltando, quando: d.hoje });
  return html`<${Janela} titulo="Recebi a diferença" aoFechar=${aoFechar}>
    <form onSubmit=${form.enviar(async (f) => {
      if (!f.valor) throw new Error('Digite quanto você recebeu.');
      if (f.valor > r.partes.faltando) throw new Error(`Faltam só ${real(r.partes.faltando)} neste repasse.`);
      await gravar('POST', 'repasses/acao', { acao: 'recuperar', valor: f.valor, quando: f.quando, chaves: [chaveDe(r)] });
      avisar(`${real(f.valor)} recuperados.`);
      aoFechar();
    })}>
      <p>${d.nomes.convenio(r.convenioId)}, ${mesLongo(r.competencia)}. Faltam ${real(r.partes.faltando)}.</p>
      <${Campo} rotulo="Quanto caiu"><${CampoDinheiro} rotulo="Valor recuperado" valor=${form.f.valor} aoMudar=${(v) => form.setF((x) => ({ ...x, valor: v }))} /><//>
      <${Campo} rotulo="Em que dia"><input type="date" max=${d.hoje} ...${form.campo('quando')} required /><//>
      <${ErroForm}>${form.erro}<//>
      <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Registrar<//>
    </form><//>`;
}
