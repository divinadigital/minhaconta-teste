import { useState } from '../../vendor/hooks.js';
import { baixar, Botao, BotaoIcone, Cabeca, Campo, CampoDinheiro, confirmar, ErroForm, html, ir, Janela, Seletor, usarFormulario, Vazio } from '../ui.js';
import { competenciaDe, contar, dataCurta, dataLonga, dinheiroParaCampo, gerarCSV, mesLongo, real, TIPOS, valorCombinado } from '../dominio.js';
import { avisar, gravar, tentar, usarDados } from '../loja.js';

export const TURNOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };

export async function apagarAnotacao(d, l) {
  if (await confirmar({ titulo: 'Apagar esta anotação?', acao: 'Apagar', perigo: true, texto: `${d.nomes.procedimento(l.procedimentoId)}: ${l.qtd}, ${d.nomes.convenio(l.convenioId)}, dia ${dataLonga(l.data)}. O valor sai dos seus totais e não dá para recuperar.` })) {
    await tentar(async () => { await gravar('DELETE', `lancamentos/${l.id}`); avisar('Apagado.'); });
  }
}

export function Lancamentos() {
  const d = usarDados();
  const [f, setF] = useState({ mes: competenciaDe(d.hoje), unidadeId: '', convenioId: '', tipo: '' });
  const [quantos, setQuantos] = useState(80);
  const [editando, setEditando] = useState(null);
  const meses = [...new Set([competenciaDe(d.hoje), ...(f.mes ? [f.mes] : []), ...d.lancamentos.map((l) => competenciaDe(l.data))])].sort().reverse();
  const lista = d.lancamentos.filter((l) => (!f.mes || competenciaDe(l.data) === f.mes) && (!f.unidadeId || l.unidadeId === f.unidadeId) && (!f.convenioId || l.convenioId === f.convenioId) && (!f.tipo || d.mapas.procedimentos.get(l.procedimentoId)?.tipo === f.tipo))
    .sort((a, b) => b.data.localeCompare(a.data));
  const total = lista.reduce((s, l) => s + l.qtd * l.valorUnit, 0);
  const qtd = lista.reduce((s, l) => s + l.qtd, 0);
  const mudar = (x) => { setF({ ...f, ...x }); setQuantos(80); };

  function exportar() {
    baixar('lancamentos.csv', gerarCSV(['Data', 'Unidade', 'Local', 'Convênio', 'Procedimento', 'Tipo', 'Quantidade', 'Valor unitário (R$)', 'Total (R$)', 'Turno', 'Guias', 'Observação'],
      lista.map((l) => [dataLonga(l.data), d.nomes.unidade(l.unidadeId), d.nomes.local(l.localId), d.nomes.convenio(l.convenioId), d.nomes.procedimento(l.procedimentoId), TIPOS[d.mapas.procedimentos.get(l.procedimentoId)?.tipo]?.nome,
        l.qtd, dinheiroParaCampo(l.valorUnit), dinheiroParaCampo(l.qtd * l.valorUnit), TURNOS[l.turno] ?? '', l.referencia, l.observacao])));
  }

  return html`<div>
    <${Cabeca} titulo="Tudo que anotei" texto=${`${contar(qtd, 'atendimento', 'atendimentos')} somando ${real(total)}.`}>
      <${Botao} estilo="secundario" icone="download-simple" onClick=${exportar} disabled=${!lista.length}>Baixar planilha<//><${Botao} icone="plus" onClick=${() => ir('lancar')}>Anotar<//><//>
    <div class="filtros">
      <${Seletor} rotulo="Mês" valor=${f.mes} ativo=${f.mes} aoMudar=${(v) => mudar({ mes: v })}><option value="">Todos os meses</option>${meses.map((m) => html`<option key=${m} value=${m}>${mesLongo(m)}</option>`)}<//>
      <${Seletor} rotulo="Unidade" valor=${f.unidadeId} ativo=${f.unidadeId} aoMudar=${(v) => mudar({ unidadeId: v })}><option value="">Todas as unidades</option>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}<//>
      <${Seletor} rotulo="Convênio" valor=${f.convenioId} ativo=${f.convenioId} aoMudar=${(v) => mudar({ convenioId: v })}><option value="">Todos os convênios</option>${d.convenios.map((c) => html`<option key=${c.id} value=${c.id}>${c.nome}</option>`)}<//>
      <${Seletor} rotulo="Tipo" valor=${f.tipo} ativo=${f.tipo} aoMudar=${(v) => mudar({ tipo: v })}><option value="">Todos os tipos</option>${Object.entries(TIPOS).map(([k, t]) => html`<option key=${k} value=${k}>${t.plural}</option>`)}<//>
    </div>
    ${!lista.length ? html`<${Vazio} arte="calendario" titulo="Nada anotado aqui" acao=${html`<${Botao} icone="plus" onClick=${() => ir('lancar')}>Anotar atendimentos<//>`}>Troque os filtros ou anote os atendimentos deste mês.<//>` : html`
    <div class="folha tabela-larga"><table class="tabela dados">
      <thead><tr><th>Dia</th><th>Unidade</th><th>Convênio</th><th>Procedimento</th><th>Qtd.</th><th>Cada</th><th>Total</th><th><span class="so-leitor">Ações</span></th></tr></thead>
      <tbody>${lista.slice(0, quantos).map((l) => html`<tr key=${l.id}>
        <td data-t="Dia">${dataCurta(l.data)}</td><td data-t="Unidade">${d.nomes.unidade(l.unidadeId)}<small>${d.nomes.local(l.localId)}</small></td><td data-t="Convênio">${d.nomes.convenio(l.convenioId)}</td>
        <td data-t="Procedimento">${d.nomes.procedimento(l.procedimentoId)}${(l.referencia || l.observacao) && html`<small>${[l.referencia, l.observacao].filter(Boolean).join('. ')}</small>`}</td>
        <td>${l.qtd}</td><td>${real(l.valorUnit)}</td><td><strong>${real(l.qtd * l.valorUnit)}</strong></td>
        <td class="acoes">${l.pendente ? html`<small>Aguardando internet</small>` : html`<${BotaoIcone} nome="pencil-simple" rotulo="Editar" onClick=${() => setEditando(l)} /><${BotaoIcone} nome="trash" rotulo="Apagar" onClick=${() => apagarAnotacao(d, l)} />`}</td></tr>`)}</tbody></table></div>
    ${lista.length > quantos && html`<${Botao} estilo="secundario" class="largo" onClick=${() => setQuantos(quantos + 80)}>Mostrar mais<//>`}`}
    ${editando && html`<${Editar} l=${editando} d=${d} aoFechar=${() => setEditando(null)} />`}
  </div>`;
}

