export async function narrar(resumo: string, signal: AbortSignal) {
  const chave = process.env.ELEVENLABS_API_KEY?.trim();
  if (!chave) return { erro: "Configure ELEVENLABS_API_KEY no servidor para ouvir o resumo." };
  const voz = process.env.ELEVENLABS_VOICE_ID?.trim() || "JBFqnCBsd6RMkjVDRZzb";
  try {
    const resposta = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz)}`, {
      method: "POST",
      headers: { "xi-api-key": chave, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text: resumo, model_id: "eleven_multilingual_v2", language_code: "pt" }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    });
    if (resposta.ok && resposta.body) {
      const mp3 = Buffer.from(await resposta.arrayBuffer());
      if (mp3.length) return { audio: mp3.toString("base64") };
    }
  } catch {
    // A narração é opcional e não altera o resultado do diagnóstico.
  }
  return { erro: "Não foi possível gerar a narração com o ElevenLabs." };
}
