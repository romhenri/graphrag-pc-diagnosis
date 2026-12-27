// Avaliação: para cada relato, a causa esperada aparece no top-1 / top-3 do ranqueamento do grafo?
// Mede as etapas 1 (mapeamento) e 2 (percurso); a síntese não altera o ranking.
// Cobertura: casos cuja causa existe em causas.csv. O acerto sai sobre todos os casos e só sobre os cobertos.
// Grava data/evals/ranking.json, lido pela página /evals.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MODELO, mapearSintomas, buscarCausas } from "../lib/graphrag";
import { driver } from "../lib/db";

async function main() {
  const casos = readFileSync("data/casos_teste.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(";"));
  type R = { relato: string; esperada: string; causas: string[]; sintomas: string[] };
  const resultados: R[] = [];
  const avaliar = async ([relato, esperada]: string[]): Promise<R> => {
    const sintomas = await mapearSintomas(relato);
    const causas = await buscarCausas(sintomas.map((s) => s.id), 3);
    const ids = causas.map((c) => c.id);
    console.log(`${esperada === "FORA" ? "FORA " : ids.includes(esperada) ? "OK   " : "FALHA"} ${esperada} -> [${ids.join(", ")}] sintomas=${sintomas.map((s) => s.id).join(",")} | ${relato.slice(0, 60)}`);
    return { relato, esperada, causas: ids, sintomas: sintomas.map((s) => s.id) };
  };
  for (let i = 0; i < casos.length; i += 6) resultados.push(...(await Promise.all(casos.slice(i, i + 6).map(avaliar))));
  const noGrafo = new Set(readFileSync("data/causas.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(";")[0]));
  const cobertos = resultados.filter((r) => noGrafo.has(r.esperada)).length;
  const top1 = resultados.filter((r) => r.causas[0] === r.esperada).length;
  const top3 = resultados.filter((r) => r.causas.includes(r.esperada)).length;
  console.log(`\nAcerto top-1: ${top1}/${casos.length} (cobertos: ${top1}/${cobertos})`);
  console.log(`Acerto top-3: ${top3}/${casos.length} (cobertos: ${top3}/${cobertos})`);
  console.log(`Cobertura do grafo: ${cobertos}/${casos.length}`);
  mkdirSync("data/evals", { recursive: true });
  writeFileSync("data/evals/ranking.json", JSON.stringify({ quando: new Date().toISOString(), modelo: MODELO, cobertos, top1, top3, casos: resultados }, null, 1));
  await driver.close();
}
main();
