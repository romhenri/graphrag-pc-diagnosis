const vozPadrao = "JBFqnCBsd6RMkjVDRZzb";
class ErroDeVoz extends Error {}

async function sintetizar(resumo: string, signal: AbortSignal, pcm: boolean) {
  const chave = process.env.ELEVENLABS_API_KEY?.trim();
  if (!chave) throw new ErroDeVoz("Configure ELEVENLABS_API_KEY no servidor para ouvir a narração.");
  const voz = process.env.ELEVENLABS_VOICE_ID?.trim() || "cBo6vpxtMw5JEsfjIpAL";
  const sufixo = pcm ? "/stream?output_format=pcm_24000" : "";
  const prazo = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  const solicitar = (id: string) => fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}${sufixo}`, {
    method: "POST",
    headers: { "xi-api-key": chave, "Content-Type": "application/json", Accept: pcm ? "audio/pcm" : "audio/mpeg" },
    body: JSON.stringify({ text: resumo, model_id: pcm ? "eleven_flash_v2_5" : "eleven_multilingual_v2", language_code: "pt" }),
    signal: prazo,
  });
  let resposta = await solicitar(voz);
  if (resposta.status === 402 && voz !== vozPadrao) {
    const detalhe = await resposta.json().catch(() => null);
    if (detalhe?.detail?.status === "payment_required" && /library voices/i.test(detalhe.detail.message)) {
      resposta = await solicitar(vozPadrao);
    }
  }
  if (!resposta.ok || !resposta.body) {
    const detalhe = resposta.bodyUsed ? null : await resposta.json().catch(() => null);
    if (detalhe?.detail?.status === "quota_exceeded") throw new ErroDeVoz("Créditos insuficientes no ElevenLabs.");
    if (resposta.status === 402) throw new ErroDeVoz("Narração indisponível no momento.");
    if (resposta.status === 401) throw new ErroDeVoz("Verifique a chave e as permissões do ElevenLabs.");
    if (resposta.status === 429) throw new ErroDeVoz("O ElevenLabs está ocupado. Tente novamente em instantes.");
    throw new ErroDeVoz(`Falha na geração de voz pelo ElevenLabs (HTTP ${resposta.status}).`);
  }
  return resposta;
}

export async function narrar(resumo: string, signal: AbortSignal) {
  try {
    const resposta = await sintetizar(resumo, signal, false);
    const mp3 = Buffer.from(await resposta.arrayBuffer());
    if (mp3.length) return { audio: mp3.toString("base64") };
  } catch (e) {
    if (e instanceof ErroDeVoz) return { erro: e.message };
  }
  return { erro: "Não foi possível gerar a narração com o ElevenLabs." };
}

// PCM de 16 bits. Cada evento precisa terminar em uma amostra completa.
export async function falar(frase: string, signal: AbortSignal, emitir: (pcm: string) => void) {
  const resposta = await sintetizar(frase, signal, true);
  const reader = resposta.body!.getReader();
  let resto = Buffer.alloc(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const dados = Buffer.concat([resto, value]);
    const fim = dados.length - dados.length % 2;
    if (fim) emitir(dados.toString("base64", 0, fim));
    resto = dados.subarray(fim);
  }
}
