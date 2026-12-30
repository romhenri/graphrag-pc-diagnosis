import { createHash } from "node:crypto";

// Will (Relaxed Optimist), voz padrão do ElevenLabs.
export const vozExemplos = "bIHbv24MWmeRgasZH58o";
export const perfilExemplos = {
  model_id: "eleven_multilingual_v2",
  language_code: "pt",
  voice_settings: { stability: 0.45, similarity_boost: 0.75, speed: 1.02 },
};

export function audioExemplo(resumo: string) {
  const chave = JSON.stringify([vozExemplos, perfilExemplos, resumo]);
  const id = createHash("sha256").update(chave).digest("hex").slice(0, 20);
  return `/resumos/${id}.mp3`;
}
