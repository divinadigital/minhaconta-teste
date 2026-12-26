import { useMemo, useRef, useState } from '../../vendor/hooks.js';
import { Acomodar, Botao, Cabeca, Campo, CampoDinheiro, ErroForm, html, Icone, Janela, novoId, Segmentos, trocarRota, usarFormulario, usarRota, Valor, Vazio } from '../ui.js';
import { festejar, usarLado } from '../movimento.js';
import { agrupar, chavesPara, contar, dataCurta, dataLonga, diasEntre, juntar, mesLongo, numeroWhatsapp, partesVazias, real, somarPartes, textoCobranca } from '../dominio.js';
import { Frasco } from '../desenhos.js';
import { avisar, gravar, tentar, usarDados } from '../loja.js';

const nomesDe = (r, d) => juntar(r.juntos.map((x) => d.nomes.convenio(x.convenioId)));

export function Faltando() {
  const d = usarDados();
  const { busca } = usarRota();
  const aba = ['cobrados', 'fechados'].includes(busca.aba) ? busca.aba : 'cobrar';
  const lado = usarLado(['cobrar', 'cobrados', 'fechados'].indexOf(aba));
  const [cobrando, setCobrando] = useState(null);
  const [recuperando, setRecuperando] = useState(null);
  const s = somarPartes(d.repassesCalculados);
  const abertos = d.pagamentos.filter((r) => r.partes.faltando > 0 || r.situacao === 'atrasado');
  const listas = {
    cobrar: abertos.filter((r) => !r.cobrado && r.situacao === 'faltando'), // o que atrasou se resolve em Recebi
    cobrados: abertos.filter((r) => r.cobrado),
    fechados: d.pagamentos.filter((r) => r.recuperado > 0 && r.partes.faltando === 0 || r.partes.perdido > 0),
  };
  const lista = listas[aba], fechado = aba === 'fechados';
  const valor = (r) => (fechado ? r.partes.perdido || r.recuperado : r.partes.faltando + r.partes.atrasado);
  const como = (r) => (fechado ? (r.partes.perdido ? 'perdido' : 'recebido') : r.situacao); // o mesmo pagamento pode ter uma parte resolvida e outra em aberto

  const letras = Math.max(...[s.atrasado, s.recuperado, s.perdido].map((v) => real(v).length));

  return html`<div>
    <${Cabeca} titulo="O que veio faltando" texto="Eu escrevo a cobrança. Você só envia." />
    <div class="placar">
      <${Frasco} altura=${128} partes=${{ ...partesVazias(), recebido: s.recuperado, atrasado: s.atrasado, faltando: s.faltando, perdido: s.perdido }} humor=${s.faltando + s.atrasado > 0 ? 'preocupado' : 'feliz'} lembrar=${`${d.usuario.id} faltou`} />
      <dl><div><dt>Veio a menos</dt><dd><${Valor} centavos=${s.faltando} lembrar=${`${d.usuario.id} a menos`} /></dd></div>
        ${s.atrasado > 0 && html`<div><dt>Atrasou, <a href="#/repasses">veja em Recebi</a></dt><dd><${Valor} centavos=${s.atrasado} letras=${letras} /></dd></div>`}
        <div><dt>Você já recuperou</dt><dd><${Valor} centavos=${s.recuperado} letras=${letras} lembrar=${`${d.usuario.id} recuperado`} /></dd></div>
        ${s.perdido > 0 && html`<div><dt>Desistiu de cobrar</dt><dd><${Valor} centavos=${s.perdido} letras=${letras} /></dd></div>`}</dl>
    </div>
    <${Segmentos} rotulo="Etapa da cobrança" valor=${aba} aoMudar=${(v) => trocarRota(v === 'cobrar' ? 'faltando' : `faltando?aba=${v}`)} opcoes=${[['cobrar', `Para cobrar ${listas.cobrar.length}`], ['cobrados', `Já cobrei ${listas.cobrados.length}`], ['fechados', 'Resolvido']]} />

    <div key=${aba} class=${lado}>${!lista.length && html`<${Vazio} arte=${{ cobrar: 'mao-moeda', cobrados: 'enviar', fechados: 'conferir' }[aba]} titulo=${{ cobrar: 'Nada para cobrar', cobrados: 'Nenhuma cobrança em andamento', fechados: 'Nada resolvido ainda' }[aba]}>
      ${{ cobrar: 'Quando um pagamento vier menor, ele aparece aqui.', cobrados: 'Depois de enviar uma cobrança, acompanhe a resposta por aqui.', fechados: 'Diferenças que você recuperou, ou desistiu de cobrar, ficam guardadas aqui.' }[aba]}<//>`}

    <${Acomodar} tag="div" class="cobrancas">${agrupar(lista, (r) => r.unidadeId).map((g) => html`<section class="folha grupo" key=${g.chave}>
      <div class="grupo-topo"><div><h3>${d.nomes.unidade(g.chave)}</h3><small>${contar(g.lista.length, 'pagamento', 'pagamentos')}</small></div><strong>${real(g.lista.reduce((t, r) => t + valor(r), 0))}</strong></div>
      <${Acomodar} class="faltas">${g.lista.sort((a, b) => a.competencia.localeCompare(b.competencia)).map((r) => html`<li key=${r.chave}>
        <a href=${`#/conferir/${r.chave}`}><strong>${nomesDe(r, d)}</strong><small>${mesLongo(r.competencia)}, ${d.nomes.local(r.localId)}</small>
          <small class=${`motivo p-${como(r)}`}><${Icone} nome=${{ atrasado: 'warning', recebido: 'check-circle' }[como(r)] ?? 'warning-circle'} tam=${14} />${explicar(r, d, como(r))}</small></a>
        <b>${real(valor(r))}</b>
        ${aba === 'cobrados' && r.partes.faltando > 0 && html`<button type="button" class="ligacao" onClick=${() => setRecuperando(r)}>Já me pagaram</button>`}
      </li>`)}<//>
      ${aba !== 'fechados' && html`<div class="grupo-acao"><${Botao} estilo=${aba === 'cobrar' ? 'principal' : 'secundario'} icone="clipboard-text" onClick=${() => setCobrando(g.lista.flatMap((r) => r.juntos))}>${aba === 'cobrar' ? 'Escrever a cobrança' : 'Cobrar de novo'}<//></div>`}
    </section>`)}<//></div>
    ${cobrando && html`<${Cobranca} repasses=${cobrando} aoFechar=${() => setCobrando(null)} />`}
    ${recuperando && html`<${Recuperar} r=${recuperando} aoFechar=${() => setRecuperando(null)} />`}
  </div>`;
}

function explicar(r, d, como) {
  if (como === 'atrasado') return `Era para ${dataLonga(r.vencimento)}`;
  if (como === 'recebido') return 'Recuperado por completo';
  if (como === 'perdido') return r.recuperado ? `Você desistiu de cobrar. Antes, recuperou ${real(r.recuperado)}` : 'Você desistiu de cobrar';
  if (r.cobrado) { const n = diasEntre(r.registro.contestadoEm, d.hoje); return n > 0 ? `Cobrado há ${contar(n, 'dia', 'dias')}` : 'Cobrado hoje'; }
  if (r.jaCobrei) return `Você cobrou ${real(r.jaCobrei)} em ${dataCurta(r.registro.contestadoEm)}. O resto apareceu depois`;
  if (r.limiteContestacao) { const n = diasEntre(d.hoje, r.limiteContestacao); return n < 0 ? 'O prazo para cobrar já passou' : n === 0 ? 'Último dia para cobrar' : `${contar(n, 'dia', 'dias')} para cobrar`; }
  return `Pago a menos em ${dataLonga(r.registro.recebidoEm)}`;
}

/* ---------- mensagem de cobrança ---------- */

/** Recebe um repasse por convênio. De um depósito junto, vêm todos: a mensagem fala do depósito inteiro. */
export function Cobranca({ repasses, aoFechar }) {
  const d = usarDados();
  const [pedido] = useState(novoId);
  const unidade = d.mapas.unidades.get(repasses[0].unidadeId);
  const sugestao = useMemo(() => textoCobranca({ repasses, nomes: d.nomes, medico: d.usuario.nome }), [repasses]);
  const [texto, setTexto] = useState(sugestao);
  const [ocupado, setOcupado] = useState(false);
  const area = useRef();
  const numero = numeroWhatsapp(unidade?.contatoWhatsapp);

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); } catch { area.current.select(); document.execCommand('copy'); }
    avisar('Mensagem copiada.');
  }
  async function marcar() {
    setOcupado(true);
    await tentar(async () => {
      await gravar('POST', 'repasses/acao', { acao: 'cobrar', quando: d.hoje, chaves: chavesPara('cobrar', repasses), pedido }); // só o que a mensagem cobra: a falta que aparecer depois é nova
      avisar('Marcado como cobrado.');
      aoFechar();
    });
    setOcupado(false);
  }

  return html`<${Janela} titulo=${`Cobrança para ${unidade?.nome ?? 'a unidade'}`} larga aoFechar=${aoFechar}
    rodape=${html`<${Botao} estilo="secundario" onClick=${aoFechar}>Fechar<//><${Botao} icone="check" onClick=${marcar} ocupado=${ocupado}>Já enviei, acompanhar<//>`}>
    <p>Leia, ajuste o que quiser e envie por onde preferir. O app não envia nada sozinho.</p>
    <textarea ref=${area} class="mensagem" rows="14" aria-label="Mensagem de cobrança" value=${texto} onInput=${(e) => setTexto(e.target.value)} />
    <div class="envios">
      <${Botao} estilo="secundario" icone="copy" onClick=${copiar}>Copiar<//>
      <a class="botao secundario" target="_blank" rel="noopener noreferrer" href=${`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`}><${Icone} nome="whatsapp-logo" /><span>WhatsApp</span></a>
      <a class="botao secundario" href=${`mailto:${encodeURIComponent(unidade?.contatoEmail ?? '')}?subject=${encodeURIComponent('Diferença nos meus repasses')}&body=${encodeURIComponent(texto)}`}><${Icone} nome="envelope-simple" /><span>E-mail</span></a>
      <${Botao} estilo="secundario" icone="printer" onClick=${() => print()}>Imprimir ou PDF<//>
    </div>
    ${!unidade?.contatoEmail && !numero && html`<p class="dica-texto">Cadastre o contato do faturamento em <a href=${`#/unidades/${unidade?.id}`}>${unidade?.nome}</a> para já abrir com o destinatário certo.</p>`}
    <div class="impressao">${texto}</div>
  <//>`;
}

