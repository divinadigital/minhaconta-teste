// Quem está usando o app: retrato, nome e contato. Fica no topo do menu e na tela Mais do celular.
import { html, Icone } from '../ui.js';

const iniciais = (nome) => {
  const n = nome.replace(/^dra?\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return ((n[0]?.[0] ?? '') + (n.length > 1 ? n.at(-1)[0] : '')).toUpperCase();
};

export const Retrato = ({ usuario }) => html`<span class="retrato" aria-hidden="true">${usuario.foto ? html`<img src=${usuario.foto} alt="" />` : html`<b>${iniciais(usuario.nome)}</b><i><${Icone} nome="camera" tam=${14} /></i>`}</span>`;

export const Perfil = ({ usuario, class: classe = '' }) => html`<a class=${`perfil ${classe}`} href="#/conta" title="Abrir minha conta">
  <${Retrato} usuario=${usuario} />
  <span><strong>${usuario.nome}</strong><small>${usuario.especialidade || 'Completar meus dados'}</small>${usuario.email && html`<small class="perfil-email">${usuario.email}</small>`}</span></a>`;
