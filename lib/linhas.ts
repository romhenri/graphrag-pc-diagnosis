// Um pacote HTTP pode dividir um caractere UTF-8 ou conter várias linhas.
export async function* linhas(body: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const partes = (resto + value).split("\n");
      resto = partes.pop()!;
      for (const linha of partes) if (linha.trim()) yield linha;
    }
    if (resto.trim()) yield resto;
  } finally {
    await reader.cancel().catch(() => {});
  }
}