export function Recuperar({ r, aoFechar }) {
  const d = usarDados();
  const [pedido] = useState(novoId); // se a resposta se perder, tocar de novo não soma duas vezes
  const form = usarFormulario({ valor: r.partes.faltando, quando: d.hoje }), caixa = useRef();
  return html`<${Janela} titulo="Já me pagaram" aoFechar=${aoFechar}>
    <form ref=${caixa} onSubmit=${form.enviar(async (f) => {
      if (!f.valor) throw new Error('Digite quanto você recebeu.');
      if (f.valor > r.partes.faltando) throw new Error(`Faltam só ${real(r.partes.faltando)} neste repasse.`);
      await gravar('POST', 'repasses/acao', { acao: 'recuperar', quando: f.quando, chaves: chavesPara('recuperar', r.juntos, f.valor), pedido });
      avisar(`${real(f.valor)} recuperados.`);
      festejar(caixa.current?.querySelector('[type=submit]'));
      aoFechar();
    })}>
      <p>${nomesDe(r, d)}, ${mesLongo(r.competencia)}. Faltam ${real(r.partes.faltando)}.</p>
      <${Campo} rotulo="Quanto caiu"><${CampoDinheiro} rotulo="Valor recuperado" valor=${form.f.valor} aoMudar=${(v) => form.setF((x) => ({ ...x, valor: v }))} /><//>
      <${Campo} rotulo="Em que dia"><input type="date" max=${d.hoje} ...${form.campo('quando')} required /><//>
      <${ErroForm}>${form.erro}<//>
      <${Botao} tipo="submit" class="largo" ocupado=${form.ocupado}>Registrar<//>
    </form><//>`;
}
