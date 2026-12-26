// Planos e números da assinatura. Um arquivo só para o app, os dois servidores e o site de vendas.
export const DIAS_DE_TESTE = 14;
export const DIAS_PARA_DESISTIR = 7; // depois do primeiro pagamento, com o dinheiro de volta
export const DIAS_PARA_ACERTAR = 7; // um pagamento que falhou não para o app na hora
export const DIAS_DE_AVISO = 3; // lembrete de quem paga por Pix ou boleto, antes do vencimento
export const MESES_ENTRE_DEVOLUCOES = 12; // pelo app, o dinheiro volta uma vez nesse tempo; depois, pelo atendimento
export const MESES_POR_INDICACAO = 1;

/** O que só alguns planos têm. "recursos" de cada plano usa estes nomes. */
const TUDO = ['assistente', 'prazos', 'graficos'];

export const PLANOS = [
  {
    id: 'essencial', nome: 'Essencial', centavos: 49000, unidades: 2, recursos: [], para: 'Para quem atende em até 2 lugares.',
    itens: ['Até 2 hospitais, clínicas ou consultórios', 'Todos os seus convênios e procedimentos', 'Conferência do pagamento, pelo total ou item por item', 'Mensagem de cobrança pronta para enviar', 'Planilha para o contador'],
  },
  {
    id: 'completo', nome: 'Completo', centavos: 90000, unidades: null, recursos: TUDO, melhor: true, para: 'Para quem atende em vários lugares.',
    itens: ['Todos os lugares em que você atende, em qualquer estado', 'Tudo do Essencial', 'Assistente: escreva ou fale e ele anota', 'Dias que faltam para contestar cada pagamento', 'Gráficos por lugar, convênio e estado'],
    emBreve: ['Lembretes e anotação pelo WhatsApp', 'Leitura da foto da sua agenda'],
  },
  {
    id: 'equipe', nome: 'Equipe', centavos: 190000, unidades: null, recursos: TUDO, fechado: true, para: 'Para quem divide a rotina com a secretária.',
    itens: ['Tudo do Completo'],
    emBreve: ['Acesso separado para a secretária', 'Você escolhe o que ela pode ver', 'Mais de um médico na mesma assinatura'],
  },
];
export const plano = (id) => PLANOS.find((p) => p.id === id);
/** O primeiro plano aberto que tem um recurso. */
export const planoCom = (recurso) => PLANOS.find((p) => !p.fechado && p.recursos.includes(recurso));

export const MEIOS = {
  cartao: { nome: 'Cartão de crédito', curto: 'cartão', ajuda: 'Você coloca uma vez e o mês renova sozinho.' },
  pix: { nome: 'Pix', curto: 'Pix', ajuda: `Um código novo todo mês. Eu aviso no Início ${DIAS_DE_AVISO} dias antes.` },
  boleto: { nome: 'Boleto', curto: 'boleto', ajuda: `Um boleto novo todo mês. Eu aviso no Início ${DIAS_DE_AVISO} dias antes, e ele leva até 2 dias úteis para cair.` },
};
