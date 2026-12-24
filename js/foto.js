// Diminui a foto no próprio aparelho antes de guardar ou enviar.

/** Foto menor que o limite do servidor, sem perder a leitura das letras. */
export async function reduzir(arquivo) {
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

/** Retrato quadrado e pequeno. Em foto em pé, corta mais embaixo: o rosto costuma ficar no alto. */
export async function retrato(arquivo) {
  const imagem = await createImageBitmap(arquivo);
  const lado = Math.min(imagem.width, imagem.height);
  const tela = Object.assign(document.createElement('canvas'), { width: 240, height: 240 });
  const lapis = tela.getContext('2d');
  lapis.fillStyle = '#fff'; // foto com fundo transparente ficaria preta em JPEG
  lapis.fillRect(0, 0, 240, 240);
  lapis.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) * 0.3, lado, lado, 0, 0, 240, 240);
  return tela.toDataURL('image/jpeg', 0.85);
}
