// A geração consome créditos apenas para gravações ausentes.
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { GET } from "../app/api/mocked/route";
import { audioExemplo, perfilExemplos, vozExemplos } from "../lib/audio-exemplos";
import { EXEMPLOS } from "../lib/exemplos";

async function gerar() {
  loadEnvConfig(process.cwd(), true);
  const exemplos = await GET().json();
  mkdirSync("public/resumos", { recursive: true });
  for (const exemplo of EXEMPLOS) {
    const resumo = exemplos[exemplo].sintese.resumo;
    const destino = "public" + audioExemplo(resumo);
    if (existsSync(destino)) continue;
    const chave = process.env.ELEVENLABS_API_KEY?.trim();
    if (!chave) throw new Error("Configure ELEVENLABS_API_KEY.");
    const resposta = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vozExemplos}`, {
      method: "POST",
      headers: { "xi-api-key": chave, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ ...perfilExemplos, text: resumo }),
      signal: AbortSignal.timeout(45000),
    });
    if (!resposta.ok || !resposta.headers.get("content-type")?.includes("audio/mpeg"))
      throw new Error(`ElevenLabs HTTP ${resposta.status} ao gerar ${destino}`);
    const audio = Buffer.from(await resposta.arrayBuffer());
    if (!audio.length) throw new Error("Áudio vazio.");
    writeFileSync(destino + ".tmp", audio);
    renameSync(destino + ".tmp", destino);
    console.log(destino);
  }
}
void gerar();
