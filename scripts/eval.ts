// Avaliação: para cada relato, a causa esperada aparece no top-1 / top-3 do ranqueamento do grafo?
// Mede as etapas 1 (mapeamento) e 2 (percurso); a síntese não altera o ranking.
// Grava data/evals/ranking.json, lido pela página /evals.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MODELO, mapearSintomas, buscarCausas } from "../lib/graphrag";
import { driver } from "../lib/db";

async function main() {
  const casos = readFileSync("data/casos_teste.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(";"));
  const resultados = [];
  for (const [relato, esperada] of casos) {
    const sintomas = await mapearSintomas(relato);
    const causas = await buscarCausas(sintomas.map((s) => s.id), 3);
    const ids = causas.map((c) => c.id);
    resultados.push({ relato, esperada, causas: ids, sintomas: sintomas.map((s) => s.id) });
    console.log(`${ids.includes(esperada) ? "OK  " : "FALHA"} ${esperada} -> [${ids.join(", ")}] sintomas=${sintomas.map((s) => s.id).join(",")} | ${relato.slice(0, 60)}`);
  }
  const top1 = resultados.filter((r) => r.causas[0] === r.esperada).length;
  const top3 = resultados.filter((r) => r.causas.includes(r.esperada)).length;
  console.log(`\nAcerto top-1: ${top1}/${casos.length} (${((100 * top1) / casos.length).toFixed(0)}%)`);
  console.log(`Acerto top-3: ${top3}/${casos.length} (${((100 * top3) / casos.length).toFixed(0)}%)`);
  mkdirSync("data/evals", { recursive: true });
  writeFileSync("data/evals/ranking.json", JSON.stringify({ quando: new Date().toISOString(), modelo: MODELO, top1, top3, casos: resultados }, null, 1));
  await driver.close();
}
main();