export function Editar({ l, d, aoFechar }) {
  const form = usarFormulario({ ...l, qtd: String(l.qtd) });
  const { f, setF, campo } = form;
  const [digitou, setDigitou] = useState(false);
  /** Mudou o lugar, o convênio ou o procedimento: vale o valor combinado novo, a não ser que a pessoa já tenha digitado um. */
  const trocar = (m) => setF((x) => {
    const n = { ...x, ...m }, antes = valorCombinado(d.valores, x), novo = valorCombinado(d.valores, n);
    return !digitou && novo != null && novo !== antes ? { ...n, valorUnit: novo } : n;
  });
  const unidade = d.mapas.unidades.get(f.unidadeId);
  const convenios = d.convenios.filter((c) => c.ativo || c.id === l.convenioId);
  return html`<${Janela} titulo="Corrigir" aoFechar=${aoFechar}><form class="formulario" onSubmit=${form.enviar(async (x) => {
    const qtd = parseInt(x.qtd, 10);
    if (!(qtd > 0)) throw new Error('A quantidade precisa ser pelo menos 1.');
    if (x.valorUnit == null) throw new Error('Digite o valor de cada atendimento.');
    await gravar('PUT', `lancamentos/${l.id}`, { ...x, qtd });
    avisar('Corrigido.');
    aoFechar();
  })}>
    <${Campo} rotulo="Dia"><input type="date" required max=${d.hoje} ...${campo('data')} /><//>
    <${Campo} rotulo="Unidade"><select value=${f.unidadeId} onChange=${(e) => { const u = d.mapas.unidades.get(e.target.value); trocar({ unidadeId: u.id, localId: u.locais[0].id }); }}>${d.unidades.map((u) => html`<option key=${u.id} value=${u.id}>${u.nome}</option>`)}</select><//>
    <${Campo} rotulo="Local"><select value=${f.localId} onChange=${(e) => trocar({ localId: e.target.value })}>${unidade.locais.map((x) => html`<option key=${x.id} value=${x.id}>${d.nomes.local(x.id)}</option>`)}</select><//>
    <${Campo} rotulo="Convênio"><select value=${f.convenioId} onChange=${(e) => trocar({ convenioId: e.target.value })}>${convenios.map((c) => html`<option key=${c.id} value=${c.id}>${c.nome}</option>`)}</select><//>
    <${Campo} rotulo="Procedimento" class="inteiro"><select value=${f.procedimentoId} onChange=${(e) => trocar({ procedimentoId: e.target.value })}>${d.procedimentos.map((p) => html`<option key=${p.id} value=${p.id}>${p.nome}</option>`)}</select><//>
    <${Campo} rotulo="Quantidade"><input inputmode="numeric" required ...${campo('qtd')} /><//>
    <${Campo} rotulo="Valor de cada"><${CampoDinheiro} rotulo="Valor de cada" valor=${f.valorUnit} aoMudar=${(v) => { setDigitou(true); setF((x) => ({ ...x, valorUnit: v })); }} /><//>
    ${(d.usuario.campos.turno || l.turno) && html`<${Campo} rotulo="Turno" class="inteiro"><select ...${campo('turno')}><option value="">Não informar</option>${Object.entries(TURNOS).map(([k, n]) => html`<option key=${k} value=${k}>${n}</option>`)}</select><//>`}
    ${(d.usuario.campos.referencia || l.referencia) && html`<${Campo} rotulo="Guias" class="inteiro"><input maxlength="500" ...${campo('referencia')} /><//>`}
    ${(d.usuario.campos.observacao || l.observacao) && html`<${Campo} rotulo="Observação" class="inteiro"><input maxlength="500" ...${campo('observacao')} /><//>`}
    <${ErroForm}>${form.erro}<//>
    <${Botao} tipo="submit" class="largo inteiro" ocupado=${form.ocupado}>Salvar<//>
  </form><//>`;
}
